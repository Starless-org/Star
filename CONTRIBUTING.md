# Cómo contribuir

Mientras el proyecto está en diseño, lo que más sirve es discutir el alcance.

## Proponer un cambio de alcance

1. Abre un issue o un pull request que edite
   [`docs/alcance.md`](docs/alcance.md).
2. Si cierra una de las preguntas abiertas, la decisión pasa a
   [`docs/decisiones.md`](docs/decisiones.md) con su porqué.
3. Si cambia el orden del trabajo, se actualiza [`ROADMAP.md`](ROADMAP.md).

## La web

[La web de star](https://starless-org.pages.dev/star) se arma desde este repo,
con lo que haya en el tag de la última release estable (decisión 28).

- Las guías están en [`docs/site/`](docs/site/): un Markdown por página, con
  `title`, `lead`, `section` (`empezar`, `guias`, `referencia` o `proyecto`) y
  `order`. Un archivo nuevo aparece solo en la web.
- Un archivo de `docs/site/proyecto/` sólo tiene el encabezado y `source:`, el
  documento que publica. El texto se edita en el original.
- La versión vigente se escribe `{{version}}`, y los enlaces van relativos.
- Cada versión empieza sus notas con un resumen: una línea `> …` de hasta 90
  caracteres bajo `## [Sin publicar]`. Es la novedad de la portada.

## Publicar en npm

La release de GitHub sale sola, pero npm no: después de cada versión, desde
`main` al día y con tu sesión de npm. Las guías instalan la versión vigente
desde ahí.

```bash
git switch main && git pull
bunx npm login
bun publish
```

Una beta se publica desde su tag y con `bun publish --tag beta`: sin eso
quedaría como `latest`.

## Ramas

- `main`: la línea publicada. No recibe pull requests: la actualiza
  `star release finish` con cada versión (decisión 19).
- `develop`: integración. Todo llega acá por pull request.
- Todo lo demás: `tipo/descripcion-corta`, en inglés, minúscula y kebab-case,
  cortado desde `develop`. Por ejemplo `docs/scope-updater-backup` o
  `feat/version-adapters`.

Nunca se commitea ni se empuja directo a `develop` ni a `main`.

## Commits

```
tipo(scope): asunto en inglés, minúscula, sin punto, hasta 72 caracteres
```

Tipos: `feat fix refactor perf docs test build ci chore style revert`. El
commit que sube una versión se llama como la versión sola (`0.2.0`).

## Idiomas

Código, commits, ramas y pull requests en inglés. Documentación, comentarios y
todo texto que ve una persona, en español de Chile.
