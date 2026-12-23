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

Install **Twitch Analytics** and sign in to Twitch. It opens on your own channel. Enter a login name to see anyone else's.

- **Overview**: followers, live viewers, broadcasts, hours streamed and views per broadcast over 7, 30, 90 or 180 days, charted, with the upcoming stream schedule.
- **Broadcasts**: past broadcasts, highlights and uploads, sorted by date, views, views per hour or length. Charts show which weekdays and start times are watched most. Twitch deletes past broadcasts after 7 to 60 days, so older ones are missing.
- **Clips**: the most viewed clips of a period, when they were made and who made them.
- **Audience**, for your own channel only: new followers by day and weekday, and [subscriptions](https://dev.twitch.tv/docs/api/reference/#get-broadcaster-subscriptions) by tier, points and gifts. Twitch lists only current followers, so people who left are not counted. The list is read back about half a year, up to 1,000 followers.

With Online enabled, MyRoom [validates the linked Twitch session](https://dev.twitch.tv/docs/authentication/validate-tokens/) at startup and periodically.

## YouTube

Install **YouTube Stats** and sign in to YouTube. It opens on your own channel. An @handle or channel ID shows another channel's subscribers, views, videos and latest 30 uploads.

Your own report reads [analytics](https://developers.google.com/youtube/analytics/reference/reports/query) for 7, 28, 90 or 365 complete Pacific days: views, watch time, average view, subscribers gained and lost, likes, comments and shares. **Top videos** ranks the period's 25 most viewed. **Audience** shows how people found you, their countries, devices, ages and gender where YouTube has enough data. The latest day or two may be missing. The comparison with the previous period leaves out as many days there.

## Roblox

Install **Roblox Creator Stats**. With Online enabled, paste a public roblox.com/games link or a numeric universe ID. Only the numeric ID is sent to Roblox. If a link fails, try the universe ID directly. **My experiences** uses the signed-in account to show public, individually owned experiences. Group experiences can be looked up by link. The report shows live players, visits, favorites, the like rate, genre, server size and last update. It ranks your experiences and adds them up. Votes are read without your account. Private revenue and retention reports are outside this integration.

## Play

Install **Play Console Vitals**. Sign in to Google Play Console with an account that can access the apps. Pick an app and a period of 7, 28 or 90 days. The [Play Developer Reporting API](https://developers.google.com/play/developer/reporting/metricset-queries) supplies daily crash and app-not-responding rates, as seen by users and with background ones included. Each is compared with [Google Play's bad behavior threshold](https://developer.android.com/topic/performance/vitals): 1.09% for crashes and 0.47% for not responding. **Where it happens** splits them by app version, Android version, device or country. These figures measure app reliability. They do not include sales or install counts.

## Instagram

Install **Instagram Insights** and choose a post-level CSV. **Download example** shows the recognized headings. Use the date order control for ambiguous slash dates. Preview the report, choose a period counted back from its last post, and compare it with the period before. Chart any measure over time, by post or by weekday, see the days you posted, rank posts by engagement rate and download the rows. Choose **Save in MyRoom** only if you want it retained in planner data and available to its widget. Discard the preview or remove a saved report at any time. This works offline without connecting to Instagram. It does not refresh from Meta.

## Following channels and games

Providers give totals as they are now. Choose **Follow** on a Twitch or YouTube channel or a Roblox game to keep a daily reading of its public figures. History, **Compare** and the widget use these readings. MyRoom takes one reading for each day you open the report, never in the background. You can follow up to 30 in each extension. **Following** stops it and deletes that history.

Only public figures are kept: followers, subscribers, views, videos, visits, players, favorites and likes. Subscriptions, follower dates, YouTube analytics and Play vitals stay in the open window and are never saved.

## Storage and disconnecting

The native Windows host keeps sign-in material under `%LOCALAPPDATA%\MyRoom\online`, protected by Windows DPAPI for the current Windows user. Credentials stay outside extension definitions and planner backups. Imported items, linked identifiers and fingerprints of the last agreed values are planner data. Treat shared planners and backups as private. A shared planner can expose imported content to devices that already have access.

The readings of channels and games you follow are planner data. An Instagram report saved to your planner can be included in backups and shared with paired devices. Opening a report or refreshing it requests data. Turning online connections off pauses provider access and leaves saved logins in place. **Disconnect** removes a login from this PC. Revoke access at the provider as well to invalidate its authorization. Existing planner items stay in place. The Wi-Fi sharing, update and weather controls are independent.
