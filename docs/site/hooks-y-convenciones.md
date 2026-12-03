---
title: Hooks y convenciones
lead: "Las reglas de commits, ramas y títulos de PR, escritas una sola vez: las corre el hook en tu máquina y star lint en la CI."
section: guias
order: 4
---

## Instalar los hooks

```bash
bun node_modules/@starless-org/star/src/cli.ts init hooks
```

Escribe `commit-msg` y `pre-push` en `.githooks`, los deja en el stage como ejecutables y apunta git ahí (`core.hooksPath`). En Windows, si hace falta, apaga `core.filemode`. Si ya hay un hook con ese nombre y otro contenido, pregunta antes de reemplazarlo.

Commitea `.githooks`. Como `core.hooksPath` es configuración de cada clon, **cada persona corre `init hooks` en el suyo**. `star doctor` avisa si falta.

Cada hook son unas líneas que llaman a star por su ruta: la regla vive en el paquete, y una corrección llega al subir la versión de star. Sin star instalado, el hook falla y pide `bun install`.

En el texto, `star` es la forma corta de `bun node_modules/@starless-org/star/src/cli.ts`.

| Hook         | Qué frena                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `commit-msg` | Un mensaje de commit fuera de la convención.                                                                                                  |
| `pre-push`   | Un push directo a `main` o a la base, y una rama mal nombrada. También los [cambios que son de una release](#lo-que-sólo-cambia-una-release). |

Los tags y el borrado de ramas no se frenan.

## La convención

### Commits

```
tipo(scope): asunto en inglés, minúscula, sin punto, hasta 72 caracteres
```

- Tipos: `feat fix refactor perf docs test build ci chore style revert`. El scope es opcional, y la forma `feat!:` no se acepta.
- La versión sola (`0.4.0`) es el asunto del commit que la sube.
- El ` (#42)` que agrega GitHub no cuenta en el largo.
- Pasan los mensajes que escribe git (`Revert "…"`, `fixup!`, `squash!`, `amend!`, los de merge).
- A los commits firmados por Dependabot no se les revisa el largo.

### Ramas

`tipo/descripcion-corta`, en minúscula y kebab-case, hasta 60 caracteres. Valen los tipos de commit y además `hotfix`. La rama de una versión es `release/<versión>`.

## En la CI

Un hook se salta con `--no-verify` y sólo existe donde se instaló: la que frena a todos es la CI.

| Comando                     | Qué revisa                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| `star lint commits [rango]` | Los mensajes de `base..head`, o de un commit. Sin rango, `HEAD`. Los commits de merge no se miran. |
| `star lint branch <rama>`   | El nombre. Con `--into <base>`, también el destino del PR: nunca `main`, siempre la base.          |
| `star lint title <título>`  | El título de un PR, con la regla de un commit. Con `--author <login>`.                             |
| `star lint changes <rango>` | Los archivos que cambian. Con `--branch <rama>`; sin eso, la rama actual.                          |

En un PR, `lint branch --into` deja pasar las ramas `dependabot/…`.

```yaml
# .github/workflows/conventions.yml
name: Conventions

on:
  pull_request:

permissions:
  contents: read

jobs:
  conventions:
    name: Commits and branch
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          # lint commits compara contra la base: hace falta la historia.
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version-file: package.json
      - run: bun install --frozen-lockfile
      - name: Commit messages
        run: bun node_modules/@starless-org/star/src/cli.ts lint commits "$BASE_SHA..$HEAD_SHA"
        env:
          BASE_SHA: ${{ github.event.pull_request.base.sha }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
      - name: Branch name
        run: bun node_modules/@starless-org/star/src/cli.ts lint branch "$HEAD_REF" --into "$BASE_REF"
        env:
          HEAD_REF: ${{ github.head_ref }}
          BASE_REF: ${{ github.base_ref }}
```

Los nombres de ramas y los títulos los escribe quien abre el PR: pásalos por `env`, nunca interpolados dentro de `run:`.

### Una app que ya tenía historia

star no exige el pasado. Si hay commits viejos que no cumplen, dilo en el `package.json`:

```json
{
  "star": {
    "lint": {
      "since": "<sha desde el que rige la regla>",
      "skip": ["<sha de un commit suelto>"]
    }
  }
}
```

`since` deja fuera ese commit y sus ancestros. En `skip`, cada sha necesita al menos 7 caracteres.

## El título del PR

El repo hace squash desde el título y la descripción, así que el título es el asunto del commit que llega a la base ([decisión 18](../decisiones.md)). Ningún hook lo ve, porque se escribe en GitHub.

[`star init github`](arrancar-un-repo.md) escribe `.github/workflows/pr-title.yml`, que corre `star lint title` también cuando se edita el título. Le pasa el autor: a un PR de Dependabot no se le revisa el largo, que no deja acortar. Ese workflow usa `bunx star` después de `bun install --frozen-lockfile`, en un runner donde star ya está instalado; en tu máquina y en tus scripts, llámalo siempre por su ruta.

Si tu app ya tiene ese archivo sin el autor, agrega `--author "$PR_AUTHOR"` y, en su `env`, `PR_AUTHOR: ${{ github.event.pull_request.user.login }}`.

## Lo que sólo cambia una release

<div class="note m"><p><strong>Llega con la versión que sigue a la 0.9.0.</strong> <code>star lint changes</code>, la clave <code>releaseOnly</code> y su revisión en <code>pre-push</code> no están en versiones anteriores.</p></div>

Una rama que no es `release/<versión>` no puede:

- Cambiar la versión de un manifiesto (`package.json`, también el de cada workspace, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`). El resto del archivo sí.
- Tocar los archivos de `releaseOnly`: rutas desde la raíz, o carpetas con `/` al final.
- Cambiar lo publicado de `CHANGELOG.md`: todo lo que no es `## [Sin publicar]`.

```json
{
  "star": {
    "releaseOnly": ["src/release-notes/"]
  }
}
```

Se compara contra el ancestro común con la base, así que lo que haya avanzado la base no cuenta. En el workflow de arriba, es un paso más:

```yaml
- name: Release-only changes
  run: bun node_modules/@starless-org/star/src/cli.ts lint changes "$BASE_SHA..$HEAD_SHA" --branch "$HEAD_REF"
  env:
    BASE_SHA: ${{ github.event.pull_request.base.sha }}
    HEAD_SHA: ${{ github.event.pull_request.head.sha }}
    HEAD_REF: ${{ github.head_ref }}
```

El `pre-push` corre la misma regla contra `origin/<base>`. Si la base del rango no está en el clon, `lint changes` revisa sólo el último commit y lo avisa.
