//! De dónde se baja cada archivo. La red entra por [`Transport`]; acá solo se decide qué URL pedir.

use serde::Deserialize;

use crate::{Channel, Error};

/// Lo único que el cliente le pide al mundo. [`crate::http::Ureq`] es la de verdad; los tests usan
/// un doble.
pub trait Transport {
    /// GET. Un estado que no sea 2xx es `Err(Error::Status(_))`. Un cuerpo que pasa de `limit`
    /// bytes es `Err(Error::TooLarge(limit))`.
    fn get(&self, url: &str, limit: usize) -> Result<Vec<u8>, Error>;

    /// POST de un JSON. Devuelve el cuerpo de la respuesta.
    fn post_json(&self, url: &str, body: &str) -> Result<String, Error>;
}

/// `owner/name` de una repo de GitHub con releases.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Repo(pub String);

#[derive(Deserialize)]
struct Release {
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
}

impl Repo {
    /// La URL del archivo `name` en la release del canal.
    ///
    /// Estable: `releases/latest`, que GitHub nunca apunta a una prerelease. Beta: la primera
    /// release publicada de la lista (la más nueva, prerelease incluida) que tenga ese archivo.
    pub fn asset_url(
        &self,
        transport: &dyn Transport,
        channel: Channel,
        name: &str,
    ) -> Result<String, Error> {
        match channel {
            Channel::Stable => Ok(format!(
                "https://github.com/{}/releases/latest/download/{name}",
                self.0
            )),
            Channel::Beta => {
                let url = format!(
                    "https://api.github.com/repos/{}/releases?per_page=10",
                    self.0
                );
                let body = transport.get(&url, 2 * 1024 * 1024)?;
                newest_asset(&body, name)
            }
        }
    }
}

fn newest_asset(releases_json: &[u8], name: &str) -> Result<String, Error> {
    let releases: Vec<Release> = serde_json::from_slice(releases_json)
        .map_err(|e| Error::Parse(format!("release list: {e}")))?;
    releases
        .into_iter()
        .filter(|r| !r.draft)
        .flat_map(|r| r.assets)
        .find(|a| a.name == name)
        .map(|a| a.browser_download_url)
        .ok_or(Error::Status(404))
}

#[cfg(test)]
pub(crate) mod fake {
    use std::{cell::RefCell, collections::HashMap};

    use super::*;

    /// Un servidor de mentira: responde por URL y anota qué le pidieron.
    #[derive(Default)]
    pub struct Fake {
        pub files: HashMap<String, Vec<u8>>,
        pub asked: RefCell<Vec<String>>,
        pub posted: RefCell<Vec<(String, String)>>,
        pub reply: String,
    }

    impl Fake {
        pub fn with(mut self, url: &str, body: &[u8]) -> Fake {
            self.files.insert(url.to_string(), body.to_vec());
            self
        }
    }

    impl Transport for Fake {
        fn get(&self, url: &str, limit: usize) -> Result<Vec<u8>, Error> {
            self.asked.borrow_mut().push(url.to_string());
            let body = self.files.get(url).ok_or(Error::Status(404))?;
            if body.len() > limit {
                return Err(Error::TooLarge(limit));
            }
            Ok(body.clone())
        }

        fn post_json(&self, url: &str, body: &str) -> Result<String, Error> {
            self.posted
                .borrow_mut()
                .push((url.to_string(), body.to_string()));
            Ok(self.reply.clone())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{fake::Fake, *};

    const RELEASES: &str = r#"[
        { "draft": true,  "assets": [{ "name": "latest.json", "browser_download_url": "https://x/draft" }] },
        { "draft": false, "prerelease": true, "assets": [{ "name": "latest.json", "browser_download_url": "https://x/beta" }] },
        { "draft": false, "assets": [{ "name": "latest.json", "browser_download_url": "https://x/stable" }] }
    ]"#;

    #[test]
    fn stable_points_at_the_latest_release_without_asking_anything() {
        let fake = Fake::default();
        let url = Repo("o/r".into())
            .asset_url(&fake, Channel::Stable, "latest.json")
            .unwrap();
        assert_eq!(
            url,
            "https://github.com/o/r/releases/latest/download/latest.json"
        );
        assert!(fake.asked.borrow().is_empty());
    }

    #[test]
    fn beta_takes_the_newest_published_release_even_a_prerelease() {
        let fake = Fake::default().with(
            "https://api.github.com/repos/o/r/releases?per_page=10",
            RELEASES.as_bytes(),
        );
        let url = Repo("o/r".into())
            .asset_url(&fake, Channel::Beta, "latest.json")
            .unwrap();
        assert_eq!(url, "https://x/beta");
    }

    #[test]
    fn beta_skips_releases_without_the_file_and_drafts() {
        let only_draft = br#"[{ "draft": true, "assets": [{ "name": "latest.json", "browser_download_url": "d" }] }]"#;
        assert_eq!(
            newest_asset(only_draft, "latest.json"),
            Err(Error::Status(404))
        );
        assert!(newest_asset(b"[]", "latest.json").is_err());
        assert!(matches!(newest_asset(b"nope", "x"), Err(Error::Parse(_))));
    }
}
