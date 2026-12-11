# star-client

Lo que una app nativa en Rust necesita de star después de instalada (decisión 33 de star):

| Pieza                 | Qué hace                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `Client::check`       | Lee `latest.json` del canal (estable o beta) y dice si hay una versión más nueva, con sus notas ("qué hay de nuevo") |
| `Client::download`    | Baja el instalador y **verifica su firma antes de escribirlo en disco**                                              |
| `install::launch`     | Lanza el instalador en silencio, sin esperar                                                                         |
| `Client::control`     | Lee `control.json` (firmado): versión mínima, componentes apagados a distancia, avisos                               |
| `Report` / `Crash`    | Arman el feedback y los crashes para el relay, sin nombre ni rutas de usuario                                        |
| `Client::send_report` | Manda un reporte al relay. La app decide cuándo, y antes le muestra a la persona `Report::preview`                   |

Sin Tauri ni interfaz. La red entra por el trait `Transport` (la de verdad es `http::Ureq`, con la
feature `http`, activa por defecto), así que casi todo se prueba sin red.

## Cómo se usa

```toml
[dependencies]
star-client = { git = "https://github.com/Starless-org/Star", tag = "v0.12.0" }
```

```rust
use star_client::{Channel, Client, Version, http::Ureq};

let client = Client::new(
    "Starless-org/Star-Wind",
    PUBLIC_KEY,            // el contenido del .pub que dejó `star init updater`, en base64
    "windows-x86_64",
    Ureq::new("star-wind"),
);
let current = Version::parse(env!("CARGO_PKG_VERSION")).unwrap();
if let Some(update) = client.check(&current, Channel::Stable)? {
    println!("{}: {}", update.version, update.notes);
    let installer = client.download(&update, &std::env::temp_dir().join("star-wind-update"))?;
    star_client::install::launch(&installer, &["--silent"])?;
}
```

## El archivo de control

`control.json`, junto a `latest.json` y con su `control.json.sig`:

```json
{
  "schema": 1,
  "serial": 7,
  "min_version": "0.3.0",
  "disabled": [{ "id": "dock", "below": "0.4.1", "reason": "Se congelaba en algunos monitores." }],
  "notices": [{ "id": "n1", "text": "Actualiza pronto.", "severity": "warning" }]
}
```

**Solo hacia lo seguro:** puede apagar un componente (de las versiones anteriores a `below`), pedir
actualizar y mostrar avisos. No existe un campo para activar algo ni para cambiar el sistema. Sin
firma válida, o con un `schema` que el cliente no conoce, se ignora. `serial` sube con cada
publicación: la app guarda el último que vio y rechaza uno más bajo.

## Las firmas

Son las de `tauri signer sign` (minisign): la llave y cada firma van en base64, como las deja Tauri.
Los tests verifican una firma hecha de verdad con esa CLI (`tests/fixtures`; la llave privada de
prueba no está en el repo).
