# star

> **Estado: en desarrollo.** Ya funciona el núcleo de versiones (`star version`
> y `star notes`, paso 1 del [roadmap](ROADMAP.md)). El resto sigue en diseño.

star es la librería: el CLI, los workflows reutilizables, los hooks y las
plantillas. liftoff va a ser una
extensión con interfaz gráfica construida encima de star, y se desarrolla
aparte.

Un kit de releases para mis apps hechas con Vite: clientes de escritorio con
Tauri 2 y SaaS web. La idea es que en cualquiera de ellas publicar una versión
sea un solo comando:

```bash
vp run release minor
```

y que ese comando no deje salir nada que no esté en orden: la versión igual en
todos los manifiestos, las notas escritas en el changelog, el lint, los tipos y
los tests en verde, la rama correcta, el tag libre. Después del push del tag, la
CI hace el resto con un workflow reutilizable que cada app llama en unas diez
líneas, en vez de copiar cientos de líneas de YAML.

Está en npm como `@starless/star`, con licencia MIT, y cualquiera lo puede
instalar. Pero está hecho para mis apps y mi forma de trabajar: las
convenciones no son genéricas.

## Por qué existe

[Star Music](https://github.com/Starless-org/StarMusic) ya resolvió el flujo de
releases, pero pegado a esa app: unas 3.000 líneas de scripts y workflows con
el nombre de la app escrito adentro, sólo para Windows y en PowerShell. Cada app
nueva tendría que copiarlas y adaptarlas, y cada arreglo habría que hacerlo en
todas. El kit saca de ahí lo que vale la pena (los chequeos y los porqués), lo
generaliza y lo integra con [Vite+](https://viteplus.dev).

El diagnóstico completo de qué se lleva y qué se deja está en
[`docs/diagnostico-starless.md`](docs/diagnostico-starless.md).

## Qué hace (y qué no)

El kit no compila ni reemplaza a las herramientas oficiales. Su valor está en lo
que pasa **antes** y **después** del build:

| Antes del build                             | El build (no es del kit)                | Después del build                                    |
| ------------------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Versión única y validada en los manifiestos | `tauri-action` en una app de escritorio | Verificar la release en borrador antes de publicarla |
| Notas obligatorias desde `CHANGELOG.md`     | Docker, `vp build`, etc. en una app web | `latest.json` completo y firmado (escritorio)        |
| `vp check` y `vp test` como puerta          |                                         | Relay de crashes y feedback (escritorio)             |
| Rama, tag y mensaje del commit en regla     |                                         |                                                      |

Se divide en dos capas:

- **Núcleo, para cualquier app con Vite:** versión, changelog, el comando
  `release`, hooks de git, `doctor` y el workflow reutilizable de verificación.
- **Targets, lo que se publica:**
  - `web`: release con las notas y los assets que la app adjunte, en borrador
    o publicada sola si la app usa `autoMerge`.
    La imagen Docker y el despliegue quedan en el workflow de cada app.
  - `tauri`: build con `tauri-action` en Windows y Linux, updater (llaves y
    secretos), verificación de `latest.json` y la plantilla del relay.

Detalle en [`docs/arquitectura.md`](docs/arquitectura.md).

El commit de versión que crea `star release` se llama como la versión y su
cuerpo termina con `docs-skip: version bump only, the release notes live in
CHANGELOG.md`, para que el `docs-check` de la app no lo rechace (decisión 25
de [`docs/decisiones.md`](docs/decisiones.md)).

## Lo que sólo cambia una release

`star lint commits`, `star lint branch` y `star lint title` revisan nombres y
mensajes. `star lint changes` revisa los archivos: una rama que no es
`release/<versión>` no puede

- cambiar la versión de un manifiesto (`package.json`, `tauri.conf.json`,
  `Cargo.toml`, `Cargo.lock`: los mismos que lee `star version`). El resto del
  archivo sí;
- tocar los archivos de `"star": { "releaseOnly": [...] }` en el
  `package.json` de la app, como un changelog dentro de la app que se escribe
  al publicar. Rutas desde la raíz, o carpetas con `/` al final; vacía por
  defecto;
- cambiar lo publicado de `CHANGELOG.md`: todo lo que no es `## [Sin publicar]`.

Se compara contra el ancestro común con la base, así que lo que avanzó la base
no cuenta. El hook `pre-push` corre la misma regla contra `origin/<base>`, pero
un hook sólo existe en los clones que corrieron `star init hooks`: la que frena
a todos es la CI.

```yaml
# en el job de un pull request
- name: Only a release branch changes the version and published notes
  if: github.event_name == 'pull_request'
  run: bunx star lint changes "$BASE_SHA..$HEAD_SHA" --branch "$HEAD_REF"
  env:
    BASE_SHA: ${{ github.event.pull_request.base.sha }}
    HEAD_SHA: ${{ github.event.pull_request.head.sha }}
    HEAD_REF: ${{ github.head_ref }}
```

El checkout necesita la historia de los dos commits (`fetch-depth: 0`). Si la
base no está en el clon, se revisa sólo el último commit, con un aviso.

## Plataformas

- **Windows y Linux:** el objetivo de la primera versión.
- **macOS: todavía no.** Firmar y notarizar exige una cuenta de Apple Developer
  y un flujo propio. Queda fuera hasta que Windows y Linux estén bien hechos. Una
  app que necesite macOS hoy no tiene soporte en el kit.

## Consumidores

Cada pieza del kit tiene que servirle a una app real. Si no le sirve a ninguna,
no se construye.

| App                                                     | Tipo                 | Qué usa                 | Cuándo  |
| ------------------------------------------------------- | -------------------- | ----------------------- | ------- |
| [flotas](https://github.com/baironvillar/flotas)        | SaaS web (Vite+)     | núcleo + target `web`   | primero |
| [Star Music](https://github.com/Starless-org/StarMusic) | Escritorio (Tauri 2) | núcleo + target `tauri` | después |

## Cómo se usaría (previsto, no implementado)

```bash
bun add -d -E @starless/star@0.10.0
bun node_modules/@starless/star/src/cli.ts init hooks    # commit-msg y pre-push
bun node_modules/@starless/star/src/cli.ts doctor         # qué falta o está mal
bun node_modules/@starless/star/src/cli.ts init github    # el repo en GitHub, listo para el primer PR
```

```ts
// vite.config.ts de la app
export default defineConfig({
  run: {
    tasks: {
      verify: ["vp check", "vp test run"],
      release: { command: "bun node_modules/@starless/star/src/cli.ts release", cache: false },
    },
  },
});
```

```yaml
# .github/workflows/release.yml de la app
on:
  push:
    tags: ["v*"]
jobs:
  verify:
    uses: Starless-org/Star/.github/workflows/verify.yml@v0.10.0
  build:
    needs: verify
    # lo propio de la app: build, imagen Docker; sube sus archivos con
    # actions/upload-artifact
  release:
    needs: [verify, build]
    permissions:
      contents: write
    uses: Starless-org/Star/.github/workflows/web-release.yml@v0.10.0
    with:
      version: ${{ needs.verify.outputs.version }}
      assets: web-bundle
    # una app de escritorio usará tauri-release.yml (fase 2)
```

## Licencia

[MIT](LICENSE).

## Documentos

- [`docs/alcance.md`](docs/alcance.md): qué entra, qué no, y las preguntas
  abiertas. **Es el documento para discutir y ajustar.**
- [`docs/arquitectura.md`](docs/arquitectura.md): estructura del repo, piezas y
  cómo las instala una app.
- [`docs/decisiones.md`](docs/decisiones.md): las decisiones tomadas y por qué.
- [`docs/site/`](docs/site/): las guías que publica
  [la web de star](https://starless-org.pages.dev/star).
- [`docs/diagnostico-starless.md`](docs/diagnostico-starless.md): qué se lleva
  de Star Music y qué se mejora.
- [`ROADMAP.md`](ROADMAP.md): el plan por pasos.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): ramas, commits y cómo proponer cambios.

## Stack

- [Bun](https://bun.sh) como gestor de paquetes y runtime.
- [Vite+](https://viteplus.dev) (`vp`) como toolchain: `vp check` (Oxfmt,
  Oxlint y tsgolint), `vp test` y tareas con caché.
- [`tauri-apps/tauri-action`](https://github.com/tauri-apps/tauri-action) v1 y
  el [updater oficial](https://v2.tauri.app/plugin/updater/) de Tauri para el
  target de escritorio.
