# MyRoom reports in v0.2.5

## Reading creator history

Following a Twitch or YouTube channel or a Roblox game saves public figures when the report loads. MyRoom keeps the latest sample for each local calendar day, up to 400 days with readings per item. It records no private creator reports in the watchlist.

* **Change** compares consecutive readings of the selected figure. For example, 100 followers on Monday and 90 on Thursday produce a single −10 bar ending on Thursday. Hover or focus a bar for both dates. The chart reports how many days had no reading. It never estimates Tuesday or Wednesday.
* **Readings** shows the actual measured values. Each bar represents one observation, so the space between bars does not measure elapsed time. Use Older and Newer to move through groups of up to 24 bars. Use the arrow keys to inspect individual bars.
* The 7-day and 30-day tiles compare the earliest and latest available readings in each window. They appear only with enough data. Roblox **Playing** opens on Readings because each value is the number of concurrent players at the time of a check. The multi-game widget omits a combined player count because games can have different check times.
* **Unfollow** stops recording and archives the item. Follow the same channel or game again to restore its readings. Archived items stay in room backups and do not count against the limit of 30 active items per service.

The latest YouTube uploads report divides visible likes by the views on those same videos and multiplies by 100. Videos with zero views or unavailable likes are excluded. A visible zero counts. The tile shows how many videos and views contributed, with a dash if none qualified.

## Other reports

* Lists can use signed numeric values. Timeline and weekday bars extend below zero for negative values. Rankings place them to the left of zero.
* In Instagram, **Manage CSV** opens the import and removal options for a saved report. Previewing a file leaves the saved report in place until you choose to replace it.
* In Gym, choose a weekly goal from one to seven days or leave it off. Progress counts distinct days with logged workouts in the displayed Monday–Sunday week. Plans, scheduled sessions and future entries do not count. The current target applies to every week you view.

## Maintenance checks

Run `npm test -- src/features/online src/design/charts src/features/extensions`. Tests use local fixtures. A batch of 100 game results with 30 followed games should read the watchlist once and update only changed items. Each update includes the original row so a concurrent archive or edit cannot be overwritten. The other games still update if one row changes concurrently.
