# Probability graphs: deterministic strip + agreement line; LMEF solar constraints you define (personal repo)

Copy these files into cyclonecizek/ERPlanningForecast at the same paths, replacing the old ones, then commit and push.

| File | Change |
|---|---|
| docs/planning-app.js | Precip, lightning and probability constraints: deterministic models leave the percent lines and get a yes/no strip under the graph (precip shaded by amount); dashed "Deterministic models agree" line with an on/off box |
| docs/index.html, exposure.html, burn.html | Strip and agreement-line styles, version stamps |
| docs/lmef-config.js, docs/lmef.js, docs/lmef.html | Built-in solar tables removed; **Edit constraints** on the Solar Activity row to define your own (levels by S1+ chance for days 1-3, plus "event under way" pfu rules), with Export / Import |
| docs/ER_Weather_Tools.html | Offline copy rebuilt |
| README.md | Sections for both |

After pushing, hard-refresh (Ctrl+F5). Missions that used the old solar tables show **None (set by hand)** until you pick a constraint.
