# Planning Forecast

Daily planning forecast for KSC, Cape Canaveral SFS and Patrick SFB, edited by the forecaster and
published as Excel or CSV. Static page on GitHub Pages; everything runs in the browser.

| Selector | Forecast point | MOS station |
|---|---|---|
| KSC Inland | SLF (28.6150, -80.6945) | KTTS |
| KSC Launch Pads | LC-39B (28.6272, -80.6208) | KTTS |
| Cape Inland | KXMR (28.4686, -80.5667) | KXMR |
| Cape Launch Pads | SLC-37 (28.5314, -80.5650) | KXMR |
| Patrick SFB | KCOF (28.2349, -80.6101) | KCOF |

Rows run hourly to 24 h, then 3-hour blocks to day 5, then 6-hour blocks on days 6 and 7.

## Marine forecasts (`marine.html`)
Route and point forecasts for vessels, built from guidance and edited by the forecaster.
* **Route:** click the map to drop waypoints (drag to move them), type them in (decimal degrees or degrees and
  minutes), or open a route file (this page's JSON, a CSV of name, lat, lon and time, or a GPX route). Arrival
  times come from a departure time and speed, with optional hours at each waypoint, or you type each one.
  Rows can be added between waypoints every 1 to 12 hours along a straight track. **Single point:** one
  position over a time range, every 1, 3 or 6 hours.
* **Guidance:** wind, gusts, rain and thunder chances, visibility and air temperature blend the NWS gridded
  forecast (US waters), the NBM, GFS, ECMWF IFS, ICON, GEM and UKMO. Seas, swell, wind waves and water
  temperature blend NOAA WAVEWATCH III (GFS-Wave), ECMWF WAM, Météo-France MFWAM, DWD GWAM, the NWS gridded
  waves and the NBM wave height (NBM text bulletins at the nearest marine station). Each source has a weight
  under **Guidance sources**.
* **Ranges and chances:** wind, seas, swell and wind waves show as a range between two percentiles of the
  guidance (25th to 75th unless changed). Chances of wind at or over three speeds come from the GEFS and ECMWF
  ensembles; chances of seas at or over three heights from the spread of the wave models plus the usual
  forecast error at that lead time. Both follow the forecaster's edits.
* **Editing:** click any value; directions take a compass point. The written summary updates with the edits
  until the forecaster types in it; there is a separate box for remarks. The NWS coastal and offshore waters
  forecasts for the zones along the route show below, and can go on the products.
* **Products:** PDF (map, summary, table, NWS zone text), HTML, CSV, and a plain-text forecast copied for
  email or chat. Routes can be saved by name in the browser or to a file.
* **Stays local:** routes, positions and edits are kept in the browser and never go to GitHub or the public
  page. The coastline (`docs/data/coast.json`) is Natural Earth (public domain): the world at 1:50m and
  Florida and the Bahamas at 1:10m.

## Daily rainfall range (planning forecast)
A panel above the table gives, for each 24 h period, a low, middle and high rain total: by default the 10th
percentile, the median and the 90th percentile of every guidance member's own 24 h total, using the sources and
weights of the precipitation blend. Change the percentiles, and whether the day runs midnight to midnight local,
0700 to 0700 local or 1200 to 1200 UTC, under **Guidance sources** (or **Change percentiles** on the panel). A member
counts only if its amounts cover at least 90% of the period; the first period is the rest of today.
When your rain amount edits change a period's total by more than 0.02 in (and 10%), the range is rebuilt around
your total: the members give the chance of a dry period and the spread of the wet amounts (a gamma distribution),
your total sets the mean, and raising the total makes a dry period less likely. Those periods are outlined.
The range goes into the PDF, Excel, HTML and interactive products, the public page preview, and four CSV columns
(`qpf24_period_start_utc`, `qpf24_p<n>_in`). Turn it off under **Rows shown → Daily rainfall range**.

## Burn forecasts: 7-day outlook and burn day (`burn.html`)
One tab, two views. **7-day outlook** (from a colleague's Burn planning forecast, now on this page's engine) finds the
days to burn: each day's burn window (sunrise and sunset at the point, plus the offsets you set) for seven days, from
the same blended guidance as the burn day: every source, the automatic and your weights, blend by parameter, and
your edits for the hours the burn day covers (those days say "edited"). **Burn day** is the hourly editor and the
Fire Weather Forecast, as before. **Plan this day** on an outlook column sets the burn day to that window.
- **One prescription** for both views. Each criterion can carry a **caution** value: green is in prescription,
  yellow caution, red out. A criterion is green for the day when it holds for the minimum run of hours in a row
  (3 by default), yellow when it holds or stays in caution that long; the day's status does the same with every
  criterion together. **Use the example prescription** loads the Cape example (RH, VPD, temperature, 20 ft winds,
  mixing height, transport wind, ventilation, LDSI, LVORI, chance of rain, KBDI).
- **Editing**: click any outlook value marked editable (temperature, RH, 20 ft wind and peak, mixing height,
  transport wind, LDSI, LVORI, chance of rain, the day's rain, KBDI) and type the window's highest (or lowest RH);
  the hours in that window move to match (by the difference for temperature, RH, LVORI and rain chance, in
  proportion for winds, mixing height and LDSI; rain scales over the day) and are saved as ordinary edits, so the
  burn day view and the Fire Weather Forecast show them and Ctrl+Z undoes them. A blank returns the window to
  guidance. A KBDI typed for a day restarts the KBDI chain from it. Edits made on any burn day stay in the outlook
  after you plan a different day. Edited cells are outlined.
- **Chance of a burn window**: the share of the guidance members (weighted like the blend) with the minimum run of
  hours meeting every hourly criterion. Chance of rain and KBDI are checked in the outlook only.
- **New criteria**: vapor pressure deficit (also a row in the burn day table, following temperature and dew point
  edits) and ventilation rate.
- **KBDI** starts from `docs/data/kbdi.json` (the **Update KBDI** workflow, `pipeline/update_kbdi.py`, Florida Forest
  Service report for Brevard County), else the report read through a relay, else the value typed in; later days
  step forward with the blended high and rain (Keetch-Byram 1968).
- **NWS spot forecasts** from Melbourne for the Cape and KSC are flagged above the table.
- The outlook has its own discussion, **Download PDF** (one page) and **Download CSV**.
`burnplan.html` now forwards to the outlook. The colleague's page kept its settings in the browser
(`burnoutlook:`); they don't carry over, so set the burn unit and prescription here once.

## Special Weather Statement (AFSPC edition)
**Special statement** in the page bar opens the editor: hazard, level (elevated, high impact, extreme), headline,
details, areas, start and end times and an optional https link, with a preview of the banner. It releases through
the same `public-release` issue and workflow as the products (type `sws`, one product per hazard, so a new
statement for the same hazard replaces the last one) and leads the public page until it expires; **End now**
releases a final version marked ended. Statements are kept in the official archive. The personal edition
(`"publicPage": false`) hides it.
Pick **Announcement (anything else)** as the hazard for a notice that isn't weather (phones down, a changed
briefing time): give it a short title, which shows in place of the hazard, and the banner reads "Announcement".
It starts at the blue **Notice** level. Each announcement title is its own product, so several can run at once.


## Blend by parameter
Under the source list, **Blend by parameter** sets the sources each parameter group blends: temperature (with dew
point, humidity and WBGT), sky and visibility, winds (every height, peaks, direction), precipitation (chance and
amount) and lightning. Choices: all selected sources (default), MOS and LAMP, high resolution, global models,
ensembles, NBM (gridded and text), the NWS forecast, or a custom list. Your weights and the automatic weights still
apply among the chosen sources; exceedance and constraint chances follow their parameter's set; a row the chosen
sources don't cover uses all sources (counted in the panel). Saved per page in this browser
(`prefs.grpSrc`). The TAF generator keeps its own source list.

## ECMWF MOS
**ECMWF MOS** (`ecm`, MOS family) is N. Luchetti's ECMWF IFS MOS (https://nluchetti1.github.io/ecmwf-mos/, built from
ECMWF open data, CC-BY-4.0): ridge-regression temperatures, dew points and wind speeds, logistic 6- and 12-hour
precipitation and thunder chances, raw IFS cloud and wind direction, 3-hourly to about 54 hours then 6-hourly, for
KXMR, KTTS, KMLB and KCOF. The MOS workflow reads the bulletin and mirrors it as `docs/data/mos/ECM.json` in IEM's MOS
row format (`parse_ecmwf_mos` in `pipeline/planning_mos.py`); the pages read the mirror, or the bulletin straight from
the site if the mirror isn't there yet. Its 6-hour precipitation and thunder chances feed the blend like GFS MOS, and
verification scores it as its own source.

