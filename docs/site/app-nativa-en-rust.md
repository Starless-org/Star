---
title: App nativa en Rust
lead: "Publicar una app de Windows hecha en Rust, sin Tauri: el target windows, la llave del updater y star-client, que actualiza la app ya instalada."
section: guias
order: 7
---

## Antes de empezar

Parte con star [instalado](instalacion.md) y el [repo listo](arrancar-un-repo.md). El flujo de versiones es el de [Tu primera release](primera-release.md). Lo que va acá es lo que cambia cuando la app no es Tauri (decisión 33). En el texto, `star` es la forma corta de [`bun star`](instalacion.md#cómo-se-llama).

La app necesita:

- Un `package.json` mínimo en la raíz (como el de cualquier app con star) y un workspace de Cargo con la versión en `[workspace.package]`: star mantiene `package.json`, `Cargo.toml` y `Cargo.lock` en la misma versión.
- La CLI de Tauri como dependencia, **solo para firmar**: `bun add -d @tauri-apps/cli`. No hace falta un proyecto Tauri.
- En `package.json`, dónde va la llave pública:

```json
{
  "star": {
    "windows": { "pubkey": "crates/mi-app/updater.pub" }
  }
}
```

## La llave del updater

```bash
bun star init updater --target windows
```

Es la misma llave y los mismos secretos que en una app Tauri: la privada queda respaldada en `~/.star/keys` (fuera del repo) y sube como secreto `TAURI_SIGNING_PRIVATE_KEY`. La pública se escribe en el archivo de `star.windows.pubkey`: commitéala, y que la app la incluya (`include_str!`) para verificar las actualizaciones.

## El workflow

`windows-release.yml` va después de `verify.yml`, como `tauri-release.yml`:

```yaml
jobs:
  verify:
    uses: Starless-org/Star/.github/workflows/verify.yml@v{{version}}
    with:
      runs-on: windows-latest
      rust: true
  release:
    needs: verify
    permissions:
      contents: write
    uses: Starless-org/Star/.github/workflows/windows-release.yml@v{{version}}
    with:
      version: ${{ needs.verify.outputs.version }}
      installer: target/release/mi-app.exe
      installer-name: MiApp-{version}-x64-setup.exe
      publish: ${{ needs.verify.outputs.publish }}
    secrets:
      TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}
```

No arma el instalador: corre `build-command` (por defecto `cargo build --release --workspace`), toma el archivo de `installer`, lo firma y sube a la release en borrador el instalador, su `.sig` y un `latest.json` **con el mismo formato que el de Tauri**, así que `star release check` lo revisa sin cambios. Qué es el instalador (un MSI, un NSIS o el propio ejecutable) es de la app.

Con `control-file: control.json` se firma y se publica también el [archivo de control](#el-archivo-de-control).

## star-client

El crate `star-client` (en este repo, `crates/star-client`) es lo que la app instalada usa para actualizarse, sin Tauri ni interfaz:

```toml
[dependencies]
star-client = { git = "https://github.com/Starless-org/Star", tag = "v{{version}}" }
```

- **Actualizar.** Revisa `latest.json` del canal, baja el instalador y verifica su firma **antes de escribirlo en disco**. "Qué hay de nuevo" son las notas de la release, las del `CHANGELOG`.
- **Canales.** Estable es la última release publicada. Beta es la más nueva de todas, prerelease incluida; quien la elige sigue recibiendo las estables cuando son más nuevas.
- **Feedback y crashes.** Arma el reporte para el [relay](relay-de-reportes.md), con la versión y los `id` de los componentes activos, sin nombre ni rutas de usuario. El crate no lo manda solo: la app le muestra a la persona exactamente ese texto y manda si acepta. Un crash lleva el `id` del componente que falló, que el relay etiqueta como `component:<id>`.

### El archivo de control

`control.json` (con su `.sig`) viaja junto a `latest.json` y le dice a las apps ya instaladas, sin esperar una actualización: la versión mínima soportada, qué componentes mantener apagados (de las versiones anteriores a la que lo arregla) y avisos para mostrar. **Solo hacia lo seguro:** no existe un campo para activar algo ni para cambiar el sistema. Sin firma válida, o con un formato que el cliente no conoce, se ignora.

## Los comandos

| Comando                                                               | Qué hace                                                                     |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `star init updater --target windows`                                  | La llave del updater, con la pública en el archivo de `star.windows.pubkey`. |
| `star windows sign <archivos>`                                        | Firma cada archivo con `TAURI_SIGNING_PRIVATE_KEY` y deja su `.sig`.         |
| `star windows manifest --tag … --repo … --installer … --notes-file …` | Escribe `latest.json`.                                                       |
| `star windows installer-name <patrón> <versión>`                      | Reemplaza `{version}` en el nombre del instalador.                           |
