import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { describe, expect, it } from "vite-plus/test";

/**
 * Las páginas de `docs/site/` las publica la web desde el tag de cada release
 * (decisión 28). Un error acá recién se vería en el build de la web, con la
 * versión ya publicada: por eso se revisa antes.
 */
const ROOT = join(import.meta.dirname, "..");
const SITE = "docs/site";
const SECTIONS = ["empezar", "guias", "referencia", "proyecto"];

const read = (path: string) => readFileSync(join(ROOT, path), "utf8").replace(/\r\n/g, "\n");

const pages = readdirSync(join(ROOT, SITE), { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md"))
  .map((file) => `${SITE}/${file.replace(/\\/g, "/")}`);

function parse(path: string): { data: Map<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(read(path));
  if (!match) throw new Error(`${path} no tiene frontmatter`);
  const data = new Map<string, string>();
  for (const line of (match[1] ?? "").split("\n")) {
    const field = /^([a-z]+): (.+)$/.exec(line);
    if (!field) throw new Error(`${path}: línea de frontmatter que no se entiende: ${line}`);
    data.set(field[1] ?? "", field[2] ?? "");
  }
  return { data, body: (match[2] ?? "").trim() };
}

/** Los destinos relativos de un Markdown, sin el ancla. */
function relativeLinks(markdown: string): string[] {
  return [...markdown.matchAll(/\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)\s]*)?\)/g)].map(
    (m) => m[1] ?? "",
  );
}

describe("docs/site", () => {
  it("tiene la portada de la documentación", () => {
    expect(pages).toContain(`${SITE}/index.md`);
  });

  it.each(pages)("%s tiene el frontmatter que la web exige", (path) => {
    const { data, body } = parse(path);
    expect([...data.keys()].filter((k) => k !== "source").sort()).toEqual([
      "lead",
      "order",
      "section",
      "title",
    ]);
    expect(SECTIONS).toContain(data.get("section"));
    expect(data.get("order")).toMatch(/^\d+$/);
    // Un valor sin comillas con ": " o " #" rompe el YAML de la web.
    const broken = [...data.values()].filter(
      (v) => !v.startsWith('"') && /: | #|^[`'[{&*!|>%@]/.test(v),
    );
    expect(broken).toEqual([]);
    // Una ficha publica el documento original; una guía trae su propio texto.
    const source = data.get("source");
    expect(body === "").toBe(source !== undefined);
    expect(source === undefined || existsSync(join(ROOT, source))).toBe(true);
  });

  const published = pages.map((path) => parse(path).data.get("source") ?? path);

  it.each(published)("%s no tiene enlaces rotos", (path) => {
    // Los absolutos no resuelven dentro del repo: salen acá igual que los rotos.
    const broken = relativeLinks(read(path)).filter(
      (target) =>
        target.startsWith("/") ||
        !existsSync(join(ROOT, posix.normalize(posix.join(posix.dirname(path), target)))),
    );
    expect(broken).toEqual([]);
  });

  it.each(pages)("%s no escribe a mano la versión vigente", (path) => {
    expect(read(path)).not.toMatch(/(#|@)v\d+\.\d+\.\d+/);
  });
});
