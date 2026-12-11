import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { checkDesktopRelease } from "./updater.ts";
import {
  installerName,
  readSignature,
  signFiles,
  windowsManifest,
  WINDOWS_PLATFORM,
  type Run,
} from "./windows-release.ts";

describe("installerName", () => {
  it("reemplaza la versión", () => {
    expect(installerName("StarWind-{version}-x64-setup.exe", "0.2.0-beta.1")).toBe(
      "StarWind-0.2.0-beta.1-x64-setup.exe",
    );
  });

  it("exige la versión y no deja carpetas", () => {
    expect(() => installerName("StarWind-setup.exe", "1.0.0")).toThrow(/{version}/);
    expect(() => installerName("dist/{version}.exe", "1.0.0")).toThrow(/carpetas/);
  });
});

describe("windowsManifest", () => {
  const input = {
    tag: "v0.2.0",
    repo: "Starless-org/Star-Wind",
    notes: "## 0.2.0\r\n- algo\r\n",
    installer: "StarWind-0.2.0-x64-setup.exe",
    signature: "c2lnCg==\n",
    pubDate: "2026-12-11T00:00:00.000Z",
  };

  it("tiene el formato de tauri-action", () => {
    const manifest = JSON.parse(windowsManifest(input));
    expect(manifest.version).toBe("0.2.0");
    expect(manifest.notes).toBe("## 0.2.0\n- algo");
    expect(manifest.platforms[WINDOWS_PLATFORM]).toEqual({
      signature: "c2lnCg==",
      url: "https://github.com/Starless-org/Star-Wind/releases/download/v0.2.0/StarWind-0.2.0-x64-setup.exe",
    });
  });

  it("pasa la revisión de `star release check` sin tocarla", () => {
    const manifest = JSON.parse(windowsManifest(input));
    const problems = checkDesktopRelease({
      tag: "v0.2.0",
      notes: "## 0.2.0\n- algo",
      platforms: ["windows"],
      assets: [
        { id: 1, name: "StarWind-0.2.0-x64-setup.exe" },
        { id: 2, name: "StarWind-0.2.0-x64-setup.exe.sig" },
      ],
      manifest,
      signatures: { "StarWind-0.2.0-x64-setup.exe.sig": "c2lnCg==" },
    });
    expect(problems).toEqual([]);
  });

  it("codifica un nombre con espacios en la URL", () => {
    const manifest = JSON.parse(windowsManifest({ ...input, installer: "Star Wind setup.exe" }));
    expect(manifest.platforms[WINDOWS_PLATFORM].url.endsWith("/Star%20Wind%20setup.exe")).toBe(
      true,
    );
  });
});

describe("signFiles", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "star-win-"));
    mkdirSync(join(root, "node_modules", "@tauri-apps", "cli"), { recursive: true });
    writeFileSync(join(root, "setup.exe"), "x");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("firma con la llave del entorno, nunca por argv", () => {
    const calls: { args: string[]; env: NodeJS.ProcessEnv }[] = [];
    const run: Run = (_cmd, args, options) => {
      calls.push({ args, env: options.env });
      writeFileSync(`${args.at(-1)}.sig`, "firma");
      return { status: 0 };
    };
    signFiles(root, [join(root, "setup.exe")], { TAURI_SIGNING_PRIVATE_KEY: "SECRETA" }, run);
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.args.join(" ")).not.toContain("SECRETA");
    expect(call?.env.TAURI_SIGNING_PRIVATE_KEY).toBe("SECRETA");
    expect(call?.env.CI).toBe("true");
    expect(readSignature(join(root, "setup.exe"))).toBe("firma");
  });

  it("falla sin llave, sin la CLI o sin el archivo", () => {
    const ok: Run = () => ({ status: 0 });
    expect(() => signFiles(root, [join(root, "setup.exe")], {}, ok)).toThrow(
      /TAURI_SIGNING_PRIVATE_KEY/,
    );
    expect(() =>
      signFiles(root, [join(root, "nada.exe")], { TAURI_SIGNING_PRIVATE_KEY: "k" }, ok),
    ).toThrow(/no existe/);
    rmSync(join(root, "node_modules"), { recursive: true });
    expect(() =>
      signFiles(root, [join(root, "setup.exe")], { TAURI_SIGNING_PRIVATE_KEY: "k" }, ok),
    ).toThrow(/CLI de Tauri/);
  });

  it("falla si la CLI no deja el .sig", () => {
    const silent: Run = () => ({ status: 0 });
    expect(() =>
      signFiles(root, [join(root, "setup.exe")], { TAURI_SIGNING_PRIVATE_KEY: "k" }, silent),
    ).toThrow(/no se pudo firmar/);
  });
});
