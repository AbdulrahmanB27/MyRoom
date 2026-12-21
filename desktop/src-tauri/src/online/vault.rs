//! Per-provider grants stay in LocalAppData. Only a DPAPI ciphertext is ever written to disk.
//! Disabling networking removes the independent consent flag. Disconnect also removes a grant.
use super::{Grant, Provider, Result};
use std::{
    fs,
    path::{Path, PathBuf},
    ptr,
};
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
};

const STORAGE: &str = "Could not save your online settings on this PC.";
const UNREADABLE: &str =
    "Could not read the saved connection. Disconnect this provider and reconnect it.";

fn transform(mut input: Vec<u8>, protect: bool) -> Result<Vec<u8>> {
    let data = CRYPT_INTEGER_BLOB {
        cbData: input.len().try_into().map_err(|_| STORAGE)?,
        pbData: input.as_mut_ptr(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // SAFETY: data borrows input for this call. DPAPI allocates the returned bytes with
    // LocalAlloc. Neither a machine-wide key nor a prompt is requested.
    unsafe {
        let ok = if protect {
            CryptProtectData(
                &data,
                ptr::null(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &data,
                ptr::null_mut(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        };
        if ok == 0 || output.pbData.is_null() {
            return Err(if protect { STORAGE } else { UNREADABLE });
        }
        let result = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(result)
    }
}

fn remove(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err(STORAGE),
    }
}

pub struct Vault(pub PathBuf);

impl Vault {
    pub fn enabled(&self) -> bool {
        fs::read(self.0.join("enabled")).is_ok_and(|flag| flag == b"yes")
    }

    pub fn enable(&self, enabled: bool) -> Result<()> {
        let path = self.0.join("enabled");
        if !enabled {
            return remove(&path);
        }
        fs::create_dir_all(&self.0).map_err(|_| STORAGE)?;
        fs::write(path, b"yes").map_err(|_| STORAGE)
    }

    fn file(&self, provider: Provider) -> PathBuf {
        self.0.join(format!("{}.dpapi", provider.name()))
    }

    pub fn forget(&self, provider: Provider) -> Result<()> {
        let file = self.file(provider);
        remove(&file)?;
        remove(&file.with_extension("tmp"))
    }

    pub fn read(&self, provider: Provider) -> Result<Option<Grant>> {
        let file = self.file(provider);
        let bytes = match fs::read(file) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Ok(bytes) if bytes.len() <= 128 * 1024 => bytes,
            _ => return Err(UNREADABLE),
        };
        let grant: Grant =
            serde_json::from_slice(&transform(bytes, false)?).map_err(|_| UNREADABLE)?;
        if grant.provider != provider {
            return Err(UNREADABLE);
        }
        Ok(Some(grant))
    }

    pub fn save(&self, grant: &Grant) -> Result<()> {
        let file = self.file(grant.provider);
        let temp = file.with_extension("tmp");
        let bytes = transform(serde_json::to_vec(grant).map_err(|_| STORAGE)?, true)?;
        fs::create_dir_all(&self.0).map_err(|_| STORAGE)?;
        fs::write(&temp, bytes).map_err(|_| STORAGE)?;
        fs::rename(temp, file).map_err(|_| STORAGE)
    }
}
