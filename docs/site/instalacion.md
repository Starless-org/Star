---
title: Instalación
lead: star se instala desde npm como dependencia de desarrollo, con la versión fija, y se llama por su ruta.
section: empezar
order: 2
---

## Lo que necesitas

- Una app con [Vite+](https://viteplus.dev) y [Bun](https://bun.sh).
- El repo en GitHub y [`gh`](https://cli.github.com) con sesión iniciada: star lo usa para los PR, las releases y los secretos.

## Agregar star a la app

```bash
bun add -d -E @starless/star@{{version}}
```

El paquete es `@starless/star`; `star` a secas, en npm, es de otra persona. `-E` deja la versión exacta, la misma que va en el `@v` de los workflows. Para cambiar de versión, la instalas de nuevo con el número nuevo y revisas el [changelog](../../CHANGELOG.md).

También se puede instalar desde GitHub, fijo en un tag:

```bash
bun add -d github:Starless-org/Star#v{{version}}
```

## Cómo se llama

Los scripts y las tareas llaman a star por su ruta:

```bash
bun node_modules/@starless/star/src/cli.ts doctor
```

<div class="note m"><p><strong>No uses <code>bunx star</code> ni <code>star</code> a secas.</strong> Sin el paquete instalado, <code>bunx star</code> baja de npm otro paquete que también se llama <code>star</code>. Y en Windows, el atajo que crea Bun falla donde Bun se instaló con npm.</p></div>

### Escribir `star` en tu terminal

Con una instalación global, el comando queda en tu máquina:

```bash
bun add -g @starless/star
```

Bun avisa si su carpeta global no está en el `PATH`. Es una comodidad para ti: los scripts, los hooks y la CI siguen llamando a la ruta, que usa la versión fijada en la app. La global puede ser otra. En Windows, el atajo falla donde Bun se instaló con npm.

Lo cómodo en la app es dejarlo como tareas en el `vite.config.ts` de la app:

```ts
// vite.config.ts
export default defineConfig({
  run: {
    tasks: {
      verify: ["vp check", "vp test run"],
      release: { command: "bun node_modules/@starless/star/src/cli.ts release", cache: false },
    },
  },
});
```

`cache: false` importa: así `vp run release` le entrega la terminal a star y puede preguntarte antes de escribir.

## Configuración

Si hace falta, va en la clave `"star"` del `package.json` de la app, no en `vite.config.ts` (Vite+ valida sus propias claves). Sin configuración, la base es `develop`, nada se mergea solo, se pregunta antes de lanzar y la puerta es `vp check` y `vp test run`.

```json
{
  "star": {
    "autoMerge": true,
    "ignoreChecks": ["Vercel"]
  }
}
```

| Clave              | Qué hace                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base`             | La rama de integración, de donde sale una versión. Por defecto, `develop`.                                                                                           |
| `gate`             | Los comandos que tienen que pasar antes de publicar.                                                                                                                 |
| `autoMerge`        | `star release` espera el CI del PR y lo termina solo, en vez de dejarlo para `star release finish`.                                                                  |
| `confirmRelease`   | Con `false` y `autoMerge`, no pregunta antes del merge a `main` y el tag.                                                                                            |
| `ignoreChecks`     | Checks que no cuentan al esperar el CI, como un deploy externo que no bloquea.                                                                                       |
| `releaseOnly`      | Archivos o carpetas (con `/` al final) que [sólo cambia una rama `release/<versión>`](hooks-y-convenciones.md#lo-que-sólo-cambia-una-release).                       |
| `lint`             | La historia que `star lint commits` no revisa (`since`, `skip`).                                                                                                     |
| `changelogSummary` | Con `true`, `star verify` y `star release` avisan si las notas de la versión no empiezan con su [resumen de una línea](primera-release.md#el-resumen-de-la-versión). |