## Official archive
With a GitHub connection, every issued planning forecast (Save and publish), TAF (Copy TAF), mission weather product
(PDF or HTML export; page 1 only) and LMEF for a launch marked **Publicly announced launch** (any export; without the
customer's liftoff limit) opens a compressed `official-archive` issue. `.github/workflows/official-archive.yml` runs
`pipeline/official_archive.py`, which checks the author's write access and the content (no exposure or burn forecasts,
no LMEF limits, no drop zone page), files it as `docs/data/archive/<type>/<YYYY>/<MM>/<id>.json.gz`, updates
`docs/data/archive/index/<YYYY-MM>.json` and `months.json`, commits, and closes the issue with the `archived` label.
Each product version is sent once however many formats are exported. The Verification page loads the archive's
planning forecasts (last 100 days) into its official rows, so scores and the case browser are team-wide, and its
LMEFs into the launch section. The archive is served only with the private studio site.

## Nudge mode (planning forecast)
**Start from the last issued forecast** (on by default): the newest issued planning forecast in the last 72 hours,
from this computer's last publish (`erwx:prevpub:v1`) or the official archive, is the starting point. For a cell
nobody edited: `nudged = previous official + beta x (new guidance - guidance at that issue)` and
`start = new guidance + fade x (nudged - new guidance)`, `fade = 0.5 ^ (age h / 24)`; beta is 1 for temperature and
dew point, 0.7 for sky and winds, 0.6 for chances (1-hour chances on hourly rows, 3-hour on 3-hour rows; the linking
rebuilds the windows). Cells where the guidance moved more than 3 F, 5 kt and 30%, or 25 points since that issue
get an orange flag and are listed under *Guidance changed a lot since then*. **Clear my edits and start from it**
clears every hand edit as one undo step, for a new shift.

## Time-lagged HRRR and RRFS
`pipeline/planning_hires.py` adds two sources, **HRRR time-lagged** (`hrrrtl`, NOAA's `noaa-hrrr-bdp-pds` bucket,
NOMADS as backup) and **RRFS time-lagged** (`rrfstl`): the last `TL_RUNS` (6) hourly runs to `TL_HOURS` (18) at the
forecast points, each a member weighted by age, `TL_DECAY` (0.8) per hour older than the newest run. A run fetched in
an earlier hour is reused from `hires.json`, so each hour normally downloads one new run per model. In the pages each
source still counts once in the blend; the member weights shape its mean, its spread and the member-based chances
(precipitation, wind and temperature exceedances). Verification scores them as their own sources with the same
weights, so the scorecard, reliability diagram and automatic weights show whether they help. Members of any source may
carry an `lw` weight; without it they count equally.

## Consistency between products
* **Forecast of record:** the planning page saves its official forecast (values, and the change from guidance)
  hour by hour for each point in this browser (`localStorage` key `erwx:for:v1`, kept 48 hours; refreshed on every
  change and stamped at publish). Exposure, burn and LMEF pages, with **Start from the planning forecast** on (the
  default), start from it: each cell nobody edited on that page gets the nearest planning point's adjustment (full
  within 15 km, tapering to 40% at 65 km, none beyond): degrees for temperature and dew point, points for sky and
  rain and lightning chances, the same percentage for winds (interpolated between 54 and 200 ft by height). RH
  follows the carried temperature and dew point; exceedance and constraint chances shift with the carried values.
  Carried cells have a blue underline; edits on the page always win.
* **Cross-product check:** the exposure and burn publish window, and each LMEF window, list where the product
  differs from the planning forecast for the same hours (only where the planning forecast is hourly): over 3 F for
  temperatures, 5 kt and 30% for winds, 25 points for chances, and the LMEF lightning rule against the planning
  lightning chance. The TAF format checks add thunder against the planning lightning chance at the nearest point.

## Public releases (interim products page)
The planning forecast (Save and publish → *Public copy*), LMEF (*Public copy* in the export bar), TAF
(*Public copy* next to Copy TAF) and mission weather products (*Public copy*, page 1 only) open a **release dialog**: copy the release and open the prefilled issue in this
repository (label `public-release`), paste and submit. `.github/workflows/publish-public.yml` runs
`pipeline/public_release.py`, which checks the author has write access, the product type is public, the LMEF has
no recovery, landing or customer criteria, the mission weather product has no drop zone page, and no `needs-review` label is holding it; it then pushes the snapshot
to the public products repository with the `PRODUCTS_DEPLOY_KEY` deploy key (environment `products-publish`,
repository variable `PRODUCTS_REPO_SSH`), comments with the link and closes the issue. `docs/site.config.json`
names this repository for the dialog. *Download ZIP instead* is the manual fallback. **Public page** (end of the
page bar) lists what's live and opens prefilled `public-withdraw` issues to withdraw a version or a whole product;
the same workflow removes it with the deploy key. **One-click publishing:** with a GitHub connection (a fine-grained
token limited to this repository with Issues: Read and write, saved in the browser under *Connect GitHub*), *Publish
now* and *Withdraw* open the issue through GitHub's API and show the workflow's answer; without one, the GitHub form
is used. See `DEPLOY.md`.

## Rows shown, rain and hail
* **Rows shown** (above the table on the forecast pages): a checkbox for every row, grouped as in the table,
  with Show all and Hide all. Hidden rows leave the table, the graph list and the PDF, Excel and HTML products;
  the CSV keeps every column. Saved with the page's settings.
* **SPC hail** (Days 1 and 2): the chance of hail 1 inch or larger within 25 mi, as a Severe potential row on
  the planning forecast. The MOS workflow mirrors `spc_hail_dayN.json`; the page falls back to SPC directly.
