//! Provider registrations belong to the application build. Never use a web client's
//! credentials here. All values in a desktop executable are inherently public.
use super::Provider;

pub(super) const TODOIST_REDIRECT: &str =
    "https://abdulrahmanb27.github.io/MyRoom/todoist-callback/";
pub(super) const ROBLOX_REDIRECT: &str = "https://abdulrahmanb27.github.io/MyRoom/roblox-callback/";
const TODOIST_METADATA: &str = "https://abdulrahmanb27.github.io/MyRoom/oauth-client-metadata.json";

// Cargo tracks option_env! changes when deciding whether to rebuild. A running
// app cannot have its sign-in clients substituted via the process environment.
pub(super) const APP: Registrations = Registrations {
    google: option_env!("MYROOM_GOOGLE_CLIENT_ID"),
    google_desktop_secret: option_env!("MYROOM_GOOGLE_DESKTOP_SECRET"),
    microsoft: option_env!("MYROOM_MICROSOFT_CLIENT_ID"),
    twitch: option_env!("MYROOM_TWITCH_CLIENT_ID"),
    roblox: option_env!("MYROOM_ROBLOX_CLIENT_ID"),
};

#[derive(Clone, Copy, Default)]
pub(super) struct Registrations {
    pub google: Option<&'static str>,
    pub google_desktop_secret: Option<&'static str>,
    pub microsoft: Option<&'static str>,
    pub twitch: Option<&'static str>,
    pub roblox: Option<&'static str>,
}

pub(super) struct Registration {
    pub id: &'static str,
    /// Only Google's installed-app credentials include this field. Other providers
    /// use a public client with no client_secret parameter.
    pub desktop_secret: &'static str,
}

fn value(raw: Option<&'static str>) -> Option<&'static str> {
    raw.map(str::trim).filter(|v| {
        !v.is_empty()
            && v.len() <= 512
            && v.bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    })
}

impl Registrations {
    pub fn get(self, provider: Provider) -> Option<Registration> {
        let id = match provider {
            Provider::Google | Provider::Youtube | Provider::Play => {
                let id = value(self.google)?;
                let name = id.strip_suffix(".apps.googleusercontent.com")?;
                if name.is_empty() || name.contains('.') {
                    return None;
                }
                return Some(Registration {
                    id,
                    desktop_secret: value(self.google_desktop_secret)?,
                });
            }
            Provider::Microsoft => {
                let id = value(self.microsoft)?;
                if !id.split('-').map(str::len).eq([8, 4, 4, 4, 12])
                    || !id.bytes().all(|b| b == b'-' || b.is_ascii_hexdigit())
                {
                    return None;
                }
                id
            }
            Provider::Twitch => value(self.twitch)?,
            Provider::Roblox => {
                value(self.roblox).filter(|id| id.bytes().all(|c| c.is_ascii_digit()))?
            }
            // Todoist fetches the HTTPS client metadata itself and requires PKCE.
            Provider::Todoist => TODOIST_METADATA,
        };
        Some(Registration {
            id,
            desktop_secret: "",
        })
    }
}
