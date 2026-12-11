use std::fmt;

/// De dónde vienen las actualizaciones.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Channel {
    /// Solo las releases estables: la última que GitHub llama `latest`.
    #[default]
    Stable,
    /// La release más nueva de todas, prerelease incluida. Quien la elige sigue recibiendo las
    /// estables cuando son más nuevas que su beta.
    Beta,
}

impl Channel {
    pub fn parse(text: &str) -> Option<Channel> {
        match text.trim().to_ascii_lowercase().as_str() {
            "stable" | "estable" => Some(Channel::Stable),
            "beta" => Some(Channel::Beta),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Channel::Stable => "stable",
            Channel::Beta => "beta",
        }
    }
}

impl fmt::Display for Channel {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_both_spellings_and_rejects_the_rest() {
        assert_eq!(Channel::parse("stable"), Some(Channel::Stable));
        assert_eq!(Channel::parse(" Estable "), Some(Channel::Stable));
        assert_eq!(Channel::parse("BETA"), Some(Channel::Beta));
        assert_eq!(Channel::parse("nightly"), None);
        assert_eq!(Channel::default().to_string(), "stable");
    }
}
