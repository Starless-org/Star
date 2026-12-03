---
title: Qué es star
lead: Un kit de releases para apps con Vite, de escritorio con Tauri 2 y web. Publicar una versión es un comando, y no sale nada que no esté en orden.
section: empezar
order: 1
---

## El problema

Publicar una versión tiene una lista de cosas que tienen que ser verdad al mismo tiempo, y cada una que falla tiene un costo distinto:

- La versión dice una cosa en `package.json` y otra en `tauri.conf.json` o en `Cargo.toml`: la app instalada nunca encuentra su actualización.
- El tag no coincide con la versión: `latest.json` promete un archivo que la app nunca va a pedir.
- Faltan las notas: la CI se detiene **después** de que el tag ya se empujó, y arreglarlo implica mover un tag publicado.
- Se publica desde la rama equivocada: sale una versión que nadie aprobó.
- Se publica algo que no pasa lint ni tests: compila, pero no es para entregar.

star cobra todos esos chequeos en un solo comando, sin que cada app los copie:

```bash
vp run release minor
```

## Qué hace y qué no

star no compila ni reemplaza a las herramientas oficiales. Su valor está en lo que pasa **antes** y **después** del build.

| Antes del build                             | El build (no es de star)     | Después del build                                    |
| ------------------------------------------- | ---------------------------- | ---------------------------------------------------- |
| Versión única y validada en los manifiestos | `tauri-action` en escritorio | Verificar la release en borrador antes de publicarla |
| Notas obligatorias desde `CHANGELOG.md`     | Docker, `vp build` en web    | `latest.json` completo y firmado                     |
| `vp check` y `vp test` como puerta          |                              | Relay de crashes y feedback                          |
| Rama, tag y mensaje del commit en regla     |                              |                                                      |

## Dos capas

- **El núcleo, para cualquier app con Vite:** versión, changelog, `star release`, [los hooks de git](hooks-y-convenciones.md), `star doctor` y el workflow reutilizable `verify.yml`.
- **Los targets, lo que se publica:** [`web`](app-web.md) crea la release con las notas y los assets de la app; [`tauri`](app-de-escritorio.md) construye con `tauri-action` en Windows y Linux, maneja las llaves del updater y verifica `latest.json`.

La app se detecta sola: si tiene `src-tauri/`, es de escritorio; si no, es web.

## Para quién es

Para las apps de Starless y su forma de trabajar: ramas `develop` y `main`, commits con convención y PR con squash. Hoy publican con star flotas (web) y Star Music (escritorio).

> **Windows y Linux, por ahora.** La firma y notarización de macOS quedan para más adelante, igual que publicar star en npm.
