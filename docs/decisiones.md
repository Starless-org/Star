# Decisiones

Cada decisión con su porqué. Si una cambia, no se borra: se marca como
reemplazada y se agrega la nueva abajo.

## 1. Oxc (`vp check`) y no Biome

Vite+ hace formato, lint y tipos en una pasada con Oxfmt, Oxlint y tsgolint, y
flotas ya lo usa así. Mezclar Biome en el mismo repo deja `vp check` casi vacío
y dos configuraciones que discuten. En las apps, la puerta del kit es
configurable: Starless, que usa Biome, la apunta a `biome check` + `bun test`.

## 2. Repo propio, no un paquete dentro de flotas

El kit es para varias apps, y su versión y su historia no tienen que ver con
las de flotas. flotas lo consume por pull request, como cualquier otra app.

## 3. Bun y TypeScript sin build mientras sea privado

Bun ejecuta TypeScript directo, así que instalar desde git funciona sin
compilar. `vp pack` agrega un paso que hoy no resuelve nada; entra cuando se
publique en npm.

## 4. El CLI en la raíz del repo

Bun no instala un subdirectorio de un repo git. Si el CLI viviera en
`packages/cli`, no se podría instalar con `github:Starless-org/Star`.

## 5. No se reinventa `tauri-action` ni el updater

`tauri-action` v1 ya compila, firma, crea la release, sube instaladores y firmas,
renombra los assets (`releaseAssetNamePattern`) y genera `latest.json`. El kit
valida antes y verifica después.

## 6. La lógica en el CLI, no en el YAML

Starless tiene la lógica en PowerShell dentro del workflow, y varias fallas
vinieron de ahí (un `exit` con el código de git, CRLF en las notas). En
TypeScript se prueba con tests, corre igual en local y en la CI, y en Windows y
Linux.

## 7. Windows y Linux primero; macOS después

Firmar y notarizar en macOS exige una cuenta de Apple Developer y un flujo
propio. Se hace cuando Windows y Linux estén bien hechos.

## 8. Primeros consumidores: flotas (web) y Starless (escritorio)

flotas no va a tener cliente de escritorio. Usa el núcleo y el target `web`. El
target `tauri` lo estrena Starless cuando migre.

## 9. El nombre es star

Hay que escribirlo en cada comando (`star release minor`, `star doctor`), así
que tiene que ser corto. Además calza con Starless y starscreen. En npm `star`
está tomado por un paquete abandonado, así que al publicar va con scope
(`@baironvillar/star`) y el comando sigue siendo `star`. En algunas
distribuciones de Linux existe un archivador de cintas con el mismo nombre; como
el kit se instala como dependencia de desarrollo, dentro de `vp run` y `bunx`
gana el binario local.

El nombre del paquete cambió: ver la decisión 30.

## 10. Repo público

Un workflow reutilizable en un repo público se llama desde cualquier repo sin
configurar nada, y quien quiera ayudar puede leerlo sin que lo agreguen como
colaborador. Que el repo sea público no lo convierte en un producto: sigue
hecho para mis apps.

## 11. star es la librería; liftoff es la interfaz gráfica

La librería (CLI, workflows, hooks, plantillas) se desarrolla acá.
liftoff va a ser una extensión con
interfaz gráfica construida encima de star, en su propio repo. Separarlas obliga
a que todo lo que haga la interfaz se pueda hacer desde la terminal.

## 12. `release` en dos fases

El bump vuelve a `develop` por un pull request y se mergea con squash, así que
el commit que llega no es el de la rama. El tag no se puede crear hasta después
del merge: `star release <nivel>` deja la versión en un PR y
`star release finish` la mergea y crea el tag.

`finish` mergea él mismo para que el asunto sea la versión sola. Mergeado a
mano, GitHub le agrega el número del PR, y el workflow de release rechaza ese
commit. Antes había que acordarse de borrarlo en cada release.

## 13. Los hooks llaman a star; la regla está en TypeScript

La propuesta original era llevar los `commit-msg` y `pre-push` de flotas, en
`sh`, como archivos del kit. Se escribieron en TypeScript (`conventions.ts`) y
la app guarda un hook corto que llama a star por su ruta (decisión 21).

- Se prueban con Vitest como el resto, sin depender de `grep` ni de la
  collation del sistema.
