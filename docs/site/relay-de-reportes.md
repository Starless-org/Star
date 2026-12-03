---
title: El relay de reportes
lead: Un Cloudflare Worker, en tu cuenta, que convierte los crashes y el feedback de tu app en issues de GitHub sin meter un token en la app.
section: guias
order: 6
---

## Qué es

Crear un issue requiere un token de GitHub, y un token dentro de una app lo puede sacar cualquiera. El relay lo guarda del lado del servidor: la app sólo conoce la dirección, que no es un secreto.

- Limita los reportes por dirección: 10 por hora, por defecto.
- Agrupa los crashes repetidos: si hay un issue abierto para ese crash, suma un comentario. Si está cerrado, abre uno nuevo.
- Pone las etiquetas `crash`, o `feedback` con `bug` o `idea`.
- No guarda los reportes: van directo a GitHub. En su almacenamiento quedan los contadores y qué issue corresponde a cada crash, con vencimiento.

<div class="note m"><p><strong>star entrega el relay, no el cliente.</strong> Armar el reporte, quitarle los datos personales, pedir permiso a la persona y mandarlo es trabajo de tu app. El relay no limpia nada. El plugin de Tauri que haría eso está en el <a href="../../ROADMAP.md">roadmap</a> y todavía no existe.</p></div>

## Copiarlo a la app

```bash
bun node_modules/@baironvillar/star/src/cli.ts init relay
```

Copia el Worker, sus tests, `wrangler.toml` y un README a `relay/`. El nombre sale del `productName` de Tauri o del `name` del `package.json`; con `--name <nombre>` lo eliges tú. El repo sale de `origin`; si no es de GitHub, completa `REPO` a mano. Si ya existe `relay/`, no toca nada.

Agrega los scripts que star te muestra:

```json
{
  "scripts": {
    "relay:test": "bun test relay",
    "relay:deploy": "bunx wrangler deploy --config relay/wrangler.toml"
  }
}
```

### Si la app usa Vite+

Los tests del relay importan `bun:test`: `vp test` no los puede cargar y `vp check` no encuentra sus tipos, así que la puerta falla. Sácalos de los dos en `vite.config.ts`, sumando a lo que ya tengas:

```ts
import { configDefaults, defineConfig } from "vite-plus";

export default defineConfig({
  lint: { ignorePatterns: ["relay/**/*.test.ts"] },
  test: { exclude: [...configDefaults.exclude, "relay/**"] },
});
```

`init relay` te muestra estas líneas al terminar; no edita tu configuración. Si tu `test.include` ya se limita a las carpetas de tus tests, la línea de `test` sobra. Corre `bun run relay:test` en la CI.

## Configurarlo

En `relay/wrangler.toml`:

| Clave        | Qué es                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `REPO`       | `dueño/repo` donde se crean los issues.                                                         |
| `APP`        | El nombre corto de la app. No lo cambies después de los primeros reportes: rompe la agrupación. |
| `RATE_LIMIT` | Reportes por dirección por hora.                                                                |
| `id` del KV  | El del almacenamiento `REPORTS`. No es secreto: se commitea.                                    |

El único secreto es `GITHUB_TOKEN`, y vive en Cloudflare.

## Desplegarlo

Lo hace quien es dueño del repo. El paso a paso, con la creación de las cuentas, está en `relay/README.md`, copiado a tu app ([la plantilla](../../templates/relay/README.md)). En resumen:

1. **Cuenta de Cloudflare** y un **token de grano fino** de GitHub, sólo para ese repo y con `Issues: Read and write`.

2. **Entra a Cloudflare:**

```bash
bunx wrangler login
```

3. **Crea el almacenamiento** y pega el id que imprime en `relay/wrangler.toml`:

```bash
bunx wrangler kv namespace create REPORTS --config relay/wrangler.toml
```

4. **Guarda el token.** Lo pide por la terminal: no va en archivos ni en el comando.

```bash
bunx wrangler secret put GITHUB_TOKEN --config relay/wrangler.toml
```

5. **Publica:**

```bash
bun run relay:deploy
```

6. **Crea las etiquetas** `crash`, `feedback`, `bug` e `idea` en el repo. Si GitHub las rechaza, el issue se crea igual, sin etiquetas.

## Cómo le llegan los reportes

La app hace `POST /report` con un JSON:

| Campo       | Qué es                                                                      |
| ----------- | --------------------------------------------------------------------------- |
| `kind`      | `crash`, `bug`, `idea` u `other`.                                           |
| `title`     | Hasta 200 caracteres.                                                       |
| `body`      | El reporte, ya sin datos personales, hasta 62 000 caracteres.               |
| `version`   | La versión de la app.                                                       |
| `signature` | Opcional, sólo en un crash: 16 caracteres hex, iguales para el mismo crash. |

Para probarlo:

```bash
curl -X POST https://<tu-relay>.workers.dev/report \
  -H "Content-Type: application/json" \
  -d '{"kind":"other","title":"Prueba del relay","body":"Funciona.","version":"0.0.0"}'
```

| Respuesta | Qué significa                                             |
| --------- | --------------------------------------------------------- |
| `201`     | Issue nuevo: `{ url, number, duplicate: false }`.         |
| `200`     | Se sumó a un crash que ya tenía issue: `duplicate: true`. |
| `400`     | El reporte no se acepta; `error` dice por qué.            |
| `404`     | La ruta no es `/report`.                                  |
| `405`     | El método no es `POST`.                                   |
| `429`     | Se pasó el límite por hora.                               |
| `502`     | GitHub falló.                                             |

<div class="note m"><p><strong>El relay no responde CORS.</strong> Llámalo desde el lado nativo de la app (Rust) o desde un servidor: un <code>fetch</code> con JSON desde el navegador o el webview a otro dominio queda bloqueado.</p></div>

## Decirle a la app dónde está

La app necesita la dirección del relay, sin `/report`. Guárdala como _variable_ del repo, no como secreto. En una [app de escritorio](app-de-escritorio.md#inputs-de-tauri-releaseyml) entra a la build por `build-env`. Deja un plan B si falla, como abrir GitHub en el navegador con el reporte precargado.

## Mantenerlo

| Qué pasa                   | Qué hacer                                                         |
| -------------------------- | ----------------------------------------------------------------- |
| El token vence o se filtra | Crea otro, revoca el viejo y vuelve a guardarlo con `secret put`. |
| Llega spam                 | Baja `RATE_LIMIT` y vuelve a publicar.                            |
| Cambias algo en `relay/`   | `bun run relay:test` y `bun run relay:deploy`.                    |

Para ver los pedidos en vivo:

```bash
bunx wrangler tail --config relay/wrangler.toml
```
