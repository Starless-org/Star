import { publishedPart } from "./changelog.ts";
import { isReleaseBranch } from "./conventions.ts";
import type { Git } from "./git.ts";
import type { Manifest, VersionState } from "./manifests/types.ts";

/**
 * Lo que sólo cambia una rama `release/<versión>`.
 *
 * Los mensajes, las ramas y los títulos ya tenían regla; los archivos no. Y un
 * PR de una rama cualquiera que sube la versión, o que reescribe las notas de
 * una versión publicada, pasaba la CI entera: le pasó a Star Music, donde los
 * agentes de quienes contribuían editaron una y otra vez la entrada de la 0.7.0
 * ya publicada. Un hook no basta, porque sólo existe en los clones que
 * corrieron `star init hooks`; la regla tiene que estar en la CI, con el mismo
 * código que el hook `pre-push`.
 *
 * Una rama que no es de release no puede:
 *
 * 1. Cambiar la versión de un manifiesto (los mismos que lee `star version`).
 *    Sólo cuenta el número: el resto del archivo es de cualquiera.
 * 2. Tocar un archivo de `star.releaseOnly`.
 * 3. Cambiar lo publicado de `CHANGELOG.md`: todo lo que no es
 *    `## [Sin publicar]`, que es historia.
 */

export type ChangeFinding = { path: string; reason: string };

export type ChangesDeps = {
  git: Git;
  /** Los manifiestos de la app, con rutas desde la raíz (`label`). */
  manifests: Pick<Manifest, "label" | "read">[];
  /** `star.releaseOnly`: rutas, o carpetas con `/` al final. */
  releaseOnly: string[];
};

export type ChangesResult = {
  /** La rama es `release/<versión>`: no se revisó nada. */
  release: boolean;
  /** La base no estaba en el clon: se revisó sólo el último commit. */
  onlyTip: boolean;
  /** Los archivos que se revisaron. */
  files: string[];
  findings: ChangeFinding[];
};

export const CHANGELOG = "CHANGELOG.md";

/**
 * Los archivos que cambia `base..head`, revisados para la rama `branch`.
 *
 * Se compara contra el ancestro común y no contra la base: si la base avanzó
 * desde que salió la rama (con una versión nueva, por ejemplo), esos cambios no
 * son de la rama, y compararlos directo los mostraría como deshechos por ella.
 */
export function lintChanges(deps: ChangesDeps, spec: string, branch: string): ChangesResult {
  if (isReleaseBranch(branch)) return { release: true, onlyTip: false, files: [], findings: [] };

  const { git } = deps;
  const [base, head] = spec.includes("..") ? spec.split("..", 2) : [spec, undefined];
  const tip = head || "HEAD";
  const known = Boolean(base) && !/^0+$/.test(base ?? "") && git.commitOf(base ?? "") !== null;
  // Sin base (el primer push de una rama, un force-push) lo único que se sabe
  // nuevo es el último commit, como en `star lint commits`.
  const from = known && base ? (git.mergeBase(base, tip) ?? base) : git.commitOf(`${tip}^`);
  if (from === null) return { release: false, onlyTip: !known, files: [], findings: [] };

  const files = git.changedFiles(from, tip);
  const findings: ChangeFinding[] = [];
  for (const path of files) {
    const reason = checkFile(deps, path, from, tip);
    if (reason) findings.push({ path, reason });
  }
  return { release: false, onlyTip: !known, files, findings };
}

function checkFile(deps: ChangesDeps, path: string, from: string, to: string): string | null {
  if (deps.releaseOnly.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p))) {
    return "está en star.releaseOnly: se escribe al sacar una versión";
  }

  const manifest = deps.manifests.find((m) => m.label === path);
  if (manifest) {
    const before = readVersion(manifest, deps.git.fileAt(from, path));
    const after = readVersion(manifest, deps.git.fileAt(to, path));
    if (before && after && before !== after) return `cambia la versión de ${before} a ${after}`;
    return null;
  }

  if (path === CHANGELOG) {
    const before = deps.git.fileAt(from, path);
    // Un changelog nuevo no tiene historia que cuidar.
    if (before === null) return null;
    const after = deps.git.fileAt(to, path);
    if (after === null) return "borra el changelog, con las notas de lo publicado";
    if (publishedPart(before) !== publishedPart(after)) {
      return "cambia notas fuera de ## [Sin publicar]: lo publicado es historia";
    }
  }
  return null;
}

/**
 * Lo que dice un manifiesto sobre la versión, como texto comparable. Un
 * archivo que no está o no se puede leer no cuenta: que los manifiestos estén
 * bien lo revisa `star version`.
 */
function readVersion(manifest: Pick<Manifest, "read">, text: string | null): string | null {
  if (text === null) return null;
  let state: VersionState;
  try {
    state = manifest.read(text);
  } catch {
    return null;
  }
  return "version" in state ? state.version : `(la de ${state.linkedTo})`;
}

export function changesHelp(base: string): string {
  return `Sólo una rama release/<versión> (la que arma \`star release\`) cambia:

  - la versión de package.json, tauri.conf.json, Cargo.toml o Cargo.lock
  - los archivos de "star": { "releaseOnly": [...] } en package.json
  - lo publicado de CHANGELOG.md: todo lo que no es ## [Sin publicar]

Lo nuevo se anota en ## [Sin publicar]; star lo pasa a la versión al publicar.
Para deshacer el cambio en esta rama:

  git checkout origin/${base} -- <archivo>`;
}