- Bun ya es requisito de cualquier app que use star, así que el hook no suma
  dependencias.
- El hook local y la CI (`star lint`) corren el mismo código.

El costo es que cada commit arranca Bun, unos 100 ms.

## 14. Se adopta en una app hecha o desde cero

star tiene que entrar igual en una app que ya existe (con historial, tags,
hooks y CI propios) que en una que recién empieza. Cada pieza se piensa con los
dos casos:

- **No exige el pasado.** `star lint commits` revisa sólo los commits nuevos;
  `doctor` pide notas sólo a la versión que ya tiene tag. Adoptar star no
  convierte en error lo que ya estaba mergeado.
- **No pisa lo que hay.** `init` pregunta antes de reemplazar un archivo con
  otro contenido y no toca lo que es de la app (un `pre-commit` propio).
- **Crea lo que falta.** En una app nueva, `init` escribe lo mínimo
  (`CHANGELOG.md`, hooks) y `doctor` dice qué comando lo crea.
- **Se salta lo que no aplica.** Sin `vite.config.ts` no hay tarea `release`
  que revisar; sin `src-tauri/` no hay updater.

## 15. Los workflows usan el star instalado en la app

La propuesta era que `verify.yml` descargara star en la misma versión que el
workflow (`job_workflow_sha`). Usa el que la app tiene instalado (`bunx star`, después de `bun install`):

- La regla que pasó en local (`star release`, los hooks) es la misma que corre
  en la CI. Con dos copias, una app podía pasar en local y fallar en el tag.
- No hay un segundo checkout ni un segundo `bun install`.

El costo es que el workflow y el paquete pueden quedar en versiones distintas.
`doctor` lo avisa, y la regla es subir los dos juntos.

## 16. El canal de prueba es un sufijo en la versión

Starless marcaba prerelease todo tag que no había llegado a `main`. star
etiqueta en `develop` y `develop` llega a `main` después, así que con esa
regla toda versión habría salido como prerelease.

El canal lo dice la versión: `0.7.0-beta.1` es una prerelease y `0.7.0` es
pública. GitHub no devuelve una prerelease en `releases/latest`, que es lo que
lee el updater, así que la app instalada no ve las betas. No depende de en qué
rama quedó el tag, y se lee en el número.

- `star release minor --beta` empieza una beta, `star release beta` saca la
  siguiente y `star release minor` saca la versión final.
- **Una beta copia `## [Sin publicar]`, no lo mueve.** Lo que trae sigue sin
  publicar hasta la versión final, que sale con todas sus notas.
- `verify.yml` devuelve `prerelease` para lo que la app decida por su cuenta
  (Starless: el ícono de desarrollo y el canal que muestra en Ajustes).

## 17. La llave del updater: respaldo fuera del repo y sin contraseña

GitHub no deja leer un secreto después de guardarlo. Si la llave del updater
sólo viviera ahí y se perdiera, ninguna app instalada se podría volver a
actualizar. `star init updater` deja un respaldo en
`~/.star/keys/<identifier>/`, fuera del repo, para que no haya forma de
commitearlo por error, y dice que se pase a un gestor de contraseñas.

La llave se genera **sin contraseña**. `tauri signer generate` sólo la acepta
por `-p`, y en argv la vería cualquier proceso del usuario. Una contraseña
también habría que respaldarla, y guardarla al lado de la llave no protege
nada. La llave se protege por dónde vive: los secretos de GitHub y el
respaldo.

## 18. El squash sale del título y la descripción del PR

GitHub arma el mensaje de un _squash and merge_ según cuántos commits tiene el
PR. Con lo que trae por defecto, un PR con un commit usa el asunto y el cuerpo
de ese commit; uno con varios usa el título del PR como asunto y una lista de
los commits como cuerpo, y la descripción del PR no aparece. En star y
Starless "funcionaba solo" porque cada PR tenía un commit; el primer PR de
albion-calculator, con dos, dejó el mensaje por escribir a mano.

star le pide al repo que el squash salga **siempre** del título y la
descripción del PR (`PR_TITLE` y `PR_BODY`), tenga los commits que tenga:

- `star init github` cambia esos ajustes del repo. Es un cambio fuera de la
  app, en un repo que puede ser de más gente, así que muestra qué cambia y
  pregunta. Después los vuelve a leer: un cambio que GitHub acepta pero no
  guarda no se da por hecho.
