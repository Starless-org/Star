import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { StarError } from "../errors.ts";
import {
  cargoLock,
  cargoMember,
  cargoPackageName,
  cargoToml,
  cargoWorkspace,
  cargoWorkspaceToml,
  hasWorkspaceVersion,
  inheritsVersion,
} from "./cargo.ts";
import { packageJson, tauriConf } from "./json.ts";
import type { Manifest } from "./types.ts";

/**
 * Todos los archivos de la app que llevan la versión.
 *
 * Se detectan, no se configuran: el `package.json` raíz siempre; el de cada
 * workspace; por cada carpeta (la raíz o un workspace) que tenga `src-tauri/`,
 * su `tauri.conf.json`, su `Cargo.toml` y el `Cargo.lock` que corresponda; y en
 * una app de Rust sin Tauri, el `Cargo.toml` raíz y su `Cargo.lock`.
 *
 * El primero de la lista es el `package.json` raíz: ahí vive la versión.
 */
export function discoverManifests(root: string): Manifest[] {
  const rootPackage = join(root, "package.json");
  if (!existsSync(rootPackage)) {
    throw new StarError(`no hay un package.json en ${root}. Corre star desde la raíz de la app.`);
  }

  const manifests: Manifest[] = [make(root, rootPackage, packageJson)];
  const workspaceDirs = workspaces(root, readFileSync(rootPackage, "utf8"));

  for (const dir of workspaceDirs) {
    manifests.push(make(root, join(dir, "package.json"), packageJson));
  }

  // Los paquetes de cada Cargo.lock, para armar un solo manifiesto por archivo.
  const locks = new Map<string, Set<string>>();
  const rootCargo = join(root, "Cargo.toml");
  const rootText = existsSync(rootCargo) ? readFileSync(rootCargo, "utf8") : null;
  const shared = rootText !== null && hasWorkspaceVersion(rootText);

  const tauri = [root, ...workspaceDirs].flatMap((dir) => tauriManifests(root, dir, shared, locks));
  if (rootText !== null) {
    manifests.push(...rustManifests(root, rootText, tauri.length > 0, locks));
  }
  manifests.push(...tauri);

  for (const [path, names] of locks) {
    manifests.push(make(root, path, cargoLock(...names)));
  }

  return manifests;
}

function addToLock(locks: Map<string, Set<string>>, path: string, cargoText: string): void {
  const names = locks.get(path) ?? new Set<string>();
  names.add(cargoPackageName(cargoText));
  locks.set(path, names);
}

/**
 * El `Cargo.toml` raíz: la versión de `[workspace.package]` y la de los crates
 * que la heredan, o la de `[package]` si es un solo crate.
 */
function rustManifests(
  root: string,
  text: string,
  hasTauri: boolean,
  locks: Map<string, Set<string>>,
): Manifest[] {
  const path = join(root, "Cargo.toml");
  const lock = join(root, "Cargo.lock");
  const workspace = cargoWorkspace(text);

  if (hasWorkspaceVersion(text)) {
    if (existsSync(lock)) {
      const dirs = [
        root,
        ...expand(root, workspace?.members ?? [], "Cargo.toml", "miembros del workspace de Cargo"),
      ];
      const excluded = (workspace?.exclude ?? []).map((p) => join(root, p));
      for (const dir of dirs) {
        const manifest = join(dir, "Cargo.toml");
        if (excluded.includes(dir) || !existsSync(manifest)) continue;
        const body = readFileSync(manifest, "utf8");
        if (inheritsVersion(body)) addToLock(locks, lock, body);
      }
    }
    return [make(root, path, cargoWorkspaceToml)];
  }

  // Una app de Tauri puede tener un workspace de Cargo sin versión propia: la
  // suya está en src-tauri.
  if (hasTauri) return [];
  if (workspace && !/^[ \t]*\[package\]/m.test(text)) {
    throw new StarError(
      "Cargo.toml es un workspace sin versión: agrega version en [workspace.package].",
    );
  }
  if (existsSync(lock)) addToLock(locks, lock, text);
  return [make(root, path, cargoToml)];
}

function make(root: string, path: string, adapter: Pick<Manifest, "read" | "write">): Manifest {
  return {
    path,
    label: relative(root, path).replaceAll("\\", "/"),
    read: adapter.read,
    write: adapter.write,
  };
}

function tauriManifests(
  root: string,
  dir: string,
  shared: boolean,
  locks: Map<string, Set<string>>,
): Manifest[] {
  const tauriDir = join(dir, "src-tauri");
  const found: Manifest[] = [];
  const conf = join(tauriDir, "tauri.conf.json");
  if (existsSync(conf)) found.push(make(root, conf, tauriConf));

  const cargo = join(tauriDir, "Cargo.toml");
  if (!existsSync(cargo)) return found;
  found.push(make(root, cargo, shared ? cargoMember : cargoToml));

  // El lock está al lado del Cargo.toml, o en la raíz si src-tauri es parte de
  // un workspace de Cargo. Si no está en ninguno de los dos, no se commitea.
  const lock = [join(tauriDir, "Cargo.lock"), join(root, "Cargo.lock")].find((p) => existsSync(p));
  if (lock) addToLock(locks, lock, readFileSync(cargo, "utf8"));
  return found;
}

/**
 * Las carpetas de los workspaces, de los patrones del `package.json` raíz.
 *
 * Sólo se aceptan los patrones que usan las apps: una ruta literal
 * (`packages/db`) o una carpeta con `/*` al final (`apps/*`). Un patrón más
 * rebuscado falla con un mensaje en vez de dejar un workspace fuera sin avisar,
 * que sería un manifiesto con otra versión que nadie revisa.
 */
export function workspaces(root: string, packageText: string): string[] {
  const parsed = JSON.parse(packageText.replace(/^﻿/, "")) as {
    workspaces?: string[] | { packages?: string[] };
  };
  const patterns = Array.isArray(parsed.workspaces)
    ? parsed.workspaces
    : (parsed.workspaces?.packages ?? []);

  return expand(root, patterns, "package.json", "workspaces");
}

/**
 * Las carpetas de una lista de patrones que tienen el archivo `marker`.
 */
function expand(root: string, patterns: string[], marker: string, what: string): string[] {
  const dirs = new Set<string>();
  for (const pattern of patterns) {
    const clean = pattern.replace(/\/+$/, "");
    if (/[*?{}[\]!]/.test(clean.replace(/\/\*$/, ""))) {
      throw new StarError(
        `el patrón de ${what} "${pattern}" no está soportado. Usa rutas literales o "carpeta/*".`,
      );
    }
    if (clean.endsWith("/*")) {
      const base = join(root, clean.slice(0, -2));
      if (!existsSync(base)) continue;
      for (const entry of readdirSync(base).sort()) {
        const dir = join(base, entry);
        if (statSync(dir).isDirectory() && existsSync(join(dir, marker))) dirs.add(dir);
      }
    } else {
      const dir = join(root, clean);
      if (existsSync(join(dir, marker))) dirs.add(dir);
    }
  }
  return [...dirs];
}
