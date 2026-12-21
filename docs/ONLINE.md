# Online services in MyRoom

## Sign in on Windows

Online access starts **off**. The Windows installer selects **Online connections** on first install and remembers your selection on upgrades. Run setup again with this component selected if it was left out.

1. Open **Settings → Online services** on the Windows PC that holds the planner. Turn on **Allow online connections**.
2. Choose **Sign in** beside an available service. Approve it in your browser on the same PC, then return to MyRoom. You do not need to create API credentials. If a provider says **Unavailable in this build**, it needs a [publisher registration](PUBLISHER.md). Existing connections from 0.2.0 remain usable until renewed access is required.
3. For Google Calendar, Google Tasks, Microsoft To Do or Todoist, use **Planner sync**. To see creator reports, install the corresponding extension in **Settings → Extension store** and choose **Open**.

A phone, the development server and a new-tab extension cannot manage the Windows accounts. For Todoist and Roblox the provider returns a single-use authorization code and state via MyRoom’s GitHub Pages callback before the local app completes sign-in. Access tokens and the code verifier stay out of Pages.

## Automatic sync and conflict review

- Select the service and load a calendar, list or project. **Check changes** previews it. Choose one item to import or export and link it, or choose a pair to **Link existing copies**. Matching titles alone never create a link.
- MyRoom checks approved links on the host PC about every five minutes while it runs, including in the tray. It checks again after a connection returns. Failed requests may take longer to retry. **Check now** lets you review the latest state.
- One-sided edits to shared fields sync in either direction. If both copies changed, MyRoom leaves them alone. Open **Review**, compare the fields and choose the copy to keep. Other eligible pairs can continue syncing.
- Links created by an earlier build, restored from a backup or changed externally can require approval on this PC. Use **Enable automatic sync** for matching copies. When the copies differ, review both before choosing a winner. Link approvals are kept separately from planner backups.
- **Unlink** keeps both copies. Deletion never propagates. A missing or unsupported item pauses the link. If a copy was interrupted, check both places before unlinking. Link the existing copies if the new item already exists.
- Turning Online off pauses sync. A write already accepted by a provider can still complete. MyRoom checks each pair again before writing. It saves an existing local item or link only if the reviewed record is still current. Remote writes use version checks where supported. A simultaneous edit on Todoist can still race with a write. Recheck before retrying an interrupted batch.

### Samsung Reminder

On a supported Galaxy device, open Reminder settings and enable **Sync with Microsoft To Do**. Sign in with the same Microsoft account. Choose the To Do list for reminders and select that list in MyRoom. Use the **To Do** tab in Reminder for a test task. Samsung Cloud-only reminders stay separate. See [Microsoft’s Samsung Reminder guide](https://support.microsoft.com/en-us/todo/sync-microsoft-to-do-with-the-samsung-reminder-app).

| Source | Fields and limits |
| --- | --- |
| Google Calendar | Title, description and dates, including multi-day all-day events. Times display in the PC’s time zone. Use single events without guests. Timed events need a valid end time. Locked, recurring and special event types are skipped. |
| Google Tasks | Title, notes, due date and completion. Assigned tasks are skipped. A due date has no time of day. |
| Microsoft To Do | Title, plain-text notes, due date and completion. Recurring tasks and HTML notes are skipped. |
| Todoist | Title, description, due date and completion. Open tasks and the last 89 days of completions are considered. Repeating tasks and timed due dates are skipped. Export open tasks and reopen completed tasks before editing them. An edit to a still-completed task pauses only that pair. |

## Twitch

Install **Twitch Analytics** and sign in to Twitch. Enter a login name to see public follower totals, live viewers, category and recent broadcasts. **My creator report** also requests [subscriptions and subscriber points](https://dev.twitch.tv/docs/api/reference/subscriptions) where available. With Online enabled, MyRoom [validates the linked Twitch session](https://dev.twitch.tv/docs/authentication/validate-tokens/) at startup and periodically.

## YouTube

Install **YouTube Stats** and sign in to YouTube. A public lookup accepts an @handle or channel ID for subscribers, videos and channel views. **My creator report** requests [analytics](https://developers.google.com/youtube/analytics/reference/reports/query) for 28 complete Pacific days, including views, watch time and net subscriber change. Recent data may be delayed.

## Roblox

Install **Roblox Creator Stats**. With Online enabled, paste a public roblox.com/games link or a numeric universe ID. Only the numeric ID is sent to Roblox. If a link fails, try the universe ID directly. **My experiences** uses the signed-in account to show public, individually owned experiences. Group experiences can be looked up by link. The report shows live players, visits and favorites. Private revenue and retention reports are outside this integration.

## Play

Install **Play Console Vitals**. Sign in to Google Play Console with an account that can access the apps. Choose **Load vitals** and select an app. The [Play Developer Reporting API](https://developers.google.com/play/developer/reporting/metricset-queries) supplies up to seven available daily crash and app-not-responding rates. These figures measure app reliability. They do not include sales or install counts.

## Instagram

Install **Instagram Insights** and choose a post-level CSV. **Download example** shows the recognized headings. Use the date order control for ambiguous slash dates. Preview the report, narrow the date range and compare reach, interactions and ranked posts. Choose **Save in MyRoom** only if you want it retained in planner data and available to its widget. Discard the preview or remove a saved report at any time. This works offline without connecting to Instagram. It does not refresh from Meta.

## Storage and disconnecting

The native Windows host keeps sign-in material under `%LOCALAPPDATA%\MyRoom\online`, protected by Windows DPAPI for the current Windows user. Credentials stay outside extension definitions and planner backups. Imported items, linked identifiers and fingerprints of the last agreed values are planner data. Treat shared planners and backups as private. A shared planner can expose imported content to devices that already have access.

Twitch and YouTube widgets keep recent public figures in the current window. An Instagram report saved to your planner can be included in backups and shared with paired devices. Opening a report or refreshing it requests data. Turning online connections off pauses provider access and leaves saved logins in place. **Disconnect** removes a login from this PC. Revoke access at the provider as well to invalidate its authorization. Existing planner items stay in place. The Wi-Fi sharing, update and weather controls are independent.