- Con eso, el título del PR es el asunto del commit que llega a la base, y
  ningún hook lo puede revisar porque se escribe en GitHub. `star lint title`
  lo revisa en la CI, con la misma regla que un commit, en un workflow que
  corre también cuando se edita el título.
- `doctor` avisa si el repo no tiene esos ajustes, o si la CI no revisa el
  título.
- `star release finish` no depende de esto: le pasa a GitHub el asunto exacto
  (la versión) y un cuerpo vacío.

## 19. `main` la actualiza star, y el repo sólo permite squash

La decisión 18 dejó bien el squash, pero el merge commit seguía habilitado
porque `develop` llegaba a `main` por un PR mergeado con merge commit. GitHub
pone ese método primero en el botón, con su mensaje de siempre
("Merge pull request #N from…"), y en el primer PR de sme fue el que se ofreció.
Limitar los métodos por rama exige rulesets, que en un repo privado piden
GitHub Pro. El detalle está en
[`diagnostico-arranque-sme.md`](diagnostico-arranque-sme.md).

- **`star release finish` actualiza `main`.** Después de mergear la versión a
  `develop` y antes del tag, crea el merge commit de `develop` a `main` con la
  versión como asunto y lo empuja. Las betas no llegan a `main`. Si `main` ya
  contiene lo de `develop` (un `finish` que se cortó a la mitad), no hace nada.
- **El repo sólo permite squash.** `star init github` deshabilita el merge
  commit y el rebase. En un PR, el único botón posible es el correcto.
- **`main` no recibe pull requests.** `star lint branch --into main` lo rechaza.
- **El push a `main` lo hace star con `--no-verify`.** El hook `pre-push`
  existe para que una persona no empuje a `main`; star es el único camino
  previsto, y el merge commit lo arma él con el asunto exacto. Si el repo tiene
  protección de rama sobre `main`, el push falla y star lo dice.
- **El tag sigue sobre el commit de `develop`**, que queda como primer padre
  del merge en `main`. El canal sale del sufijo de la versión (decisión 16), no
  de dónde está el commit, así que los workflows no cambian.

## 20. `star init github` arranca el repo completo

Lo de GitHub estaba repartido en piezas que había que conocer: `init hooks`,
`init github`, el workflow del título y una plantilla de PR que star no
tenía. `doctor` las detectaba, pero en sme el primer PR salió sin ellas.
`star init github` hace ahora todo lo que el repo en GitHub necesita, en orden,
mostrando el plan y preguntando una vez:

1. **Repo vacío:** crea un commit inicial con los archivos del punto 3, crea
   `main` y la base desde él y los empuja (es el otro push a esas ramas que
   hace star). Si la rama actual todavía no tiene commits, la apunta al mismo
   commit, para que el primer PR comparta historia con la base. Si falta sólo
   una de las dos ramas, la crea desde la otra.
2. **Rama por defecto: la base.** Es el destino de todo PR, y GitHub lee de
   ahí la plantilla de PR.
3. **Archivos:** `.github/workflows/pr-title.yml` (`star lint title`) y
   `.github/PULL_REQUEST_TEMPLATE.md`. Sólo escribe los que faltan: una
   plantilla o un workflow que ya existe es de la app (decisión 14). En un repo
   que ya tenía historia quedan en el árbol, para commitearlos en un PR.
4. **Ajustes de merge** de la decisión 19, y los vuelve a leer después.

## 21. La app llama a star por su ruta, no con `bunx star`

Al probar `bunx star doctor` dentro del repo de star, bunx no encontró star en
`node_modules/.bin` (ahí no es dependencia), bajó de npm el paquete que se llama
`star`, una herramienta de acciones de otra persona, y lo ejecutó. En una app
pasa lo mismo en un clon sin `bun install`: el hook `commit-msg`, que llamaba a
`bunx star hook`, correría código ajeno en cada commit. `bunx --no-install` no
protege: una vez bajado, el paquete queda en la caché global de bunx.

- **Hooks, scripts y la tarea `release`** llaman a
  `bun node_modules/@baironvillar/star/src/cli.ts`. Si star no está instalado,
  fallan con un mensaje en vez de correr otra cosa. El hook lo dice: "corre bun
  install".
