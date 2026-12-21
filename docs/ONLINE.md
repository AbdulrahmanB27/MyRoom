# Online services in MyRoom

Online access starts **off**. The Windows installer selects **Online connections** by default on first install and remembers the choice on upgrades. The installer makes the feature available. Only the switch in the app allows provider access.

## Connect on Windows

1. Open MyRoom on the Windows PC that holds the planner. Go to **Settings → Online services → Allow online connections**. If the option is unavailable, run the installer again with **Online connections** selected. A phone, the new-tab extension and the development server cannot manage these accounts.
2. Select **Connect** beside a service. MyRoom ships without shared API credentials. Use a registration you control or select a supported token option. Browser sign-in opens the provider’s site in your default browser. Leave MyRoom open while you approve it.
3. For events and tasks, use **Planner sync** below the accounts. For reports, open **Settings → Extension store**, install the creator tool and choose **Open**.

Keep secrets out of issues, extension JSON, screenshots and Git. Enter them only in the MyRoom account form or directly on the provider’s site. A manually supplied access token must be replaced when it expires.

## Google Calendar and Google Tasks

In a [Google Cloud project](https://console.cloud.google.com/), enable the **Google Calendar API** and **Google Tasks API**. Configure OAuth consent and add your account as a test user if the app is in testing. Create an [OAuth desktop app client](https://developers.google.com/identity/protocols/oauth2/native-app). Enter its client ID and secret in the Google Calendar & Tasks form. The browser returns to a temporary port on `127.0.0.1`.

The sign-in requests a profile identifier, calendar list access, calendar event access and Tasks access. This is a separate connection from YouTube. A manual access token needs those same scopes.

## Microsoft To Do

In [Microsoft Entra app registrations](https://entra.microsoft.com/), register an app that supports your account type. Select **Mobile and desktop applications** and add the [redirect URI](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url) `http://localhost`. Use Microsoft Graph delegated permissions `User.Read` and `Tasks.ReadWrite`. The sign-in also requests `offline_access` for refresh. Enter the application (client) ID in MyRoom.

### Samsung Reminder

On a supported Galaxy device, open Reminder settings and enable **Sync with Microsoft To Do**. Sign in with the same Microsoft account. Choose the To Do list for reminders and select that list in MyRoom. Use the **To Do** tab in Reminder for a test task. Samsung Cloud-only reminders stay separate. See [Microsoft’s Samsung Reminder guide](https://support.microsoft.com/en-us/todo/sync-microsoft-to-do-with-the-samsung-reminder-app).

## Todoist

The simplest option is a [Todoist personal API token](https://developer.todoist.com/api/v1/). Select **Personal API token** and paste it into MyRoom. For browser sign-in, register an OAuth app with the exact redirect `http://localhost:13181`. Enter its client ID and secret. The requested permission is `data:read_write`.

## Review and sync

1. Select a service, load the available calendars, lists or projects, choose one and select **Check changes**. This reads the selected collection. Use a small test list first.
2. Select one unlinked item to **import** or **export** a copy and link it. Select one on each side to **Link existing copies**. Matching titles alone never link items.
3. Check again after editing either side. **Sync changes** applies one-sided edits to the linked items shown. When both sides differ from the last agreed copy, review the fields and choose which copy to keep. Unresolved conflicts stay out of the batch.
4. **Unlink** leaves both originals intact. Deleting an item on either side pauses the link. MyRoom never sends a delete to a provider. For an interrupted copy, inspect both places before unlinking. If the new copy already exists, link the two existing items to avoid a duplicate.

Sync runs on demand. MyRoom rechecks changes and sends conditional updates where supported. Simultaneous writes are still possible in the interval between checking and saving, especially with Todoist or a second local window. Avoid editing the same item during a sync. If a batch stops, check again before continuing. Earlier successful changes may already have been saved.

| Source | Fields and limits |
| --- | --- |
| Google Calendar | Title, description and dates, including multi-day all-day events. Times display in the PC’s time zone. Use single events without guests. Timed events need a valid end time. Locked, recurring and special event types are skipped. |
| Google Tasks | Title, notes, due date and completion. Assigned tasks are skipped. A due date has no time of day. |
| Microsoft To Do | Title, plain-text notes, due date and completion. Recurring tasks and HTML notes are skipped. |
| Todoist | Title, description, due date and completion. Open tasks and the last 89 days of completions are considered. Repeating tasks and timed due dates are skipped. Export open tasks and reopen completed tasks before editing them. |

## Twitch

Install **Twitch Analytics**. Register a public client in the [Twitch developer console](https://dev.twitch.tv/console/apps). Enter the client ID and follow the [device sign-in](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/) in your browser. A manual user token also requires the matching client ID. The requested scopes are `moderator:read:followers` and `channel:read:subscriptions`.

Enter a public login name for follower totals, live viewers, category and recent broadcasts. **My creator report** adds [subscriptions and subscriber points](https://dev.twitch.tv/docs/api/reference/subscriptions) when the broadcaster has access. While enabled and linked, MyRoom [validates the Twitch session](https://dev.twitch.tv/docs/authentication/validate-tokens/) at startup and periodically, even if the report is closed.

## YouTube

Install **YouTube Stats**. For [public channels](https://developers.google.com/youtube/v3/docs/channels/list), enable **YouTube Data API v3** in a Google Cloud project and choose **API key for public stats**. Restrict the key to that API. Look up an @handle or channel ID for public subscribers, video count and channel views.

For **My creator report**, enable **YouTube Analytics API** as well. Set up a Google desktop OAuth client as above and use browser sign-in under YouTube. MyRoom requests `youtube.readonly` and `yt-analytics.readonly`. The [analytics report](https://developers.google.com/youtube/analytics/reference/reports/query) requests daily views, estimated watch minutes and net subscriber changes for 28 complete Pacific days. Recent data may be delayed.

## Storage and disconnecting

The native Windows host keeps sign-in material under `%LOCALAPPDATA%\MyRoom\online`, protected by Windows DPAPI for the current Windows user. Credentials stay outside extension definitions and planner backups. Imported items, linked identifiers and fingerprints of the last agreed values are planner data. Treat shared planners and backups as private. A shared planner can expose imported content to devices that already have access.

The creator widgets display only recent public figures in the current window. Opening a report or refreshing it requests data. Turning online connections off pauses provider access and leaves saved logins in place. **Disconnect** removes a login from this PC. Revoke access at the provider as well to invalidate its authorization. Existing planner items stay in place. The Wi-Fi sharing, update and weather controls are independent.

The v0.2.0 automated checks use simulated provider responses. Live OAuth consent, third-party account policies, real device sync and provider quotas require verification with your own accounts.
