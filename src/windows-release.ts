/**
 * El target `windows` (decisión 33): lo que `windows-release.yml` hace con el instalador de una
 * app nativa, escrito acá y no en el YAML para poder probarlo.
 *
 * - Firmar con la CLI de firma de Tauri (minisign), que no necesita un proyecto Tauri.
 * - Armar `latest.json` con el mismo formato que el de `tauri-action`, para que `star release
 *   check` y el cliente (`star-client`) lo lean igual que el de una app Tauri.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { StarError } from "./errors.ts";

/** La plataforma que lleva `latest.json`. Es la clave genérica que no puede faltar (`requiredKeys`). */
export const WINDOWS_PLATFORM = "windows-x86_64";

/** El nombre del instalador: `{version}` se reemplaza por la versión del tag. */
export function installerName(pattern: string, version: string): string {
  if (!pattern.includes("{version}")) {
    throw new StarError(
      `el nombre del instalador (${pattern}) tiene que llevar {version}: sin eso, todas las versiones se pisarían.`,
    );
  }
  const name = pattern.replaceAll("{version}", version);
  if (/[\\/]/.test(name)) {
    throw new StarError(`el nombre del instalador (${name}) no puede llevar carpetas.`);
  }
  return name;
}

export type ManifestInput = {
  /** El tag de la release (`v0.2.0`). */
  tag: string;
  /** `dueño/repo`. */
  repo: string;
  notes: string;
  /** El nombre del instalador tal como queda en la release. */
  installer: string;
  /** El contenido del `.sig` del instalador. */
  signature: string;
  /** ISO 8601. */
  pubDate: string;
};

/**
 * `latest.json`: una entrada por plataforma, con la URL de descarga de la release y la firma.
 * La URL es la de `releases/download/<tag>/<nombre>`: la misma que escribe tauri-action v1.
 */
export function windowsManifest(input: ManifestInput): string {
  const version = input.tag.replace(/^v/, "");
  const url = `https://github.com/${input.repo}/releases/download/${input.tag}/${encodeURIComponent(input.installer)}`;
  const manifest = {
    version,
    notes: input.notes.replace(/\r\n/g, "\n").trim(),
    pub_date: input.pubDate,
    platforms: {
      [WINDOWS_PLATFORM]: { signature: input.signature.trim(), url },
    },
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export type Run = (
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => { status: number | null };

const spawn: Run = (command, args, options) =>
  spawnSync(command, args, {
    ...options,
    encoding: "utf8",
    shell: process.platform === "win32",
    // La salida de la CLI de Tauri no se muestra: con `-w` no trae la llave, pero no hay por qué
    // confiar en que siga así.
    stdio: ["ignore", "pipe", "pipe"],
  });

/**
 * Firma cada archivo y deja su `.sig` al lado. La llave va en el entorno
 * (`TAURI_SIGNING_PRIVATE_KEY`, y `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` si tiene), nunca en argv.
 */
export function signFiles(
  root: string,
  files: string[],
  env: NodeJS.ProcessEnv = process.env,
  run: Run = spawn,
): void {
  if (!env.TAURI_SIGNING_PRIVATE_KEY) {
    throw new StarError(
      "falta TAURI_SIGNING_PRIVATE_KEY: es el secreto que deja `star init updater --target windows`.",
    );
  }
  if (!existsSync(`${root}/node_modules/@tauri-apps/cli`)) {
    throw new StarError(
      "no está instalada la CLI de Tauri, que es la que firma: `bun add -d @tauri-apps/cli`.",
    );
  }
  for (const file of files) {
    if (!existsSync(file)) throw new StarError(`no existe ${file}: no hay nada que firmar.`);
    // `CI` evita que la CLI pregunte por la contraseña.
    const result = run("bunx", ["tauri", "signer", "sign", file], {
      cwd: root,
      env: { ...env, CI: "true" },
    });
    if (result.status !== 0 || !existsSync(`${file}.sig`)) {
      throw new StarError(`no se pudo firmar ${file}.`);
    }
  }
}

/** El contenido de un `.sig`, sin saltos de línea de más. */
export function readSignature(file: string): string {
  const path = file.endsWith(".sig") ? file : `${file}.sig`;
  if (!existsSync(path)) throw new StarError(`no existe ${path}: firma el instalador primero.`);
  return readFileSync(path, "utf8").trim();
}
