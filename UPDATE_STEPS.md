# LMEF header windows, Word download, PDF + CSV, schedule upload, cloud layer fix (personal repo)

Copy these files into cyclonecizek/ERPlanningForecast at the same paths, replacing the old ones, then commit and push.

| File | Change |
|---|---|
| docs/lmef.js | Header lists every window still ahead (primary + backups) on the legacy and new PDF, HTML, preview and Word; **Word** button (.docx, legacy layout); **+ database CSV** option downloads the CSV with each PDF; **+ cloud layer** fixed (new layers now appear) |
| docs/planning-app.js | Schedule upload: launches take their end from Primary_Date_Z + the back of Primary_Window_Z (OpEnd columns not needed), times like 12:45Z accepted, TBD rows named in the message |
| docs/index.html, exposure.html, burn.html, lmef.html | Version stamps (cache refresh) |
| docs/ER_Weather_Tools.html | Offline copy rebuilt |
| README.md | LMEF exports and schedule upload notes |

After pushing, hard-refresh (Ctrl+F5). The first PDF download with the CSV option on may make the browser ask to allow multiple downloads: choose Allow.
