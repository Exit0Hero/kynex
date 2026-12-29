# What is new, one file per version

Each published version with news for patients has one file here, `2026-12-29.json` (a second one that day:
`2026-12-29-2.json`). It fills the pop-up "What is new in Kynex" on Home, and is why "The app has been updated" goes out.

**No file: no pop-up and no notification.** The same for a file with `"approved": false`.

```json
{
  "version": "2026-12-29",
  "approved": true,
  "points": [
    { "icon": "file", "en": "Add your scan reports under Care", "hi": "देखभाल में अपनी स्कैन रिपोर्ट जोड़िए" }
  ]
}
```

3 to 5 points. `approved` becomes `true` only when the project head has read these exact points. Then, in the folder of the app:

`node scripts/add-update.mjs path/to/2026-12-29.json`

It checks the file, says in plain words what is wrong, and copies it here. All rules: `docs/NOTIFICATIONS.md`, "App updates".