- **`star` a secas sigue sin servir** en Windows (el shim de Bun busca
  `bun.exe`; ver la arquitectura). `bun <ruta>` funciona en los dos casos,
  porque `bun` ya está en el PATH de quien usa star.
- **Los workflows siguen con `bunx star`.** Corren después de
  `bun install --frozen-lockfile` en un runner limpio: star siempre está en
  `node_modules`, y si la instalación falla el job se corta antes.
- **`doctor` avisa** si un script o la tarea `release` llama a `bunx star`, y
  `star init hooks` reescribe los hooks viejos, que ya no son los de star.
- La ruta sale del `name` del `package.json` de star (`src/command.ts`): si se
  publica con otro nombre, cambia en un solo lugar.

Sobre `star` a secas y la forma de llamarlo a mano, ver la decisión 31.

## 22. `autoMerge`: la release se termina sola, en la terminal

Con `"star": { "autoMerge": true }`, `star release` no se detiene en el PR:
espera el CI y hace el `finish`. Sin la clave, nada cambia.

- **En la terminal, no en GitHub Actions.** Un tag empujado desde un workflow
  con el `GITHUB_TOKEN` no dispara otros workflows, así que el de release no
  correría. Hacerlo en Actions pediría un token personal guardado como secreto,
  y el kit evita sumar secretos (regla 1). En la terminal el tag lo empuja la
  persona, como siempre.
- **Se pregunta una vez.** La pregunta de preparar dice que la versión se
  termina sola cuando el CI pase; volver a preguntar después de esperar el CI
  le pediría a alguien que se quede mirando.
- **Espera con límite.** Cada 15 segundos, hasta 30 minutos. Un PR recién
  abierto no tiene checks por unos segundos: "sin checks" cuenta como "todavía
  no" durante el primer minuto. Al rendirse no toca nada, y
  `star release finish` retoma; con `autoMerge` también espera.
- **Un CI que falla no se mergea**, igual que en `finish`.
- **No es el auto-merge de GitHub.** Ése mergea con el squash del repo, pero
  no actualiza `main` ni crea el tag, y exige protección de rama con checks
  requeridos. Para los PR de features sigue pendiente.

## 23. Lanzar se pregunta; publicar va con `autoMerge`

Lo automático llega hasta la base. Lanzar una versión (llevarla a `main`,
empujar el tag y publicar la release) es lo que la hace llegar a la gente, y
eso se pregunta, salvo que la app pida lo contrario.

- **Con `autoMerge`, la pregunta va después del squash**: "¿Lanzar la x.y.z?".
  Con un no, la versión queda en la base sin `main` ni tag, y
  `star release finish x.y.z` la lanza cuando se quiera. Si no hay nadie para
  contestar, se para igual y dice cómo seguir.
- **`"confirmRelease": false` la quita**, y con `autoMerge` todo es
  automático. Por defecto es `true`: lo que no se configura pregunta.
- **Sin `autoMerge` no cambia nada.** `star release finish` ya preguntaba antes
  de mergear, y esa pregunta cubre el lanzamiento.
- **Con `autoMerge`, la release se publica sola.** El tag existe porque alguien
  dijo que sí, o porque la app pidió que fuera 100% automático, así que el
  borrador ya no protege nada. Igual nace en borrador y se publica al final,
  después de revisarla: en escritorio, sólo si `star release check` pasa,
  porque publicarla es cuando las apps instaladas se actualizan. Sin
  `autoMerge` sigue en borrador y se publica a mano.
- **La decide el CLI, no el YAML.** `star verify` escribe `publish` según la
  configuración de la app, y los workflows sólo lo usan. Cierra la pregunta
  abierta 2 de [`alcance.md`](alcance.md) sin un `star publish` aparte.

## 24. `star pr merge`: los PR del día los mergea star

Mergear a la base es automático (decisión 23), pero sólo el PR de una versión
lo mergeaba star; los demás se mergeaban a mano o con `gh`, y cada uno armaba
el asunto a su manera.

- **Un comando, no el auto-merge de GitHub.** Ése exige una regla con checks
  requeridos en la base, y si lo activa un workflow, el merge lo hace el
  `GITHUB_TOKEN` y no dispara los workflows del push a la base. `star pr merge`
  corre en la terminal de quien lo llama (o del agente que abrió el PR), con su
  sesión de `gh`.
