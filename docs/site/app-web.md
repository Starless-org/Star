---
title: App web
lead: star verifica el tag y arma la release con las notas y los archivos que construyó la app. Construir y desplegar siguen siendo de la app.
section: guias
order: 3
---

## Qué pone star

Dos workflows reutilizables: `verify.yml`, que revisa el tag, y `web-release.yml`, que crea la release. La build, la imagen Docker y el despliegue quedan en el workflow de la app ([alcance](../alcance.md)).

Parte con star [instalado](instalacion.md) y el [repo listo](arrancar-un-repo.md). La versión se prepara como en [Tu primera release](primera-release.md).

## El workflow

```yaml
# .github/workflows/release.yml
name: release

on:
  push:
    tags: ["v*"]

permissions:
  contents: read

jobs:
  verify:
    uses: Starless-org/Star/.github/workflows/verify.yml@v{{version}}

  build:
    needs: verify
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version-file: package.json
      - run: bun install --frozen-lockfile
      - run: bunx vp build
      - run: tar -czf web.tar.gz -C dist .
      - uses: actions/upload-artifact@v7
        with:
          name: web-bundle
          path: web.tar.gz
          if-no-files-found: error

  release:
    needs: [verify, build]
    permissions:
      contents: write
    uses: Starless-org/Star/.github/workflows/web-release.yml@v{{version}}
    with:
      version: ${{ needs.verify.outputs.version }}
      assets: web-bundle
      publish: ${{ needs.verify.outputs.publish }}
```

El job `build` es un ejemplo: pon lo que construya tu app. Si la release no lleva archivos, quita ese job, el input `assets` y deja `needs: verify`.

El `@v` de los workflows va en la misma versión que el star instalado en la app.

## verify.yml

Corre `star verify` con el star de la app, después de `bun install --frozen-lockfile`.

| Input     | Por defecto     | Qué es                                                                         |
| --------- | --------------- | ------------------------------------------------------------------------------ |
| `runs-on` | `ubuntu-latest` | El runner.                                                                     |
| `rust`    | `false`         | Instala Rust (y en Linux las librerías de Tauri), para una puerta con `cargo`. |
| `star`    | `bunx star`     | Cómo llama el workflow a star, ya instalado. Sólo el propio kit lo cambia.     |

| Output       | Qué es                                                             |
| ------------ | ------------------------------------------------------------------ |
| `version`    | La versión del tag, sin la `v`.                                    |
| `prerelease` | `"true"` si la versión tiene sufijo, como en una [beta](betas.md). |
| `commit`     | El sha del commit etiquetado.                                      |
| `publish`    | `"true"` si la app usa `autoMerge` y la release sale publicada.    |

No pide secretos y le basta con `contents: read`.

## web-release.yml

| Input     | Por defecto | Qué es                                                                  |
| --------- | ----------- | ----------------------------------------------------------------------- |
| `version` | Obligatorio | La versión sin la `v`. Sale de `verify.yml`.                            |
| `assets`  | Vacío       | Nombre o patrón de los artefactos del workflow que van como assets.     |
| `publish` | `"false"`   | `"true"` publica la release después de revisarla. Sale de `verify.yml`. |

No hay secretos que pasarle: usa el token del workflow. El job que lo llama tiene que dar `contents: write`, y va después de `verify.yml`, que le deja las notas.

Los archivos de los artefactos se juntan en una sola carpeta, y se suben los que quedan en el primer nivel. Si tu build produce carpetas, empaquétalas antes, como en el ejemplo.

## Qué pasa al empujar el tag

`star release finish` empuja el tag, y la CI sigue:

1. **`verify`** comprueba que los manifiestos coincidan con el tag, que el commit se llame como la versión, que haya notas y que pase la puerta.
2. **`build`**, lo de la app, sube sus artefactos.
3. **`release`** crea la release en borrador, con la versión como título y las notas del changelog. Con sufijo en la versión, la marca como prerelease.
4. **Revisa lo que quedó:** que esté en borrador, en ese tag y con todos los archivos.
5. **La publica** sólo si `publish` es `"true"`. Sin `"autoMerge": true`, queda en borrador y la publicas a mano en GitHub.

## Desplegar

Va en un job de la app, después de la release. Para que una beta o un borrador no lleguen a producción:

```yaml
deploy:
  needs: [verify, release]
  if: needs.verify.outputs.prerelease != 'true' && needs.verify.outputs.publish == 'true'
  runs-on: ubuntu-latest
  steps:
    - run: echo "acá va el despliegue de la app"
```

Con esa condición, una app sin `autoMerge` nunca despliega desde este workflow, porque su release queda en borrador. Si es tu caso, despliega cuando publiques la release, o quita la segunda parte.

## Si algo falla

- **`verify` rechaza el tag.** Dice qué no cuadra. star no mueve tags publicados: arregla y saca otra versión.
- **La corrida muere con `startup_failure`.** Casi siempre es un input que esa versión del workflow no define. Lo encuentra `star doctor`.
- **Vas a repetir el job `release`.** `web-release.yml` no reusa un borrador anterior: si alcanzó a crearse, bórralo antes.
