//! Feedback y crashes, armados para el relay (`templates/relay`).
//!
//! Este módulo solo **arma** el reporte. Mandarlo es decisión de la app, y la app le muestra a la
//! persona exactamente este texto antes ([`Report::preview`]): no hay telemetría escondida. Lo que
//! se arma no lleva nombre, correo ni rutas de usuario: las carpetas personales se tapan.

use serde::Serialize;

use crate::Channel;

/// El cuerpo más largo que el relay acepta es 62 000; se corta antes.
const BODY_LIMIT: usize = 60_000;
const TITLE_LIMIT: usize = 120;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReportKind {
    Crash,
    Bug,
    Idea,
    Other,
}

/// Dónde y con qué corre la app. Es todo lo que se agrega a lo que la persona escribe.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Context {
    pub app_version: String,
    pub channel: Channel,
    pub os: String,
    /// Los `id` de los componentes activos (sin nada de lo que hay dentro de ellos).
    pub components: Vec<String>,
}

impl Context {
    pub fn new(app_version: &str, channel: Channel, os: &str) -> Context {
        Context {
            app_version: app_version.to_string(),
            channel,
            os: os.to_string(),
            components: Vec::new(),
        }
    }

    pub fn with_components(mut self, ids: &[&str]) -> Context {
        self.components = ids.iter().map(|id| (*id).to_string()).collect();
        self
    }

    fn lines(&self) -> String {
        let components = if self.components.is_empty() {
            "-".to_string()
        } else {
            self.components.join(", ")
        };
        format!(
            "- version: {}\n- channel: {}\n- os: {}\n- components: {components}",
            self.app_version, self.channel, self.os
        )
    }
}

/// Un fallo de un componente.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Crash {
    /// El `id` del componente que falló: el relay lo etiqueta en el issue.
    pub component: String,
    pub message: String,
    /// Archivo y línea del pánico, si se conocen.
    pub location: Option<String>,
    pub backtrace: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Report {
    pub kind: ReportKind,
    pub title: String,
    pub body: String,
    pub version: String,
    /// Solo en un crash: el mismo pánico da el mismo valor y el relay lo agrupa en un issue.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
    /// Solo en un crash: el componente que falló.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub component: Option<String>,
}

impl Report {
    /// Lo que la persona escribió, más el contexto.
    pub fn feedback(kind: ReportKind, title: &str, message: &str, ctx: &Context) -> Report {
        let body = format!("{}\n\n---\n{}", scrub(message.trim()), ctx.lines());
        Report {
            kind,
            title: cut(title.trim(), TITLE_LIMIT),
            body: cut(&body, BODY_LIMIT),
            version: ctx.app_version.clone(),
            signature: None,
            component: None,
        }
    }

    pub fn crash(crash: &Crash, ctx: &Context) -> Report {
        let message = scrub(crash.message.trim());
        let location = crash.location.as_deref().map(scrub);
        let mut body = format!("**{}** failed: {message}", crash.component);
        if let Some(location) = &location {
            body.push_str(&format!("\n\nat `{location}`"));
        }
        if let Some(trace) = &crash.backtrace {
            body.push_str(&format!("\n\n```\n{}\n```", scrub(trace.trim())));
        }
        body.push_str(&format!("\n\n---\n{}", ctx.lines()));
        let first_line = message.lines().next().unwrap_or("");
        Report {
            kind: ReportKind::Crash,
            title: cut(
                &format!("Crash in {}: {first_line}", crash.component),
                TITLE_LIMIT,
            ),
            body: cut(&body, BODY_LIMIT),
            version: ctx.app_version.clone(),
            signature: Some(signature(&crash.component, location.as_deref(), &message)),
            component: Some(crash.component.clone()),
        }
    }

    /// El JSON que va al relay.
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("a report always serializes")
    }

    /// Lo mismo, legible: lo que se le muestra a la persona antes de mandar.
    pub fn preview(&self) -> String {
        serde_json::to_string_pretty(self).expect("a report always serializes")
    }
}

/// La firma de un crash: 16 dígitos hexadecimales (FNV-1a de 64 bits) de dónde y qué.
pub fn signature(component: &str, location: Option<&str>, message: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in component
        .bytes()
        .chain(*b"|")
        .chain(location.unwrap_or("").bytes())
        .chain(*b"|")
        .chain(message.bytes())
    {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{hash:016x}")
}

fn cut(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_string();
    }
    text.chars().take(max).collect()
}

