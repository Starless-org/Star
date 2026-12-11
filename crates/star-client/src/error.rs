use std::fmt;

/// Todo lo que puede salir mal. Los mensajes son técnicos y en inglés: la app los envuelve en su
/// propio texto para la persona.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    /// No se pudo hablar con el servidor.
    Network(String),
    /// El servidor contestó, pero con un estado que no sirve (404, 429…).
    Status(u16),
    /// Lo recibido no se entiende.
    Parse(String),
    /// La firma no corresponde: el archivo no es el que firmó la llave de la app.
    Signature(String),
    /// Disco: crear la carpeta, escribir el instalador.
    Io(String),
    /// El archivo de control es de un formato más nuevo que este cliente.
    UnsupportedControl(u32),
    /// Lo recibido pasa del tope que el cliente acepta.
    TooLarge(usize),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Network(why) => write!(f, "network error: {why}"),
            Error::Status(code) => write!(f, "the server answered {code}"),
            Error::Parse(why) => write!(f, "cannot read the response: {why}"),
            Error::Signature(why) => write!(f, "invalid signature: {why}"),
            Error::Io(why) => write!(f, "disk error: {why}"),
            Error::UnsupportedControl(schema) => {
                write!(f, "control file schema {schema} is newer than this client")
            }
            Error::TooLarge(limit) => write!(f, "the response is over {limit} bytes"),
        }
    }
}

impl std::error::Error for Error {}
