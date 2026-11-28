import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { lintChanges, type ChangesDeps } from "./changes.ts";
import { gitIn } from "./git.ts";
import { discoverManifests } from "./manifests/discover.ts";
import { packageJson, tauriConf } from "./manifests/json.ts";
import { fakeGit } from "./testing/fake-git.ts";

const CHANGELOG = `# Changelog

## [Sin publicar]

- Algo nuevo.

## [0.7.0] - 2026-11-20

- Lo que salió.
`;

/** Un repo de mentira: el contenido de cada archivo en `base` y en `head`. */
function deps(
  before: Record<string, string>,
  after: Record<string, string>,
  releaseOnly: string[] = [],
): ChangesDeps {
  const files = { base: before, head: after };
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return {
    git: fakeGit({
      // El padre de head es base: sin base conocida, se compara contra él.
      commitOf: (rev) => ({ base: "base", head: "head", "head^": "base" })[rev] ?? null,
      mergeBase: () => "base",
      changedFiles: () => paths.filter((p) => before[p] !== after[p]),
      fileAt: (rev, path) => files[rev as "base" | "head"]?.[path] ?? null,
    }),
    manifests: [
      { label: "package.json", read: (t) => packageJson.read(t) },
      { label: "src-tauri/tauri.conf.json", read: (t) => tauriConf.read(t) },
    ],
    releaseOnly,
  };
}

const pkg = (version: string, extra = "") =>
  `{\n  "name": "app",\n  "version": "${version}"${extra}\n}\n`;

function reasons(d: ChangesDeps, branch = "feat/something") {
  return lintChanges(d, "base..head", branch).findings.map((f) => `${f.path}: ${f.reason}`);
}

describe("lintChanges", () => {
  it("rechaza que una rama cualquiera suba la versión de un manifiesto", () => {
    const d = deps(
      { "package.json": pkg("0.7.0"), "src-tauri/tauri.conf.json": '{ "version": "0.7.0" }' },
      { "package.json": pkg("0.7.1"), "src-tauri/tauri.conf.json": '{ "version": "0.7.1" }' },
    );
    expect(reasons(d)).toEqual([
      "package.json: cambia la versión de 0.7.0 a 0.7.1",
      "src-tauri/tauri.conf.json: cambia la versión de 0.7.0 a 0.7.1",
    ]);
  });

  it("deja cambiar el resto de un manifiesto", () => {
    const d = deps(
      { "package.json": pkg("0.7.0") },
      { "package.json": pkg("0.7.0", ',\n  "private": true') },
    );
    expect(reasons(d)).toEqual([]);
  });

  it("rechaza los archivos de star.releaseOnly, por ruta o carpeta", () => {
    const d = deps(
      { "src/lib/changelog.ts": "a", "notes/0.7.0.md": "a", "src/app.ts": "a" },
      { "src/lib/changelog.ts": "b", "notes/0.7.0.md": "b", "src/app.ts": "b" },
      ["src/lib/changelog.ts", "notes/"],
    );
    expect(reasons(d)).toEqual([
      "src/lib/changelog.ts: está en star.releaseOnly: se escribe al sacar una versión",
      "notes/0.7.0.md: está en star.releaseOnly: se escribe al sacar una versión",
    ]);
  });

  it("deja anotar en ## [Sin publicar]", () => {
    const d = deps(
      { "CHANGELOG.md": CHANGELOG },
      { "CHANGELOG.md": CHANGELOG.replace("- Algo nuevo.", "- Algo nuevo.\n- Otra cosa.") },
    );
    expect(reasons(d)).toEqual([]);
  });

  it("rechaza tocar lo publicado del changelog", () => {
    const edited = deps(
      { "CHANGELOG.md": CHANGELOG },
      { "CHANGELOG.md": CHANGELOG.replace("- Lo que salió.", "- Lo que salió, corregido.") },
    );
    expect(reasons(edited)).toEqual([
      "CHANGELOG.md: cambia notas fuera de ## [Sin publicar]: lo publicado es historia",
    ]);
    // Convertir lo sin publicar en una versión también es de una release.
    const promoted = deps(
      { "CHANGELOG.md": CHANGELOG },
      { "CHANGELOG.md": CHANGELOG.replace("## [Sin publicar]", "## [0.8.0] - 2026-11-28") },
    );
    expect(reasons(promoted)).toHaveLength(1);
    const deleted = deps({ "CHANGELOG.md": CHANGELOG }, {});
    expect(reasons(deleted)).toEqual([
      "CHANGELOG.md: borra el changelog, con las notas de lo publicado",
    ]);
  });

  it("deja crear un changelog o agregarle el ## [Sin publicar] que faltaba", () => {
    expect(reasons(deps({}, { "CHANGELOG.md": CHANGELOG }))).toEqual([]);
    const without = CHANGELOG.replace("## [Sin publicar]\n\n- Algo nuevo.\n\n", "");
    expect(reasons(deps({ "CHANGELOG.md": without }, { "CHANGELOG.md": CHANGELOG }))).toEqual([]);
  });

  it("una rama release/<versión> puede cambiar todo eso", () => {
    const d = deps(
      { "package.json": pkg("0.7.0"), "CHANGELOG.md": CHANGELOG, "src/lib/changelog.ts": "a" },
      {
        "package.json": pkg("0.8.0"),
        "CHANGELOG.md": CHANGELOG.replace("## [Sin publicar]", "## [0.8.0] - 2026-11-28"),
        "src/lib/changelog.ts": "b",
      },
      ["src/lib/changelog.ts"],
    );
    expect(lintChanges(d, "base..head", "release/0.8.0")).toMatchObject({
      release: true,
      findings: [],
    });
    expect(lintChanges(d, "base..head", "release/0.8.0-beta.1").release).toBe(true);
    // hotfix no es release: una versión la sube sólo `star release`.
    expect(reasons(d, "hotfix/crash-on-start")).toHaveLength(3);
  });

  it("sin base en el clon mira sólo el último commit", () => {
    const d = deps({ "package.json": pkg("0.7.0") }, { "package.json": pkg("0.7.1") });
    const result = lintChanges(d, `${"0".repeat(40)}..head`, "feat/x");
    expect(result.onlyTip).toBe(true);
    expect(result.findings).toHaveLength(1);
  });
});

