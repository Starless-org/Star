import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { applyChanges, disagreements, inspect, planWrite } from "../version.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "star-discover-"));
  dirs.push(root);
  const all = { "package.json": `{ "name": "app", "version": "1.0.0" }\n`, ...files };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const inherits = (name: string) => `[package]\nname = "${name}"\nversion.workspace = true\n`;
const own = (name: string, version: string) =>
  `[package]\nname = "${name}"\nversion = "${version}"\n`;
const locked = (name: string, version: string) =>
  `[[package]]\nname = "${name}"\nversion = "${version}"\n`;

const workspace = {
  "Cargo.toml": `[workspace]
members = [
  "crates/*", # los de la app
]
resolver = "3"

[workspace.package]
version = "1.0.0"
edition = "2024"

[workspace.dependencies]
serde = { version = "1.0.0" }
`,
  "crates/core/Cargo.toml": inherits("app-core"),
  "crates/ui/Cargo.toml": inherits("app-ui"),
  "crates/tool/Cargo.toml": own("app-tool", "0.3.0"),
  "Cargo.lock": [
    locked("app-core", "1.0.0"),
    locked("app-tool", "0.3.0"),
    locked("app-ui", "1.0.0"),
  ].join("\n"),
};

const summary = (root: string) =>
  inspect(root).map((e) => [
    e.manifest.label,
    "version" in e.state ? e.state.version : `→ ${e.state.linkedTo}`,
  ]);

describe("discoverManifests con Cargo", () => {
  it("ve el workspace: la versión compartida y un solo manifiesto del lock", () => {
    expect(summary(app(workspace))).toEqual([
      ["package.json", "1.0.0"],
      ["Cargo.toml", "1.0.0"],
      ["Cargo.lock", "1.0.0"],
    ]);
  });

  it("al subir la versión cambia los crates que la heredan y no los otros", () => {
    const root = app(workspace);

    applyChanges(planWrite(inspect(root), "1.1.0"));

    expect(disagreements(inspect(root), "1.1.0")).toEqual([]);
    const lock = inspect(root).find((e) => e.manifest.label === "Cargo.lock")?.text;
    expect(lock).toContain(locked("app-core", "1.1.0"));
    expect(lock).toContain(locked("app-ui", "1.1.0"));
    expect(lock).toContain(locked("app-tool", "0.3.0"));
  });

  it("dice qué entrada del lock quedó atrás", () => {
    const root = app({
      ...workspace,
      "Cargo.lock": workspace["Cargo.lock"].replace(
        locked("app-ui", "1.0.0"),
        locked("app-ui", "0.9.0"),
      ),
    });
    expect(disagreements(inspect(root), "1.0.0").map((e) => e.state)).toEqual([
      { version: "app-core 1.0.0, app-ui 0.9.0" },
    ]);
  });

  it("ve un solo crate en la raíz", () => {
    const root = app({
      "Cargo.toml": own("app", "1.0.0"),
      "Cargo.lock": locked("app", "1.0.0"),
    });
    expect(summary(root).map(([label]) => label)).toEqual([
      "package.json",
      "Cargo.toml",
      "Cargo.lock",
    ]);
  });

  it("avisa de un workspace sin versión", () => {
    const root = app({ "Cargo.toml": `[workspace]\nmembers = ["crates/*"]\n` });
    expect(() => inspect(root)).toThrow(/workspace sin versión/);
  });

  it("en Tauri, src-tauri hereda del workspace y comparte el manifiesto del lock", () => {
    const root = app({
      "Cargo.toml": `[workspace]\nmembers = ["src-tauri", "crates/core"]\n\n[workspace.package]\nversion = "1.0.0"\n`,
      "src-tauri/Cargo.toml": inherits("app"),
      "crates/core/Cargo.toml": inherits("app-core"),
      "Cargo.lock": [locked("app", "1.0.0"), locked("app-core", "1.0.0")].join("\n"),
    });
    expect(summary(root)).toEqual([
      ["package.json", "1.0.0"],
      ["Cargo.toml", "1.0.0"],
      ["src-tauri/Cargo.toml", "→ Cargo.toml"],
      ["Cargo.lock", "1.0.0"],
    ]);
  });

  it("en Tauri, un workspace sin versión sigue como antes", () => {
    const root = app({
      "Cargo.toml": `[workspace]\nmembers = ["src-tauri"]\n`,
      "src-tauri/Cargo.toml": own("app", "1.0.0"),
      "Cargo.lock": locked("app", "1.0.0"),
    });
    expect(summary(root).map(([label]) => label)).toEqual([
      "package.json",
      "src-tauri/Cargo.toml",
      "Cargo.lock",
    ]);
  });
});
