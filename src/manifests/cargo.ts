import { StarError } from "../errors.ts";
import type { VersionState } from "./types.ts";

const SECTION = /^[ \t]*\[/m;
const VERSION_LINE = /^(version[ \t]*=[ \t]*")([^"]*)(")/m;
const NAME_LINE = /^name[ \t]*=[ \t]*"([^"]*)"/m;
/** `version.workspace = true` o `version = { workspace = true }`. */
const WORKSPACE_VERSION = /^version(?:\.workspace[ \t]*=|[ \t]*=[ \t]*\{[^}]*workspace)/m;

type Block = { start: number; end: number; body: string };

/** El bloque de una sección (`package`, `workspace`…), con su posición, o `null`. */
function findBlock(text: string, section: string): Block | null {
  const name = section.replaceAll(".", "\\.");
  const header = new RegExp(`^[ \\t]*\\[${name}\\][ \\t]*(?:#[^\\r\\n]*)?\\r?$`, "m").exec(text);
  if (!header) return null;
  const start = header.index;
  const afterHeader = start + header[0].length;
  const next = SECTION.exec(text.slice(afterHeader));
  const end = next ? afterHeader + next.index : text.length;
  return { start, end, body: text.slice(start, end) };
}

/**
 * El bloque `[package]` o `[workspace.package]`.
 *
 * Se ubica el bloque y no la primera línea `version =` del archivo: esa puede
 * ser la de una dependencia escrita en forma de tabla.
 */
function requireBlock(text: string, section: string): Block {
  const block = findBlock(text, section);
  if (!block) throw new StarError(`no tiene una sección [${section}].`);
  return block;
}

function headers(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("[") && line.endsWith("]"));
}

/** El nombre del paquete, que es como lo busca `Cargo.lock`. */
export function cargoPackageName(text: string): string {
  const m = NAME_LINE.exec(requireBlock(text, "package").body);
  if (!m?.[1]) throw new StarError("[package] no tiene name.");
  return m[1];
}

/** Si `[package]` toma la versión del `[workspace.package]` del workspace. */
export function inheritsVersion(text: string): boolean {
  const block = findBlock(text, "package");
  return block !== null && WORKSPACE_VERSION.test(block.body);
}

/** Si el `Cargo.toml` raíz declara la versión del workspace. */
export function hasWorkspaceVersion(text: string): boolean {
  const block = findBlock(text, "workspace.package");
  return block !== null && VERSION_LINE.test(block.body);
}

/**
 * `members` y `exclude` de `[workspace]`, o `null` si no es un workspace.
 */
