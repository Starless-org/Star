---
title: Arrancar un repo en GitHub
lead: Un comando deja el repo listo para que el primer PR ya cumpla la convención. Muestra el plan completo y pregunta antes.
section: guias
order: 5
---

## Antes de correrlo

- El repo ya creado en GitHub, y configurado como `origin` en tu clon. star no lo crea.
- [`gh`](https://cli.github.com) con sesión iniciada y permiso de admin en el repo.
- Un `package.json` con star [instalado](instalacion.md).

```bash
bun node_modules/@baironvillar/star/src/cli.ts init github
```

La base es `develop`, salvo que la [configuración](instalacion.md#configuración) diga otra. star muestra lo que va a hacer y pregunta una vez. Sin terminal donde contestar, hace falta `--yes`. Si todo está en orden, lo dice y no toca nada.

## Las ramas

| Cómo está `origin`                           | Qué hace                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Vacío, y tu rama no tiene commits            | Crea el commit `chore: start the repository` con los archivos de star, y empuja `main` y la base. |
| Tiene `main` y falta la base                 | Crea la base desde `main`.                                                                        |
| Tiene la base y falta `main`                 | Crea `main` desde el primer commit de la base.                                                    |
| Tiene las dos                                | No toca las ramas.                                                                                |
| No tiene ninguna, y tu rama ya tiene commits | Se detiene: primero empuja tu rama como la base.                                                  |

Para el último caso:

```bash
git push -u origin HEAD:develop
```

En un repo vacío, el commit inicial lleva sólo los archivos de star, aunque tengas otras cosas en el stage. Si tu rama local es otra, queda apuntando a ese commit, para que tu primer PR comparta historia con la base.

## Los archivos

| Archivo                            | Para qué                                                               |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `.github/workflows/pr-title.yml`   | Revisa el título de cada PR ([convenciones](hooks-y-convenciones.md)). |
| `.github/PULL_REQUEST_TEMPLATE.md` | La plantilla: la descripción es el cuerpo del commit en la base.       |

Sólo escribe los que faltan: uno que ya existe es de la app. El workflow del título tampoco se escribe si otro workflow ya lo revisa con star, llamado por su ruta (`…/cli.ts lint title`) o como `star lint title`.

## Los ajustes del repo

| Ajuste            | Queda            |
| ----------------- | ---------------- |
| Rama por defecto  | La base          |
| Squash and merge  | Habilitado       |
| Asunto del squash | El título del PR |
| Cuerpo del squash | La descripción   |
| Merge commit      | Deshabilitado    |
| Rebase and merge  | Deshabilitado    |

Después de cambiarlos, star los vuelve a leer. Si GitHub no guardó alguno, falla y dice cuál. El porqué está en las [decisiones 18, 19 y 20](../decisiones.md).

## Lo que queda por hacer

En un repo que ya tenía historia, los archivos quedan escritos sin commitear. Súbelos en un PR a la base:

```bash
git switch -c ci/star-github
```

Si estabas en `main` o en la base de un repo recién arrancado, cámbiate a una rama antes de commitear.

star init github tampoco hace esto:

- **Los hooks:** `star init hooks`, en cada clon.
- **El changelog:** `star init changelog`, si no tienes uno.
- **La CI de la app:** los tests y [`star lint commits` y `branch`](hooks-y-convenciones.md#en-la-ci).
- **El workflow de release:** para una [app web](app-web.md) o una [de escritorio](app-de-escritorio.md).
- **Secretos:** el del updater lo sube `star init updater`.
- **Protección de ramas:** no configura ninguna. Si proteges `main`, ten presente que `star release finish` la actualiza con un push, y fallará si la regla lo impide.

El workflow del título corre `bun install --frozen-lockfile`: el primer PR tiene que traer el `package.json` con star y su lockfile.

Para revisar cómo quedó:

```bash
bun node_modules/@baironvillar/star/src/cli.ts doctor
```
