//! Revisar si hay una versión nueva, bajarla y comprobar que la firmó la llave de la app.

use std::path::{Path, PathBuf};

use semver::Version;

use crate::{
    Channel, Control, Error,
    manifest::Manifest,
    signature,
    source::{Repo, Transport},
};

const MANIFEST_LIMIT: usize = 1024 * 1024;
const INSTALLER_LIMIT: usize = 512 * 1024 * 1024;

/// Una versión más nueva que la instalada, lista para bajar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Update {
    pub version: Version,
    /// "Qué hay de nuevo": las notas de la release, que son las del `CHANGELOG`.
    pub notes: String,
    pub url: String,
    pub signature: String,
}

impl Update {
    /// El nombre del archivo del instalador, sacado de la URL.
    pub fn file_name(&self) -> String {
        let name = self
            .url
            .split(['?', '#'])
            .next()
            .and_then(|path| path.rsplit('/').next())
            .unwrap_or("");
        // Nunca se escribe fuera de la carpeta de descarga, diga lo que diga la URL.
        let clean: String = name
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
            .collect();
        if clean.is_empty() || clean.starts_with('.') {
            format!("update-{}.exe", self.version)
        } else {
            clean
        }
    }
}

pub struct Client<T: Transport> {
    repo: Repo,
    /// La llave pública, como la escribe `star init updater` (base64 del `.pub`).
    public_key: String,
    /// `windows-x86_64`.
    platform: String,
    transport: T,
}

impl<T: Transport> Client<T> {
    pub fn new(
        repo: impl Into<String>,
        public_key: impl Into<String>,
        platform: impl Into<String>,
        transport: T,
    ) -> Client<T> {
        Client {
            repo: Repo(repo.into()),
            public_key: public_key.into(),
            platform: platform.into(),
            transport,
        }
    }

    pub fn transport(&self) -> &T {
        &self.transport
    }

    /// `Ok(None)`: ya tienes la última (o una más nueva, como una beta frente a la estable).
    pub fn check(&self, current: &Version, channel: Channel) -> Result<Option<Update>, Error> {
        let url = self
            .repo
            .asset_url(&self.transport, channel, "latest.json")?;
        let manifest = Manifest::parse(&self.transport.get(&url, MANIFEST_LIMIT)?)?;
        let version = manifest.version()?;
        if version <= *current {
            return Ok(None);
        }
        let entry = manifest.entry(&self.platform).ok_or_else(|| {
            Error::Parse(format!("latest.json has no entry for {}", self.platform))
        })?;
        Ok(Some(Update {
            version,
            notes: manifest.notes.clone(),
            url: entry.url.clone(),
            signature: entry.signature.clone(),
        }))
    }

    /// Baja el instalador a `dir`, comprueba su firma y devuelve la ruta. Un instalador con una
    /// firma que no es la de la llave de la app **nunca se escribe en disco**.
    pub fn download(&self, update: &Update, dir: &Path) -> Result<PathBuf, Error> {
        let bytes = self.transport.get(&update.url, INSTALLER_LIMIT)?;
        signature::verify(&self.public_key, &update.signature, &bytes)?;
        std::fs::create_dir_all(dir).map_err(|e| Error::Io(e.to_string()))?;
        let path = dir.join(update.file_name());
        std::fs::write(&path, bytes).map_err(|e| Error::Io(e.to_string()))?;
        Ok(path)
    }

    /// El archivo de control del canal, ya verificado. `Ok(None)`: la release no trae uno.
    pub fn control(&self, channel: Channel) -> Result<Option<Control>, Error> {
        let url = self
            .repo
            .asset_url(&self.transport, channel, "control.json")?;
        let body = match self.transport.get(&url, MANIFEST_LIMIT) {
            Ok(body) => body,
            Err(Error::Status(404)) => return Ok(None),
            Err(other) => return Err(other),
        };
        let sig_url = format!("{url}.sig");
        let sig = self.transport.get(&sig_url, MANIFEST_LIMIT)?;
        let sig =
            String::from_utf8(sig).map_err(|_| Error::Signature("the .sig is not text".into()))?;
        Control::verified(&self.public_key, &sig, &body).map(Some)
    }