/// Tapa la carpeta personal en las rutas (`C:\Users\ana\…` → `C:\Users\<user>\…`).
pub fn scrub(text: &str) -> String {
    const MARKERS: [&str; 4] = ["\\users\\", "/users/", "/home/", "\\home\\"];
    let lower = text.to_ascii_lowercase();
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    while at < text.len() {
        let found = MARKERS
            .iter()
            .filter_map(|m| lower[at..].find(m).map(|i| (at + i, m.len())))
            .min();
        let Some((start, len)) = found else {
            out.push_str(&text[at..]);
            break;
        };
        let name_start = start + len;
        out.push_str(&text[at..name_start]);
        let name_len = text[name_start..]
            .find(['\\', '/', '"', '\'', '\n', '\r'])
            .unwrap_or(text.len() - name_start);
        if name_len > 0 {
            out.push_str("<user>");
        }
        at = name_start + name_len;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ctx() -> Context {
        Context::new("0.2.0", Channel::Beta, "windows 11").with_components(&["dock"])
    }

    #[test]
    fn user_folders_are_hidden_even_with_spaces_in_the_name() {
        assert_eq!(
            scrub(r"C:\Users\Ana María\AppData\x.rs"),
            r"C:\Users\<user>\AppData\x.rs"
        );
    }

    #[test]
    fn scrub_handles_several_paths_and_any_case() {
        assert_eq!(
            scrub("a C:\\USERS\\bob\\x y /home/eve/z"),
            "a C:\\USERS\\<user>\\x y /home/<user>/z"
        );
        assert_eq!(scrub("sin rutas"), "sin rutas");
        assert_eq!(scrub(r"C:\Users\"), r"C:\Users\");
    }

    #[test]
    fn feedback_carries_the_text_and_the_context_and_nothing_else() {
        let r = Report::feedback(
            ReportKind::Idea,
            " Más temas ",
            "Quisiera un tema oscuro.",
            &ctx(),
        );
        assert_eq!(r.title, "Más temas");
        assert!(r.body.starts_with("Quisiera un tema oscuro."));
        assert!(r.body.contains("- components: dock"));
        assert!(r.body.contains("- channel: beta"));
        assert_eq!(r.version, "0.2.0");
        assert!(r.signature.is_none() && r.component.is_none());
        let json = r.to_json();
        assert!(json.contains("\"kind\":\"idea\"") && !json.contains("signature"));
    }

    #[test]
    fn a_crash_names_its_component_and_has_a_stable_signature() {
        let crash = Crash {
            component: "dock".into(),
            message: "index out of bounds".into(),
            location: Some(r"C:\Users\ana\code\dock.rs:12:5".into()),
            backtrace: None,
        };
        let a = Report::crash(&crash, &ctx());
        let b = Report::crash(
            &crash,
            &Context::new("0.3.0", Channel::Stable, "windows 11"),
        );
        assert_eq!(a.component.as_deref(), Some("dock"));
        assert_eq!(a.title, "Crash in dock: index out of bounds");
        assert_eq!(
            a.signature, b.signature,
            "el mismo pánico agrupa entre versiones"
        );
        let signature = a.signature.unwrap();
        assert_eq!(signature.len(), 16);
        assert!(
            signature
                .chars()
                .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
        );
        assert!(!a.body.contains("ana"), "{}", a.body);
    }

    #[test]
    fn two_different_panics_do_not_share_a_signature() {
        assert_ne!(
            signature("dock", Some("a.rs:1"), "x"),
            signature("dock", Some("a.rs:2"), "x")
        );
        assert_ne!(signature("dock", None, "x"), signature("files", None, "x"));
    }

    #[test]
    fn long_texts_are_cut_to_what_the_relay_accepts() {
        let long = "a".repeat(100_000);
        let r = Report::feedback(ReportKind::Bug, &long, &long, &ctx());
        assert_eq!(r.title.chars().count(), 120);
        assert_eq!(r.body.chars().count(), 60_000);
    }

    #[test]
    fn the_preview_is_what_goes_out() {
        let r = Report::feedback(ReportKind::Other, "t", "m", &ctx());
        let sent: serde_json::Value = serde_json::from_str(&r.to_json()).unwrap();
        let shown: serde_json::Value = serde_json::from_str(&r.preview()).unwrap();
        assert_eq!(sent, shown);
    }
}
