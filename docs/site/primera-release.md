---
title: Tu primera release
lead: De una app con Vite sin nada a una versión publicada con star. Unos diez minutos si la app ya tiene `CHANGELOG.md`.
section: empezar
order: 3
---

## Antes de empezar

Necesitas star [instalado en la app](instalacion.md) y la tarea `release` en el `vite.config.ts`. En los ejemplos, `star` es la forma corta de `bun node_modules/@baironvillar/star/src/cli.ts`.

## Los pasos

1. **Revisa la app**

   `star doctor` dice qué falta o está mal y cómo arreglarlo: manifiestos, changelog, hooks, secretos (sólo los nombres) y llaves privadas en el árbol.

2. **Deja el repo listo**

   [`star init github`](arrancar-un-repo.md) crea `main` y la base si faltan, escribe el workflow del título y la plantilla de PR, y deja el repo con sólo squash. Pregunta antes. Después, [`star init hooks`](hooks-y-convenciones.md) instala `commit-msg` y `pre-push`: las mismas reglas que corre la CI con `star lint`.

3. **Escribe las notas**

   Agrega la sección `## [0.1.0]` a `CHANGELOG.md`. Si no tienes uno, `star init changelog` lo crea. Sin notas, star no avanza.

4. **Prepara la versión**

   Desde `develop`, `vp run release minor` corre la puerta, crea la rama `release/0.1.0`, sube la versión en todos los manifiestos, hace el commit, lo empuja y abre el PR. Pregunta antes de escribir.

5. **Ciérrala**

   Con el CI en verde, `star release finish` hace el squash con la versión como asunto, actualiza `develop` y empuja el tag. Con `"autoMerge": true`, este paso lo hace `star release` solo.

6. **Deja que la CI publique**

   El tag dispara el `release.yml` de la app, que llama a `verify.yml` y después a `web-release.yml` ([app web](app-web.md)) o `tauri-release.yml` ([app de escritorio](app-de-escritorio.md)). La release nace en borrador, se verifica y, con `"autoMerge": true`, se publica sola.

## El resumen de la versión

Las notas pueden empezar con una línea que diga en corto qué trae la versión: una cita (`> `) de hasta 90 caracteres, justo bajo el encabezado. Se escribe bajo `## [Sin publicar]` y se va con las notas.

```markdown
## [Sin publicar]

> El registro ahora es autoservicio

### Agregado

- Registro autoservicio.
```

star no la exige. Con `"changelogSummary": true` en la [configuración](instalacion.md#configuración), avisa cuando falta.

## Probar antes con una beta

`star release minor --beta` empieza la `0.1.0-beta.1`, que sale como prerelease: la app instalada no la ve. `star release beta` saca la siguiente, y `star release minor` la versión final. El detalle está en [Betas](betas.md).

## Si algo falla

### El tag ya existe

star no mueve tags publicados. Sube otra versión con `star release patch`.

### La corrida muere con startup_failure

<div class="note m"><p><strong>Casi siempre es un input que el workflow de esa versión no define.</strong> GitHub no lo explica y no deja log. <code>star doctor</code> lo encuentra desde la v0.8.0.</p></div>

### El CI del PR sale rojo por un servicio externo

Si un check que no bloquea (el deploy de Vercel, por ejemplo) hace abortar la release, agrégalo a `ignoreChecks` en la [configuración](instalacion.md#configuración).
