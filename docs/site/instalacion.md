---
title: Instalación
lead: star se instala desde npm como dependencia de desarrollo, con la versión fija, y se usa con `bun star`.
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

A mano, desde la raíz de la app:

```bash
bun star doctor
```

`bun star` corre el star instalado en la app, en la versión que ella fija. Probado con Bun 1.4.5 en Windows, también con sólo el `bun.cmd` que deja npm: los argumentos llegan a star y la terminal también, así que puede preguntarte antes de escribir.

- **Antes, `bun install`.** Sin el paquete instalado falla con `Script not found "star"` y no baja nada.
- **El nombre `star` tiene que estar libre.** Un script `"star"` en el `package.json`, o un archivo o carpeta `star` donde lo corres, le ganan al paquete.
- **Sin `run`.** `bun run star`, sin el paquete instalado, corre cualquier otro `star` que haya en el `PATH`.

Lo que corre solo (hooks, scripts del `package.json`, tareas y CI) llama a star por su ruta, que no depende de nada de eso:

```bash
bun node_modules/@starless/star/src/cli.ts doctor
```

Los workflows reutilizables de star traen su propia forma de llamarlo, después de instalar: no hay que cambiarla.

<div class="note m"><p><strong>No uses <code>bunx star</code> ni <code>star</code> a secas.</strong> Sin el paquete instalado, <code>bunx star</code> baja de npm otro paquete que también se llama <code>star</code>. Y en Windows, el atajo <code>star</code> que crea Bun falla en la terminal donde Bun se instaló con npm.</p></div>

### Escribir `star` en tu terminal

Con una instalación global, el comando queda en tu máquina:

```bash
bun add -g @starless/star
```

Bun avisa si su carpeta global no está en el `PATH`. Es una comodidad para ti, fuera de las apps: dentro de una, usa `bun star`, porque la global puede ser otra versión. En Windows, el atajo falla donde Bun se instaló con npm.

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
