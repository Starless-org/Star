---
title: App de escritorio
lead: "Publicar una app Tauri 2 en Windows y Linux: la llave del updater, los dos workflows y la revisión de latest.json."
section: guias
order: 2
---

## Antes de empezar

Parte con star [instalado](instalacion.md) y el [repo listo](arrancar-un-repo.md). El flujo de versiones es el de [Tu primera release](primera-release.md); acá va lo propio del escritorio. En el texto, `star` es la forma corta de `bun node_modules/@baironvillar/star/src/cli.ts`.

La app necesita:

- El [updater oficial de Tauri](https://v2.tauri.app/plugin/updater/) integrado.
- La CLI de Tauri como dependencia: `bun add -d @tauri-apps/cli`.
- En `src-tauri/tauri.conf.json`, un `identifier`, los artefactos del updater activados y el bloque del updater, con la llave pública vacía si todavía no tienes una:

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "",
      "endpoints": ["https://github.com/<dueño>/<repo>/releases/latest/download/latest.json"]
    }
  }
}
```

> **Windows y Linux, por ahora.** `tauri-release.yml` y `star release check` rechazan `macos`.

## La llave del updater

```bash
bun node_modules/@baironvillar/star/src/cli.ts init updater
```

Con la `pubkey` vacía, star muestra lo que va a hacer, pregunta y:

1. Genera la llave con la CLI de Tauri, sin contraseña ([decisión 17](../decisiones.md)).
2. La deja de respaldo en `~/.star/keys/<identifier>/` (`updater.key` y `updater.key.pub`), fuera del repo.
3. La sube como el secreto `TAURI_SIGNING_PRIVATE_KEY`, sin mostrarla en pantalla.
4. Escribe la pública en `plugins.updater.pubkey`. Commitéala.

<div class="note m"><p><strong>Pasa el respaldo a tu gestor de contraseñas.</strong> GitHub no deja leer un secreto después de guardarlo. Si la llave se pierde, las apps instaladas no se pueden volver a actualizar.</p></div>

### Volver a correrlo

Nunca se genera una llave nueva para una app que ya tiene la pública. Según lo que encuentra:

| Situación                                           | Qué hace                                  |
| --------------------------------------------------- | ----------------------------------------- |
| Hay pública, secreto y respaldo                     | Dice que está en orden.                   |
| Falta el secreto y hay respaldo                     | Pregunta si lo sube.                      |
| Hay secreto y falta el respaldo                     | Avisa, y explica cómo importar la llave.  |
| Falta el secreto y no hay respaldo                  | Se detiene: hay que importar la llave.    |
| El respaldo no corresponde a la pública             | Se detiene sin tocar nada.                |
| La pública está vacía, pero ya hay un respaldo      | Se detiene: hay que revisarlo a mano.     |
| `tauri.conf.json` no tiene `plugins.updater.pubkey` | Se detiene y muestra el bloque que falta. |

### Traer una llave que ya existía

```bash
bun node_modules/@baironvillar/star/src/cli.ts init updater --import <ruta-de-la-llave>
```

Al lado de la llave tiene que estar su pública (`<ruta-de-la-llave>.pub`), y ser la misma de `tauri.conf.json`. star copia las dos al respaldo y sigue como en la tabla.

Si la llave tiene contraseña, star no la sube: guárdala tú como secreto. `gh` la pide sin dejarla en el historial:

```bash
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD
```

## El workflow de release

La app tiene su propio `release.yml`, que se dispara con el tag:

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
    with:
      rust: true

  release:
    needs: verify
    permissions:
      contents: write
    uses: Starless-org/Star/.github/workflows/tauri-release.yml@v{{version}}
    with:
      version: ${{ needs.verify.outputs.version }}
      platforms: windows,linux
      publish: ${{ needs.verify.outputs.publish }}
    secrets:
      TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}
```

El `@v` de los workflows va en la misma versión que el star instalado en la app. El job que llama a `tauri-release.yml` tiene que dar `contents: write`.

### verify.yml

Revisa el tag antes de construir: manifiestos, asunto del commit, notas y puerta. `rust: true` instala Rust (y en Linux las librerías de Tauri), para una puerta que corre `cargo`. Todos sus inputs y outputs están en [App web](app-web.md#verifyyml).

### Inputs de tauri-release.yml

| Input                | Por defecto     | Qué es                                                                     |
| -------------------- | --------------- | -------------------------------------------------------------------------- |
| `version`            | Obligatorio     | La versión sin la `v`. Sale de `verify.yml`.                               |
| `platforms`          | `windows,linux` | Dónde se compila, separado por comas.                                      |
| `title`              | La versión      | El título de la release.                                                   |
| `args`               | Vacío           | Argumentos extra para `tauri build`.                                       |
| `asset-name-pattern` | El de la acción | El `releaseAssetNamePattern` de `tauri-action`.                            |
| `tauri-script`       | `bun tauri`     | Cómo se llama a la CLI de Tauri.                                           |
| `build-env`          | Vacío           | Variables para la build, una por línea (`CLAVE=valor`).                    |
| `publish`            | `"false"`       | `"true"` publica la release si `latest.json` pasa la revisión.             |
| `star`               | `bunx star`     | Cómo llama el workflow a star, ya instalado. Sólo el propio kit lo cambia. |

| Secreto                              | Obligatorio | Qué es                        |
| ------------------------------------ | ----------- | ----------------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | Sí          | La llave privada del updater. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | No          | Su contraseña, si tiene una.  |

El workflow entrega el output `release-url`, la página de la release.

`build-env` sirve para valores que la app lee al compilar. No es un lugar para secretos:

```yaml
with:
  build-env: |
    APP_REPORT_RELAY=${{ vars.APP_REPORT_RELAY }}
```

## Qué pasa al empujar el tag

1. **Se verifica el tag.** Si `star verify` falla, no se construye nada.
2. **Se crea la release en borrador**, una sola vez y con las notas del changelog. Una corrida repetida reusa su borrador; si la release ya está publicada, se detiene y hay que sacar otra versión.
3. **Se compila cada plataforma**: Windows en `windows-latest` y Linux en `ubuntu-22.04`, para que el AppImage abra en distribuciones más viejas. `tauri-action` v1 compila, firma y sube los instaladores, los `.sig` y `latest.json`.
4. **Se revisa la release** con `star release check`.
5. **Se publica, o queda en borrador.** Con `"autoMerge": true` se publica sola. Si no, la publicas a mano en GitHub. Al publicarla es cuando las apps instaladas ven la actualización.

Una [beta](betas.md) sigue el mismo camino y sale como prerelease.

## Revisar latest.json

Es el último job del workflow, y lo puedes correr a mano con `gh` con sesión, desde un clon cuyo `CHANGELOG.md` tenga las notas de esa versión:

```bash
bun node_modules/@baironvillar/star/src/cli.ts release check v0.1.0 --platforms windows,linux
```

Sin `--platforms`, revisa las dos. Falla si:

- La release no tiene `latest.json`, o no es JSON válido.
- La versión o las notas de `latest.json` no son las del tag y el changelog.
- Falta la clave `windows-x86_64` o `linux-x86_64` de una plataforma pedida.
- Una entrada apunta a un archivo que no está en la release.
- Falta el `.sig` de un instalador, o la firma de `latest.json` no es la de ese `.sig`.

## Antes de la primera versión

`star doctor` revisa en una app de escritorio que `createUpdaterArtifacts` esté activado, que haya llave pública, secreto y respaldo, y que no haya llaves privadas commiteadas.

Para recibir crashes y feedback de la app como issues, ve [El relay de reportes](relay-de-reportes.md).
