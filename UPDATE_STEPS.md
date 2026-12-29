# Exposure forecast: temperature ranges, height temperature and lightning radius constraints, period-length toggle, full template file (personal repo)

Copy these files into cyclonecizek/ERPlanningForecast at the same paths, replacing the old ones, then commit and push. (Includes the earlier by-day "time down" default, which wasn't pushed yet.)

| File | Change |
|---|---|
| docs/planning-app.js | Temperature range in blocks (with a **Temperature as a range** toggle); temperature constraints at a height; lightning-within-radius constraint; **Show period lengths** toggle; **Save template file** / **Open file** (with logo and product settings) |
| docs/guidance.js | Temperature at constraint heights (GFS/ICON/GEM 80-180 m profile, standard lapse rate fallback) |
| docs/exposure.html | Lightning constraint button, template buttons, period-length checkbox |
| other docs/*.html | Version stamps |
| docs/ER_Weather_Tools.html | Offline copy rebuilt |
| README.md | Exposure section |

After pushing, hard-refresh (Ctrl+F5).