- **Espera el CI con lo mismo que `release`** (`src/ci-wait.ts`): cada 15
  segundos, hasta 30 minutos, y "sin checks" cuenta como "todavía no" durante
  el primer minuto.
- **No pregunta.** Llamarlo es pedirlo, y mergear a la base no lanza nada.
- **Revisa antes de esperar** lo que el CI no va a cambiar: que vaya a la base
  y no a `main`, que no sea el PR de una versión (ése lo termina
  `star release finish`, que además etiqueta) y que el título cumpla la
  convención, porque es el asunto del commit.
- **Squash con el título, el número del PR y la descripción** (decisión 18),
  como lo deja GitHub al mergear desde la web, aunque el repo no esté
  configurado así: star le pasa el asunto y el cuerpo.
- Si estabas en la rama del PR, quedas en la base al día.

## 25. El commit de la versión lleva un `docs-skip`

Las apps con `docs-check` y un doc-map exigen documentación cuando cambia
`package.json`, o un `docs-skip: <motivo de al menos 20 caracteres>` como
última línea del mensaje del commit. El commit de versión sólo cambia números
y mueve el CHANGELOG, y el CI del PR salía rojo.

- **El cuerpo del commit de la versión termina con** `docs-skip: version bump
  only, the release notes live in CHANGELOG.md`, sin nada después. El asunto
  sigue siendo la versión sola; el cuerpo es libre en la convención.
- **Sólo ese commit.** Un `docs-skip` en otro commit saltaría el gate de docs
  de un cambio que sí debe documentarse.
- La constante está en `src/release.ts` (`DOCS_SKIP`) y un test la fija.

## 26. `ignoreChecks`: servicios externos que no bloquean

`star release` y `star pr merge` esperan los checks del PR y se paran si uno
falla. Un servicio externo como el deploy de Vercel aparece en esos checks, y
si falla (o tarda) frena una versión que el CI propio ya aprobó.

- **Una lista de nombres en la config**, `"star": { "ignoreChecks": [...] }`,
  vacía por defecto: nada se ignora sin decirlo.
- **Se descartan antes de resumir los checks** (`summarizeChecks`), así el
  ignorado no cuenta ni como fallo ni como pendiente. Se compara el nombre del
  check run (`name`) o del commit status (`context`), completo y sin distinguir
  mayúsculas: `Vercel` no ignora `Vercel Preview Comments`.
- Si todo se ignora, el PR queda "sin checks", como uno que no tiene CI.

## 27. `star doctor` compara los inputs con el workflow de su versión

Una app pasó `publish` a `web-release.yml@v0.7.0`, que todavía no lo definía:
`startup_failure` sin ningún log. El chequeo de versiones (que el `@v` coincida
con el star instalado) no lo atrapa si ambas dicen lo mismo.

- **Se lee el workflow de ese tag desde GitHub** (`gh api …/contents/…?ref=vX`),
  no del clon: el que importa es el de la versión a la que apunta la app. Es la
  única parte de `doctor` que sale a la red, y sólo con `gh` con sesión.
- **Texto, no YAML**: sin parser en el kit; los inputs de `workflow_call` y el
  `with:` de un job tienen una forma fija (`src/workflow-inputs.ts`).
- **Un input desconocido es error** (la corrida no arranca); no poder leer el
  workflow es sólo aviso.

## 28. La web de star lee de este repo, desde la última release estable

La web (`Starless-org/Starless`) tenía la versión, la novedad, las guías y
copias de estos documentos escritas a mano, y se quedaba atrás: mostraba la
0.8.0 con la 0.8.4 publicada. Lo que dice de star sale de acá.

- **Lee al compilar, desde el tag de la última release estable.** Nunca desde
  `develop` ni desde una beta, y nada se pide desde el navegador. Si GitHub no
  responde, el build falla y queda el despliegue anterior. En local puede leer
  de un clon indicado por ruta.
- **Las guías viven en `docs/site/`**, con frontmatter, y se editan en el mismo
  PR que el código. Los documentos del proyecto (alcance, decisiones, roadmap
  y changelog) se publican con una página en `docs/site/` que apunta al
  original. Una página nueva aparece sin tocar la web.