export function cargoWorkspace(text: string): { members: string[]; exclude: string[] } | null {
  const block = findBlock(text, "workspace");
  if (!block && !findBlock(text, "workspace.package")) return null;
  const list = (key: string): string[] => {
    const body = (block?.body ?? "").replace(/#[^\r\n]*/g, "");
    const m = new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*\\[([^\\]]*)\\]`, "m").exec(body);
    return [...(m?.[1] ?? "").matchAll(/"([^"]*)"|'([^']*)'/g)].map((x) => x[1] ?? x[2] ?? "");
  };
  return { members: list("members"), exclude: list("exclude") };
}

/** La versión de una sección de `Cargo.toml`, y nunca la de una dependencia. */
function versionIn(section: "package" | "workspace.package") {
  return {
    read(text: string): VersionState {
      const m = VERSION_LINE.exec(requireBlock(text, section).body);
      if (!m) throw new StarError(`[${section}] no tiene version.`);
      return { version: m[2] ?? "" };
    },

    /**
     * Reemplaza la versión dentro de la sección y nada más.
     *
     * En Starless la primera versión partía el archivo en `[dependencies]` y lo
     * volvía a unir: `split` saca el separador y `join` sólo lo devuelve si hay
     * más de un pedazo, así que el encabezado desaparecía y `tauri` pasaba a ser
     * una dependencia de build. El archivo seguía siendo válido, los manifiestos
     * coincidían, y `cargo check` fallaba dentro de `tauri-build` con un mensaje
     * que no tenía nada que ver. Por eso se verifica que los encabezados de
     * sección sean los mismos antes y después.
     */
    write(text: string, version: string): string {
      const block = requireBlock(text, section);
      if (!VERSION_LINE.test(block.body)) throw new StarError(`[${section}] no tiene version.`);
      const body = block.body.replace(VERSION_LINE, `$1${version}$3`);
      const out = text.slice(0, block.start) + body + text.slice(block.end);
      if (headers(text).join("|") !== headers(out).join("|")) {
        throw new StarError("al reescribir la versión cambiaron los encabezados de sección.");
      }
      return out;
    },
  };
}

const own = versionIn("package");

/** `Cargo.toml` con versión propia: la de `[package]`. */
export const cargoToml = {
  read(text: string): VersionState {
    if (inheritsVersion(text)) {
      throw new StarError(
        "usa version.workspace = true, pero el Cargo.toml raíz no declara version en [workspace.package].",
      );
    }
    return own.read(text);
  },
  write: (text: string, version: string): string => own.write(text, version),
};

/** El `Cargo.toml` raíz de un workspace: la versión de `[workspace.package]`. */
export const cargoWorkspaceToml = versionIn("workspace.package");

/** Un crate que toma la versión del workspace: no tiene número propio que escribir. */
export const cargoMember = {
  read(text: string): VersionState {
    return inheritsVersion(text) ? { linkedTo: "Cargo.toml" } : own.read(text);
  },
  write: (text: string): string => text,
};

/** Los bloques `[[package]]` de un `Cargo.lock`. */
function lockBlocks(text: string): { start: number; end: number; body: string }[] {
  const starts: number[] = [];
  const re = /^\[\[package\]\][ \t]*\r?$/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) starts.push(m.index);
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? text.length;
    return { start, end, body: text.slice(start, end) };
  });
}

/**
 * `Cargo.lock`: las entradas de los paquetes de la app.
 *
 * **El lock lleva la versión de cada paquete que bloquea.** Nadie lo lee para
 * saber qué versión es la app, pero se commitea, y `cargo` reescribe esas líneas
 * en el primer build. Un bump que las deja atrás produce un árbol sucio después
 * del primer build y un diff que nadie pidió en medio de una release.
 *
 * En un workspace hay una entrada por crate, y todas se manejan en un solo
 * manifiesto: dos manifiestos sobre el mismo archivo se pisarían al escribir.
 *
 * Cada entrada se busca por el nombre y sin `source`: los paquetes locales no
 * tienen, y así una dependencia que se llame igual no se confunde con la app.
 */
export function cargoLock(...names: string[]) {
  function find(text: string, name: string) {
    const nameLine = new RegExp(
      `^name = "${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\r?$`,
      "m",
    );
    const matches = lockBlocks(text).filter(
      (b) => nameLine.test(b.body) && !/^source = /m.test(b.body),
    );
    if (matches.length === 0) throw new StarError(`no tiene una entrada [[package]] "${name}".`);
    if (matches.length > 1) throw new StarError(`tiene más de una entrada local "${name}".`);
    const block = matches[0];
    if (!block) throw new StarError(`no tiene una entrada [[package]] "${name}".`);
    return block;
  }

  function versionOf(text: string, name: string): string {
    const m = VERSION_LINE.exec(find(text, name).body);
    if (!m) throw new StarError(`la entrada "${name}" no tiene version.`);
    return m[2] ?? "";
  }

  return {
    read(text: string): VersionState {
      const found = names.map((name) => ({ name, version: versionOf(text, name) }));
      const versions = new Set(found.map((f) => f.version));
      if (versions.size === 1) return { version: found[0]?.version ?? "" };
      // Entradas que no coinciden: se dice cuáles, y no calza con ninguna versión.
      return { version: found.map((f) => `${f.name} ${f.version}`).join(", ") };
    },
    write(text: string, version: string): string {
      return names.reduce((out, name) => {
        const block = find(out, name);
        const body = block.body.replace(VERSION_LINE, `$1${version}$3`);
        return out.slice(0, block.start) + body + out.slice(block.end);
      }, text);
    },
  };
}
