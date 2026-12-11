import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { gitIn } from "./git.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function run(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

function commit(cwd: string, message: string): void {
  run(
    cwd,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    message,
  );
}

/** Un origin y dos clones: el de quien trabaja y otro que hace avanzar `develop`. */
function repos(): { mine: string; other: string } {
  const root = mkdtempSync(join(tmpdir(), "star-git-"));
  dirs.push(root);
  const origin = join(root, "origin.git");
  const mine = join(root, "mine");
  const other = join(root, "other");
  run(root, "init", "-q", "--bare", "-b", "develop", origin);
  run(root, "init", "-q", "-b", "develop", mine);
  commit(mine, "first");
  run(mine, "remote", "add", "origin", origin);
  // Sin `-u`: así queda un clon cuya rama se empujó o se creó sin upstream.
  run(mine, "push", "-q", "origin", "develop");
  run(root, "clone", "-q", origin, other);
  commit(other, "second");
  run(other, "push", "-q", "origin", "develop");
  return { mine, other };
}

// Cada test levanta varios procesos de git, y en Windows eso pasa de los 5 s por defecto.
describe("pullFastForward", { timeout: 30_000 }, () => {
  it("trae la rama aunque la local no tenga upstream, y lo deja puesto", () => {
    const { mine, other } = repos();

    gitIn(mine).pullFastForward();

    expect(run(mine, "rev-parse", "HEAD")).toBe(run(other, "rev-parse", "HEAD"));
    expect(run(mine, "rev-parse", "--abbrev-ref", "develop@{upstream}")).toBe("origin/develop");
  });

  it("respeta el upstream que ya está", () => {
    const { mine, other } = repos();
    run(mine, "fetch", "-q", "origin");
    run(mine, "branch", "--set-upstream-to=origin/develop", "develop");

    gitIn(mine).pullFastForward();

    expect(run(mine, "rev-parse", "HEAD")).toBe(run(other, "rev-parse", "HEAD"));
  });
});
