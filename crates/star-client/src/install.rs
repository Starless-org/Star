//! Lanzar el instalador descargado, sin ventanas y sin esperar a que termine.
//!
//! El instalador de la app tiene que cerrar la app que lo lanzó, reemplazar sus archivos y volver a
//! abrirla: el cliente solo lo arranca y deja que la app se cierre.

use std::path::Path;

use crate::Error;

/// Lanza `installer` con `args` (por ejemplo `["--silent"]`) y no espera. Sin consola, y con la
/// entrada y las salidas estándar en nulo: el instalador no se queda atado a quien lo lanzó.
pub fn launch(installer: &Path, args: &[&str]) -> Result<(), Error> {
    let mut command = std::process::Command::new(installer);
    command
        .args(args)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        command.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
    }
    command
        .spawn()
        .map(drop)
        .map_err(|e| Error::Io(format!("{}: {e}", installer.display())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_installer_is_an_error_not_a_panic() {
        assert!(matches!(
            launch(Path::new("no-existe-este-instalador.exe"), &["--silent"]),
            Err(Error::Io(_))
        ));
    }
}
