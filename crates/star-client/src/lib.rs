//! `star-client`: lo que una app nativa en Rust necesita de star después de instalada.
//!
//! Sin Tauri ni interfaz. La red, el disco y el lanzamiento del instalador entran por traits o por
//! argumentos, así que casi todo se prueba sin red. Qué hace cada pieza:
//!
//! - [`manifest`]: el `latest.json` de la release (el mismo formato que el de Tauri).
//! - [`signature`]: verifica una firma minisign, la de `tauri signer sign`.
//! - [`update`]: [`Client`], que revisa el canal, descarga y verifica un instalador.
//! - [`control`]: el archivo de control firmado (versión mínima, componentes apagados, avisos).
//! - [`report`]: feedback y crashes armados para el relay. Nunca se mandan solos.
//! - [`install`]: lanzar el instalador descargado en silencio.

pub mod channel;
pub mod control;
pub mod error;
pub mod install;
pub mod manifest;
pub mod report;
pub mod signature;
pub mod source;
pub mod update;

#[cfg(feature = "http")]
pub mod http;

pub use channel::Channel;
pub use control::{Control, Verdict};
pub use error::Error;
pub use report::{Context, Crash, Report, ReportKind};
pub use semver::Version;
pub use source::Transport;
pub use update::{Client, Update};
