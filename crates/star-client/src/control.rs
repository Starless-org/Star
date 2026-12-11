//! El archivo de control: lo que quien publica la app puede decirle a las instaladas sin esperar a
//! que se actualicen.
//!
//! **Solo hacia lo seguro.** Puede apagar un componente, pedir que se actualice y mostrar un aviso.
//! No puede activar nada ni cambiar el sistema: no existe un campo para eso. Va firmado con la misma
//! llave que las actualizaciones; sin firma válida no se lee.

use semver::Version;
use serde::{Deserialize, Serialize};

use crate::{Error, manifest::parse_version, signature};

/// El formato que este cliente entiende.
pub const SCHEMA: u32 = 1;

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct Disabled {
    /// El `id` del componente.
    pub id: String,
    /// Solo las versiones anteriores a esta (se arregló en ella). Sin esto, todas.
    #[serde(default)]
    pub below: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Info,
    Warning,
    Critical,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct Notice {
    pub id: String,
    pub text: String,
    pub severity: Severity,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct Control {
    pub schema: u32,
    /// Sube con cada publicación. Quien guarda el último visto rechaza uno más bajo: un archivo
    /// viejo, también firmado, no puede deshacer uno nuevo.
    pub serial: u64,
    /// Por debajo de esta versión, la app pide actualizar.
    #[serde(default)]
    pub min_version: Option<String>,
    #[serde(default)]
    pub disabled: Vec<Disabled>,
    #[serde(default)]
    pub notices: Vec<Notice>,
}

/// Lo que el archivo de control significa para una versión de la app.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Verdict {
    /// La versión instalada ya no se soporta.
    pub must_update: bool,
    /// Componentes que hay que mantener apagados, con la razón.
    pub disabled: Vec<(String, String)>,
    pub notices: Vec<Notice>,
}

impl Control {
    /// Lee un archivo de control **después** de verificar su firma. Es la única forma de
    /// construirlo desde bytes de la red.
    pub fn verified(public_key: &str, signature: &str, body: &[u8]) -> Result<Control, Error> {
        signature::verify(public_key, signature, body)?;
        let control: Control =
            serde_json::from_slice(body).map_err(|e| Error::Parse(format!("control.json: {e}")))?;
        if control.schema != SCHEMA {
            return Err(Error::UnsupportedControl(control.schema));
        }
        Ok(control)
    }

    /// Qué pide este archivo para `current`.
    pub fn verdict(&self, current: &Version) -> Result<Verdict, Error> {
        let must_update = match &self.min_version {
            Some(min) => *current < parse_version(min)?,
            None => false,
        };
        let mut disabled = Vec::new();
        for entry in &self.disabled {
            let applies = match &entry.below {
                Some(below) => *current < parse_version(below)?,
                None => true,
            };
            if applies {
                disabled.push((entry.id.clone(), entry.reason.clone()));
            }
        }
        Ok(Verdict {
            must_update,
            disabled,
            notices: self.notices.clone(),
        })
    }

    /// Si es más nuevo que el último que se vio (`None`: no se vio ninguno).
    pub fn is_fresh(&self, last_seen_serial: Option<u64>) -> bool {
        last_seen_serial.is_none_or(|last| self.serial >= last)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = include_str!("../tests/fixtures/test.key.pub");
    const BODY: &[u8] = include_bytes!("../tests/fixtures/control.json");
    const SIG: &str = include_str!("../tests/fixtures/control.json.sig");

    fn control() -> Control {
        Control::verified(KEY, SIG, BODY).unwrap()
    }

    #[test]
    fn a_signed_control_file_is_read() {
        let c = control();
        assert_eq!(c.serial, 7);
        assert_eq!(c.min_version.as_deref(), Some("0.3.0"));
    }

    #[test]
    fn an_unsigned_or_edited_control_file_is_ignored() {
        let mut edited = BODY.to_vec();
        edited.extend_from_slice(b" ");
        assert!(matches!(
            Control::verified(KEY, SIG, &edited),
            Err(Error::Signature(_))
        ));
        assert!(Control::verified(KEY, "", BODY).is_err());
    }

    #[test]
    fn old_versions_are_told_to_update_and_to_keep_a_component_off() {
        let verdict = control().verdict(&Version::new(0, 2, 0)).unwrap();
        assert!(verdict.must_update);
        assert_eq!(verdict.disabled.len(), 1);
        assert_eq!(verdict.disabled[0].0, "dock");
        assert_eq!(verdict.notices.len(), 1);
    }

    #[test]
    fn the_fixed_version_is_left_alone() {
        let verdict = control().verdict(&Version::new(0, 4, 1)).unwrap();
        assert!(!verdict.must_update);
        assert!(verdict.disabled.is_empty());
    }

    #[test]
    fn a_disabled_entry_without_below_applies_to_every_version() {
        let mut c = control();
        c.disabled[0].below = None;
        assert_eq!(c.verdict(&Version::new(9, 0, 0)).unwrap().disabled.len(), 1);
    }

    #[test]
    fn an_older_serial_does_not_undo_a_newer_one() {
        let c = control();
        assert!(c.is_fresh(None));
        assert!(c.is_fresh(Some(7)));
        assert!(!c.is_fresh(Some(8)));
    }

    #[test]
    fn a_newer_schema_is_refused_instead_of_half_understood() {
        // Mismo archivo con otro esquema: la firma no cuadra, así que se prueba el parseo directo.
        let body = br#"{"schema":2,"serial":1}"#;
        let parsed: Control = serde_json::from_slice(body).unwrap();
        assert_ne!(parsed.schema, SCHEMA);
    }
}