- **La versión vigente no se escribe a mano en las guías:** va `{{version}}`.
  Un test revisa `docs/site/` (frontmatter, enlaces y versiones fijas), para
  que un error se vea acá y no en el build de la web.
- **Los enlaces son relativos,** así sirven en GitHub. La web los apunta a la
  página del sitio si existe, y si no, a GitHub en ese tag.
- **La novedad de la portada es el resumen de la versión:** una línea que
  empieza con `> `, justo bajo `## [x.y.z]`, de hasta 90 caracteres. Se escribe
  bajo `## [Sin publicar]` y viaja con las notas. `star verify` y
  `star release` avisan si falta, sin frenar, y sólo en las apps con
  `"star": { "changelogSummary": true }`: a las demás no se les pide.
- **El aviso a la web está en el `release.yml` de este repo,** no en los
  workflows reutilizables: desplegar no es del kit
  ([`alcance.md`](alcance.md)). Tras publicar una versión estable dispara el
  `deploy.yml` de la web en `main`, con un token que sólo puede escribir
  Actions en ese repo (`WEB_DEPLOY_TOKEN`). Sin el token, o si falla, la
  release no falla.
- **Red de respaldo:** la web compara una vez al día la versión publicada con la
  última release, y sólo despliega si difieren.

## 29. `star lint changes`: lo que sólo cambia una release

En Star Music, los agentes de quienes contribuían editaron varias veces la
entrada de la 0.7.0 ya publicada en el changelog de la app, y la CI pasó: star
revisaba mensajes, ramas y títulos, nunca qué archivos cambiaba un PR.

- **Sólo una rama `release/<versión>`** cambia la versión de un manifiesto, los
  archivos de `"star": { "releaseOnly": [...] }` y lo publicado de
  `CHANGELOG.md`. `hotfix/…` tampoco: la versión la sube `star release`.
- **De un manifiesto cuenta sólo el número**, leído con el mismo adaptador que
  `star version`; agregar una dependencia no es de una release.
- **Del changelog se compara todo menos `## [Sin publicar]`** (encabezado
  incluido, para que agregarlo donde faltaba no cuente). Así se atrapa editar,
  borrar o agregar una sección publicada sin entender el diff línea a línea.
- **Contra el ancestro común**, no contra la base: si la base sacó una versión
  mientras tanto, ese cambio no es de la rama.
- **La CI es la que frena.** El hook `pre-push` corre la misma regla contra
  `origin/<base>`, pero sólo existe en los clones con `star init hooks`.

## 30. El paquete es `@starless/star`

star se va a publicar en npm para que cualquiera lo pueda instalar, y `star`
ahí es de otra persona. Reemplaza el nombre de la decisión 9.

- **Cambia el paquete, no el comando.** Instalado, se sigue escribiendo `star`.
- **El scope es el de la organización** y no el personal. En npm se llama
  `starless`; en GitHub sigue siendo `Starless-org`. Se cambia ahora, con
  pocas apps usándolo: la ruta `node_modules/<paquete>/src/cli.ts` queda
  escrita en los hooks, los scripts y los workflows de cada una (decisión 21).
- **`bunx star` sigue prohibido.** Sin instalar, el nombre seguro es el
  completo: `@starless/star`.
- **Licencia MIT, a nombre de Bairon Villar.** Starless todavía no es una
  entidad legal.
- **Está en npm desde la 0.10.0**, en TypeScript sin build (reemplaza, en eso,
  a la decisión 3: `vp pack` queda para cuando tenga que correr con Node). Se
  publica a mano desde `main` ([`CONTRIBUTING.md`](../CONTRIBUTING.md)):
  automatizarlo pediría guardar un token de npm. Instalar desde GitHub sigue
  sirviendo. Publicarlo no lo vuelve genérico: las convenciones siguen siendo
  las de [`alcance.md`](alcance.md).

## 31. A mano, `bun star`; lo automático, por la ruta

Con star en npm, la tarea `release` de `vite.config.ts` dejó de hacer falta como
atajo. En una app que lo tiene instalado, a mano se usa `bun star <comando>`.
Probado con Bun 1.4.5 en Windows, con `bun.exe` en el PATH y simulando la
instalación por npm (sólo `bun.cmd`); en Linux no se ha probado:

- Corre el bin local, en los dos casos, con los argumentos y la terminal.
- Sin instalar, falla con `Script not found "star"`: no baja nada ni busca en el
  PATH.
- Un script `"star"` del `package.json`, o un archivo o carpeta `star`, le ganan
  al bin. En el repo de star ese script es el CLI desde el código.
- `bun run star` **no** es lo mismo: sin el bin local corre el `star` que haya
  en el PATH. No se documenta.

La decisión 21 sigue en pie para lo que corre solo (hooks, scripts, tareas y
CI): la ruta no depende de que el nombre esté libre. Lo que cambia respecto de
ella es el motivo de no escribir `star` a secas: con Bun 1.4.5, un script
corrido con `bun run` ya encuentra el bin también sin `bun.exe`, pero el atajo
llamado desde la terminal sigue fallando ahí, y sin instalar un script correría
el `star` que haya en el PATH.

No se quita el chequeo de `doctor` sobre la tarea `release`: una app que la
mantenga con caché se queda sin terminal.

## 32. Rust sin Tauri: la versión sale del workspace de Cargo

Apareció una app nativa en Rust, sin Tauri, y star sólo veía su `package.json`:
`Cargo.toml` y `Cargo.lock` quedaban con otra versión sin que nadie avisara.
Entra la versión de los manifiestos; **no** entra todavía un target que construya
o publique esa app.

- **La versión compartida es la de `[workspace.package]`.** Los crates con
  `version.workspace = true` no tienen número que escribir; los que tienen
  versión propia son independientes y no se tocan.
- **Un solo manifiesto por `Cargo.lock`,** con las entradas de todos los crates
  que heredan: dos manifiestos sobre el mismo archivo se pisarían al escribir.
- **Un workspace sin versión es un error** en una app sin Tauri: callar dejaría
  justo el desacuerdo que star existe para evitar.
- **Los miembros se leen como los workspaces de `package.json`:** rutas literales
  o `carpeta/*`. Un crate que entra al workspace sólo por ser dependencia con
  `path`, sin estar en `members`, no se ve.

## 33. Un target `windows` y `star-client` para apps nativas en Rust

Star Wind (dock y shell nativos en Rust, sin Tauri) necesita actualizarse, recibir
feedback y apagarse a distancia como una app Tauri, y `tauri-action` no compila
lo suyo. Es la app real que pide la regla 3.

- **El formato de `latest.json` no cambia.** Una entrada por plataforma
  (`windows-x86_64`), con `url`, `signature` y `notes`. Así `star release check`
  sirve igual, y una app Tauri y una nativa se revisan con la misma regla.
- **La firma es la de Tauri:** minisign, con `tauri signer sign` y la llave de
  `star init updater`. No se reimplementa minisign en TypeScript: una diferencia
  mínima con el formato de la llave dejaría a las apps sin poder actualizarse.
  La CLI de firma no necesita un proyecto Tauri.
- **`star-client` es un crate de este repo,** con workspace de Cargo en la raíz y
  la versión de star (la sincroniza `star version`, decisión 32). La app lo toma
  por git, en el tag de star. Sin Tauri, sin interfaz y con la red, el reloj y
  el disco como dependencias: la lógica (elegir versión, canal, verificar,
  decidir qué apagar) se prueba con dobles.
- **Canales.** Estable es `releases/latest`. Beta es la release más nueva de
  todas, prerelease incluida; quien la elige sigue recibiendo las estables
  cuando son más nuevas.
- **Control remoto sólo hacia lo seguro.** `control.json` puede desactivar un
  componente (por versión), subir la versión mínima y mostrar avisos. Nunca
  activa nada ni cambia el sistema. Va firmado con la misma llave; sin firma
  válida, o con un formato que el cliente no entiende, se ignora.
- **El instalador es de la app.** El workflow pide qué archivo firmar; si es un
  MSI, un NSIS o el propio ejecutable de la app, no le importa.
- **Sin telemetría escondida.** El cliente sólo hace GET a la release. Feedback
  y crashes se arman como un texto que la app le muestra a la persona antes de
  mandarlo: `star-client` no los envía solo.
- **Sin relé propio:** el relay es la plantilla de siempre; para el cliente, un
  POST de JSON a una URL.