* **Exposure constraints:** **Rain** (rate, the wettest hour in the row, or the total in the period, in inches
  or mm; its chance comes from the models' hourly precipitation, and a QPF row is added for context) and **Hail
  (SPC)** (the SPC hail probability, flagged at the chosen percentage).

## Retired sources
HREF (and its SPC calibrated thunder), the NAM 3 km and NAM MOS were retired by NCEP on 3 November 2026 and
have been removed from every page, the MOS mirror, the high-resolution job and verification. Thunder
guidance now comes from the REFS calibrated thunder, MOS (LAMP, GFS MOS, NBM text) and the NWS forecast.
Their past scores stay in the verification archive under their old names.

## REFS members
The high-resolution job fetches the five RRFS ensemble members (the REFS membership, `rrfsens.YYYYMMDD/CC/m00N/`
on AWS and NOMADS) **first, in parallel**, with only the fields they feed (temperature, dew point, 10 and
80 m winds, gusts, sky, visibility, precipitation), then the deterministic RRFS. AWS is retried for each
run. Every member is kept and labelled (m001-m005); the blend and the probabilities use each member. If
a run is short or missing, the reason is written to `status` in `hires.json` and shown in the sources
panel (for example "18Z run, 4 of 5 members" or "no member run found on AWS or NOMADS in the last 30 h").

## NBM family
The gridded NBM (Open-Meteo), NBM text (NBS) and NBM text extended (NBE) are one product delivered three
ways, so in every blend (planning, exposure, burn, LMEF, TAF and the verification blends) they **share one
weight**: the NBM sources with data at a time split it, so the NBM counts once. Thunder chances, and on the
TAF page ceiling, visibility and cloud base, which only the text products carry, keep full weight. Each is
still scored separately, so the automatic weights can shift the NBM's share toward whichever verifies
better.

## NWS Forecast source
Every forecast page (planning, exposure, burn, LMEF and TAF) adds the NWS forecast as a guidance source
labelled **NWS Forecast**: the NDFD grids for each point from api.weather.gov (the `/points` lookup gives
the forecast grid; its gridData holds every element as time series). Temperature, dew point, sky,
wind, gust, visibility, ceiling, precipitation and thunder probabilities are used, and on the burn page
also the NWS mixing height, transport wind and 20 ft wind. It is one member with the normal weight and can
be weighted or switched off in the sources panel like any other source. The verification job archives it at each
issue time with the models (temperature, dew point, 54 and 200 ft winds and peaks from the NWS 10 m wind
and gust, and hourly PoP where the NWS gives one), so it is scored, appears on the scorecards and gets an
automatic weight like the other sources.

## Layout
```
docs/index.html                       the planning forecast page
docs/exposure.html                    exposure forecasts for one operation (pads, SLF, XMR or a custom point)
docs/planning-app.js                  the editor shared by the planning and exposure pages
docs/taf.html                         TAF generator: KCOF, KTTS, KXMR or any ICAO
docs/lmef.html, docs/lmef-config.js, docs/lmef.js   Launch Mission Execution Forecast (LMEF)
docs/verify.html, docs/verify.js       Verification dashboard
pipeline/verify.py                     observations, guidance archive, scoring and automatic weights
docs/guidance.js                      guidance engine shared by both pages (fetching, blending, MOS, pipeline)
docs/data/mos/                        MOS, LAMP, NBM text and SPC outlook mirror (written by the workflow)
docs/data/hires.json                  RRFS, REFS members and calibrated thunder (written by the high-res workflow)
pipeline/planning_mos.py              MOS / SPC outlook mirror, Python standard library only
pipeline/planning_hires.py            high-res guidance; needs numpy and pygrib
.github/workflows/planning-mos.yml    runs the mirror twice an hour
.github/workflows/planning-hires.yml  runs the high-res job hourly (downloads only new 00/06/12/18Z runs)
```

## Setup
1. Create an empty repo on GitHub (no README), then from this folder:
   ```
   git init -b main
   git add .
   git commit -m "Planning forecast page"
   git remote add origin https://github.com/<you>/PlanningForecast.git
   git push -u origin main
   ```
2. Settings > Pages: Deploy from a branch, `main`, folder `/docs`.
3. Settings > Actions > General > Workflow permissions: Read and write.
4. Actions tab: run "Planning forecast MOS mirror" and "Planning forecast high-res guidance" once
   (the push in step 1 also starts both).
5. Open `https://<you>.github.io/PlanningForecast/`. Add `?demo=1` to see synthetic data.

## Guidance
* Open-Meteo, fetched by the page: HRRR, NAM 3 km, NBM, GFS, ECMWF IFS, AIFS, ICON, GEM, UKMO,
  plus GEFS, ECMWF ENS, AIFS ENS, ICON EPS and GEPS members.
* High-res workflow: RRFS (3 km, to 84 h), the five RRFS ensemble members that make up REFS
  (to 60 h), and SPC calibrated thunder from the HREF (HREFCT, to 48 h) and REFS (REFSCT, to 60 h),
  1 h and 4 h periods. Calibrated thunder is weighted double in the lightning blend by default.
* MOS: LAMP, GFS MOS, NAM MOS, GFS MOS extended, NBM text (NBS/NBE), via the IEM mirror.
* SPC Day 1-3 categorical outlook for the severe column.
* Lightning comes only from explicit thunder probabilities: calibrated thunder, LAMP, MOS and NBM
  text (no CAPE proxies).

### RRFS / REFS transition
NWS moved the RRFS/REFS implementation, and the retirement of HREF, NAM and NAM MOS, to Nov 3, 2026.
The high-res job looks for RRFS under `rrfs/prod`, `rrfs/v1.0` and `rrfs/para` on NOMADS and on
AWS (`noaa-rrfs-ops-pds`), and for REFSCT under `spc_post/prod` then `spc_post/para`, so it keeps
working through the switch with no edits. After Nov 3, HREFCT and NAM MOS stop appearing and drop
out of the blend on their own (HREFCT after 24 h). Messages are fetched by byte range using each
file's inventory, from AWS where the bytes match, otherwise from NOMADS at about one request per
0.6 s. Each run is capped at 35 minutes and keeps whatever finished.

The page reads `docs/data/mos/` first and falls back to IEM and SPC directly if a file is missing.

## Editing and publishing
* Graph: drag across to draw, Alt+drag erases back to guidance, double-click resets a point.
* Table: click a cell and type or press Enter, Del returns it to guidance, paste a column from Excel.
* Edits are saved in the browser per point and survive a reload. Ctrl+Z / Ctrl+Shift+Z undo and redo.
* Peaks follow sustained-wind edits, WBGT follows temperature and dew point edits, and exceedance
  probabilities shift with wind and temperature edits (toggle under Guidance sources) unless edited.
* Save and publish runs a QC check, then downloads an Excel workbook (one sheet per point) and/or a CSV.

## KCOF TAF generator (`taf.html`)
A separate tool for the Patrick SFB TAF, in Air Force format (AFMAN 15-129) with a 30-hour valid
period. It blends the same guidance as the planning page (models, ensembles, LAMP/MOS/NBM text,
RRFS, REFS members and calibrated thunder) hour by hour at KCOF and writes:

* the initial group, plus BECMG groups (1-hour transitions) where ceiling or visibility category,
  prevailing weather, or wind changes and the change lasts at least the minimum period,
* TEMPO groups (4 hours at most) for thunderstorm or shower chances between the TEMPO and
  prevailing thresholds, with CB on thunderstorm cloud groups,
* visibility in meters rounded down to a reportable value, BR/FG/HZ when needed, VCSH,
* QNH as the lowest forecast altimeter setting in each group, and TX/TN for the valid period.

Everything is editable in the text box, and a format check runs as you type (header, valid period,
group times and lengths, wind and visibility form, weather codes, cloud order and summation, CB with
TS, QNH and TX/TN). Copy or download the result when it's ready. The thresholds for categories,
change groups, TEMPO and weather are under Generator settings and are saved in the browser.
Not generated: WS, icing and turbulence groups, and remarks.

Ceilings come from LAMP, GFS/NAM MOS, NBM text and RRFS/REFS where available; otherwise from the
models' low/mid/high cloud cover. Add `?demo=1` to see it with synthetic data.

### Graph editing on managed or remote computers
The graph reads the pointer through the chart's own screen transform, so page zoom, display scaling and remote
desktops map clicks to the right column. If a browser refuses pointer capture, a drag still works (it follows
the pointer on the page). While dragging, the graph redraws in the same frame as the pointer move.
If a click still lands on the wrong point, open the page with `?chartdebug=1` (for example
`index.html?chartdebug=1`): a line under the graph shows what the browser reports for each press (pointer type,
position, chart size, column, zoom, browser). Send a screenshot of it.

## Convective gusts (planning and exposure)
**Include convective gusts** (the bar above the table, off by default, kept in the browser) adds thunderstorm
outflow to the peak-wind chances, which the models alone underforecast:

* **Climatology:** the 45 WS convective wind climatology (WINDS towers, KTTS and KXMR, May-Sep 1995-2012):
  the peak wind in a convective period follows a Gumbel curve, P(>= X) = 1 - exp(-exp(-((X - shift) - 27.21)/8.096)),
  shifted by the AMU flow regime: SW +5.7 kt, NW +5.1, SE-1/SE-2 -0.9, NE -3.5, other 0 (typical storm gusts of
  36, 35, 29, 27 and 30 kt). Constants and regime rules are in `docs/convgust.js`.
* **Flow regime:** automatic per day from GFS (Open-Meteo) 1000-700 hPa mean winds at 12Z at MFL, TBW, JAX and XMR,
  with the AMU rules (Lambert 2007, as in the Cape flow regime dashboard), or set by the forecaster. If the GFS
  winds can't be loaded, the average curve is used.
* **Storm chance:** the row's lightning chance (1, 3 or 6 h to match the row; edits count) times **Storm hits site**
  (default 100%, the conservative choice until the tower archive calibrates it).
* **Mixed chance:** P = Pb + Pc x (1 - Pb) x Pconv, where Pb is the models' chance and Pconv the climatology's
  chance of reaching the threshold. Applies to every peak-wind probability (planning >25/35/50 kt rows and
  exposure peak-wind constraints); sustained-wind, temperature and rain rows are unchanged. No height adjustment
  is applied to the storm part (outflow gusts change little with height near the ground).
* **Storm gust row:** median to 90th percentile (for example 36-51 kt) in rows where lightning reaches the set chance
  (default 20%). Editing it (the typical storm gust, in kt) moves the storm part of that row's probabilities.
  It appears on the PDF and HTML products and in the exposure CSV (`storm_gust_kt`, the typical value); the
  planning CSV keeps its fixed columns.
* **Limits:** the climatology is warm season only and is used all year for now; whether its peaks are per tower or
  network-wide still needs confirming; the storm share is not yet calibrated. MWP and LMEF don't use it yet.

### CAM gusts: neighborhood fields and the calibration log (pipeline)
`pipeline/planning_hires.py` also samples the **hourly-maximum 10 m wind** (`WIND ... hour max fcst`; the
instantaneous `GUST` field when a run has no hourly maximum) from the REFS members, RRFS and the time-lagged
HRRR/RRFS runs, for the first 48 hours (`CONV_H`). For each member and forecast point it stores the grid-point
value and the **maximum within 10 km and 25 km** (`wx`, `wx10`, `wx25` in kt; `wxsrc` says which field), so a
storm a few km from the pad still counts. The first run logs the wind and gust records each model actually has.

Every newly fetched run appends to `docs/data/camlog/YYYY-MM.jsonl`: one line per point with the hours where any
member's 25 km maximum reaches 20 kt (`CAMLOG_KT`), and every member's [point, 10 km, 25 km] values. Hours
not listed had every member below 20 kt. With the tower peaks and lightning counts that `verify.py` already
stores, this is what the CAM gust probabilities will be calibrated on. The pages don't use these fields yet.

## Maps (basemap)
The Exposure and Burn custom point maps and the Marine route/point map draw a **CARTO** basemap (the same key as
the Space Coast Rainfall dashboard, in `docs/basemap.js`), with a style menu on each map: **Map** (CARTO Voyager),
**Light**, **Dark**, **Satellite** (Esri imagery with CARTO labels) or **Coastline only**. The choice is kept in the
browser. The maps use Web Mercator so the tiles line up; the offline Natural Earth coastline stays underneath, so
the maps still work without tiles (offline copy, or a key that doesn't work on that domain). The key is sent with every
tile request and is visible in the page source (unavoidable for a map key on a static site). Tile requests tell CARTO
or Esri which area is on screen; choose **Coastline only** to make no outside requests. The PDF and HTML products keep
the vector coastline (no tiles).

## Exposure forecasts (`exposure.html`)
A tailored forecast for one operation, with the same editor, linking and publishing as the planning
page. Pick LC-39A, LC-39B, SLC-41, SLC-40, SLC-37, LC-36, the SLF, XMR or a custom point (type the latitude and
longitude as decimals or degrees and minutes, such as `28 33.6N` / `80 34.6W`, or press **Pick on map** (at the end of the
location row, or next to the latitude and longitude) and click the point; the map works offline and shows the fixed points for reference; the burn page has the same
map); set the
valid window, the row lengths (below), and any number of
constraints:
* wind: height (ft), sustained or peak, at-or-above or above a speed in kt, mph, m/s or km/h,
* temperature: above or below a value in °F or °C, at 2 m (leave the height blank) or at a height in ft,
* lightning: within a radius of the point in nautical miles (5, 10, 20, 30, 50 or any value),
* rain rate or total, and the SPC hail chance.

**Temperature at a height.** The page asks GFS, ICON and GEM (Open-Meteo) for their temperature at 80, 120 and
180 m as well as 2 m, averages the change with height over the models that have it, and adds that change to
every guidance member's 2 m temperature (interpolated to the constraint height; above 180 m the standard
lapse rate carries on). Without that profile (offline, or the request fails) the standard atmosphere lapse
rate, 3.6 °F per 1000 ft, is used. Edits to the 2 m temperature move the height probability the same way.

**Lightning within a radius.** Lightning guidance (calibrated thunder, LAMP, MOS) is read as the chance of
lightning within about 10 nm (SPC's "within 12 miles"). For another radius r the row's chance becomes
1 - (1 - P10)^(r/10), so 30% within 10 nm gives about 16% within 5 nm and 51% within 20 nm. The exponent grows
with the radius, not the area, because storms cluster. It's an approximation for planning; it follows your
lightning edits, and the row can be edited like any other.

Each wind height gets its own sustained/peak rows and graph, and each constraint gets a probability
row (the chance it's met at any time in the row, from all guidance members), which moves with your
wind and temperature edits. Settings and edits are saved in the browser separately from the
planning page. Publishing writes Excel, CSV, PDF and HTML named after the operation.

**Operation templates.** Save the current setup (operation name, point, constraints, hourly setting
and window length) as a named template, then load it for the next one: the start time stays as set
and the end moves to match the template's window length. Templates are kept in the browser, travel
with a workspace file in the offline copy, and Export / Import shares them as a JSON file.

**Rows.** The **Rows** line sets the row length in steps: hourly, 3-hourly or 6-hourly, each for a number of
hours, with the last step running to the end of the window (for example hourly for 24 h, 3-hourly for the next
48 h, then 6-hourly). **+ step** adds one, × removes one, and the presets cover the usual choices, including
"No hourly rows" (3- or 6-hourly from the start). 3 and 6-hour blocks start on local hours that divide by 3 or 6,
so a step runs on at its own length until the next one can start. With no hourly step, the 1 hr rain and
lightning rows are left off the products.

**Template file.** **Save template file** downloads everything for the operation in one JSON file: point,
window, rows, constraints, the customer logo (the image itself) and the product settings (layout, period
lengths, by-day files, convective gusts). **Open file** on another computer loads it, saves it as a template
and adds the logo. **Export all** writes every template, each with its logo, in one file.

**Constraint template CSV.** **Save as CSV** downloads the current setup (named in the template box) with one
row per constraint: `template, operation, point, lat, lon, window_hours, rows, customer_logo, constraint, kind,
height_ft, operator, value, unit` (`rows` like `1h:24 3h:48 6h:end`; `constraint` is wind, temp, rain or hail;
`kind` peak/sust for wind, rate/total for rain; `height_ft` for wind and temperature; lightning uses
`constraint` lightning, `operator` within, `value` the radius and `unit` nm). **Open file** loads a CSV (several templates can share one file:
rows with the same template name belong together), saves each as a template and loads the first. Lines with an
unknown constraint or no value are skipped and named.

**Customer logo.** **Add logo** takes a PNG, JPG or SVG (it is scaled to at most 900 x 300 px) and keeps it in this
browser under the file's name (rename the file first to change it). The chosen logo prints top right on the HTML,
PDF and PowerPoint, with the 45 WS logo top left. Templates remember the logo by name. No logos ship with the
suite: add the customer's own artwork (SpaceX, NASA, ULA and so on) on each computer, or share it through a
workspace file.

**Temperature ranges and period lengths.** In a block of more than an hour the products show the temperature as a
range, the guidance's lowest to highest in the block, moved by any edit to the row (for example 72–78).
Both switches sit on the **Display** line of the setup panel and apply to the table on the page and to every product.
**Temperature as a range** (on by default) switches the range off to show one number (the warmest in a daytime
block, the coolest overnight), as before. **Show period lengths** (off by default) controls the rest: off, the times have no "3 h"
labels and rain and lightning each get one "Chance in the period" row for the row's own hours; on, the labels
and the separate 1, 3 and 6 hr rows come back.

**Products follow the table layout.** With **Time down** selected, the PDF puts time down the page
(a row per time, a column per parameter, each day named on the left) and the HTML opens that way; with
**Time across** they keep the usual layout. Two extra files in Save and publish: **PDF, one page per day** and
**PowerPoint, one slide per day** (16:9, editable table, both logos), each day titled on its page. These two
default to time down whatever the table shows; **By-day layout** in the dialog switches them to time across. The planning
forecast's own PDF keeps time across.

## Leadership quick look
The **Leadership brief** button on the planning page builds a one-page summary from the official
forecast (guidance plus forecaster edits) for all five points: an editable bottom line, a stoplight
chart of days by hazard (lightning, rain, sustained and peak wind thresholds, heat, cold, freeze,
fog/low visibility and SPC severe risk; hazards that never reach moderate are left off and listed
as "not a concern"), the daily sky, high/low and peak gusts, and the key concerns with days, times
and locations. Download it as a PDF or HTML page (both carry the 45 WS patch) or copy it as text
for email. Stoplight levels: lightning, sustained >18 kt, peak >25 kt, cold and fog moderate at
20 %, high at 50 %; rain 30/60 %; heat 30/60 %; peak >35 kt and freeze 10/30 %; SPC marginal is
moderate, slight or higher is high.

### TAF stations
The TAF generator's station bar picks KCOF, KTTS or KXMR, or any other ICAO: type it and press
Load (its position is looked up on aviationweather.gov, or enter latitude and longitude). Each
station keeps its own draft. US stations get LAMP, MOS and NBM text; RRFS and calibrated thunder
come from the nearest pipeline point within 15 km. The valid period can be 24 or 30 hours.

### Brief settings
In the leadership brief, "What the brief shows" turns each hazard and the daily sky, high/low and
gust rows on or off (remembered). Hazards that are off are left out of the chart, bottom line and
key concerns; "Show hazards even when they stay low" keeps all-green rows. Edited wording is kept
when settings change; Regenerate rewrites it from the forecast.

## Launch forecast (LMEF)
`lmef.html` uses the same editor as the planning and exposure forecasts, tailored to the launch.
It opens on the next upcoming Space Coast launch (Launch Library 2, mirrored by the MOS workflow into
`docs/data/launches.json`); pick another or enter the mission, vehicle, pad and windows yourself.

**Editor.** Hourly rows across the launch window and every delay day (add as many as you need), with:
* one row per NASA-STD-4010B lightning launch commit criterion: lightning, cumulus cloud, attached
  anvil, detached anvil, debris cloud, disturbed weather, thick cloud layers, smoke plume and surface
  electric fields; plus Flight Through Precipitation for missions that have it,
* the liftoff wind constraint (any height, sustained or peak, any unit), which follows wind edits,
* the hourly probability of violation combined from those rows: the electrified-cloud rules count as
  one related group (largest rule plus 35 % of the remainder) and thick cloud layers, smoke, flight
  through precipitation and liftoff winds add independently. Edit it directly to override.
* pad weather (sky, temperature, dew point, precipitation and lightning) and 200 ft winds.

The rule first guesses come from the guidance: calibrated (HREF/REFS) and LAMP/MOS thunder for the
electrified-cloud rules (with a 30-minute look-back for lightning and the previous 3 hours for
detached anvils and debris), precipitation and low cloud for the cumulus rule, deep mid-level cloud
for thick layers and disturbed weather. The guidance can't see cloud tops, anvil age or field mills
directly, so these are starting points for the forecaster.

**Product.** Built from the official hourly values: the window PoV is the average of the hourly PoV
(the chance at a random time), the primary concerns are the rules with the highest window averages,
and windows of 2 hours or more get a "PoV through the window" strip. Weather, temperature, humidity,
liftoff winds and clouds come from the same forecast. Any product field can be overridden (shown in
amber, ↺ to go back). Additional risk criteria can be switched off or added:
* Upper-Level Wind Shear: GFS 300-200 hPa winds (100 kt moderate, 140 kt high),
* Booster Recovery Weather: gusts and wave heights at each recovery site against your limits,
* Solar Activity: GOES >=10 MeV proton flux and the SWPC 3-day S1-or-greater probabilities.

Export as PDF, HTML, Excel or CSV.

## Mission weather products (MWP)
`docs/mwp.html` builds the mission execution forecasts for the flying units: **PSFB (KCOF)** and
**NASA SLF (KTTS)**.
* **Valid blocks:** DTAC (0800-1700L), NTAC (1600-2400L) and OTAC, each with editable hours; any date.
* **Take-off/landing data** are built hour by hour from the station TAF, so the product matches it:
  the TAF generator draft when it covers the block, otherwise the latest issued TAF (or choose).
  FM and BECMG groups set the prevailing conditions, TEMPO lines show underneath. Temperature, dew
  point, RH and altimeter come from the models (GFS, ECMWF, HRRR, NBM through Open-Meteo); pressure
  altitude uses the field elevation; crosswinds use each runway's true heading and the gust when
  given. A CAT column gives the airfield category. Every cell can be edited (amber when changed).
* **Flight-level winds and temperature** at 100-4,000 ft AGL for a chosen hour, interpolated from the
  10 m, 80 m and 1000-850 hPa levels; the freezing level in hundreds of feet.
* **Solar/lunar (local):** sunrise and sunset, nautical twilight, and either civil twilight (PSFB) or
  the moon's altitude and meridian passing (NASA); moonrise, moonset and illumination. Computed here
  (SunCalc method), within a few minutes of almanac times.
* **Sea state:** wave height from the NWS coastal waters forecast (AMZ572 for the 41009 block,
  AMZ552 for Kathy), choosing the day or night period that matches the block; sea temperature from
  the latest buoy observation (41009, and the 41113 nearshore buoy for Kathy); the Open-Meteo marine
  model fills in when either is missing and gives Kathy's hourly waves, period and direction. The
  product shows the NWS seas text and the latest 41009 observation in their own rows. The MOS
  workflow mirrors the buoys (NDBC realtime) into `data/buoys.json` and the coastal waters forecast
  (api.weather.gov) into `data/cwf.json` every 30 minutes; the page asks the NWS directly if the
  mirror isn't there yet.
* **Planning, alternate and divert TAFs** from aviationweather.gov (or pasted), every line tagged
  with its category, and a category strip across the valid block.
* **DZ hazards (PSFB, page 2):** the 920th and DOS drop zones on two maps, a first-guess hazard for
  each from the models (thunder, instability, gusts) that the forecaster sets, the legend and the
  hazard discussion. **Drop zone positions are not in this repository.** Each forecaster loads them
  from a positions file (**Open positions file**: JSON saved by the page, or CSV with name, lat, lon in
  decimal degrees or degrees and minutes) or types them; they stay in that browser and in workspace
  files, and `.gitignore` blocks positions files from commits.
* **Output:** PDF (US Letter portrait; page 2 for PSFB) and HTML.

## Burn forecasts
`docs/burn.html` is an exposure-style page for prescribed burns. Points are a named burn unit
(latitude and longitude) first, then the pads and airfields. Rows are hourly through the chosen
window, winds default to mph, and the page fetches extra model fields: boundary-layer height,
950/850 hPa temperature and humidity, and winds and heights at 975-800 hPa.
* **Rows:** sky, temperature, dew point, relative humidity, precipitation and lightning chances,
  20 ft sustained and peak wind and direction, mixing height (ft AGL), transport wind (vector mean
  through the mixed layer) and direction, ventilation (m²/s), **LDSI** (the Lavdas dispersion index, from the TBW/MLB/MFL GFE tool: stability
  class from a net radiation index (sky cover, ceiling, sun elevation, season) and the 20 ft wind, then
  the Lavdas day or night equations with mixing height and transport wind), **LVORI** (the MFL GFE
  table from RH and LDSI), and Haines (low elevation, 950-850 hPa). They are computed for every guidance
  member and hour, then blended like the other rows. They follow edits: RH follows edited temperature and dew point, LDSI follows edited
  sky cover, 20 ft wind, transport wind and mixing height (scaled by the formula's response), LVORI follows
  RH and LDSI, and "All criteria" never exceeds the lowest single-criterion chance; a value typed into one of
  those rows is kept. The daytime insolation class is 4 from mid-March to late September and 3 otherwise,
  as the tool intends (the original compares the date as text and never reaches class 4). Ceilings come from MOS when a source has them,
  otherwise from the model cloud layers; sky cover of 95% or more counts as overcast.
* **Prescription:** criteria on humidity, temperature, 20 ft wind, wind direction sector, transport
  wind, mixing height, dispersion, LVORI or Haines, each at least / at most a value. Each gets a
  probability row, plus **All criteria** (the share of guidance members meeting every criterion in
  the hour). The products state the prescription and the hours the official forecast is fully in
  prescription. Prescriptions save as templates (kept separately from exposure templates) and
  ground operations from the official schedule can be used here too.

## Official schedule (exposure and LMEF)
Upload a CSV of official mission dates and times, which may not be public yet. One file serves both
pages: `ground` rows appear under **Official schedule** on the exposure page (Use sets the
operation name, point, start and end, and applies the saved template named in the `template`
column), and `launch` rows appear first in the LMEF mission list (with their backup window and
liftoff limit if given). **CSV template** downloads the columns:
`type, name, vehicle, location, start, end, time_zone, backup_start, backup_end, template,
liftoff_limit_kt, lat, lon, notes`. Times are `YYYY-MM-DD HH:MM` or `MM/DD/YYYY HH:MM`, local to the
Cape unless `time_zone` is `Z`. The range schedule export is also read as-is (`Operation_ID, LSP_Name, Op_Name, JON,
OpStartDate_Z, OpStartTime_Z, OpEndDate_Z, OpEndTime_Z, Location, OpNumber, InfoCreated, LastModified,
Op_Comments`): times are Zulu, a newer `LastModified` for the same `Operation_ID` replaces the old row,
and when `Location` is only the range (`ER`) the pad is taken from the operation name or comments if
named there. Files named for launch or non-launch ops set the kind; otherwise the page you upload on
decides (exposure: ground, LMEF: launch). The schedule is kept only in that browser (and in workspace files),
and `.gitignore` blocks schedule CSVs from the repository.

**Combined ops export.** One file with launch and ground ops (`Operation_ID, LSP, JON, Mission_Name,
Vehicle, Primary_Date_Z, Primary_Window_Z, ..., Backup_Date_Z, Backup_Window_Z, Landing,
Launch_or_Ground, Location, OpEndDate_Z, OpEndTime_Z, OpNumber`) is read as-is. The Zulu columns are
used and the local ones ignored; a window that closes after 0000Z ends the next day; ground ops run from
the start time to `OpEndDate_Z`/`OpEndTime_Z` (an op already under way starts now, and long ones are
capped at the 7-day forecast); a `Landing` other than N/A is noted when the LMEF opens.
Launch rows need no `OpEndDate_Z`/`OpEndTime_Z`: the end comes from `Primary_Date_Z` and the back of
`Primary_Window_Z` (after the dash), and the backup window from `Backup_Date_Z`/`Backup_Window_Z`. Times
saved by Excel as `12:45Z` read the same as `1245Z`. A row whose window is TBD is skipped and named in the message.

## LMEF PDF format
**PDF format** next to Download PDF chooses the **Legacy** layout (the one-page portrait 45 WS LMEF,
the default) or the **New** layout. The legacy header can carry a seal on the left: choose an image
once and it is kept on that computer.

## LMEF mission profiles
**Mission profiles** (from the legacy LMEF builder): a **Provider** (SpaceX, ULA, NASA, Blue Origin,
Range Support, US Navy, Other) and a **Mission profile** under it, picked automatically from the
provider, mission name and vehicle when a launch opens (SpaceX: "Crew" -> Crew Dragon, "CRS" -> Cargo
Dragon, Starship, otherwise Non-Dragon F9/FH; ULA: Atlas or Vulcan) and changeable on the page.
* **Forecast days:** 3 for Crew and Cargo Dragon, otherwise 2.
* **Additional risk criteria** per profile: Solar Activity for most; Booster
  Recovery Weather for Falcon profiles; Ascent Corridor Weather and Pad Escape Winds for Crew Dragon and
  Free-Flyer; Capsule Return Weather for Free-Flyer; Offshore Landing Weather for Blue Origin; none for
  Range Support and US Navy. Upper-level wind shear is left as ticked. Booster Recovery Weather is
  dropped when the official schedule gives no landing (blank or N/A).
* **Next forecast** is a choice of **As Required** or a date (date picker; printed dd Mon yyyy). It is
  automatic until changed: As Required on L-1 and L-0, otherwise tomorrow. **automatic** puts it back.

## Personal forecast mode
`guidance.js` and `planning-app.js` also run a general-purpose page with `window.PAGE = "personal"`
(any point, title, editable summary, waves), published from its own repository. Changes to these two
files apply to both.

## After editing a script
Run `python3 pipeline/stamp_versions.py` so the pages load the new code (it stamps each script tag with
the file's hash), then `python3 pipeline/build_standalone.py` to rebuild the offline file (the workflow
also rebuilds it on push).

## Rainfall amount and WPC Excessive Rainfall Outlook (planning)
* **QPF** (Rainfall, in): the forecast rain total over each row (hourly, 3- or 6-hour), blended from the
  models' hourly precipitation like the other rows; editable, in the products and the CSV (`qpf_in`).
* **WPC Excessive Rainfall Outlook**, Days 1-5, as a category row like SPC (Marginal, Slight, Moderate,
  High: the chance rain exceeds flash flood guidance within 25 mi). The MOS workflow mirrors it from the NWS
  map service (`docs/data/mos/wpc_ero_dayN.json`); the page falls back to the service directly. It is in the
  products, the CSV (`wpc_ero`) and the leadership brief.

**Reliability sources.** Under the planning reliability diagram, *Sources on the diagram* lists every source
with scored probabilities for the chosen parameter, grouped as official and blends, ensembles, probability
guidance (NBM, MOS, NWS, calibrated thunder) and single models (whose yes-or-no forecasts give two points).
Tick any to plot them; the choice is kept, and *Default* returns to the official forecast, the blends and the
two most skillful sources.

## Verification: launch forecasts (LMEF)
**Launch forecasts** on the Verification tab. Every LMEF exported (PDF, HTML, Excel or CSV) keeps a copy in
the browser with each window's PoV, rule chances and liftoff limit; LMEF database CSVs can be loaded too.
Each finished window is checked against MERLIN cloud-to-ground lightning within 10 nmi of the pad, the tower
wind at the pad and constraint height against the liftoff limit, and rain at the pad when the mission has a
flight-through-precipitation constraint. **Your call** (weather violation or not) overrides the automatic
check, since the cloud rules can't be observed automatically. Scores: PoV Brier score, a reliability diagram (PoV, lightning-rule and liftoff-wind chances against what was observed, dot size by number of windows, with a count per range) and table, and
the lightning-rule and liftoff-wind chances against what was observed.

**Uploads (Verification → Launch forecasts).** *Load forecast CSV* takes the LMEF database CSV, plus optional
rule chance columns (any column naming a rule and ending in `_pct`, e.g. `lightning_rule_pct`,
`cumulus_cloud_rule_pct`, `liftoff_winds_pct`). *Load observed LLCC CSV* takes one row per window: `mission`,
`window_index` and/or `window_open_utc`, an optional overall `weather_violation`, a column per rule marked
violated (Y, 1, X, violated) or not (N, 0, ok), and optional `notes`; column names are matched loosely.
Observed rows are matched to forecasts by mission and window (same index within 36 h, or the closest open time
within 12 h). The outcome is your call, then the uploaded observations, then the automatic checks; each rule
gets its own Brier score and reliability curve. *Forecast template* and *Observed template* download examples.

## LMEF wording, units and database CSV (28 Oct updates)
* **No upper-level wind shear** criterion for any customer; ULA defaults to Solar Activity only.
* **Up to three cloud layers** on every product and in the editor (all three go into the database CSV).
* **RH instead of dew point** in the edit table (the product's humidity comes from it).
* **Liftoff wind units by customer:** SpaceX mph, Blue Origin ft/s (fps), everyone else knots (kts).
  The wind constraint is "Liftoff Winds" for SpaceX, Blue Origin and Stoke and "Ground Winds" for ULA and
  NASA, on the product and in the concern list.
* **Fixed lists** in the product editor: weather (None, Isol/Sct/Num Showers, Showers, Isold/Sct/Num
  Tstorms, Tstorms, Fog, Mist), visibility (7+ mi ... M1/4 mi), cloud types (None, Stratus, Stratocumulus,
  Cumulus, Cumulonimbus, Nimbostratus, Altostratus, Cirrostratus, Cirrus), risk levels (Low, Low-Mod,
  Moderate, Mod-High, High) and primary concerns (up to three). The automatic values use the same words.
* **Header windows.** Both PDF layouts, the HTML, the preview and the Word file list every window still ahead
  in the header (primary, then backups, one line each; a window that closed more than 30 minutes ago drops
  off, so a reissue after a scrub shows the remaining days).
* **Word** downloads the legacy layout as an editable `.docx` (seal and logo, every window, discussion, one
  section per window, notes, next forecast), built in the browser like the Excel file.
* **PDF + database CSV**: with **+ database CSV** ticked (the default, kept per mission), each PDF download is
  followed by the database CSV. The first time, the browser may ask to allow multiple downloads from the page.
* **CSV** downloads the 45 WS database format (`LMEF_Forecast_output.csv`): one row per window with
  `Mission_ID, Attempt_ID, mission_name, vehicle, issued_utc, forecaster, window_index, window_open_utc,
  window_close_utc, pov_pct_1-6, primary_concern_1-3, weather, visibility_mi, temperature_f,
  relative_humidity_pct, wind_dir_deg, wind_min_kt, wind_max_kt, cloud1-3 type/coverage/base/tops,
  risktype/risklevel 1-4, next_forecast, discussion`. `Mission_ID` and `Attempt_ID` are left blank for the
  database to fill; there is no pad column. Values quoted, empty fields bare, times MM/DD/YYYY h:mm AM in
  UTC, cloud heights with thousands separators, a missing second or third cloud group as 0, winds in knots,
  UTF-8 with BOM.
* **PoV slots** (`pov_pct_1` to `pov_pct_6`) hold one value per hour of the window, up to six. A window
  shown as a trend spreads the trend evenly from the first slot to the last (4 h window, 5% -> 20%:
  5, 10, 15, 20). A window without a trend repeats its PoV in every slot. A window shorter than one hour
  (or instantaneous) has one PoV and no trend: the value goes in `pov_pct_1` only.
  Windows longer than six hours spread the trend over the six slots. Past windows leave the slots empty.

**Solar Activity (your own constraints).** The page has no built-in solar translation tables. Each forecaster
defines their own on the Solar Activity row (**Edit constraints**): a name, a level for each 10% step of the
SWPC 3-day S1-or-greater chance (10 MeV at 10 pfu; the step at or below the chance, plus 99% for a max alert)
on days 1-3, and up to two "event under way" rules (current GOES >=10 MeV flux at or above a pfu value within
12 h of the window raises the level). Choose a constraint per mission; with **None** the level is set by hand.
Constraints are kept in this browser only (`localStorage` key `lmef:solarc`, like the other customer
constraints) and never go into the repository or the public page. **Export** saves them as
`LMEF_solar_constraints.json` and **Import** merges a file by name, to share between forecasters. Missions
saved with the old built-in tables now show None until a constraint is chosen.

**Mission name on the products** reads vehicle first ("Vulcan KA-01", "Falcon 9 Starlink 3-48") unless the
mission name already starts with the vehicle; the database CSV keeps mission and vehicle in their own columns.

## Deterministic models on probability graphs

A single deterministic run can only say yes or no, so on precipitation, lightning and probability-type
constraint graphs those models are no longer drawn as 0%/100% lines. The percent lines are true probabilities
only (ensembles, time-lagged runs, MOS, NBM, SPC). Under the graph a strip shows each deterministic model per
column: for precipitation the cell is shaded by the model's amount (0.01-0.09, 0.10-0.24, 0.25 in +), for
lightning by whether the model has it, and for a constraint by whether it is met. Hover a cell for the value;
the graph cursor follows. The dashed **Deterministic models agree** line (share of deterministic models saying
yes) is drawn when two or more are on, and can be turned off with the checkbox on the strip. In this edition
the deterministic models carry no lightning signal (lightning comes from MOS, NBM and SPC), so the lightning
strip shows a note instead.

## Fire Weather Forecast (burn product)
Haines is gone; the burn page adds **Inversion base** (the lowest level where temperature rises with height,
surface to 700 hPa, 0 ft = surface-based) and the **chance of an inversion below 1,000 ft** (share of model
profiles with one). The **Fire Weather Forecast** panel under the table shows the finished one-page product:
header, burn unit and valid time, an editable discussion written from the forecast, the prescription and
when the forecast meets it, and an hourly table (sky, temperature, RH, 20 ft wind, mixing height, transport
wind, LDSI, LVORI, inversion base and chance, rain, chance in prescription). **Save and publish** downloads
it as the PDF.

## LMEF customers, vehicles and pads
Choosing a **Provider** (customer) limits the **Vehicle** and **Pad** lists to what that customer flies
(`PROVIDER_ASSETS` in `docs/lmef-config.js`): SpaceX Falcon 9, Falcon Heavy and Starship from SLC-40,
LC-39A and SLC-37; ULA Vulcan and Atlas V from SLC-41; NASA SLS from LC-39B; Blue Origin New Glenn from
LC-36; Range Support and US Navy any pad; Other everything. **Other…** in the vehicle list lets you type
one. A mission opened from the schedule keeps its own pad and vehicle even if they aren't on the list.

## LMEF liftoff wind range
The liftoff wind on the product is at the liftoff constraint height, rounded to the nearest 5 mph, built
one of three ways (**Wind range on the product** in the setup): **Sustained to peak (window average)**,
the default; **Lowest sustained to highest peak**; or **Sustained only**. The direction is the forecast
direction at the middle of the window.

## LMEF PoV trend
Each window of an hour or longer can show its PoV as a trend (for example **10% → 25%**): tick **Show a
trend on the product** in the product editor. Windows under an hour have one PoV, so the option is not offered. The start and end default to the PoV in the window's first and last hour and can
be changed. The trend appears in both PDF layouts, the preview and HTML; Excel shows the same text; the
database CSV spreads it across `pov_pct_1` to `pov_pct_6` (see above).

## LMEF CSV export (for databases)
**CSV** on the LMEF page downloads two tables that join on `forecast_id`
(`<mission slug>_<issued, YYYYMMDDTHHMMSSZ>`). Both use a fixed set of snake_case columns, so every
file loads into the same table; times are ISO 8601 UTC (`2026-10-27T21:00:00Z`); numbers carry no
units (units are in the column names); unknown values are empty; booleans are `true`/`false`; UTF-8,
comma-separated, CRLF line ends, text quoted only when needed. `format_version` is `lmef-csv-1`.
* `<file>_windows.csv`: one row per window. Mission, vehicle, pad, issue time, forecaster, window
  index and key (`launch_day`, `24_hour_delay`, ...), open and close, `pov_pct`, up to three primary
  concerns, weather, `visibility_mi`, `temperature_f`, `relative_humidity_pct`, liftoff wind direction
  and min/max in mph and kt, three cloud layers (type, coverage, base and tops in ft), the three standard
  risk criteria (`risk_upper_level_wind_shear`, `risk_booster_recovery_weather`, `risk_solar_activity`; empty when turned off) plus `risk_custom` ("name: level; ..."), the liftoff
  constraint, the flight-through-precipitation flag, next forecast and the discussion.
* `<file>_hourly.csv`: one row per hour of each window: `pov_pct`, every rule's probability
  (`lightning_rule_pct`, ..., `flight_through_precipitation_pct`, `liftoff_winds_pct`; empty when a
  rule doesn't apply), temperature, dew point, precipitation and lightning chances, and 200 ft wind.

## Consistent forecasts across points (planning page)
An edit at one point carries to the others: each other point gets the same adjustment (official
minus guidance) on top of its own guidance, so the differences the guidance expects between points
are kept. Temperatures move by degrees, winds by percentage, probabilities and cloud cover by points.
Distance sets the strength (full within 15 km, tapering to 40 % at 45 km and beyond, so Patrick gets
about 45 % of a KSC change). Cells edited by hand at another point are never overwritten; carried
cells are marked with a teal corner instead of gold. One undo reverses the edit everywhere.
* **Edits also apply to** (above the table): turn linking off, or untick points.
* **Alt (Option):** press it before an edit (or hold it while clicking) to change only this point;
  Esc cancels.
* **Consistency flags:** neighbouring points (within 25 km) whose difference in an edited period strays
  from what the guidance expects (more than 3°F, 5 kt or 30 % of the wind, or 25 points for a
  probability). The list offers Show, Match (give one point the other's adjustment) and "Carry this
  point's edits to the other points"; the flags also appear in the publish check.

## Interactive HTML product
The HTML that Publish writes for the planning and exposure forecasts is an interactive page, not a
copy of the PDF: forecast points as tabs, one continuous table that scrolls with sticky headers and
parameter names, time across or time down, local or UTC, wind units, parameter-group filters, jumps to
each day, graphs with hover readouts, light and dark themes, and a print layout. Customer products
(HTML, PDF, Excel, CSV) show the forecast only: nothing about guidance values or the forecaster's
edits. Each publish also keeps a private verification copy (official values with the guidance beside
them) in that browser, which the Verification tab picks up automatically. It's a single file with no outside links, so it can be emailed or
put on a shared drive.

## Offline copy (one HTML file)
`docs/ER_Weather_Tools.html` has the planning, exposure, LMEF and TAF tools in a single file with
everything built in. Download it from the "Offline copy" link in the tab bar (or from the repo),
save it anywhere, and double-click it to open in Edge or Chrome. Nothing to install and no Python.
* Guidance comes straight from the public services (Open-Meteo, IEM, SPC, aviationweather.gov,
  Launch Library 2, SWPC); the data this repo mirrors (MOS, RRFS/REFS and calibrated thunder, SPC,
  launches, protons) is read from the GitHub Pages site, so the machine needs internet access to them.
* Edits, settings and drafts are saved in that browser on that computer. To share them between
  forecasters, use **Workspace** in the tab bar: "Save workspace file…" writes everyone's
  in-progress planning, exposure, LMEF and TAF work (and an optional handoff note) to one JSON file
  for the shared drive; "Open workspace file…" loads a teammate's file and reloads the tools. Each
  person's initials, time zone, wind units and theme stay their own. In Edge and Chrome the file
  stays linked for the session, so Save updates the same file; otherwise it downloads a new one.
  Opening a file replaces your current work in the tools you tick, after showing who saved it and when.
* The file is rebuilt automatically by the "Build standalone file" workflow whenever the pages change;
  download it again to get updates. To build it by hand: `python pipeline/build_standalone.py`.

## How the guidance is verifying (forecast editor)
Below the graph on the planning, exposure and LMEF pages, a panel plots the last 24 hours of
observations against every guidance source and the blend for the parameter on the graph
(temperature, dew point, 54/200 ft sustained or peak wind, direction), with each source's error
and bias over those hours and its automatic weight. Observations are the verification workflow's
hourly record (towers, or the KCOF METAR at Patrick); a pad without its own record uses the
nearest point within 9 km and says so. Past model values come from their recent runs
(Open-Meteo past_days), so the panel shows how the guidance has been doing today, not a formal
score. Click a source to highlight its line.

## Verification and automatic model weights
`pipeline/verify.py` runs hourly (".github/workflows/verify.yml") and keeps everything under
`docs/data/verif/`:
* **Observations** (`obs/YYYYMMDD.json`), hourly at each forecast point:
  * WINDS towers (codiapi WINDS range API): 54 ft and 200 ft sustained (hour mean and highest
    one-minute mean) and peak winds, direction, temperature and dew point. 200 ft at LC-39B is
    interpolated in log height between the 132 and 257 ft sensors; sides use the prevailing side.
    Tower mapping is at the top of the script (SLF 0412/0313/0512, LC-39B 0211/LC39B, KXMR
    0303/0002, SLC-37 0108/LC37); Patrick has no nearby tower and uses the KCOF METAR.
  * MERLIN cloud-to-ground and cloud-to-cloud counts within 5 and 10 nmi (codiapi lightning range APIs).
  * MRMS MultiSensor QPE 01H Pass2 (gauge-corrected hourly rainfall) from NOAA's AWS archive, at the
    point and the wettest pixel within about 2 km.
  * KTTS, KXMR and KCOF METARs (IEM): temperature, dew point, visibility, thunder.
* **Guidance archive** (`pending/*.json.gz`): at 05Z and 17Z every source's forecast for the next
  7 days at each point (Open-Meteo models and ensembles, the MOS mirror, RRFS/REFS and calibrated
  thunder from `hires.json`), plus an equal-weight and an auto-weighted blend. Each file is scored
  as its hours become final (6 h after valid time) and removed once complete.
* **Scores** (`stats/YYYYMMDD.json`, `summary.json`): error sums by point, parameter, lead band
  (0-6 h, 6-24 h, day 2, days 3-5, days 6-7) and source, and 7/30/90-day scorecards.
* **Weights** (`weights.json`): for each point, parameter group (temperature/dew point, sustained
  wind, peak wind, direction, precipitation, lightning, wind thresholds) and lead band, each source's
  weight is the median error over its own error (mean squared error, or Brier score for
  probabilities), from the last 45 days with a 15-day half-life, shrunk toward 1 until it has about
  150 pairs and kept between 0.25 and 3. A group is switched off if the auto-weighted blend stops
  beating the equal blend over the last 30 days.

The forecast pages read `weights.json` and multiply each source's weight by its factor for the
point (or the nearest verified point), parameter and lead time; "Weight models by how well they
verify here" in Guidance sources turns it off. The **Verification** tab shows the scorecard, skill
by lead time, reliability diagrams, the weights and a day-by-day case browser. Official forecasts
are scored there from the published CSVs you load (files or a whole folder); they stay on that
computer and are never uploaded.

## Exposure forecast verification
The verification workflow also keeps every WINDS tower and sensor height hourly (`towers` in each
obs file: hour mean, highest one-minute mean, highest peak, and temperature), so exposure
constraints can be checked at the pad and height they're written for.
* **Forecast editor:** on the exposure page the "How the guidance is verifying" panel compares any
  wind height or constraint with the nearest tower within 4 km at that height (exact, interpolated
  between two sensors in log height, or the nearest sensor within 35 %), draws the constraint's limit,
  and counts the observed hours that met it.
* **Verification copy:** each publish keeps the official values with the guidance beside them in the
  browser (not in the customer CSV), so verification can show what the forecaster's edits added.
* **Verification tab, Exposure forecasts:** load published exposure CSVs (files or a folder). For each
  operation and constraint it shows the periods scored, how often the constraint was met, Brier scores
  for the official forecast and the guidance, POD/FAR/CSI at 50 %, the highest forecast and observed
  extreme, a timeline of forecast probability against the observed wind and limit, a reliability
  diagram, and wind accuracy at the constraint heights. Exposure forecasts are kept only in that
  browser; nothing (operation names, constraint values) is uploaded.