    /// Manda un reporte al relay. La app es quien decide cuándo (y le muestra antes qué se manda).
    pub fn send_report(&self, relay: &str, report: &crate::Report) -> Result<String, Error> {
        let url = format!("{}/report", relay.trim_end_matches('/'));
        self.transport.post_json(&url, &report.to_json())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::source::fake::Fake;

    const KEY: &str = include_str!("../tests/fixtures/test.key.pub");
    const SIG: &str = include_str!("../tests/fixtures/setup.bin.sig");
    const DATA: &[u8] = include_bytes!("../tests/fixtures/setup.bin");
    const LATEST: &str = "https://github.com/o/r/releases/latest/download/latest.json";
    const INSTALLER: &str =
        "https://github.com/o/r/releases/download/v0.2.0/StarWind-0.2.0-setup.exe";

    fn manifest(version: &str) -> String {
        format!(
            r#"{{ "version": "{version}", "notes": "Novedades.", "platforms": {{ "windows-x86_64": {{ "url": "{INSTALLER}", "signature": "{}" }} }} }}"#,
            SIG.trim()
        )
    }

    fn client(fake: Fake) -> Client<Fake> {
        Client::new("o/r", KEY, "windows-x86_64", fake)
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("star-client-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn offers_a_newer_version_with_its_notes() {
        let c = client(Fake::default().with(LATEST, manifest("0.2.0").as_bytes()));
        let update = c
            .check(&Version::new(0, 1, 0), Channel::Stable)
            .unwrap()
            .unwrap();
        assert_eq!(update.version, Version::new(0, 2, 0));
        assert_eq!(update.notes, "Novedades.");
        assert_eq!(update.file_name(), "StarWind-0.2.0-setup.exe");
    }

    #[test]
    fn offers_nothing_when_up_to_date_or_ahead() {
        let c = client(Fake::default().with(LATEST, manifest("0.2.0").as_bytes()));
        assert_eq!(c.check(&Version::new(0, 2, 0), Channel::Stable), Ok(None));
        assert_eq!(c.check(&Version::new(0, 3, 0), Channel::Stable), Ok(None));
        // Una beta de la 0.2.0 sí se actualiza a la 0.2.0 estable.
        let beta = Version::parse("0.2.0-beta.3").unwrap();
        assert!(c.check(&beta, Channel::Stable).unwrap().is_some());
    }

    #[test]
    fn a_manifest_without_our_platform_is_an_error() {
        let linux_only = r#"{ "version": "9.0.0", "platforms": {} }"#;
        let c = client(Fake::default().with(LATEST, linux_only.as_bytes()));
        assert!(c.check(&Version::new(0, 1, 0), Channel::Stable).is_err());
    }

    #[test]
    fn download_writes_only_a_verified_installer() {
        let dir = scratch("download");
        let c = client(
            Fake::default()
                .with(LATEST, manifest("0.2.0").as_bytes())
                .with(INSTALLER, DATA),
        );
        let update = c
            .check(&Version::new(0, 1, 0), Channel::Stable)
            .unwrap()
            .unwrap();

        let path = c.download(&update, &dir).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), DATA);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_tampered_installer_is_never_written() {
        let dir = scratch("tampered");
        let mut bad = DATA.to_vec();
        bad.push(0);
        let c = client(
            Fake::default()
                .with(LATEST, manifest("0.2.0").as_bytes())
                .with(INSTALLER, &bad),
        );
        let update = c
            .check(&Version::new(0, 1, 0), Channel::Stable)
            .unwrap()
            .unwrap();

        assert!(matches!(
            c.download(&update, &dir),
            Err(Error::Signature(_))
        ));
        assert!(!dir.exists());
    }

    #[test]
    fn the_file_name_cannot_escape_the_folder() {
        let mut update = Update {
            version: Version::new(1, 0, 0),
            notes: String::new(),
            url: "https://x/a/..%2F..%2Fevil.exe?token=1".into(),
            signature: String::new(),
        };
        assert!(!update.file_name().contains(['/', '\\', '%']));
        update.url = "https://x/".into();
        assert_eq!(update.file_name(), "update-1.0.0.exe");
        update.url = "https://x/..".into();
        assert_eq!(update.file_name(), "update-1.0.0.exe");
    }

    #[test]
    fn a_missing_control_file_is_not_an_error() {
        let c = client(Fake::default());
        assert_eq!(c.control(Channel::Stable), Ok(None));
    }

    #[test]
    fn reports_go_to_the_relay_report_path() {
        let c = client(Fake::default());
        let ctx = crate::Context::new("0.2.0", Channel::Stable, "windows");
        let report =
            crate::Report::feedback(crate::ReportKind::Idea, "Más temas", "Quisiera…", &ctx);
        c.send_report("https://relay.example/", &report).unwrap();
        let posted = c.transport().posted.borrow();
        assert_eq!(posted[0].0, "https://relay.example/report");
        assert!(posted[0].1.contains("\"kind\":\"idea\""));
    }
}
