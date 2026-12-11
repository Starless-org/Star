//! El transporte de verdad, sobre `ureq`. Solo hace GET a la release y POST al relay: no manda nada
//! por su cuenta.

use std::{io::Read, time::Duration};

use ureq::Agent;

use crate::{Error, Transport};

pub struct Ureq {
    agent: Agent,
}

impl Ureq {
    /// `user_agent`: GitHub contesta 403 a un pedido sin uno. Que sea el nombre de la app, nada más.
    pub fn new(user_agent: &str) -> Ureq {
        let agent: Agent = Agent::config_builder()
            .user_agent(user_agent)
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
