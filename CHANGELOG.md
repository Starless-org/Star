# Changelog

Los cambios que nota quien usa star en su app. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones
siguen [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

## [0.12.0] - 2026-12-11

> Apps nativas en Rust: target windows, star-client y llave del updater.

### Corregido

- `star-client`: el primer pedido https hacía panic porque `ureq` pedía rustls y el crate trae
  `native-tls`. Ahora usa SChannel de Windows, con una prueba contra la red real (`--ignored`).

### Agregado

- `star-client` (`crates/star-client`): el cliente en Rust, sin Tauri ni interfaz, de las
  apps nativas. Revisa `latest.json` en el canal estable o beta, baja el instalador y verifica su
  firma antes de escribirlo, lee el archivo de control firmado (versión mínima, componentes
  apagados a distancia, avisos) y arma el feedback y los crashes para el relay, sin nombre ni
  rutas de usuario. Lleva la versión de star.
- El target `windows` para apps nativas en Rust, sin Tauri: el workflow `windows-release.yml`
  (compila con el comando de la app, firma el instalador que le señales y sube a la release en
  borrador el instalador, su `.sig` y un `latest.json` con el formato de Tauri, que
  `star release check` revisa sin cambios) y `star windows sign`, `manifest` e `installer-name`.
- `star init updater --target windows`: la misma llave y los mismos secretos, con la pública en el
  archivo de `"star": { "windows": { "pubkey": … } }` en vez de `tauri.conf.json`.
- Guía de la web para una [app nativa en Rust](docs/site/app-nativa-en-rust.md).
- El relay acepta `component` en un reporte y lo etiqueta como `component:<id>`.

## [0.11.0] - 2026-12-11

> star ahora versiona apps de Rust sin Tauri

### Agregado

- star ve las apps de Rust sin Tauri: la versión de `[workspace.package]` (o la
  de `[package]`) en el `Cargo.toml` raíz, y en `Cargo.lock` la de cada crate
  que la hereda. `src-tauri` también puede usar `version.workspace = true`.
- Si tu app ya tenía un `Cargo.toml` en la raíz, ahora su versión tiene que
  coincidir con la de `package.json`.

### Corregido

- `star pr merge` y `star release` ya no fallan al ponerte al día cuando la rama
  local no tiene upstream: le ponen el de `origin`.

## [0.10.1] - 2026-12-03

> A mano, star ahora se usa con bun star

### Cambiado

- A mano, star se usa con `bun star <comando>` en la app que lo tiene
  instalado: la tarea `release` de `vite.config.ts` ya no hace falta y la
  puedes borrar. Los hooks, los scripts y la CI siguen llamando a la ruta.
- `star doctor` explica mejor por qué un script no debe llamar a `star` a
  secas ni con `bunx star`.

### Agregado

- star está en npm como `@starless/star`:
  `bun add -d -E @starless/star@<versión>`. Instalar desde GitHub sigue
  sirviendo.

## [0.10.0] - 2026-12-03

> star revisa que sólo una release cambie la versión

### Cambiado

- El paquete ahora se llama `@starless/star` (antes
  `@baironvillar/star`); el comando sigue siendo `star`. Al subir a esta
  versión, en la app:
  1. `bun remove @baironvillar/star` y
     `bun add -d github:Starless-org/Star#v<versión>`.
  2. Cambia `node_modules/@baironvillar/star/` por
     `node_modules/@starless/star/` en los scripts, las tareas de
     `vite.config.ts` y los workflows.
  3. `bun node_modules/@starless/star/src/cli.ts init hooks`, que
     reemplaza los hooks (pregunta antes), y sube el `@v` de los workflows.

### Agregado

- star tiene licencia MIT.
- `star lint changes <base>..<head> --branch <rama>`: una rama que no es
  `release/<versión>` no puede cambiar la versión de un manifiesto, los
  archivos de `"star": { "releaseOnly": [...] }` ni lo publicado de
  `CHANGELOG.md` (todo lo que no es `## [Sin publicar]`). Se compara contra el
  ancestro común con la base. El hook `pre-push` corre la misma regla contra
  `origin/<base>`, pero la que frena a todos es la CI, porque un hook sólo
  existe en los clones que corrieron `star init hooks`.

### Corregido

- `star init github` reconoce un workflow que revisa el título del PR llamando
  a star por su ruta (`…/cli.ts lint title`), y ya no escribe un segundo
  `pr-title.yml`.
- En un repo vacío cuyo título del PR ya lo revisa un workflow propio,
  `star init github` ya no falla al armar el commit inicial buscando el
  `pr-title.yml` que no escribió.
- `star init relay` dice qué agregar a `vite.config.ts` para que `vp test` y
  `vp check` no revisen los tests del relay, que importan `bun:test` y hacían
  fallar la puerta. Si ya copiaste el relay, las líneas están en la guía del
  relay de reportes.

## [0.9.0] - 2026-12-03

> La web de star se actualiza sola con cada versión

### Agregado

- `"star": { "changelogSummary": true }` hace que `star verify` y
  `star release` avisen cuando las notas de una versión no empiezan con su
  resumen: una línea `> …` de hasta 90 caracteres justo bajo el encabezado.
  Sólo avisan, y sin la clave nada cambia.
- Las guías de star viven en `docs/site/`, y la web las publica desde el tag de
  cada versión estable, junto con el alcance, las decisiones, el roadmap y este
  changelog.

## [0.9.0-beta.1] - 2026-12-03

> La web de star se actualiza sola con cada versión

### Agregado

- `"star": { "changelogSummary": true }` hace que `star verify` y
  `star release` avisen cuando las notas de una versión no empiezan con su
  resumen: una línea `> …` de hasta 90 caracteres justo bajo el encabezado.
  Sólo avisan, y sin la clave nada cambia.
- Las guías de star viven en `docs/site/`, y la web las publica desde el tag de
  cada versión estable, junto con el alcance, las decisiones, el roadmap y este
  changelog.

## [0.8.4] - 2026-12-03

### Corregido

- El repo de star ahora es `Starless-org/Star`. `star doctor` reconoce los
  workflows llamados con ese nombre (y todavía con el anterior) y lee desde ahí
  los inputs de cada versión. El README muestra la instalación y los `uses:`
  con el nombre nuevo; el paquete sigue siendo `@baironvillar/star`.

## [0.8.3] - 2026-11-30

### Corregido

- `star pr merge` y `star release finish` ya no toman como fallo un check
  cancelado cuando un run más nuevo del mismo check pasó. Si se edita el PR
  mientras corre la CI (el título o la descripción), la concurrencia del
  workflow cancela uno de los runs, y star decía «el CI falló» aunque todo
  estaba en verde. Ahora cuenta sólo el run más reciente de cada check, como
  lo muestra GitHub; si el más reciente es el cancelado, sigue fallando.
- `star lint title` acepta `--author <login>` y deja pasar el título largo de
  un PR de Dependabot. Dependabot arma el título con el nombre del grupo y no
  deja acortarlo, así que el de un grupo de varias dependencias pasaba de 72
  caracteres y el PR salía rojo en «Pull request title». El título no trae
  firma, así que se reconoce por el autor (`dependabot[bot]`) y sólo se afloja
  el largo: el tipo y el formato se revisan igual. Una persona con un título
  largo sigue fallando, y sin `--author` nada cambia. El workflow que escribe
  `star init github` ya pasa el autor; una app que ya lo tiene tiene que
  agregar `--author "$PR_AUTHOR"` y, en el `env`,
  `PR_AUTHOR: ${{ github.event.pull_request.user.login }}`.
- `star pr merge` mergea un PR de Dependabot con título largo, que antes
  rechazaba por el mismo largo. Toma el autor del PR de GitHub, así que no hay
  nada que pasarle; un PR de una persona con título largo se sigue rechazando.

## [0.8.2] - 2026-11-22

### Corregido

- `star lint commits` deja pasar el asunto largo de un commit de Dependabot.
  Dependabot arma el asunto con el nombre del grupo y no deja acortarlo, así
  que el de un grupo de varias dependencias pasaba de 72 caracteres y el PR
  salía rojo en «Commit messages». Se reconoce por su firma
  (`Signed-off-by: dependabot[bot]`) y sólo se afloja el largo: el tipo y el
  formato se revisan igual. Una persona con un asunto largo sigue fallando.

## [0.8.1] - 2026-11-22

### Corregido

- `star lint branch --into` acepta las ramas `dependabot/...` en un pull
  request hacia la base. Dependabot no deja cambiar el nombre de sus ramas, así
  que sus PR salían rojos en el chequeo de la rama. El hook `pre-push` no
  cambia: una rama empujada a mano con ese nombre se sigue frenando.

## [0.8.0] - 2026-11-14

### Corregido

- El commit de la versión que crea `star release` ahora termina con la línea
  `docs-skip: version bump only, the release notes live in CHANGELOG.md`. Las
  apps con `docs-check` exigen documentación cuando cambia `package.json`, o
  un `docs-skip` como última línea del mensaje; sin él, el CI del PR de la
  versión salía rojo y había que agregar a mano un commit vacío. El asunto
  sigue siendo sólo la versión, y ningún otro commit lleva la línea.

### Agregado

- `star doctor` revisa los inputs que la app le pasa a los workflows de star:
  si el `with:` de un job incluye un input que el workflow de esa versión
  (`…/web-release.yml@v0.7.0`) no define, es un error. GitHub no lo explica: la
  corrida muere con `startup_failure` y sin log. Compara contra el workflow de
  ese tag, leído con `gh`; sin `gh` no dice nada, y si no pudo leerlo, avisa.
- `"star": { "ignoreChecks": ["Vercel"] }`: nombres de checks que no cuentan al
  esperar el CI de un PR, en `star release` y en `star pr merge`. Sirve para
  servicios externos que no bloquean (el deploy de Vercel): antes un check
  rojo de ésos hacía abortar la release con "el CI del PR falló". Se compara
  el nombre completo, sin distinguir mayúsculas; si todo se ignora, el PR queda
  "sin checks".
- `star pr merge [número]`: espera el CI de un PR (el de la rama actual, si no
  dices cuál) y lo mergea a la base con squash, con el título y el número del
  PR como asunto (como lo deja GitHub) y la descripción como cuerpo. No pregunta: mergear a la base es automático. Rechaza
  antes de esperar un PR a `main`, el de una versión o un título fuera de la
  convención, y no mergea si el CI falla o hay conflictos.

- Con `autoMerge`, el PR de la versión se mergea solo a la base, pero antes de
  llevarla a `main` y empujar el tag star pregunta "¿Lanzar la x.y.z?". Con un
  no, queda en la base y se lanza después con `star release finish`.
- `"star": { "confirmRelease": false }` quita esa pregunta: con `autoMerge`, la
  versión sale 100% automática.
- Con `autoMerge`, la release se publica sola cuando el workflow termina de
  construirla y revisarla (en escritorio, después de `star release check`). Sin
  `autoMerge` sigue en borrador. `verify.yml` devuelve `publish`, y
  `web-release.yml` y `tauri-release.yml` lo reciben: pásalo como
  `publish: ${{ needs.verify.outputs.publish }}`.

## [0.7.0] - 2026-11-12

### Agregado

- `"star": { "autoMerge": true }` en el `package.json` de la app: `star release`
  abre el PR, espera a que el CI pase y termina la versión sola (squash con la
  versión como asunto, `main` y tag), sin tener que volver a correr
  `star release finish`. Si el CI falla no mergea nada. Con `autoMerge`,
  `star release finish` también espera un CI que todavía corre en vez de fallar.

### Cambiado

- `star init github` deja el repo en GitHub listo para el primer PR con un solo
  comando: en un repo vacío crea el commit inicial y las ramas `main` y base sin
  saltarse el hook, deja la base como rama por defecto, escribe el workflow que
  revisa el título y la plantilla de PR, y deja sólo squash, desde el título y
  la descripción del PR. En sme, el primer PR salió sin nada de eso y el botón
  de merge ofrecía "Merge pull request #1 from…".
- `star release finish` lleva cada versión estable a `main` con un merge commit
  que se llama como ella, antes de crear el tag. `main` ya no recibe pull
  requests, y `star lint branch --into main` los rechaza.
- `star doctor` revisa que exista `main`, que el repo sólo permita squash, que
  la base sea la rama por defecto y que haya plantilla de PR; todo lo que falte
  apunta a `star init github`.

### Seguridad

- Los hooks llaman a star por su ruta (`bun node_modules/@baironvillar/star/src/cli.ts`) y no con
  `bunx star`. Sin el paquete instalado, bunx bajaba de npm otro paquete que se
  llama `star` y lo ejecutaba en cada commit. Sin star, el hook ahora falla y
  pide `bun install`. Reinstala los hooks con `star init hooks`.
- `star doctor` avisa si un script o la tarea `release` llaman a `bunx star`,
  y propone la ruta.

## [0.6.0] - 2026-11-11

### Agregado

- `star init github`: ajusta el repo en GitHub para que el squash de un PR salga
  de su título y su descripción, tenga uno o varios commits. Con lo que GitHub
  trae por defecto, un PR con varios commits dejaba el mensaje por escribir a
  mano. Muestra el cambio y pregunta antes.
- `star lint title <título>`: revisa en la CI que el título del PR cumpla la
  convención, porque con esos ajustes es el asunto del commit que llega a la
  base.
- `star doctor` avisa si el repo no arma el squash desde el PR, o si la CI no
  revisa el título.

## [0.5.1] - 2026-11-11

### Corregido

- `tauri-release.yml` ya no falla antes de compilar cuando `build-env` se escribe
  con `|`: la línea vacía del final hacía salir con error el paso que copia las
  variables.
- `tauri-release.yml` le da al MSI de una beta una versión numérica
  (`0.7.0-beta.1` → `0.7.0.1`): WiX rechaza el sufijo y el empaquetado fallaba
  después de compilar. La versión de la app, del tag y de `latest.json` no
  cambia.
- El último job de `tauri-release.yml` ya ve la release en borrador: con
  `contents: read`, `star release check` decía "release not found".

## [0.5.0] - 2026-11-10

### Agregado

- `"star": { "lint": { "since": "<commit>", "skip": ["<commit>"] } }`: la
  historia que `star lint commits` no revisa, para una app que adopta la
  convención con commits viejos que no la cumplen. `since` saca ese commit y
  sus ancestros; `skip`, commits sueltos.
- `verify.yml` devuelve `commit`: el sha del commit etiquetado, para la app que
  lo compila adentro.

### Cambiado

- `star lint branch <rama> --into <base>` rechaza un pull request que no va a
  la base (ni de la base a `main`). Un PR encima de otro se mergea en la rama
  del otro y, si el de abajo ya entró, el cambio no llega nunca a la base.

## [0.4.0] - 2026-11-10

### Agregado

- `star init relay`: copia a `relay/` el relay de reportes, un Cloudflare
  Worker que convierte los reportes de crash y el feedback de la app en issues
  de GitHub. Guarda el token del lado del servidor, limita por dirección y
  agrupa los crashes repetidos. Llena el nombre de la app y el repo, y no pisa
  un `relay/` que ya existe. Los pasos para ponerlo en marcha están en el README
  que copia.

### Agregado

- `star init updater`: para una app de Tauri, genera la llave del updater (sin
  contraseña) con un respaldo en `~/.star/keys/<identifier>/`, la sube como
  secreto `TAURI_SIGNING_PRIVATE_KEY` y escribe la llave pública en
  `tauri.conf.json`. La llave no aparece nunca en pantalla ni en la línea de
  comandos. Si la app ya tiene llave, no genera otra: revisa que esté todo, sube
  el respaldo si falta el secreto, y con `--import <ruta>` trae una llave que ya
  existía.
- `star doctor` revisa el updater de una app de escritorio: la llave pública,
  el secreto (sólo su nombre), el respaldo y `createUpdaterArtifacts`.

### Agregado

- Workflow reutilizable `tauri-release.yml` para apps de escritorio con
  Tauri 2: crea la release en borrador con las notas del CHANGELOG, compila y
  firma con `tauri-action` v1 en Windows y Linux, y revisa `latest.json`. macOS
  todavía no.
- `star release check <tag> [--platforms windows,linux]`: revisa que
  `latest.json` tenga cada plataforma, que apunte a archivos de la release, que
  cada firma sea la de su `.sig` y que las notas sean las del CHANGELOG.
- `verify.yml` acepta `runs-on` y `rust`, para la puerta de una app de
  escritorio que corre `cargo test`, y devuelve `prerelease`.
- Betas: `star release minor --beta` saca la `0.7.0-beta.1`, `star release
  beta` la siguiente, y `star release minor` la versión final. Una beta copia
  las notas de `## [Sin publicar]` sin sacarlas de ahí, para que la versión
  final salga con todas. `web-release.yml` y `tauri-release.yml` publican una
  versión con sufijo como prerelease, que la app instalada no ve.

## [0.3.0] - 2026-11-09

### Agregado

- `star verify <tag>`: todo lo que se revisa antes de construir un tag. El
  commit se llama como la versión, el tag coincide con los manifiestos, hay
  notas y pasa la puerta. Con `--notes-file` escribe las notas, y en GitHub
  Actions deja `version` como output.
- Workflow reutilizable `verify.yml`: corre `star verify` en el tag y sube las
  notas como artefacto.
- Workflow reutilizable `web-release.yml`: crea la release en borrador con las
  notas y los artefactos que la app construyó, y revisa que haya quedado en
  borrador, en el tag correcto y con todos los archivos.
- `star doctor` avisa si los workflows de star que usa la app son de otra
  versión que la instalada.

### Agregado

- `star doctor`: revisa la app y dice qué falta o está mal, y cómo arreglarlo.
  Mira que los manifiestos coincidan, las notas de la versión publicada y la
  sección `## [Sin publicar]`, la puerta, los hooks (instalados, con
  `core.hooksPath` y ejecutables en git), que la tarea `release` de
  `vite.config.ts` no tenga caché, los scripts que llaman a `star` sin `bunx`,
  que la CI corra `star lint`, el remoto, la sesión de `gh` y llaves privadas
  commiteadas. Sale con error si hay algo que haría fallar una release o que
  filtra un secreto; los avisos no frenan.
- `star init changelog`: crea un `CHANGELOG.md` con la sección
  `## [Sin publicar]`, para una app que recién empieza. Si ya hay uno, no lo
  toca.

## [0.2.0] - 2026-11-09

### Agregado

- `star init hooks`: instala los hooks `commit-msg` y `pre-push` en
  `.githooks`, como una línea que llama a star, y apunta git ahí
  (`core.hooksPath`). Si ya había hooks con otro contenido, pregunta antes de
  reemplazarlos, y no toca los demás hooks de la app (como un `pre-commit`).
  Los deja en el stage como ejecutables, también desde Windows, donde además
  apaga `core.filemode` si está prendido (si no, el siguiente `git add -A`
  los devuelve a 644).
- Los hooks revisan la convención: el asunto de un commit es
  `tipo(scope): asunto` (en minúscula, sin punto, hasta 72 caracteres) o la
  versión sola; una rama es `tipo/descripcion-corta` o `release/<versión>`, y
  no se empuja directo a `main` ni a la base.
- `star lint commits [base..head]` y `star lint branch <rama> [--into <base>]`:
  la misma regla para la CI, que no depende de que alguien haya instalado los
  hooks.

## [0.1.0] - 2026-11-08

### Agregado

- `star version`: muestra la versión de cada manifiesto y falla si alguno
  discrepa. Detecta solo el `package.json` raíz, los workspaces, y en una app de
  escritorio `tauri.conf.json`, `Cargo.toml` y `Cargo.lock`.
- `star version bump [patch|minor|major]`: sube la versión en todos los
  manifiestos, cambiando sólo el número. Antes revisa que coincidan, que la rama
  sea `release/<versión>`, que el tag esté libre (también en `origin`) y que
  `CHANGELOG.md` tenga las notas, y pregunta.
- `star version set <x.y.z>`: fija una versión, para reparar manifiestos que
  se desincronizaron.
- `star version tag <tag>`: falla si el tag no coincide con la versión. Es para
  la CI.
- `star notes [versión]`: imprime las notas de una versión desde
  `CHANGELOG.md`.
- `star release [patch|minor|major]`: prepara una versión desde `develop`.
  Revisa que todo esté en orden, corre la puerta (`vp check` y `vp test` por
  defecto, o lo que diga `"star": { "gate" }`), crea `release/<versión>`, sube
  la versión, commitea, empuja y abre el PR. Si las notas están en
  `## [Sin publicar]`, propone convertirlas en la sección de la versión.
- `star release finish`: cuando el CI del PR pasa, lo mergea con squash con la
  versión como asunto, actualiza `develop`, verifica lo que llegó y empuja el
  tag.
