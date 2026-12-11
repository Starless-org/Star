//! Verificar firmas minisign. Las llaves y las firmas son las de `tauri signer`: un texto en base64
//! que, decodificado, es el archivo de minisign (`untrusted comment: …`).

use base64::{Engine, engine::general_purpose::STANDARD};
use minisign_verify::{PublicKey, Signature};

use crate::Error;

fn decode_text(base64: &str, what: &str) -> Result<String, Error> {
    let bytes = STANDARD
        .decode(base64.trim())
        .map_err(|e| Error::Signature(format!("{what} is not base64: {e}")))?;
    String::from_utf8(bytes).map_err(|_| Error::Signature(format!("{what} is not text")))
}

/// Comprueba que `data` está firmado por la llave `public_key`. Las dos van como las escribe Tauri
/// (el contenido del `.pub` y del `.sig`, en base64).
pub fn verify(public_key: &str, signature: &str, data: &[u8]) -> Result<(), Error> {
    let key = PublicKey::decode(&decode_text(public_key, "the public key")?)
        .map_err(|e| Error::Signature(format!("the public key is not valid: {e}")))?;
    let signature = Signature::decode(&decode_text(signature, "the signature")?)
        .map_err(|e| Error::Signature(format!("the signature is not valid: {e}")))?;
    // Tauri firma con minisign "legacy" o prehasheado según la versión: se aceptan las dos.
    key.verify(data, &signature, true)
        .map_err(|e| Error::Signature(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = include_str!("../tests/fixtures/test.key.pub");
    const SIG: &str = include_str!("../tests/fixtures/setup.bin.sig");
    const DATA: &[u8] = include_bytes!("../tests/fixtures/setup.bin");

    #[test]
    fn accepts_a_signature_made_by_tauri_signer() {
        verify(KEY, SIG, DATA).unwrap();
    }

    #[test]
    fn refuses_a_changed_file() {
        let mut changed = DATA.to_vec();
        changed[0] ^= 1;
        assert!(matches!(
            verify(KEY, SIG, &changed),
            Err(Error::Signature(_))
        ));
    }

    #[test]
    fn refuses_another_key() {
        // La llave de ejemplo de la documentación de minisign: no firmó este archivo.
        let other = STANDARD.encode(
            "untrusted comment: minisign public key E7620F1842B4E81F\n\
             RWQf6LRCGA9i53mlYecO4IzT51TGPpvWucNSCh1CBM0QTaLn73Y7GFO3\n",
        );
        assert!(matches!(
            verify(&other, SIG, DATA),
            Err(Error::Signature(_))
        ));
    }

    #[test]
    fn refuses_garbage() {
        assert!(verify("!!!", SIG, DATA).is_err());
        assert!(verify(KEY, "!!!", DATA).is_err());
        assert!(verify(KEY, &STANDARD.encode("hola"), DATA).is_err());
    }
}