describe("lintChanges con git de verdad", { timeout: 60_000 }, () => {
  let home: string;
  const saved: Record<string, string | undefined> = {};
  beforeAll(() => {
    home = mkdtempSync(join(tmpdir(), "star-gitconfig-"));
    writeFileSync(join(home, "config"), "");
    const env = {
      GIT_CONFIG_GLOBAL: join(home, "config"),
      GIT_AUTHOR_NAME: "star",
      GIT_AUTHOR_EMAIL: "star@example.com",
      GIT_COMMITTER_NAME: "star",
      GIT_COMMITTER_EMAIL: "star@example.com",
    };
    for (const [k, v] of Object.entries(env)) {
      saved[k] = process.env[k];
      process.env[k] = v;
    }
  });
  afterAll(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(home, { recursive: true, force: true });
  });

  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function git(cwd: string, ...args: string[]): string {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  }

  function commit(dir: string, files: Record<string, string>, message: string) {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
    git(dir, "add", "-A");
    git(dir, "commit", "--quiet", "-m", message);
  }

  it("compara contra el ancestro común: lo que avanzó la base no es de la rama", () => {
    const dir = mkdtempSync(join(tmpdir(), "star-changes-"));
    dirs.push(dir);
    git(dir, "init", "--quiet", "-b", "develop");
    commit(
      dir,
      { "package.json": pkg("0.7.0"), "CHANGELOG.md": CHANGELOG, "src/app.ts": "1" },
      "chore: start",
    );
    git(dir, "switch", "--quiet", "-c", "feat/x");
    commit(
      dir,
      { "src/app.ts": "2", "CHANGELOG.md": CHANGELOG.replace("- Algo nuevo.", "- Y esto.") },
      "feat: x",
    );
    // Mientras tanto, develop sacó la 0.8.0.
    git(dir, "switch", "--quiet", "develop");
    commit(
      dir,
      {
        "package.json": pkg("0.8.0"),
        "CHANGELOG.md": CHANGELOG.replace("## [Sin publicar]", "## [0.8.0] - 2026-11-28"),
      },
      "0.8.0",
    );
    git(dir, "switch", "--quiet", "feat/x");

    const d = (releaseOnly: string[] = []): ChangesDeps => ({
      git: gitIn(dir),
      manifests: discoverManifests(dir),
      releaseOnly,
    });
    const clean = lintChanges(d(), "develop..feat/x", "feat/x");
    expect(clean.files.sort()).toEqual(["CHANGELOG.md", "src/app.ts"]);
    expect(clean.findings).toEqual([]);

    commit(dir, { "package.json": pkg("0.7.1") }, "chore: bump");
    expect(
      lintChanges(d(["src/app.ts"]), "develop..HEAD", "feat/x").findings.map((f) => f.path),
    ).toEqual(["package.json", "src/app.ts"]);
  });
});
