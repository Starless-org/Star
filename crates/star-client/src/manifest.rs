//! `latest.json`: el mismo formato que escribe `tauri-action`, para que `star release check` revise
//! igual una app Tauri y una nativa.

use std::collections::BTreeMap;

use semver::Version;
use serde::Deserialize;

use crate::Error;

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
pub struct Entry {
    pub url: String,
    /// El contenido del `.sig` del instalador (minisign en base64, como lo deja Tauri).
    pub signature: String,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
pub struct Manifest {
    pub version: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub platforms: BTreeMap<String, Entry>,
}

impl Manifest {
    pub fn parse(bytes: &[u8]) -> Result<Manifest, Error> {
        serde_json::from_slice(bytes).map_err(|e| Error::Parse(format!("latest.json: {e}")))
    }

    /// La versión, con o sin `v` adelante.
    pub fn version(&self) -> Result<Version, Error> {
        parse_version(&self.version)
    }

    /// La entrada de una plataforma (`windows-x86_64`).
    pub fn entry(&self, platform: &str) -> Option<&Entry> {
        self.platforms.get(platform)
    }
}

pub(crate) fn parse_version(text: &str) -> Result<Version, Error> {
    Version::parse(text.trim().trim_start_matches('v'))
        .map_err(|e| Error::Parse(format!("version \"{text}\": {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r###"{
        "version": "v0.2.0",
        "notes": "## 0.2.0\n- algo",
        "pub_date": "2026-12-11T00:00:00Z",
        "platforms": {
            "windows-x86_64": { "url": "https://x/StarWind-0.2.0-setup.exe", "signature": "c2ln" }
        }
    }"###;

    #[test]
    fn reads_the_format_tauri_action_writes() {
        let manifest = Manifest::parse(SAMPLE.as_bytes()).unwrap();
        assert_eq!(manifest.version().unwrap(), Version::new(0, 2, 0));
        assert_eq!(manifest.entry("windows-x86_64").unwrap().signature, "c2ln");
        assert!(manifest.entry("linux-x86_64").is_none());
        assert!(manifest.notes.starts_with("## 0.2.0"));
    }

    #[test]
    fn a_manifest_without_a_version_is_refused() {
        assert!(Manifest::parse(b"{}").is_err());
        assert!(Manifest::parse(b"no es json").is_err());
    }

    #[test]
    fn betas_compare_below_their_release() {
        assert!(parse_version("0.7.0-beta.2").unwrap() > parse_version("0.7.0-beta.1").unwrap());
        assert!(parse_version("0.7.0").unwrap() > parse_version("0.7.0-beta.9").unwrap());
        assert!(parse_version("0.7").is_err());
    }
}
