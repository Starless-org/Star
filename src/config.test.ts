import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { readConfig } from "./config.ts";
import { StarError } from "./errors.ts";

const dirs: string[] = [];
function withPackage(pkg: object): string {
  const root = mkdtempSync(join(tmpdir(), "star-config-"));
  dirs.push(root);
  writeFileSync(join(root, "package.json"), JSON.stringify(pkg));
  return root;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("readConfig", () => {
  it("con Vite+ y sin configurar: develop, vp check y vp test", () => {
    expect(readConfig(withPackage({ devDependencies: { "vite-plus": "1.5.0" } }))).toEqual({
      base: "develop",
      gate: ["vp check", "vp test run"],
      lint: { skip: [] },
      autoMerge: false,
      confirmRelease: true,
      ignoreChecks: [],
      releaseOnly: [],
      changelogSummary: false,
      windows: null,
    });
  });

  it("sin Vite+ no adivina la puerta", () => {
    expect(readConfig(withPackage({})).gate).toBeNull();
  });

  it("lee base y puerta de la clave star", () => {
    expect(readConfig(withPackage({ star: { base: "main", gate: "vp run verify" } }))).toEqual({
      base: "main",
      gate: ["vp run verify"],
      lint: { skip: [] },
      autoMerge: false,
      confirmRelease: true,
      ignoreChecks: [],
      releaseOnly: [],
      changelogSummary: false,
      windows: null,
    });
    expect(readConfig(withPackage({ star: { gate: ["biome check", "bun test"] } })).gate).toEqual([
      "biome check",
      "bun test",
    ]);
  });

  it("lee autoMerge, que por defecto está apagado", () => {
    expect(readConfig(withPackage({ star: { autoMerge: true } })).autoMerge).toBe(true);
    expect(readConfig(withPackage({})).autoMerge).toBe(false);
    expect(() => readConfig(withPackage({ star: { autoMerge: "sí" } }))).toThrow(StarError);
  });

  it("lee confirmRelease, que por defecto pregunta", () => {
    expect(readConfig(withPackage({})).confirmRelease).toBe(true);
    expect(readConfig(withPackage({ star: { confirmRelease: false } })).confirmRelease).toBe(false);
    expect(() => readConfig(withPackage({ star: { confirmRelease: "no" } }))).toThrow(StarError);
  });

  it("lee ignoreChecks, que por defecto no ignora nada", () => {
    expect(readConfig(withPackage({})).ignoreChecks).toEqual([]);
    expect(readConfig(withPackage({ star: { ignoreChecks: ["Vercel"] } })).ignoreChecks).toEqual([
      "Vercel",
    ]);
    expect(() => readConfig(withPackage({ star: { ignoreChecks: "Vercel" } }))).toThrow(StarError);
  });

  it("lee releaseOnly, que por defecto no tiene archivos", () => {
    expect(readConfig(withPackage({})).releaseOnly).toEqual([]);
    expect(
      readConfig(withPackage({ star: { releaseOnly: ["src/lib/changelog.ts"] } })).releaseOnly,
    ).toEqual(["src/lib/changelog.ts"]);
    expect(() => readConfig(withPackage({ star: { releaseOnly: "src/x.ts" } }))).toThrow(StarError);
  });

  it("lee la historia que el lint no revisa", () => {
    expect(
      readConfig(withPackage({ star: { lint: { since: "abc1234", skip: ["def5678"] } } })).lint,
    ).toEqual({ since: "abc1234", skip: ["def5678"] });
    expect(() => readConfig(withPackage({ star: { lint: { skip: "x" } } }))).toThrow(StarError);
  });

  it("rechaza una configuración con otra forma", () => {
    expect(() => readConfig(withPackage({ star: { gate: 1 } }))).toThrow(StarError);
    expect(() => readConfig(withPackage({ star: { base: ["x"] } }))).toThrow(StarError);
  });

  it("lee el target windows: la ruta de la pública y el nombre del respaldo", () => {
    const root = withPackage({
      name: "@starless/star-wind",
      star: { windows: { pubkey: "crates/sw-app/updater.pub" } },
    });
    expect(readConfig(root).windows).toEqual({
      identifier: "star-wind",
      pubkey: "crates/sw-app/updater.pub",
    });
    const named = withPackage({
      star: { windows: { pubkey: "k.pub", identifier: "mi-app" } },
    });
    expect(readConfig(named).windows?.identifier).toBe("mi-app");
  });

  it("rechaza un target windows mal escrito", () => {
    for (const windows of [{}, { pubkey: "" }, { pubkey: "C:\\k.pub" }, { pubkey: "/k.pub" }]) {
      expect(() => readConfig(withPackage({ name: "x", star: { windows } }))).toThrow(StarError);
    }
    expect(() => readConfig(withPackage({ star: { windows: { pubkey: "k.pub" } } }))).toThrow(
      /nombre/,
    );
  });
});
