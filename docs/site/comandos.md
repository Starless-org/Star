---
title: Los comandos
lead: Todo lo que hace `star`, agrupado por para qué sirve. Es lo mismo que muestra `star --help`.
section: referencia
order: 1
---

## Versiones

| Comando                     | Qué hace                                                          |
| --------------------------- | ----------------------------------------------------------------- |
| `star version`              | Muestra la versión, y falla si algún manifiesto discrepa.         |
| `star version bump [nivel]` | Sube la versión (`patch`, `minor` o `major`), con chequeos.       |
| `star version set <x.y.z>`  | Fija una versión en todos los manifiestos. Sirve para repararlos. |
| `star version tag <tag>`    | Falla si el tag no coincide con la versión. Para la CI.           |
| `star notes [versión]`      | Las notas de esa versión en `CHANGELOG.md`.                       |

## Releases

Las guías: [betas](betas.md), [app web](app-web.md) y [app de escritorio](app-de-escritorio.md).

| Comando                         | Qué hace                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `star release [nivel]`          | Prepara una versión desde `develop`: puerta, rama `release/<versión>`, bump, commit, push y PR.                         |
| `star release <nivel> --beta`   | Empieza una beta (`0.6.0 → 0.7.0-beta.1`). Sale como prerelease: la app instalada no la ve.                             |
| `star release beta`             | La beta siguiente (`0.7.0-beta.1 → 0.7.0-beta.2`).                                                                      |
| `star release finish [versión]` | Con el CI en verde: squash con la versión como asunto, actualiza `develop` y empuja el tag.                             |
| `star release check <tag>`      | App de escritorio: revisa que `latest.json` tenga cada plataforma, apunte a archivos de la release y traiga sus firmas. |
| `star pr merge [número]`        | Espera el CI de un PR y lo mergea a la base con squash: el título es el asunto y la descripción el cuerpo.              |

Con `"autoMerge": true`, `star release` espera el CI, mergea y pregunta antes de lanzar la versión. Con `"confirmRelease": false`, ni eso.

## Preparar una app

Las guías: [hooks y convenciones](hooks-y-convenciones.md), [arrancar un repo](arrancar-un-repo.md), [la llave del updater](app-de-escritorio.md#la-llave-del-updater) y [el relay](relay-de-reportes.md).

| Comando                                           | Qué hace                                                                                                                                                                                       |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `star init hooks`                                 | Instala `commit-msg` y `pre-push` en `.githooks` y apunta git ahí.                                                                                                                             |
| `star init changelog`                             | Crea un `CHANGELOG.md` con `## [Sin publicar]`.                                                                                                                                                |
| `star init github`                                | Deja el repo en GitHub listo para el primer PR: ramas, workflow del título, plantilla de PR y sólo squash. Pregunta antes.                                                                     |
| `star init updater`                               | App de escritorio: genera la llave del updater (o revisa la que hay), la respalda en `~/.star/keys`, la sube como secreto y escribe la pública. Con `--import <ruta>` trae una que ya existía. |
| `star init updater --target windows`              | App nativa en Rust: lo mismo, con la pública en el archivo de `star.windows.pubkey` (guía de [app nativa en Rust](app-nativa-en-rust.md)).                                                     |
| `star windows sign`, `manifest`, `installer-name` | Lo que hace `windows-release.yml` con el instalador: firmar, escribir `latest.json` y nombrarlo.                                                                                               |
| `star init relay`                                 | Copia a `relay/` el Worker que convierte reportes en issues. Con `--name <nombre>` le pone nombre.                                                                                             |

## Revisar

Qué acepta cada `star lint`, en [hooks y convenciones](hooks-y-convenciones.md#en-la-ci).

| Comando                     | Qué hace                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `star doctor`               | Qué falta o está mal en la app, y cómo arreglarlo.                                                                                                           |
| `star verify <tag>`         | Antes de construir un tag: el commit se llama como la versión, el tag coincide, hay notas y pasa la puerta. Con `--notes-file <ruta>` escribe las notas ahí. |
| `star lint commits [rango]` | Revisa los mensajes de `base..head`, o de un commit.                                                                                                         |
| `star lint branch <rama>`   | Revisa el nombre de una rama; con `--into <base>`, también hacia dónde va el PR.                                                                             |
| `star lint title <título>`  | Revisa el título de un PR, que es el asunto del squash.                                                                                                      |
| `star lint changes <rango>` | Revisa que sólo una rama `release/<versión>` cambie la versión, lo publicado del changelog y los archivos de `releaseOnly`.                                  |

## Opciones

| Opción            | Qué hace                                                          |
| ----------------- | ----------------------------------------------------------------- |
| `--yes`           | Contesta que sí cuando no hay terminal. También con `STAR_YES=1`. |
| `-h`, `--help`    | La ayuda.                                                         |
| `-v`, `--version` | La versión de star.                                               |
