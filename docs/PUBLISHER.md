# Sign-in setup for MyRoom maintainers

This is a one-time publisher task for the Windows app. People who install MyRoom only choose **Sign in** and approve access in their browser. The app reads each registration at build time. Missing registrations appear as unavailable in Settings. A previous connection can still work until the provider requires new consent.

## Where the registrations stand (0.2.1, 2026-12-23)

- **Google**: External, in testing. Only listed test users can sign in, and their sign-ins usually expire after 7 days. Publishing the app lifts both.
- **Twitch**: registered as "MyRoom Desktop" ("MyRoom" was taken), public client. The redirect is an unused `https://localhost`, since sign-in uses the device flow.
- **Roblox**: unpublished, so at most 10 people can authorize it. Review needs a public demo video.
- **Microsoft**: not registered. The account needs an Entra directory first, so Microsoft To Do shows as unavailable.

## Configure a release

Use [MyRoom’s GitHub Actions variables](https://github.com/AbdulrahmanB27/MyRoom/settings/variables/actions) for each public client ID. For Google’s **Desktop app** credential only, enter the second value under [Actions secrets](https://github.com/AbdulrahmanB27/MyRoom/settings/secrets/actions). For a local build, set the same environment variables in the shell that runs `npm run desktop:build`.

| Provider | Build settings | Registration |
| --- | --- | --- |
| Google Calendar and Tasks, YouTube, Play Console | `MYROOM_GOOGLE_CLIENT_ID` and `MYROOM_GOOGLE_DESKTOP_SECRET` | [Google Cloud](https://console.cloud.google.com/auth/clients) → Desktop app |
| Microsoft To Do | `MYROOM_MICROSOFT_CLIENT_ID` | [Microsoft Entra](https://entra.microsoft.com/) → App registrations → Mobile and desktop applications |
| Twitch | `MYROOM_TWITCH_CLIENT_ID` | [Twitch developer console](https://dev.twitch.tv/console/apps) → Public client |
| Roblox | `MYROOM_ROBLOX_CLIENT_ID` | [Roblox Creator Dashboard](https://create.roblox.com/dashboard/credentials) → OAuth 2.0 app |

Every value built into the Windows executable can be recovered by its users. The GitHub secret keeps Google's installed-app value out of the repository and ordinary logs. **Never use a web client secret, service account key, account token or other confidential credential here.** The app uses browser authorization with PKCE, except for Twitch’s device flow. The current grants and refresh information are stored per Windows user.

### Google

1. Configure branding, support contact, audience and consent in Google Auth Platform. Enable Calendar API, Tasks API, YouTube Data API v3, YouTube Analytics API and Google Play Developer Reporting API.
2. Create a [Desktop app client](https://developers.google.com/identity/protocols/oauth2/native-app). Use the client ID and the associated installed-app credential above. MyRoom listens on a random local port on `127.0.0.1`. Each connection requests only the scopes listed for its provider in [online.json](../desktop/src-tauri/windows/online.json).
3. Use test users while developing. Complete applicable [OAuth verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) and publishing requirements before distributing to the public. Play Console users also need access to the selected app’s vitals.

### Microsoft and Twitch

For Microsoft, support the accounts you intend to serve, including personal accounts for Samsung Reminder. Register [the system browser redirect](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-app-registration) `http://localhost`. Add delegated `User.Read` and `Tasks.ReadWrite` permissions. MyRoom requests `offline_access` for refresh.

For Twitch, use a public client that supports [device code sign-in](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/). The broadcaster approves follower and subscription scopes. MyRoom validates linked sessions periodically when Online is enabled.

### Roblox and Todoist

[Register Roblox](https://create.roblox.com/docs/cloud/auth/oauth2-registration) as a public client using PKCE and `openid profile`. The redirect URI is `https://abdulrahmanb27.github.io/MyRoom/roblox-callback/`. Request publication for users outside the testing audience. Public game lookups work independently of this registration.

[Todoist](https://developer.todoist.com/api/v1/) supports a public Client ID Metadata Document. MyRoom uses [this document](https://abdulrahmanb27.github.io/MyRoom/oauth-client-metadata.json) as its client ID. No Todoist client secret is required.

The Pages callbacks receive a short-lived code and state. The browser clears the address bar and forwards those fields to a fixed local port, 13181 for Todoist or 13182 for Roblox. Only the Windows host has the verifier required to complete sign-in. Keep the callbacks free of external scripts, analytics and third-party assets. For a fork, update the site paths, metadata, allowed callback paths and Rust registration constants together.

### Instagram

Instagram Insights uses local reports. [Meta’s Instagram login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login/) calls for confidential credentials during the code exchange. Live Instagram sign-in would require a separate trusted server and a reviewed Meta app.

## Verify a release candidate

- Run `node --test tools/store/callback.test.mjs` and `npm run build:store`. Verify the metadata document and both callbacks are reachable on Pages before testing sign-in.
- In GitHub Actions, run **Release** manually against the tested commit to build an installer without publishing a tag.
- In a clean Windows profile, verify Online starts off. Sign in to each configured provider and test cancellation, consent, restart and disconnect. Keep real account information out of logs and screenshots.
- With a disposable list, link one item. Edit the local side, wait for sync, then edit the remote side. Edit both before the next pass and confirm that neither side is overwritten until you choose a copy. Repeat with the app window closed and MyRoom running in the tray.
- Validate permission denial, stale credentials, a disconnected network and an upgrade from an existing connection. Publish only the providers you have configured and disclose any outstanding live checks.
