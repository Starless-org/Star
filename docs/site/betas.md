---
title: Betas
lead: Probar una versión antes de que le llegue a la gente. Sale como prerelease, star la numera y después pasa a estable.
section: guias
order: 1
---

## Qué es una beta

Es una versión con sufijo, como `0.7.0-beta.1`. El canal lo dice el número y no la rama ([decisión 16](../decisiones.md)): su release sale marcada como prerelease en GitHub, que no la devuelve en `releases/latest`. Ahí lee el updater, así que la app instalada no la ve y quien quiera probarla la descarga a mano.

El resumen está en [Tu primera release](primera-release.md#probar-antes-con-una-beta). Acá va el detalle. En el texto, `star` es la forma corta de `bun node_modules/@starless-org/star/src/cli.ts`.

## Sacar la primera

```bash
bun node_modules/@starless-org/star/src/cli.ts release minor --beta
```

El nivel (`patch`, `minor` o `major`) dice a qué versión apunta la beta. El resto es igual que en cualquier release: los chequeos, la puerta, la rama (`release/0.7.0-beta.1`), el commit, el push y el PR.

## Cómo se numera

| Estás en       | Corres                      | Sale           |
| -------------- | --------------------------- | -------------- |
| `0.6.0`        | `star release minor --beta` | `0.7.0-beta.1` |
| `0.6.0`        | `star release patch --beta` | `0.6.1-beta.1` |
| `0.7.0-beta.1` | `star release beta`         | `0.7.0-beta.2` |
| `0.7.0-beta.2` | `star release minor`        | `0.7.0`        |

- `star release beta` sólo funciona si la versión actual termina en `-beta.<número>`. Si no, star se detiene y dice cómo empezar una.
- Con betas de la `0.7.0` abiertas, volver a pedir `star release minor --beta` falla: la siguiente es `star release beta`.
- Si lo que viene creció, `star release major --beta` desde la `0.7.0-beta.2` empieza la `1.0.0-beta.1`.
- `star version bump` no crea betas.

## Las notas

Una beta **copia** `## [Sin publicar]` a su propia sección y deja el original donde está. Lo que trae sigue sin publicar hasta la versión final. Sigue anotando ahí: cada beta se lleva una copia de lo que haya en ese momento.

Si `CHANGELOG.md` ya tiene la sección `## [0.7.0-beta.1]`, star usa esa y no copia nada. Sin notas en ninguno de los dos lados, la beta no sale.

## Cerrarla

Se cierra igual que una versión estable: con el CI en verde, `star release finish`, o solo si la app usa `"autoMerge": true`. La diferencia es que **una beta no llega a `main`**: el tag queda sobre el commit de la base.

Con `autoMerge` se pregunta antes de empujar el tag, salvo con `"confirmRelease": false` ([configuración](instalacion.md#configuración)), y la release se publica sola, como prerelease.

## Pasar a estable

```bash
bun node_modules/@starless-org/star/src/cli.ts release minor
```

Usa el mismo nivel con que empezaste: desde la `0.7.0-beta.2` sale la `0.7.0`. `star release patch` también cierra cualquier beta en la versión a la que apunta.

<div class="note m"><p><strong>Un nivel más alto que el de la beta salta de versión.</strong> Desde la <code>0.6.1-beta.1</code>, <code>star release minor</code> saca la <code>0.7.0</code>, no la <code>0.6.1</code>.</p></div>

En la versión final, `## [Sin publicar]` **pasa** a ser la sección de la versión, con todo lo que se fue juntando, y `star release finish` actualiza `main` antes del tag.

## Qué cambia en la verificación

`star verify` revisa lo mismo en una beta que en una estable: los manifiestos coinciden con el tag, el commit se llama como la versión (`0.7.0-beta.1`), `CHANGELOG.md` tiene sus notas y pasa la puerta. Lo que cambia es lo que viene después:

|                                                     | Beta                                    | Estable                            |
| --------------------------------------------------- | --------------------------------------- | ---------------------------------- |
| Output `prerelease` de `verify`                     | `"true"`                                | `"false"`                          |
| Release en GitHub                                   | Prerelease                              | Normal                             |
| `main`                                              | No se toca                              | La actualiza `star release finish` |
| MSI en Windows ([escritorio](app-de-escritorio.md)) | `0.7.0-beta.1` empaqueta como `0.7.0.1` | El número de la versión            |

El ajuste del MSI lo hace `tauri-release.yml`, porque WiX sólo acepta números. La versión de la app, el tag y `latest.json` no cambian. Si el sufijo no termina en un número, el workflow avisa que el MSI lo va a rechazar.

star marca la release como prerelease, pero no frena los jobs propios de la app. Si despliegas o publicas una imagen, decide con el output:

```yaml
deploy:
  needs: [verify, release]
  if: needs.verify.outputs.prerelease != 'true'
```
