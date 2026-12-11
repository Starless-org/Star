//! El transporte de verdad, sobre `ureq`. Solo hace GET a la release y POST al relay: no manda nada
//! por su cuenta.

use std::{io::Read, time::Duration};

use ureq::{
    Agent,
    tls::{TlsConfig, TlsProvider},
};

use crate::{Error, Transport};

pub struct Ureq {
    agent: Agent,
}

impl Ureq {
    /// `user_agent`: GitHub contesta 403 a un pedido sin uno. Que sea el nombre de la app, nada más.
    pub fn new(user_agent: &str) -> Ureq {
        let agent: Agent = Agent::config_builder()
            .user_agent(user_agent)
            // `ureq` usa rustls por defecto; acá está activa `native-tls` (SChannel en Windows) y,
            // sin pedirla, el primer https hace panic.
            .tls_config(
                TlsConfig::builder()
                    .provider(TlsProvider::NativeTls)
                    .build(),
            )
            .timeout_global(Some(Duration::from_secs(300)))
            .timeout_connect(Some(Duration::from_secs(15)))
            // Un 404 o un 429 se mira acá, no como un error de transporte.
            .http_status_as_error(false)
            .build()
            .into();
        Ureq { agent }
    }
}

impl Transport for Ureq {
    fn get(&self, url: &str, limit: usize) -> Result<Vec<u8>, Error> {
        let mut response = self
            .agent
            .get(url)
            .call()
            .map_err(|e| Error::Network(e.to_string()))?;
        let status = response.status().as_u16();
        if !(200..300).contains(&status) {
            return Err(Error::Status(status));
        }
        let mut body = Vec::new();
        // Un byte de más para saber si pasó del tope.
        response
            .body_mut()
            .as_reader()
            .take(limit as u64 + 1)
            .read_to_end(&mut body)
            .map_err(|e| Error::Network(e.to_string()))?;
        if body.len() > limit {
            return Err(Error::TooLarge(limit));
        }
        Ok(body)
    }

    fn post_json(&self, url: &str, body: &str) -> Result<String, Error> {
        let mut response = self
            .agent
            .post(url)
            .header("Content-Type", "application/json")
            .send(body)
            .map_err(|e| Error::Network(e.to_string()))?;
        let status = response.status().as_u16();
        if !(200..300).contains(&status) {
            return Err(Error::Status(status));
        }
        response
            .body_mut()
            .read_to_string()
            .map_err(|e| Error::Network(e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Con red de verdad: `cargo test -p star-client -- --ignored`. Un https tiene que contestar
    /// (404 incluido) y no hacer panic por el proveedor de TLS.
    #[test]
    #[ignore = "usa la red"]
    fn https_works_with_the_native_tls_provider() {
        let result =
            Ureq::new("star-client-test").get("https://github.com/Starless-org/Star", 1 << 20);
        assert!(
            result.is_ok() || matches!(result, Err(Error::Status(_))),
            "{result:?}"
        );
    }
}
