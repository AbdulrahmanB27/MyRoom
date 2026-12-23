# MyRoom extensions

Open **Settings → Extension store** in Simple mode or in your room. Everything in the bundled catalog installs locally. With Online enabled in MyRoom for Windows, **Web store** opens the public catalog in your default browser. In the browser and new-tab editions, the local catalog and JSON import work without a connection. Download one JSON definition, use **Import JSON** in MyRoom and review the fields before choosing **Install extension**.

## Gym

Install **Gym** from the catalog in MyRoom 0.2.1 or later. It works offline.
Choose **New plan** to save exercises and sets, then **Schedule** to give
a copy a day and optional time. Pick **Complete workout** to record what you
actually did. Completing a session converts that record into a workout.
You can also log a workout directly and save it as a reusable plan. Later
plan edits leave scheduled copies unchanged.

Log weight in kg or lb, or choose bodyweight. The week strip counts each
training day once. Your current streak can continue from yesterday. **Personal
bests** compares loads across units and tracks repetitions for each exercise.
**Log again** copies a past workout into a new one for today.

**Progress** charts volume, sets and workouts over 30 days to a year, compares
them with the period before, and shows the days and weekdays you train. Pick an
exercise to follow its estimated one-rep max, heaviest set, volume or reps.
**Download workouts as CSV** saves every logged set.

Gym keeps its own training calendar, separate from linked provider events.

## Creator tools

**Instagram Insights** previews CSV data offline. Save a report explicitly
to make it available in your widget, backups and shared planner. **Roblox
Creator Stats** can look up a public game link with Online enabled. Its
personal list, **Play Console Vitals**, **Twitch Analytics** and **YouTube
Stats** use the accounts connected on the host PC. See the [online guide](ONLINE.md).

## Make a list without writing code

1. Choose **Create extension** and enter a name and description. The extension ID identifies the list on this device. Edit the suggested ID if necessary.
2. Choose an icon and accent. Each entry already has a required title. Use **Add field** for text, numbers, dates or checkboxes.
3. Choose **Create and install**. **Open** takes you directly to the new list. Use **New entry**, or add a title with Quick Add and fill in the fields later.
4. Choose the download icon beside the installed list to share its definition. This file contains its structure and labels only. Keep personal information out of the labels and description.

Sort a list by any field, or show only the entries with a checkbox on or off. Tick a list's first checkbox straight from its row. **Stats** adds up number fields, counts checkboxes and charts entries by date, all from the fields the list has. The download icon above the entries saves the ones shown as CSV.

A list gets a dashboard widget, a Simple sidebar destination, a room overlay, Quick Add, global search and links to other planner items. Use the room's **All modules and extensions** action to open the dashboard. A custom room can keep its existing meshes. New extensions do not require a 3D anchor.

To try creator stats, install **Twitch Analytics** or **YouTube Stats**. Connect the corresponding service in **Settings → Online services** on Windows. Each uses a compiled view in MyRoom. Installing a view does not sign in, turn on Online or start polling. Disabling or uninstalling it leaves account connections alone.

## Write a definition by hand

Save the following as `film-journal.myroom.json` in UTF-8 and import it. The filename is for convenience. The internal ID determines ownership of entries.

```json
{
  "schemaVersion": 1,
  "id": "film-journal",
  "name": "Film journal",
  "description": "Remember films I have seen and ones to watch next.",
  "icon": "film",
  "accent": "violet",
  "fields": [
    { "key": "director", "label": "Director", "type": "text" },
    { "key": "watched", "label": "Watched on", "type": "date" },
    { "key": "rating", "label": "Rating", "type": "number" },
    { "key": "favorite", "label": "Favorite", "type": "checkbox" }
  ]
}
```

All properties shown are required. The file contains a single object and can be up to 16 KiB. Unknown properties or future schema versions fail validation.

| Property | Accepted values |
| --- | --- |
| `schemaVersion` | Number `1` |
| `id` | Up to 40 lowercase ASCII letters, digits or hyphens, starting with a letter. Use a unique ID and avoid built-in names. |
| `name`, `description` | Nonempty plain text, up to 40 and 180 characters respectively |
| `icon` | `book`, `leaf`, `list`, `dumbbell`, `film`, `plane`, `pen`, `star` |
| `accent` | `teal`, `violet`, `amber`, `blue`, `rose` |
| `fields` | Array of 0–8 objects. Each needs a unique `key` in ID format, a unique `label` of 1–40 characters, and a `type` of `text`, `number`, `date` or `checkbox`. The title is built in. |

Entry titles allow 240 characters and text fields allow 500. Numbers must be finite. Dates use calendar days in `YYYY-MM-DD` format. All added fields are optional.

## Persistence and privacy

- MyRoom accepts up to 40 installed extensions, including disabled ones. Turning one off removes it from navigation and keeps its data. Uninstalling archives the definition and preserves the entries and links. Restore a custom list from **Previously installed** or import the same definition again. Reinstall a bundled list from the catalog.
- To change a definition, export it, edit the JSON and assign a fresh ID. This creates a separate list. MyRoom refuses to reinterpret existing entries with a different definition.
- **Settings → Backup** includes definitions and actual entries. Keep full backups private. The extension export button only shares the definition. An extension file cannot request a network connection, choose a storage collection, access another module, install executable code or define raw markup.
- MyRoom stores installation records in `core.extensions`. Each local list gets `ext-<id>.entries` and a route under `/simple/ext-<id>` or `/room/ext-<id>`. Extensions run in the hub. Standalone module apps remain independent.

## Contributing

The [bundled templates](../src/features/extensions/catalog.json) use exactly this format. Add one object to the array for a new bundled list, then run `npm test -- src/features/extensions src/core/registry`. The [validator](../src/features/extensions/schema.ts) is the authoritative versioned contract.

For behavior outside the list format, follow the [module contract](MODULE_CONTRACT.md). A reviewed TypeScript module can declare its view, widget and capabilities in a manifest. For a new optional compiled integration, see [the manifest adapter](../src/features/extensions/manifest.ts) and the bundled creator views. New executable behavior requires building and releasing the app.
