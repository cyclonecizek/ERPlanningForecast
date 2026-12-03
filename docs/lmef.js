"use strict";
/* ============================================================
   Launch Mission Execution Forecast (LMEF) page
   The editor (table and graphs) holds the hourly forecast for every launch
   window; the product is built from those official values. Settings for the
   mission, windows, constraints and risk criteria live in the setup panel.
   ============================================================ */
const CONCERN_WORD = { rl:"Lightning Rule", rcu:"Cumulus Cloud Rule", raa:"Anvil Cloud Rules", rda:"Anvil Cloud Rules", rdb:"Debris Cloud Rules", rdw:"Disturbed Weather Rule", rtc:"Thick Cloud Layers Rule", rsm:"Smoke Plume Rule", ref:"Surface Electric Fields Rule", rftp:"Flight Through Precip" };
const CONCERN_NAMES = new Proxy({}, { get:(t, k) => k === "xlw" ? windsName() : CONCERN_WORD[k] || (RULES.find(r => r.k === k) || {}).product, ownKeys:() => [...RULES.map(r => r.k), "rftp", "xlw"], getOwnPropertyDescriptor:() => ({ enumerable:true, configurable:true }) });
const SX = { launches:[], upper:null, proton:null, recov:{}, lastPad:null };
/* ---------- time formatting ---------- */
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const lpad = n => String(n).padStart(2, "0");
const lDate = ms => { const p = lp(ms); return `${p.d} ${MON[p.mo - 1]} ${p.y}`; };
const lHM = ms => { const p = lp(ms); return `${lpad(p.h)}${lpad(p.mi)}`; };
const zHM = ms => { const d = new Date(ms); return `${lpad(d.getUTCHours())}${lpad(d.getUTCMinutes())}`; };
const winText = (a, b) => a && b ? `${lDate(a)} / ${lHM(a)} – ${lHM(b)}L (${zHM(a)} – ${zHM(b)}Z)` : "–";
/* the windows the header lists: primary and backups still ahead (a window that closed over 30 min ago is
   dropped, so a reissue after a scrub shows the remaining days); the primary when all have passed */
function hdrWins(){
  const ws = (L.windows || []).filter(w => w && w.a && w.b), t0 = Date.now() - 30*60e3, live = ws.filter(w => w.b >= t0);
  return live.length ? live : ws.slice(0, 1);
}
const issuedText = ms => `${lDate(ms)} / ${lHM(ms)}L (${zHM(ms)}Z)`;
function toInput(ms){ if (!ms) return ""; const p = lp(ms); return `${p.y}-${lpad(p.mo)}-${lpad(p.d)}T${lpad(p.h)}:${lpad(p.mi)}`; }
function fromInput(v){
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); if (!m) return null;
  const base = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  for (const off of [4, 5]){ const t = base + off*H, p = lp(t); if (p.h === +m[4] && p.d === +m[3] && p.mi === +m[5]) return t; }
  return base + 5*H;
}

/* ---------- upcoming launches (Launch Library 2, mirrored by the workflow) ---------- */
async function fetchLaunches(){
  let j = null;
  try { j = await getJSON(`${DATA_BASE}data/launches.json?ts=${Date.now()}`, 8000); } catch (e) { j = null; }
  if (!j || !j.results){
    const c = (() => { try { return JSON.parse(localStorage.getItem("lmef:ll2") || "null"); } catch (e) { return null; } })();
    if (c && Date.now() - c.t < 3600e3) j = c.j;
    else {
      try {
        j = await getJSON("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?location__ids=12,27&limit=15", 15000);
        if (!j || !(j.results || []).length) j = await getJSON("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=40", 15000);
        try { localStorage.setItem("lmef:ll2", JSON.stringify({ t:Date.now(), j })); } catch (e) {}
      }
      catch (e) { j = c ? c.j : null; }
    }
  }
  const fl = r => /Cape Canaveral|Kennedy|Florida/i.test(((r.pad || {}).location || {}).name || (r.pad || {}).name || "");
  const res = ((j && j.results) || []).filter(fl);
  return res.map(r => {
    const nm = String(r.name || ""), parts = nm.split(" | ");
    const padName = (r.pad && (r.pad.name || "")) || "";
    const pad = PADS.find(p => p.match.test(padName));
    return {
      id: r.id || nm, name: parts[1] || nm, vehicle: (r.rocket && r.rocket.configuration && (r.rocket.configuration.name || r.rocket.configuration.full_name)) || parts[0] || "",
      pad: pad ? pad.id : null, padName, net: Date.parse(r.net), w0: Date.parse(r.window_start || r.net), w1: Date.parse(r.window_end || r.net),
      status: r.status && (r.status.abbrev || r.status.name) || "", provider: (r.launch_service_provider && r.launch_service_provider.name) || "",
    };
  }).filter(x => isFinite(x.net)).sort((a, b) => a.net - b.net);
}

/* upper-level winds from GFS (max speed 300-200 hPa, kt) */
async function fetchUpper(pad){
  if (DEMO) return { t:[], max:[] };
  const lv = [300, 250, 200];
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${pad.lat}&longitude=${pad.lon}&hourly=${lv.map(l => `wind_speed_${l}hPa`).join(",")}&models=gfs_seamless&wind_speed_unit=kn&timeformat=unixtime&timezone=GMT&forecast_days=8`, 30000);
  const hr = j.hourly || {}, t = (hr.time || []).map(x => x*1000);
  return { t, max: t.map((_, i) => Math.max(...lv.map(l => (hr[`wind_speed_${l}hPa`] || [])[i] ?? 0))) };
}
/* solar activity: current GOES >=10 MeV integral flux, plus the SWPC 3-day S1-or-greater probabilities */
async function fetchProton(){
  if (DEMO) return { now: 0.4, days: [{ d: Date.now(), p: 1 }, { d: Date.now() + 86400e3, p: 1 }, { d: Date.now() + 2*86400e3, p: 1 }] };
  const out = { now:null, days:[] };
  try {
    let j = null; try { j = await getJSON(`${DATA_BASE}data/protons.json?ts=${Date.now()}`, 8000); } catch (e) { j = null; }
    if (!j) j = await getJSON("https://services.swpc.noaa.gov/json/goes/primary/integral-protons-1-day.json", 15000);
    const ten = (Array.isArray(j) ? j : []).filter(r => /10 MeV/.test(r.energy || "") && r.flux != null);
    if (ten.length) out.now = +ten[ten.length - 1].flux;
  } catch (e) { /* unavailable */ }
  try {
    let t = null; try { const r = await fetch(`${DATA_BASE}data/3day.txt?ts=${Date.now()}`, { cache:"no-store" }); if (r.ok) t = await r.text(); } catch (e) { t = null; }
    if (!t){ const r = await fetch("https://services.swpc.noaa.gov/text/3-day-forecast.txt", { cache:"no-store" }); if (r.ok) t = await r.text(); }
    if (t){
      const blk = t.split(/Solar Radiation Activity Forecast/i)[1] || "";
      const hdr = blk.match(/\n\s*((?:[A-Z][a-z]{2} \d{2}\s+){3})/); const row = blk.match(/S1 or greater\s+(\d+)%\s+(\d+)%\s+(\d+)%/);
      const yr = new Date().getUTCFullYear();
      if (hdr && row){ const ds = hdr[1].trim().split(/\s{2,}/); ds.forEach((d, i) => { const ms = Date.parse(`${d} ${yr} 00:00 UTC`); if (isFinite(ms)) out.days.push({ d: ms, p: +row[i + 1] }); }); }
    }
  } catch (e) { /* unavailable */ }
  return out;
}
/* recovery sites: winds from the forecast API, seas from the marine API */
async function loadRecovery(){
  SX.recov = {};
  for (const r of L.recovery || []){
    if (!isFinite(+r.lat) || !isFinite(+r.lon)) continue;
    try {
      if (DEMO){ SX.recov[r.id] = demoRecov(); continue; }
      const [w, m] = await Promise.all([
        getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${r.lat}&longitude=${r.lon}&hourly=wind_speed_10m,wind_gusts_10m&wind_speed_unit=kn&timeformat=unixtime&timezone=GMT&forecast_days=8`, 25000),
        getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${r.lat}&longitude=${r.lon}&hourly=wave_height&timeformat=unixtime&timezone=GMT&forecast_days=8`, 25000).catch(() => null),
      ]);
      const t = ((w.hourly || {}).time || []).map(x => x*1000);
      const wt = m && m.hourly ? (m.hourly.time || []).map(x => x*1000) : [];
      SX.recov[r.id] = { t, wind:(w.hourly || {}).wind_speed_10m || [], gust:(w.hourly || {}).wind_gusts_10m || [], wt, wave: m && m.hourly ? m.hourly.wave_height || [] : [] };
    } catch (e) { SX.recov[r.id] = { err:true }; }
  }
  sched();
}
function demoRecov(){ const t0 = Math.floor(Date.now()/H)*H, t = [], wind = [], gust = [], wave = []; for (let i = 0; i < 190; i++){ t.push(t0 + i*H); wind.push(12 + 6*Math.sin(i/14)); gust.push(17 + 7*Math.sin(i/14)); wave.push(1.4 + 0.6*Math.sin(i/20)); } return { t, wind, gust, wt:t, wave }; }
function recoveryEval(A, B){
  const res = [];
  for (const r of L.recovery || []){
    const d = SX.recov[r.id]; if (!d || d.err) continue;
    const inW = (ts, arr) => ts.map((x, i) => x >= Math.floor(A/H)*H && x <= Math.ceil(B/H)*H ? arr[i] : null).filter(v => v != null);
    const g = inW(d.t, d.gust.length ? d.gust : d.wind), wv = inW(d.wt, d.wave).map(m => m*3.28084);
    const gmax = g.length ? Math.max(...g) : null, wmax = wv.length ? Math.max(...wv) : null;
    const wl = +r.windKt || null, hl = +r.waveFt || null;
    const ratio = Math.max(wl && gmax != null ? gmax/wl : 0, hl && wmax != null ? wmax/hl : 0);
    res.push({ name:r.name || "Recovery site", gmax, wmax, lv: ratio >= 1 ? 2 : ratio >= 0.8 ? 1 : 0 });
  }
  return res;
}


/* ---------- extra inputs for the risk criteria ---------- */
function loadExtras(){
  const pad = PADS.find(p => p.id === L.pad) || PADS[2];
  fetchUpper(pad).then(u => { SX.upper = u; refreshProduct(); }).catch(() => {});
  fetchProton().then(k => { SX.proton = k; refreshProduct(); }).catch(() => {});
  loadRecovery();
}
const sched = () => refreshProduct();

/* ---------- product values for one window, from the official forecast ---------- */
const median = a => { a = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!a.length) return null; const k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k])/2; };
const KT2MPH = 1.150779;
const r5 = v => Math.max(5, Math.min(95, Math.round(v/5)*5));
function derive(i){
  const w = (L.windows || [])[i]; if (!w) return {};
  if (w.b < Date.now() - 30*60e3) return { past:true };
  const sid = SITES[0].id, OFs = typeof officialFor === "function" && S.agg[sid] ? officialFor(sid) : null;
  if (!OFs || !S.rows) return { pending:true };
  const o = OFs.o, rows = S.rows;
  /* rows inside the window, weighted by how much of each hour the window covers */
  const inW = rows.map((r, ri) => [ri, Math.max(0, Math.min(r.b, w.b) - Math.max(r.a, w.a))/H]).filter(x => x[1] > 0 || (w.b === w.a && rows[x[0]].a <= w.a && rows[x[0]].b > w.a));
  if (!inW.length) return { outOfRange:true };
  const wsum = inW.reduce((s, x) => s + (x[1] || 1), 0);
  const wmean = k => { let s = 0, n = 0; for (const [ri, wt] of inW){ const v = o[k] && o[k][ri]; if (v == null) continue; s += v*(wt || 1); n += (wt || 1); } return n ? s/n : null; };
  const wmax = k => { const v = inW.map(([ri]) => o[k] && o[k][ri]).filter(x => x != null); return v.length ? Math.max(...v) : null; };
  const pov = wmean("rpov");
  const ranks = Object.keys(CONCERN_NAMES).filter(k => P[k]).map(k => [k, wmean(k) ?? 0]).sort((a, b) => b[1] - a[1]);
  const concerns = [...new Set(ranks.filter(x => x[1] >= 5).map(x => CONCERN_NAMES[x[0]]))].slice(0, 2);
  /* PoV through the window: hourly up to 12 h, then 2- or 3-hour pieces */
  let seg = null;
  if ((w.b - w.a)/H >= 2){
    const step = inW.length <= 12 ? 1 : inW.length <= 24 ? 2 : 3; seg = [];
    for (let k = 0; k < inW.length; k += step){
      const part = inW.slice(k, k + step); const a = Math.max(rows[part[0][0]].a, w.a), b = Math.min(rows[part[part.length - 1][0]].b, w.b);
      const v = part.map(([ri]) => o.rpov[ri]).filter(x => x != null);
      seg.push({ a, b, pov: v.length ? r5(v.reduce((x, y) => x + y, 0)/v.length) : null });
    }
  }
  const povFirst = o.rpov[inW[0][0]] != null ? r5(o.rpov[inW[0][0]]) : null, povLast = o.rpov[inW[inW.length - 1][0]] != null ? r5(o.rpov[inW[inW.length - 1][0]]) : null;
  const midRi = inW[Math.floor(inW.length/2)][0];
  const pp = wmax("pp1") ?? 0, lt = wmax("lt1") ?? 0;
  const wxRain = pp >= 80 ? "Showers" : pp >= 60 ? "Num Showers" : pp >= 30 ? "Sct Showers" : pp >= 15 ? "Isol Showers" : "None";
  const wxTs = lt >= 80 ? "Tstorms" : lt >= 60 ? "Num Tstorms" : lt >= 30 ? "Sct Tstorms" : lt >= 15 ? "Isold Tstorms" : null;
  let wx = wxTs || wxRain;
  let T = o.t[midRi], Td = o.td ? o.td[midRi] : null, RHo = o.rh ? o.rh[midRi] : null;
  /* liftoff wind range at the constraint height, rounded to the nearest 5 mph:
     "avg" (default) window-average sustained to window-average peak, "minmax" lowest sustained to highest peak,
     "sust" lowest to highest sustained */
  const hk = o["s" + liftoffH()] ? liftoffH() : 200, sArr = inW.map(([ri]) => o["s" + hk][ri]).filter(v => v != null), gArr = inW.map(([ri]) => o["g" + hk][ri]).filter(v => v != null);
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0)/a.length : null, n5 = v => v == null ? null : Math.max(0, Math.round(v*KT2MPH/5)*5);
  const mode = L.windRange || "avg", dir = o.dir[midRi];
  let lo = mode === "avg" ? n5(avg(sArr)) : n5(sArr.length ? Math.min(...sArr) : null);
  let hi = mode === "avg" ? n5(avg(gArr)) : mode === "sust" ? n5(sArr.length ? Math.max(...sArr) : null) : n5(gArr.length ? Math.max(...gArr) : null);
  if (lo != null && hi != null && hi <= lo) hi = lo + 5;
  let dirW = dir, fallback = [];
  /* clouds and visibility come from the guidance members */
  const G = S.G[sid], TL = S.TL, i0 = TL.idx(Math.floor(w.a/H)*H), i1 = Math.min(TL.n - 1, TL.idx(Math.ceil(w.b/H)*H));
  const mem = G ? G.src.flatMap(s => s.members) : [];
  const mx = (m, k) => { let v = null; for (let x = i0; x <= i1; x++){ const q = m[k] && m[k][x]; if (q != null && (v == null || q > v)) v = q; } return v; };
  const mn = (m, k) => { let v = null; for (let x = i0; x <= i1; x++){ const q = m[k] && m[k][x]; if (q != null && (v == null || q < v)) v = q; } return v; };
  /* when the official rows have no temperature or wind for this window (guidance still loading, a
     source missing a field), read them straight from the members, like the clouds */
  const atMid = k => { const x = TL.idx(Math.floor(rows[midRi].a/H)*H); return median(mem.map(m => m[k] ? m[k][x] : null).filter(v => v != null)); };
  if (T == null){ T = atMid("t"); if (T != null) fallback.push("temperature"); }
  if (Td == null) Td = atMid("td");
  if (lo == null || hi == null || dirW == null){
    const sM = median(mem.map(m => { let a = 0, n = 0; for (let x = i0; x <= i1; x++){ const q = (m["s" + hk] || m.s10 || [])[x]; if (q != null){ a += q; n++; } } return n ? a/n : null; }).filter(v => v != null));
    const gM = median(mem.map(m => { let a = 0, n = 0; for (let x = i0; x <= i1; x++){ const q = (m["g" + hk] || m.g10 || [])[x]; if (q != null){ a += q; n++; } } return n ? a/n : null; }).filter(v => v != null));
    if (lo == null && sM != null) lo = n5(sM); if (hi == null && gM != null) hi = Math.max((lo ?? 0) + 5, n5(gM));
    if (dirW == null){ const x = TL.idx(Math.floor(rows[midRi].a/H)*H); let u = 0, v = 0, n = 0; for (const m of mem){ const d = (m.d10 || [])[x], sp = (m.s10 || [])[x]; if (d == null || sp == null) continue; u += -sp*Math.sin(d*Math.PI/180); v += -sp*Math.cos(d*Math.PI/180); n++; } if (n) dirW = (Math.atan2(-u/n, -v/n)*180/Math.PI + 360) % 360; }
    if (lo != null) fallback.push("liftoff winds");
  }
  const vis = median(mem.map(m => mn(m, "vis"))), visMiF = vis == null ? 10 : vis/1609.34;
  const visTxt = visMiF >= 6.5 ? "7+ mi" : visMiF >= 5.5 ? "6 mi" : visMiF >= 4.5 ? "5 mi" : visMiF >= 3.5 ? "4 mi" : visMiF >= 2.5 ? "3 mi" : visMiF >= 1.5 ? "2 mi" : visMiF >= 0.875 ? "1 mi" : visMiF >= 0.625 ? "3/4 mi" : visMiF >= 0.375 ? "1/2 mi" : visMiF >= 0.25 ? "1/4 mi" : "M1/4 mi";
  const rhNow = RHo != null ? RHo : T != null && Td != null ? rhFrom(T, Td) : null;
  if (wx === "None" && rhNow != null){ if (visMiF < 0.625 && rhNow >= 95) wx = "Fog"; else if (visMiF < 6 && rhNow >= 90) wx = "Mist"; }
  const cl = median(mem.map(m => mx(m, "cl"))), cm = median(mem.map(m => mx(m, "cm"))), ch = median(mem.map(m => mx(m, "ch")));
  const lcb = median(mem.map(m => mn(m, "lcb")).filter(v => v != null && v < 12000));
  const cov = p => p == null || p < 6.25 ? null : p < 31.25 ? "Few" : p < 56.25 ? "Scattered" : p < 93.75 ? "Broken" : "Overcast";
  const rr = v => Math.round(v/500)*500, conv = Math.min(1, (pp + lt)/100);
  const clouds = [];
  if (cov(cl)){ const base = rr(lcb != null ? Math.max(1000, lcb) : 4000), ltype = lt >= 30 ? "Cumulonimbus" : pp >= 60 && cl >= 90 ? "Nimbostratus" : base < 2000 && cl >= 75 ? "Stratus" : cl >= 75 ? "Stratocumulus" : "Cumulus";
    clouds.push({ type:ltype, cov:cov(cl), base, tops: rr(ltype === "Cumulonimbus" ? Math.max(35000, base + 30000) : base + 4000 + 14000*conv) }); }
  if (cov(cm)) clouds.push({ type:"Altostratus", cov:cov(cm), base:12000, tops:16000 });
  if (cov(ch)) clouds.push({ type: ch >= 75 ? "Cirrostratus" : "Cirrus", cov:cov(ch), base:28000, tops:35000 });
  /* the product carries up to three cloud groups: the three with the most cover, kept low to high */
  if (clouds.length > 3){ const covRank = { Few:1, Scattered:2, Broken:3, Overcast:4 }; const keep = clouds.map((c2, k) => [k, covRank[c2.cov] || 0]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map(x => x[0]).sort((a, b) => a - b); clouds.splice(0, clouds.length, ...keep.map(k => clouds[k])); }
  if (!clouds.length) clouds.push({ type:"None", cov:"", base:null, tops:null });
  /* additional risk criteria */
  const A = w.a, B = w.b, risk = {}, why = {};
  if (SX.upper && SX.upper.t.length){ const v = SX.upper.t.map((t, k) => t >= Math.floor(A/H)*H && t <= Math.ceil(B/H)*H ? SX.upper.max[k] : null).filter(x => x != null); const m = v.length ? Math.max(...v) : 0; risk.shear = RISK_AUTO[m >= 140 ? 2 : m >= 100 ? 1 : 0]; why.shear = `jet up to ${Math.round(m)} kt`; }
  if (SX.proton){
    const dayP = (SX.proton.days || []).filter(x => A < x.d + 86400e3 && B > x.d).map(x => x.p);
    const p = dayP.length ? Math.max(...dayP) : null, now = SX.proton.now, soon = A - Date.now() < 12*H;
    /* the SWPC 3-day forecast's S1-or-greater chance on the window's forecast day, translated to a level by the
       forecaster's chosen constraint; an event already under way near the window can raise it */
    const days = SX.proton.days || [], k = days.findIndex(x => A < x.d + 86400e3 && B > x.d);
    const pk = k >= 0 ? Math.max(...days.filter(x => A < x.d + 86400e3 && B > x.d).map(x => x.p)) : null;
    /* the forecaster's own solar constraint (none built in); without one the level is set by hand */
    const tbl = solarGet(L.solarTbl), flux = now != null ? `${now < 1 ? now.toFixed(2) : Math.round(now)} pfu now` : "";
    if (tbl){
      let lvl = k >= 0 ? solarCat(tbl, Math.min(k, 2), pk) : "Low";
      for (const b of tbl.bump || []){ if (b && b.pfu != null && isFinite(+b.pfu) && soon && now != null && now >= +b.pfu && RISK.indexOf(b.lvl) > RISK.indexOf(lvl)) lvl = b.lvl; }
      risk.proton = lvl;
      why.proton = [flux, k >= 0 ? `S1+ ${pk}% on day ${Math.min(k, 2) + 1} → ${lvl} (${tbl.name})` : "beyond the 3-day forecast"].filter(Boolean).join(", ");
    } else why.proton = [flux, k >= 0 ? `S1+ ${pk}% on day ${Math.min(k, 2) + 1}` : "", "no solar constraint chosen: set the level by hand"].filter(Boolean).join(", ");
  }
  const rec = recoveryEval(A, B);
  if (rec.length){ risk.recovery = RISK_AUTO[Math.max(...rec.map(r => r.lv))]; why.recovery = rec.map(r => `${r.name}: gusts ${r.gmax == null ? "–" : Math.round(r.gmax) + " kt"}, seas ${r.wmax == null ? "–" : r.wmax.toFixed(1) + " ft"}`).join("; "); }
  return {
    pov: pov == null ? null : r5(pov), povFirst, povLast, multi: (w.b - w.a)/H >= 2, concerns: concerns.length ? concerns.join(", ") : "None", seg, wx, vis:visTxt,
    temp: T == null ? "" : `${Math.round(T)}°F`, rh: rhNow != null ? `${Math.round(rhNow)}%` : "",
    wind: lo == null || dirW == null ? "" : windText(dirW, lo, hi), windKt: lo == null ? null : { dir: Math.round(dirW/10)*10 || 360, lo: Math.round(lo/KT2MPH), hi: Math.round(hi/KT2MPH) }, fallback, clouds, risk, why, ranks,
  };
}
/* a private verification copy of each exported LMEF (this browser only), for the Verification tab */
function keepLMEFForVerify(){
  try {
    const pad = PADS.find(p => p.id === L.pad) || PADS[2], iss = L.issued || Date.now(), lim = L.liftoff || {};
    const rec = { id:`${L.mission || "Mission"}|${iss}`, mission:L.mission || "", vehicle:L.vehicle || "", provider:L.provider || "", pad:{ id:pad.id, name:pad.name, lat:pad.lat, lon:pad.lon },
      issued:iss, by:(prefs.initials || "").toUpperCase(), liftoff:{ h:lim.h || 200, kind:lim.kind || "peak", op:lim.op || ">", v:lim.v, unit:lim.unit || "kt" }, ftp:!!L.ftp,
      windows:(L.windows || []).map((w, i) => { const D = dayData(i), d = derive(i) || {}; return { i, a:w.a, b:w.b, pov: D.trend && D.povB != null ? D.povB : D.pov, concerns:D.concerns || "",
        rules:Object.fromEntries((d.ranks || []).map(([k, v]) => [k, Math.round(v)])) }; }) };
    const q = indexedDB.open("erwx-verify", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("official");
    q.onsuccess = () => { const os = q.result.transaction("official", "readwrite").objectStore("official"), g = os.get("lmef");
      g.onsuccess = () => { const arr = (g.result || []).filter(x => x.id !== rec.id && Date.now() - x.issued < 400*86400e3); arr.push(rec); os.put(arr, "lmef"); }; };
    /* the official archive: publicly announced launches only, without the customer's liftoff limit */
    if (L.publicLaunch && typeof archiveOnce === "function"){ const { liftoff, ...pub } = rec; archiveOnce(`lmef|${rec.mission}|${rec.pad.id}`, { type:"lmef", title: missionLabel() || rec.mission, subtitle: rec.pad.name, issued: iss, forecaster: rec.by }, { lmef: pub }, { w: pub.windows, by: pub.by }); }
  } catch (e) { /* storage unavailable */ }
}
/* the mission as the products print it: vehicle first ("Vulcan KA-01", "Falcon 9 Starlink 3-48"),
   unless the mission name already starts with the vehicle */
function missionLabel(){
  const m = (L.mission || "").trim(), v = (L.vehicle || "").trim();
  if (!v) return m; if (!m) return v;
  const norm = t => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  return norm(m).startsWith(norm(v)) ? m : `${v} ${m}`;
}
/* the liftoff wind in the customer's unit (the range is built in mph, rounded to 5) */
function windText(dir, loMph, hiMph){
  const u = windUnitLSP(), cv = v => u === "mph" ? v : u === "ft/s" ? Math.round(v*1.466667/5)*5 : Math.round(v/KT2MPH/5)*5;
  let a = cv(loMph), b = cv(hiMph); if (b <= a) b = a + 5;
  return `${String(Math.round(dir/10)*10 || 360).padStart(3, "0")}° ${a} - ${b} ${u === "kt" ? "kts" : u === "ft/s" ? "fps" : "mph"}`;
}
/* what the product shows: the derived values, with any field the forecaster overrode */
const OV_FIELDS = ["pov","concerns","wx","vis","temp","rh","wind"];
function dayData(i){
  const d = derive(i), ov = (L.days[i] && L.days[i].ov) || {}, out = { ...d };
  for (const f of OV_FIELDS) if (ov[f] !== undefined) out[f] = ov[f];
  if (ov.clouds) out.clouds = ov.clouds;
  /* the editor keeps the forecaster's layers as entered, a new blank one included, so the rows line up with
     ov.clouds; the products only show layers with a type */
  const edl = ov.clouds && ov.clouds.length ? ov.clouds : null;
  out.clouds = (out.clouds || []).filter(c => c.type && c.type !== "None").slice(0, 3);
  if (!out.clouds.length) out.clouds = [{ type:"None", cov:"", base:null, tops:null }];
  out.cloudsEd = edl || out.clouds;
  out.risk = { ...(d.risk || {}) };
  for (const r of L.risks){ if (ov.risk && ov.risk[r.id]) out.risk[r.id] = ov.risk[r.id]; else if (!out.risk[r.id]) out.risk[r.id] = "Low"; }
  out.showSeg = !(L.days[i] && L.days[i].showSeg === false);
  /* one PoV per hour: a window shorter than an hour has a single PoV, so it never carries a trend */
  const win = (L.windows || [])[i]; out.short = !!win && (win.b - win.a) < H;
  out.trend = !!ov.trend && !out.short;
  out.povA = ov.povA !== undefined ? ov.povA : d.povFirst; out.povB = ov.povB !== undefined ? ov.povB : d.povLast;
  /* the product's PoV: the window value, or "start → end" when the trend is on */
  out.povText = out.past ? "–" : out.trend && out.povA != null && out.povB != null ? `${out.povA}% → ${out.povB}%` : out.pov == null ? "–" : `${out.pov}%`;
  out.povShow = out.trend && out.povB != null ? Math.max(+out.povA || 0, +out.povB || 0) : +out.pov || 0;
  return out;
}
function draftDiscussion(){
  const g = dayData(0); if (!g || g.pending || g.outOfRange) return "";
  const sky = g.clouds && g.clouds[0] && g.clouds[0].type !== "None" ? `${g.clouds[0].cov.toLowerCase()} ${g.clouds[0].type.toLowerCase()}` : "mostly clear skies";
  const wxs = g.wx === "None" ? "no precipitation expected during the window" : `${g.wx.toLowerCase()} possible during the window`;
  const conc = g.concerns === "None" ? "Weather is not expected to be a concern for the primary window." : `The main concern for the primary window is the ${g.concerns.split(", ").join(" and the ")}.`;
  let s = `Guidance shows ${sky} at the pad with ${wxs}. ${g.wind ? `Liftoff winds at 200 ft are forecast from ${g.wind.replace(/^(\d+)°\s*/, "$1° at ")}. ` : ""}${conc}`;
  (L.windows || []).slice(1).forEach((w, k) => { const d = dayData(k + 1); if (d && d.pov != null) s += ` For the ${winLabel(k + 1)}, the probability of violation is ${d.pov}%${d.concerns && d.concerns !== "None" ? `, mainly for the ${d.concerns.split(", ")[0]}` : ""}.`; });
  return s + " [Add the synoptic setup and forecaster reasoning.]";
}
/* ---------- product (preview and HTML) ---------- */
/* PoV through a long window: one bar per segment, plus the best and worst periods */
const segOn = D => D && D.seg && D.seg.length > 1 && D.showSeg !== false;
function segSummary(D){
  const sg = D.seg, lo = Math.min(...sg.map(s => +s.pov)), hi = Math.max(...sg.map(s => +s.pov));
  /* the longest unbroken stretch at that value (ties go to the earliest) */
  const span = v => { let best = null, cur = null; sg.forEach(s => { if (+s.pov === v){ cur = cur ? { a:cur.a, b:s.b, n:cur.n + 1 } : { a:s.a, b:s.b, n:1 }; if (!best || cur.n > best.n) best = cur; } else cur = null; }); return `${lHM(best.a)}–${lHM(best.b)}L`; };
  return lo === hi ? `PoV is about the same through the window (${lo}%).` : `Best opportunity ${span(lo)} (${lo}%). Highest risk ${span(hi)} (${hi}%).`;
}
function segStrip(D){
  if (!segOn(D)) return "";
  const top = Math.max(50, ...D.seg.map(x => +x.pov));
  return `<div class="lm-seg"><h3>PoV through the window</h3><div class="lm-bars">${D.seg.map(s => { const [c] = POVC(+s.pov); return `<div class="b"><i style="height:${Math.max(5, 100*(+s.pov)/top)}%;background:${c}"></i><b>${s.pov}%</b><span>${lHM(s.a)}</span></div>`; }).join("")}</div><p>${segSummary(D)}</p></div>`;
}
const POVC = p => p >= 40 ? ["#B23A2E","High"] : p >= 20 ? ["#C98A1B","Moderate"] : ["#2F7A4A","Low"];
const RISKC = { Low:"#2F7A4A", Moderate:"#C98A1B", High:"#B23A2E" };
const risksOn = () => L.risks.filter(r => r.on && r.name);
function productHTML(logo){
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], issued = L.issued || Date.now(), W0 = (L.windows || [])[0] || {};
  const day = (i, w) => {
    const D = dayData(i); const [pc, pl] = POVC(D.povShow);
    const clouds = (D.clouds || []).filter(c => c.type);
    const rk = risksOn();
    return `<section class="lm-day">
      <div class="lm-dayhead"><h2>${winLabel(i)}</h2><span>${winText(w.a, w.b)}</span></div>
      <div class="lm-pov">
        <div class="lm-gauge" style="--p:${D.povShow};--c:${pc}"><div>${D.trend && D.povB != null ? `<b class="tr">${D.povA}<small>%</small> → ${D.povB}<small>%</small></b>` : `<b>${D.pov ?? "–"}<small>%</small></b>`}<span>Probability of violation<sup>1</sup></span></div></div>
        <div class="lm-conc"><h3>Primary concerns</h3><div class="lm-chips">${String(D.concerns || "None").split(/\s*,\s*/).filter(Boolean).map(c => `<span>${hesc(c)}</span>`).join("")}</div><p class="lm-lvl" style="color:${pc}">${pl} weather risk</p></div>
      </div>
      ${segStrip(D)}
      <div class="lm-grid ${rk.length ? "" : "two"}">
        <div class="lm-card"><h3>Weather conditions</h3>
          <dl><dt>Weather / visibility</dt><dd>${hesc(D.wx || "–")} / ${hesc(D.vis || "–")}</dd>
          <dt>Temperature / humidity</dt><dd>${hesc(D.temp || "–")} / ${hesc(D.rh || "–")}</dd>
          <dt>${windsName()} (${(L.liftoff && L.liftoff.h) || 200} ft)</dt><dd>${hesc(D.wind || "–")}</dd></dl></div>
        <div class="lm-card"><h3>Clouds</h3>
          <table><thead><tr><th>Type</th><th>Coverage</th><th>Base (ft)</th><th>Tops (ft)</th></tr></thead><tbody>${clouds.length ? clouds.map(c => `<tr><td>${hesc(c.type)}</td><td>${hesc(c.cov || "")}</td><td>${c.base ? Number(c.base).toLocaleString("en-US") : "–"}</td><td>${c.tops ? Number(c.tops).toLocaleString("en-US") : "–"}</td></tr>`).join("") : `<tr><td colspan="4">None</td></tr>`}</tbody></table></div>
        ${rk.length ? `<div class="lm-card"><h3>Additional risk criteria<sup>2</sup></h3>
          <dl class="lm-risk">${rk.map(r => { const v = (D.risk || {})[r.id] || "Low"; return `<dt>${hesc(r.name)}</dt><dd><span class="pill" style="background:${RISKC[v] || "#7D8B97"}">${hesc(v)}</span></dd>`; }).join("")}</dl></div>` : ""}
      </div>
    </section>`;
  };
  return `<div class="lm">
    <header class="lm-head">
      ${logo ? `<img src="data:image/png;base64,${logo.b64}" alt="45th Weather Squadron">` : `<img src="${LOGO_SRC}" alt="45th Weather Squadron" onerror="this.remove()">`}
      <div class="lm-title"><p class="lm-kicker">45th Weather Squadron</p><h1>Launch Mission Execution Forecast</h1>
        <div class="lm-mission"><b>${hesc(missionLabel() || "Mission name")}</b><span>${hesc(L.vehicle || "")}${pad ? " · " + pad.name : ""}</span></div></div>
      <div class="lm-meta"><div><span>Issued</span><b>${issuedText(issued)}</b></div><div><span>Launch window</span><b>${hdrWins().map(w => winText(w.a, w.b)).join("<br>") || "–"}</b></div></div>
    </header>
    <section class="lm-disc"><h3>Forecast discussion</h3><p>${hesc(L.discussion || "").replace(/\n/g, "<br>")}</p></section>
    ${(L.windows || []).map((w, i) => day(i, w)).join("")}
    <footer class="lm-foot">
      <div class="lm-next"><span>Next forecast will be issued</span><b>${hesc(L.next || "As Required")}</b></div>
      <ol><li>The probability of violation (PoV) is the chance of a local safety or customer weather constraint violation occurring at any random time during the launch window.</li>
      ${risksOn().length ? `<li>Additional risk criteria are not included in the PoV. They are mission-specific constraints and may not include every phenomenon within each risk factor.</li>` : ""}</ol>
    </footer>
  </div>`;
}
const LM_CSS = `.edgrid .u select{flex:1;width:100%;min-width:0;border:1px solid var(--rule);border-radius:7px;padding:6px 8px;background:var(--panel);color:var(--ink);font:inherit}.edgrid .crow select{min-width:120px}
.vehw{display:flex;gap:6px}.vehw select,.vehw input{flex:1;min-width:0}
.wrng{display:flex;flex-direction:column;gap:3px;font-size:12.5px;font-weight:600;margin:6px 0}.wrng select{border:1px solid var(--rule);border-radius:7px;padding:5px 7px;background:var(--panel);color:var(--ink)}
.trend{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:end}.trend .arr{font-size:18px;padding-bottom:6px}.lm-gauge b.tr{font-size:22px;white-space:nowrap}
.proflin{margin:-2px 0 6px;font-size:12px}.nxt{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.nxt input[type=date]:disabled{opacity:.45}
.lg{background:#fff;color:#000;max-width:780px;margin:0 auto;padding:18px;border-radius:10px;font-family:Helvetica,Arial,sans-serif}
.lg-note{font:600 11px Arial,sans-serif;color:#7D8B97;text-transform:uppercase;letter-spacing:.6px;margin:0 0 8px}
.lg-t{width:100%;border-collapse:collapse;font-size:12.5px;line-height:1.3}.lg-t td,.lg-t th{border:1px solid #000;padding:4px 7px;vertical-align:top}
.lg-head{position:relative;display:table-cell;padding:10px 12px}.lg-head{height:110px}.lg-seal{position:absolute;left:10px;top:9px;height:92px}.lg-logo{position:absolute;right:10px;top:9px;height:92px}
.lg-title{margin-left:120px}.lg-title h2{margin:2px 0 6px;font:700 21px Helvetica,Arial,sans-serif}.lg-title p,.lg-wx p,.lg-rk p{margin:2px 0;display:flex;gap:8px}.lg-title b{min-width:64px}
.lg-disc{font-size:12.5px;line-height:1.35}
.lg-side{width:30px;padding:0!important;text-align:center;vertical-align:middle!important}.lg-side span{display:inline-block;writing-mode:vertical-rl;transform:rotate(180deg);font:700 17px Helvetica,Arial,sans-serif;white-space:nowrap}
.lg-notes{background:#fff}.lg-band{text-align:center;font-weight:700;font-size:13.5px}.lg-band sup{font-size:8px}
.lg-pov{display:table-cell}.lg-pov .lg-pct{display:inline-block;width:62px;font-size:21px;border-right:1px solid #000;margin:-4px 10px -4px -7px;padding:7px 0 7px 8px}
.lg-wx{width:36%}.lg-wx p b{min-width:128px;white-space:nowrap}.lg-wx p span.one{white-space:nowrap}.lg-wx p span.sm{font-size:11px}.lg-wx p span.xs{font-size:9.5px}.lg-cl{border-left:1px dotted #000!important}.lg-clh{text-align:center;font-weight:700;margin-bottom:2px}.lg-cl table{width:100%;border-collapse:collapse}.lg-cl th,.lg-cl td{border:0!important;padding:1px 3px!important;text-align:left;font-size:12px}.lg-cl th{font-weight:400;font-size:10px;white-space:nowrap}
.lg-rk{width:30%}.lg-pov .lg-pct.tr{width:auto;min-width:98px;padding-right:10px;font-size:18px;white-space:nowrap}.lg-rk.many p{margin:0;font-size:11.5px}.lg-rk p{justify-content:space-between}.lg-fn p{margin:2px 0;font-style:italic;font-size:10.5px}.lg-faq{text-align:center}.lg-faq a{color:#0645C4}.lg-next{font-size:13px}
.pdfcsv{display:inline-flex;align-items:center;gap:4px;font-size:13px;margin-left:2px}.schline{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:2px 0 8px}.schline .mut{font-size:12px;flex-basis:100%}.fileb{position:relative;overflow:hidden;cursor:pointer}.fileb input{position:absolute;inset:0;opacity:0;cursor:pointer}.pdffmt{display:inline-flex;gap:6px;align-items:center;font-size:13px;color:var(--ink-2)}.pdffmt select{border:1px solid var(--rule);border-radius:7px;padding:5px 7px;background:var(--panel);color:var(--ink)}.sealrow{margin:6px 0 0;text-align:right}.sealrow .fileb{position:relative;overflow:hidden;padding:2px 8px;font-size:12px}.sealrow .fileb input{position:absolute;inset:0;opacity:0;cursor:pointer}
.lm{font-family:"Barlow","Segoe UI",Arial,sans-serif;color:#13202E;background:#fff;max-width:900px;margin:0 auto;border-radius:14px;overflow:hidden;box-shadow:0 1px 0 #D4DBDF}
.lm-head{display:grid;grid-template-columns:auto 1fr auto;gap:18px;align-items:center;padding:20px 24px;background:linear-gradient(120deg,#0B1D33 0%,#123457 60%,#1C4A73 100%);color:#fff}
.lm-head img{height:92px;width:auto;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))}
.lm-kicker{margin:0;font:600 12px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:1.6px;text-transform:uppercase;color:#FBB940}
.lm-title h1{margin:4px 0 8px;font:700 28px/1.05 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.3px}
.lm-mission b{display:block;font:700 20px/1.15 "Barlow",Arial,sans-serif}.lm-mission span{font-size:14px;opacity:.85}
.lm-meta{display:grid;gap:8px;text-align:right;font-size:13px}.lm-meta span{display:block;opacity:.7;font-size:11px;letter-spacing:.8px;text-transform:uppercase}.lm-meta b{font-weight:600}
.lm-disc{padding:16px 24px;border-bottom:1px solid #E6EBED}.lm h3{margin:0 0 6px;font:700 12px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:1px;text-transform:uppercase;color:#4B5A68}
.lm-disc p{margin:0;font-size:14.5px;line-height:1.5}
.lm-day{padding:16px 24px 18px;border-bottom:1px solid #E6EBED}.lm-dayhead{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.lm-dayhead h2{margin:0;font:700 22px/1 "Barlow Condensed","Arial Narrow",sans-serif}.lm-dayhead span{font-size:13px;color:#4B5A68}
.lm-pov{display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center;margin-bottom:14px}
.lm-gauge{width:132px;height:132px;border-radius:50%;background:conic-gradient(var(--c) calc(var(--p)*1%),#E6EBED 0);display:grid;place-items:center}
.lm-gauge>div{width:104px;height:104px;border-radius:50%;background:#fff;display:grid;place-items:center;text-align:center;align-content:center}
.lm-gauge b{font:700 38px/1 "Barlow",Arial,sans-serif}.lm-gauge small{font-size:18px}.lm-gauge span{font-size:9.5px;line-height:1.2;color:#4B5A68;max-width:80px;letter-spacing:.3px;text-transform:uppercase}
.lm-chips{display:flex;flex-wrap:wrap;gap:6px}.lm-chips span{background:#EEF3F7;border:1px solid #D4DBDF;border-radius:999px;padding:4px 12px;font-weight:600;font-size:14px}
.lm-lvl{margin:8px 0 0;font-weight:700;font-size:13px;letter-spacing:.3px}
.lm-seg{margin:0 0 14px;padding:10px 14px 8px;border:1px solid #E1E7EB;border-radius:10px;background:#FAFBFC}.lm-seg p{margin:6px 0 0;font-size:13px;font-weight:600}
.lm-bars{display:flex;gap:6px;align-items:flex-end;height:110px}.lm-bars .b{flex:1;display:grid;grid-template-rows:1fr auto auto;height:100%;text-align:center;min-width:0;align-items:end}.lm-bars .b > i{height:100%}.lm-bars i{display:block;align-self:end;border-radius:4px 4px 0 0}.lm-bars b{font-size:11.5px;margin-top:2px}.lm-bars span{font-size:10.5px;color:#7D8B97}
.lm-grid{display:grid;grid-template-columns:1.1fr 1.3fr 1fr;gap:12px}.lm-grid.two{grid-template-columns:1fr 1.3fr}.lm-card{border:1px solid #E1E7EB;border-radius:10px;padding:12px 14px;background:#FAFBFC}
.lm-card dl{margin:0;display:grid;gap:4px}.lm-card dt{font-size:11.5px;color:#4B5A68}.lm-card dd{margin:0 0 4px;font-weight:600;font-size:14px}
.lm-card table{width:100%;border-collapse:collapse;font-size:13px}.lm-card th{text-align:left;font-size:10.5px;color:#7D8B97;font-weight:600;padding:2px 4px;text-transform:uppercase;letter-spacing:.4px}.lm-card td{padding:4px;font-weight:600;border-top:1px solid #E6EBED}
.lm-risk{grid-template-columns:1fr auto;align-items:center}.lm-risk dd{margin:0}.pill{display:inline-block;color:#fff;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}
.lm-foot{padding:14px 24px 18px;background:#F6F8F9;font-size:11.5px;color:#4B5A68}.lm-next{display:flex;gap:10px;align-items:baseline;margin-bottom:6px}.lm-next span{text-transform:uppercase;letter-spacing:.8px;font-size:11px}.lm-next b{color:#13202E;font-size:13px}
.lm-foot ol{margin:4px 0 0;padding-left:18px}.lm-foot li{margin:2px 0}
@media (max-width:760px){.lm-head{grid-template-columns:auto 1fr}.lm-meta{grid-column:1/-1;text-align:left}.lm-grid,.lm-grid.two{grid-template-columns:1fr}}`;

/* ---------- exports ---------- */
function fieldRows(){
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], W0 = (L.windows || [])[0] || {}, out = [];
  out.push(["Mission", missionLabel()], ["Vehicle", L.vehicle], ["Pad", pad.full], ["Issued", issuedText(L.issued || Date.now())], ["Launch window", hdrWins().map(w => winText(w.a, w.b)).join("; ") || "–"], ["Forecast discussion", L.discussion]);
  (L.windows || []).forEach((w, i) => {
    const D = dayData(i), lab = winLabel(i);
    out.push([`${lab} window`, winText(w.a, w.b)], [`${lab} PoV`, D.povText]);
    if (segOn(D)){ D.seg.forEach(sg => out.push([`${lab} PoV ${lHM(sg.a)}–${lHM(sg.b)}L`, `${sg.pov}%`])); out.push([`${lab} PoV through the window`, segSummary(D)]); }
    out.push( [`${lab} primary concerns`, D.concerns], [`${lab} weather/visibility`, `${D.wx || ""} / ${D.vis || ""}`], [`${lab} temperature/humidity`, `${D.temp || ""} / ${D.rh || ""}`], [`${lab} liftoff winds (200 ft)`, D.wind]);
    (D.clouds || []).forEach((c, k) => out.push([`${lab} cloud layer ${k + 1}`, c.type === "None" ? "None" : `${c.type}, ${c.cov}, base ${c.base ?? "-"} ft, tops ${c.tops ?? "-"} ft`]));
    risksOn().forEach(r => out.push([`${lab} ${r.name.toLowerCase()}`, (D.risk || {})[r.id] || "Low"]));
  });
  out.push(["Next forecast will be issued", L.next]);
  return out;
}
/* ---------- database-ready CSV ----------
   Two tidy tables sharing forecast_id: one row per window, and one row per hour of each window.
   Fixed snake_case columns, ISO 8601 UTC times, plain numbers without units, empty for unknown. */
const LMEF_CSV_VERSION = "lmef-csv-1";
const csvq = v => { if (v == null || (typeof v === "number" && !isFinite(v))) return ""; const t = String(v); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const isoZ = ms => ms == null || !isFinite(ms) ? "" : new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const slug = t => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const numIn = t => { const m = String(t ?? "").replace(/,/g, "").match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
function forecastId(){ return `${slug(L.mission || "mission")}_${isoZ(L.issued || Date.now()).replace(/[-:]/g, "")}`; }
function windowKey(i){ return i === 0 ? "launch_day" : slug(winLabel(i)); }
function parseWind(t){
  /* "120° 10 - 25 mph" (or an override in kt) into direction and speeds in mph and kt */
  const s2 = String(t || ""), m = s2.match(/(\d{1,3})\s*°?\s+(\d+)\s*(?:-|–|to)\s*(\d+)\s*(mph|kt|kts|knots)?/i);
  if (!m) return { dir:null, lo:null, hi:null };
  const toMph = /kt|knot/i.test(m[4] || "") ? 1/0.868976 : 1;
  return { dir:+m[1], lo:Math.round(+m[2]*toMph), hi:Math.round(+m[3]*toMph) };
}
function csvLMEFWindows(){
  /* the schema is fixed so every file loads into the same table: the standard risk criteria always
     have a column (empty when off), and custom criteria share one "name: level" column */
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], rk = risksOn(), lim = L.liftoff || {};
  const STD = [["shear","risk_upper_level_wind_shear"], ["recovery","risk_booster_recovery_weather"], ["proton","risk_solar_activity"]];
  const head = ["forecast_id","format_version","mission","vehicle","pad_id","pad_name","issued_utc","forecaster","window_index","window_key","window_open_utc","window_close_utc",
    "pov_pct","pov_trend","pov_start_pct","pov_end_pct","primary_concern_1","primary_concern_2","primary_concern_3","weather","visibility_mi","temperature_f","relative_humidity_pct",
    "liftoff_wind_height_ft","liftoff_wind_dir_deg","liftoff_wind_min_mph","liftoff_wind_max_mph","liftoff_wind_min_kt","liftoff_wind_max_kt",
    ...[1, 2, 3].flatMap(n => [`cloud${n}_type`, `cloud${n}_coverage`, `cloud${n}_base_ft`, `cloud${n}_tops_ft`]),
    ...STD.map(x => x[1]), "risk_custom",
    "liftoff_constraint_height_ft","liftoff_constraint_kind","liftoff_constraint_operator","liftoff_constraint_value","liftoff_constraint_unit","flight_through_precip_constraint",
    "next_forecast","discussion"];
  const rows = (L.windows || []).map((w, i) => {
    const D = dayData(i), con = String(D.concerns || "").split(/\s*,\s*/).filter(c => c && c !== "None");
    const wd = parseWind(D.wind), clouds = (D.clouds || []).filter(c => c.type && c.type !== "None");
    const vals = {
      forecast_id: forecastId(), format_version: LMEF_CSV_VERSION, mission: L.mission, vehicle: L.vehicle, pad_id: pad.name, pad_name: pad.full,
      issued_utc: isoZ(L.issued || Date.now()), forecaster: (prefs.initials || "").toUpperCase(), window_index: i, window_key: windowKey(i),
      window_open_utc: isoZ(w.a), window_close_utc: isoZ(w.b),
      pov_pct: D.pov == null || D.past ? null : numIn(D.pov), pov_trend: D.trend ? "true" : "false", pov_start_pct: D.past ? null : D.povA, pov_end_pct: D.past ? null : D.povB, primary_concern_1: con[0], primary_concern_2: con[1], primary_concern_3: con[2],
      weather: D.wx, visibility_mi: numIn(D.vis), temperature_f: numIn(D.temp), relative_humidity_pct: numIn(D.rh),
      liftoff_wind_height_ft: lim.h || 200, liftoff_wind_dir_deg: wd.dir, liftoff_wind_min_mph: wd.lo, liftoff_wind_max_mph: wd.hi,
      liftoff_wind_min_kt: wd.lo == null ? null : Math.round(wd.lo*0.868976), liftoff_wind_max_kt: wd.hi == null ? null : Math.round(wd.hi*0.868976),
      liftoff_constraint_height_ft: lim.h, liftoff_constraint_kind: lim.kind, liftoff_constraint_operator: lim.op, liftoff_constraint_value: lim.v, liftoff_constraint_unit: lim.unit,
      flight_through_precip_constraint: L.ftp ? "true" : "false", next_forecast: L.next || "As Required", discussion: L.discussion,
    };
    [1, 2, 3].forEach(n => { const c = clouds[n - 1] || {}; vals[`cloud${n}_type`] = c.type; vals[`cloud${n}_coverage`] = c.cov; vals[`cloud${n}_base_ft`] = c.base; vals[`cloud${n}_tops_ft`] = c.tops; });
    STD.forEach(([id, c]) => { vals[c] = rk.some(r => r.id === id) ? ((D.risk || {})[id] || "Low") : null; });
    vals.risk_custom = rk.filter(r => !STD.some(x => x[0] === r.id)).map(r => `${r.name}: ${(D.risk || {})[r.id] || "Low"}`).join("; ") || null;
    return head.map(h => csvq(vals[h])).join(",");
  });
  return [head.join(","), ...rows].join("\r\n") + "\r\n";
}
function csvLMEFHourly(){
  /* every rule always has a column (empty when it doesn't apply, e.g. flight through precipitation) */
  const sid = SITES[0].id, OFs = officialFor(sid), o = OFs.o, rules = [...RULES.map(r => r.k), "rftp", "xlw"];
  const head = ["forecast_id","window_index","window_key","valid_start_utc","valid_end_utc","pov_pct", ...rules.map(k => `${slug(CONCERN_NAMES[k])}_pct`),
    "temperature_f","dewpoint_f","precip_prob_pct","lightning_prob_pct","wind_dir_deg","wind_200ft_sust_kt","wind_200ft_peak_kt"];
  const out = [head.join(",")], id = forecastId(), r0 = v => v == null ? null : Math.round(v);
  (L.windows || []).forEach((w, i) => {
    S.rows.forEach((r, ri) => {
      if (!(r.b > w.a && r.a < w.b)) return;
      const vals = { forecast_id:id, window_index:i, window_key:windowKey(i), valid_start_utc:isoZ(Math.max(r.a, w.a)), valid_end_utc:isoZ(Math.min(r.b, w.b)),
        pov_pct: r0(o.rpov && o.rpov[ri]), temperature_f: r0(o.t && o.t[ri]), dewpoint_f: r0(o.td && o.td[ri]), precip_prob_pct: r0(o.pp1 && o.pp1[ri]), lightning_prob_pct: r0(o.lt1 && o.lt1[ri]),
        wind_dir_deg: r0(o.dir && o.dir[ri]), wind_200ft_sust_kt: r0(o.s200 && o.s200[ri]), wind_200ft_peak_kt: r0(o.g200 && o.g200[ri]) };
      rules.forEach(k => vals[`${slug(CONCERN_NAMES[k])}_pct`] = P[k] ? r0(o[k] && o[k][ri]) : null);
      out.push(head.map(h => csvq(vals[h])).join(","));
    });
  });
  return out.join("\r\n") + "\r\n";
}
/* the 45 WS database format: one row per window, every value quoted, empty fields bare, times as MM/DD/YYYY h:mm AM
   in UTC, cloud heights with thousands separators, a missing second or third cloud group as 0 heights, winds in
   knots, UTF-8 with a byte-order mark, CRLF. Mission_ID and Attempt_ID are left for the database to fill.
   PoV goes hour by hour into pov_pct_1 to pov_pct_6 (see povSlots). */
const DB_COLS = ["Mission_ID","Attempt_ID","mission_name","vehicle","issued_utc","forecaster","window_index","window_open_utc","window_close_utc","pov_pct_1","pov_pct_2","pov_pct_3","pov_pct_4","pov_pct_5","pov_pct_6","primary_concern_1","primary_concern_2","primary_concern_3","weather","visibility_mi","temperature_f","relative_humidity_pct","wind_dir_deg","wind_min_kt","wind_max_kt","cloud1_type","cloud1_coverage","cloud1_base_ft","cloud1_tops_ft","cloud2_type","cloud2_coverage","cloud2_base_ft","cloud2_tops_ft","cloud3_type","cloud3_coverage","cloud3_base_ft","cloud3_tops_ft","risktype_1","risklevel_1","risktype_2","risklevel_2","risktype_3","risklevel_3","risktype_4","risklevel_4","next_forecast","discussion"];
/* PoV in hourly slots across the window: one slot per hour (a window under an hour, or instantaneous, has only
   pov_pct_1 and no trend), at most six. With a trend shown on the product the slots step evenly from the start
   to the end value (a 4 h window going 5% to 20%: 5, 10, 15, 20); without one, every slot holds the PoV. */
function povSlots(w, D){
  if (D.past || D.pov == null && !(D.trend && D.povB != null)) return [];
  const hrs = (w.b - w.a)/H, n = hrs < 1 ? 1 : Math.min(6, Math.max(2, Math.ceil(hrs - 1e-6)));
  const num = v => v == null || v === "" ? null : +String(v).replace(/%/g, "");
  if (n === 1) return [num(D.pov)];
  if (D.trend && D.povA != null && D.povB != null){ const a = num(D.povA), b = num(D.povB); return Array.from({ length:n }, (_, k) => Math.round(a + (b - a)*k/(n - 1))); }
  return new Array(n).fill(num(D.pov));
}
const dbTime = ms => { if (ms == null || !isFinite(ms)) return ""; const d = new Date(ms), h = d.getUTCHours(), h12 = h % 12 || 12; return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()} ${h12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const dbFt = v => v == null || v === "" || !isFinite(+v) ? "" : Math.round(+v).toLocaleString("en-US");
const visNum = t => { const m = String(t || "").replace(/^M/, ""); if (/^7\+/.test(m)) return "7"; const f = m.match(/^(\d+)\/(\d+)/); if (f) return String(+(f[1]/f[2]).toFixed(2)); const n = m.match(/[\d.]+/); return n ? n[0] : ""; };
function windKtOf(D){
  /* knots from the derived range, or read back from an edited wind text in any unit */
  const m = String(D.wind || "").match(/(\d{1,3})\s*°?\s+(\d+)\s*(?:-|–|to)\s*(\d+)\s*(mph|kts?|knots|fps|ft\/s)?/i);
  if (!m) return D.windKt || null;
  const u = (m[4] || "").toLowerCase(), k = /mph/.test(u) ? 1/KT2MPH : /fps|ft/.test(u) ? 0.592484 : 1;
  return { dir:+m[1], lo:Math.round(+m[2]*k), hi:Math.round(+m[3]*k) };
}
function csvLMEFdb(){
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], rk = risksOn().slice(0, 4);
  const q = v => v == null || v === "" ? "" : `"${String(v).replace(/"/g, '""')}"`;
  const rows = (L.windows || []).map((w, i) => {
    const D = dayData(i), con = String(D.concerns || "").split(/\s*,\s*/).filter(c => c && c !== "None"), wk = windKtOf(D);
    const cl = (D.clouds || []).filter(c => c.type && c.type !== "None");
    const v = {
      Mission_ID: "", Attempt_ID: "", mission_name: L.mission, vehicle: L.vehicle, issued_utc: dbTime(L.issued || Date.now()), forecaster: (prefs.initials || "").toUpperCase(),
      window_index: i, window_open_utc: dbTime(w.a), window_close_utc: dbTime(w.b),
      primary_concern_1: con[0], primary_concern_2: con[1], primary_concern_3: con[2],
      weather: D.wx || "None", visibility_mi: visNum(D.vis), temperature_f: numIn(D.temp), relative_humidity_pct: numIn(D.rh),
      wind_dir_deg: wk ? wk.dir : "", wind_min_kt: wk ? wk.lo : "", wind_max_kt: wk ? wk.hi : "",
      cloud1_type: cl[0] && cl[0].type, cloud1_coverage: cl[0] && cl[0].cov, cloud1_base_ft: cl[0] ? dbFt(cl[0].base) : "", cloud1_tops_ft: cl[0] ? dbFt(cl[0].tops) : "",
      cloud2_type: cl[1] && cl[1].type, cloud2_coverage: cl[1] && cl[1].cov, cloud2_base_ft: cl[1] ? dbFt(cl[1].base) : "0", cloud2_tops_ft: cl[1] ? dbFt(cl[1].tops) : "0",
      cloud3_type: cl[2] && cl[2].type, cloud3_coverage: cl[2] && cl[2].cov, cloud3_base_ft: cl[2] ? dbFt(cl[2].base) : "0", cloud3_tops_ft: cl[2] ? dbFt(cl[2].tops) : "0",
      next_forecast: L.next || "As Required", discussion: L.discussion,
    };
    rk.forEach((r, k) => { v[`risktype_${k + 1}`] = r.name; v[`risklevel_${k + 1}`] = (D.risk || {})[r.id] || "Low"; });
    povSlots(w, D).forEach((x, k) => { v[`pov_pct_${k + 1}`] = x == null || !isFinite(x) ? "" : String(x); });
    return DB_COLS.map(c => q(v[c])).join(",");
  });
  return "\ufeff" + [DB_COLS.map(c => `"${c}"`).join(","), ...rows].join("\r\n") + "\r\n";
}
function csvLMEF(){ return csvLMEFdb(); }
function xlsxLMEF(logo){
  const rows = [], merges = [], heights = {};
  rows.push([{ v:"Launch Mission Execution Forecast", s:1 }]); heights[0] = 24; merges.push("A1:C1");
  rows.push([{ v:`${missionLabel()}  |  ${(PADS.find(p => p.id === L.pad) || {}).name || ""}`, s:2 }]); merges.push("A2:C2");
  rows.push([]); rows.push([]);
  let section = null;
  const labs = (L.windows || []).map((w, i) => winLabel(i));
  for (const [k, v] of fieldRows()){
    const sec = labs.find(l => k.startsWith(l + " ")) || "Mission";
    if (sec !== section){ section = sec; const r = rows.length + 1; rows.push([{ v:sec, s:3 }, { v:"", s:3 }, { v:"", s:3 }]); merges.push(`A${r}:C${r}`); }
    const r = rows.length + 1; rows.push([{ v:(sec === "Mission" ? k : k.slice(sec.length + 1)).replace(/^./, c => c.toUpperCase()), s:8 }, { v:String(v ?? ""), s:5 }, { v:"", s:5 }]); merges.push(`B${r}:C${r}`);
    if (k === "Forecast discussion") heights[r - 1] = Math.min(160, 15*Math.ceil(String(v || "").length/90) + 6);
  }
  return workbook([{ name:"LMEF", rows, merges, heights, freeze:null, grid:false, cols:[34, 60, 30], cf:[] }], logo);
}
function pdfLMEF(logo){
  const W = 612, Hp = 792, M = 34, pages = []; let cs = [];
  const f = n => (+n).toFixed(2), rgbf = c => c.map(x => f(x/255)).join(" ");
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rect = (x, y, w, h, fill) => cs.push(`${rgbf(fill)} rg ${f(x)} ${f(Hp - y - h)} ${f(w)} ${f(h)} re f`);
  const stroke = (x, y, w, h, c, lw) => cs.push(`${rgbf(c)} RG ${f(lw || .6)} w ${f(x)} ${f(Hp - y - h)} ${f(w)} ${f(h)} re S`);
  const text = (s, x, y, size, opt = {}) => { const w = textW(s, size, opt.bold); let tx = x; if (opt.align === "c") tx = x - w/2; else if (opt.align === "r") tx = x - w; cs.push(`BT ${rgbf(opt.color || [19,32,46])} rg /${opt.bold ? "F2" : "F1"} ${f(size)} Tf ${f(tx)} ${f(Hp - y)} Td ${pdfStr(s)} Tj ET`); };
  const wrap = (s, maxW, size, bold) => { const out = []; for (const para of String(s || "").split("\n")){ let ln = ""; for (const w of para.split(/\s+/)){ const t = ln ? ln + " " + w : w; if (textW(t, size, bold) > maxW && ln){ out.push(ln); ln = w; } else ln = t; } out.push(ln); } return out; };
  const arc = (cx, cy, r, a0, a1) => { const n = Math.max(8, Math.ceil((a1 - a0)/4)); let d = ""; for (let i = 0; i <= n; i++){ const a = (-90 + a0 + (a1 - a0)*i/n)*Math.PI/180; d += `${f(cx + r*Math.cos(a))} ${f(Hp - (cy + r*Math.sin(a)))} ${i ? "l" : "m"} `; } cs.push(d + "S"); };
  const gauge = (cx, cy, r, pct, col) => { cs.push(`${rgbf([230,235,237])} RG 9 w`); arc(cx, cy, r, 0, 360); if (pct > 0){ cs.push(`${rgbf(col)} RG 9 w 1 J`); arc(cx, cy, r, 0, 360*Math.min(100, pct)/100); } };
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], W0 = (L.windows || [])[0] || {};
  const header = full => {
    const hw = hdrWins(), hh = full ? 104 + Math.max(0, hw.length - 3)*11 : 46; rect(0, 0, W, hh, [13,32,56]); rect(0, hh - 3, W, 3, [251,185,64]);
    let tx = M;
    if (logo){ const lh = full ? 76 : 32, lw = lh*logo.rw/logo.rh; cs.push(`q ${f(lw)} 0 0 ${f(lh)} ${f(M)} ${f(Hp - (full ? 14 : 7) - lh)} cm /Im1 Do Q`); tx = M + lw + 14; }
    if (full){
      text("45TH WEATHER SQUADRON", tx, 28, 8, { bold:true, color:[251,185,64] });
      text("Launch Mission Execution Forecast", tx, 48, 18, { bold:true, color:[255,255,255] });
      text(missionLabel() || "Mission name", tx, 68, 13, { bold:true, color:[255,255,255] });
      text(`${L.vehicle || ""}  |  ${pad.full}`, tx, 84, 9, { color:[205,216,226] });
      text("ISSUED", W - M, 30, 6.5, { bold:true, align:"r", color:[170,186,201] }); text(issuedText(L.issued || Date.now()), W - M, 41, 8.5, { align:"r", color:[255,255,255] });
      text("LAUNCH WINDOW", W - M, 58, 6.5, { bold:true, align:"r", color:[170,186,201] }); (hw.length ? hw : [W0]).forEach((w, k) => text(winText(w.a, w.b), W - M, 69 + k*11, 8.5, { align:"r", color:[255,255,255] }));
    } else { text(`Launch Mission Execution Forecast: ${missionLabel()} (continued)`, tx, 28, 11, { bold:true, color:[255,255,255] }); }
    return hh;
  };
  let y = header(true) + 18;
  text("FORECAST DISCUSSION", M, y, 7.5, { bold:true, color:[75,90,104] }); y += 12;
  for (const ln of wrap(L.discussion, W - 2*M, 9.5, false).slice(0, 12)){ text(ln, M, y, 9.5); y += 12.5; }
  y += 6;
  const rk = risksOn(), chH = Math.max(98, 34 + rk.length*22), footH = 80;
  (L.windows || []).forEach((w, i) => {
    const D = dayData(i), [pc] = POVC(D.povShow), col = hex(pc), segH = segOn(D) ? 74 : 0, secH = 28 + 92 + segH + chH + 14;
    if (y + secH > Hp - footH){ pages.push(cs); cs = []; y = header(false) + 18; }
    rect(M, y, W - 2*M, 0.8, [212,219,223]); y += 16;
    text(winLabel(i).replace(/^./, c => c.toUpperCase()), M, y, 15, { bold:true }); text(winText(w.a, w.b), W - M, y, 8.5, { align:"r", color:[75,90,104] }); y += 12;
    const gy = y + 42; gauge(M + 42, gy, 32, D.povShow, col);
    if (D.trend && D.povB != null){ const a = `${D.povA}%`, b2 = `${D.povB}%`, wa = textW(a, 11, true), wb = textW(b2, 11, true), tot = wa + 12 + wb, x0 = M + 42 - tot/2; text(a, x0, gy + 4, 11, { bold:true }); cs.push(`0 0 0 RG 0 0 0 rg 0.9 w ${(x0 + wa + 2).toFixed(2)} ${(Hp - gy).toFixed(2)} m ${(x0 + wa + 8).toFixed(2)} ${(Hp - gy).toFixed(2)} l S ${(x0 + wa + 10).toFixed(2)} ${(Hp - gy).toFixed(2)} m ${(x0 + wa + 7).toFixed(2)} ${(Hp - gy + 2.2).toFixed(2)} l ${(x0 + wa + 7).toFixed(2)} ${(Hp - gy - 2.2).toFixed(2)} l f`); text(b2, x0 + wa + 12, gy + 4, 11, { bold:true }); }
    else text(`${D.pov ?? "-"}%`, M + 42, gy + 6, 20, { bold:true, align:"c" }); text("PoV", M + 42, gy + 17, 6.5, { align:"c", color:[75,90,104] });
    text("PRIMARY CONCERNS", M + 98, y + 18, 7, { bold:true, color:[75,90,104] });
    let cx = M + 98, cy = y + 28;
    for (const c of String(D.concerns || "None").split(/\s*,\s*/).filter(Boolean)){ const w2 = textW(c, 9.5, true) + 18; if (cx + w2 > W - M){ cx = M + 98; cy += 22; } rect(cx, cy, w2, 17, [238,243,247]); stroke(cx, cy, w2, 17, [212,219,223], .6); text(c, cx + 9, cy + 12, 9.5, { bold:true }); cx += w2 + 6; }
    text(`${POVC(+D.pov || 0)[1]} weather risk`, M + 98, cy + 34, 8.5, { bold:true, color:col });
    y = gy + 46;
    if (segOn(D)){
      rect(M, y, W - 2*M, segH - 8, [250,251,252]); stroke(M, y, W - 2*M, segH - 8, [225,231,235], .6);
      text("POV THROUGH THE WINDOW", M + 9, y + 12, 7, { bold:true, color:[75,90,104] });
      const n = D.seg.length, bx0 = M + 9, bw = (W - 2*M - 18)/n, base = y + 42, maxH = 20, top = Math.max(50, ...D.seg.map(x => +x.pov));
      D.seg.forEach((sg, k) => { const hgt = Math.max(2, maxH*(+sg.pov)/top), c2 = hex(POVC(+sg.pov)[0]); rect(bx0 + k*bw + 2, base - hgt, bw - 4, hgt, c2); text(`${sg.pov}%`, bx0 + k*bw + bw/2, base - hgt - 2, 6.5, { bold:true, align:"c" }); text(lHM(sg.a), bx0 + k*bw + bw/2, base + 8, 6, { align:"c", color:[125,139,151] }); });
      text(segSummary(D), M + 9, y + segH - 15, 7.5, { bold:true });
      y += segH;
    }
    const ncard = rk.length ? 3 : 2, cw = (W - 2*M - (ncard - 1)*8)/ncard;
    const card = (x, title2) => { rect(x, y, cw, chH, [250,251,252]); stroke(x, y, cw, chH, [225,231,235], .6); text(title2, x + 9, y + 13, 7, { bold:true, color:[75,90,104] }); };
    card(M, "WEATHER CONDITIONS");
    [["Weather / visibility", `${D.wx || "-"} / ${D.vis || "-"}`], ["Temperature / humidity", `${D.temp || "-"} / ${D.rh || "-"}`], [`${windsName()} (${(L.liftoff && L.liftoff.h) || 200} ft)`, D.wind || "-"]].forEach(([l, v], k) => { text(l, M + 9, y + 28 + k*25, 7, { color:[75,90,104] }); text(v, M + 9, y + 40 + k*25, 9.5, { bold:true }); });
    const x2 = M + cw + 8; card(x2, "CLOUDS");
    const cx4 = [0, 0.39, 0.63, 0.81].map(p => x2 + 9 + p*(cw - 18));
    ["Type","Cover","Base","Tops"].forEach((h, k) => text(h.toUpperCase(), cx4[k], y + 27, 6, { bold:true, color:[125,139,151] }));
    (D.clouds || []).slice(0, 3).forEach((c, r) => { const yy = y + 41 + r*14; [c.type, c.cov || "", c.base ? Number(c.base).toLocaleString("en-US") : "-", c.tops ? Number(c.tops).toLocaleString("en-US") : "-"].forEach((v, k) => { const mw = (k < 3 ? cx4[k + 1] - cx4[k] : x2 + cw - 9 - cx4[k]) - 3; text(String(v), cx4[k], yy, lmFit(String(v), mw, k === 0 ? 7.5 : 8, true), { bold:true }); }); });
    if (rk.length){
      const x3 = M + 2*(cw + 8); card(x3, "ADDITIONAL RISK CRITERIA");
      rk.forEach((r, k) => { const v = (D.risk || {})[r.id] || "Low", yy = y + 30 + k*22; text(r.name, x3 + 9, yy + 8, 7.5); const c2 = hex(RISKC[v] || "#7D8B97"), w2 = textW(v, 7.5, true) + 14; rect(x3 + cw - 9 - w2, yy, w2, 12, c2); text(v, x3 + cw - 9 - w2/2, yy + 8.8, 7.5, { bold:true, align:"c", color:[255,255,255] }); });
    }
    y += chH + 14;
  });
  rect(0, Hp - 74, W, 74, [246,248,249]);
  text("NEXT FORECAST WILL BE ISSUED", M, Hp - 56, 7, { bold:true, color:[75,90,104] }); text(L.next || "As Required", M + 150, Hp - 56, 9, { bold:true });
  const notes = ["1. The probability of violation (PoV) is the chance of a local safety or customer weather constraint violation occurring at any random time during the launch window."];
  if (rk.length) notes.push("2. Additional risk criteria are not included in the PoV. They are mission-specific constraints and may not include every phenomenon within each risk factor.");
  let ny = Hp - 40; for (const n of notes) for (const ln of wrap(n, W - 2*M, 7, false)){ text(ln, M, ny, 7, { color:[75,90,104] }); ny += 9; }
  pages.push(cs);
  return pdfAssemble(pages.map(p => p.join("\n")), logo, W, Hp);
}
/* ---------- legacy-format PDF: the one-page portrait 45 WS LMEF layout ---------- */
const FAQ_URL = "https://45thweathersquadron.nebula.spaceforce.mil/pages/launchForecastSupport.html";
function legacyTimes(a, b){
  const p = lp(a), z = t => new Date(t).toISOString().slice(11, 16).replace(":", "");
  if (b == null) return `${p.d} ${MON[p.mo - 1]} ${p.y} / ${lHM(a)}L (${z(a)}Z)`;
  return `${p.d} ${MON[p.mo - 1]} ${p.y} / ${lHM(a)} – ${lHM(b)}L (${z(a)} – ${z(b)}Z)`;
}
function pdfLMEFLegacy(logo, seal){
  const W = 612, Hp = 792, X0 = 16, X1 = 596, pages = []; let cs = [];
  const f = n => (+n).toFixed(2), rgbf = c => c.map(x => f(x/255)).join(" ");
  const BLACK = [0,0,0], DARK = [171,183,198], LIGHT = [213,219,227];
  const rect = (x, y, w, h, fill) => cs.push(`${rgbf(fill)} rg ${f(x)} ${f(Hp - y - h)} ${f(w)} ${f(h)} re f`);
  const box = (x, y, w, h, lw) => cs.push(`0 0 0 RG ${f(lw || .8)} w ${f(x)} ${f(Hp - y - h)} ${f(w)} ${f(h)} re S`);
  const line = (x1, y1, x2, y2, lw, dash) => cs.push(`0 0 0 RG ${f(lw || .8)} w ${dash ? "[1.5 1.5] 0 d " : ""}${f(x1)} ${f(Hp - y1)} m ${f(x2)} ${f(Hp - y2)} l S${dash ? " [] 0 d" : ""}`);
  const FONT = { r:"F1", b:"F2", i:"F3", bi:"F4" };
  const tw = (s2, size, st) => textW(s2, size, st === "b" || st === "bi");
  const text = (s2, x, y, size, st, align) => { const w = tw(s2, size, st); const tx = align === "c" ? x - w/2 : align === "r" ? x - w : x; cs.push(`BT 0 0 0 rg /${FONT[st || "r"]} ${f(size)} Tf ${f(tx)} ${f(Hp - y)} Td ${pdfStr(s2)} Tj ET`); return w; };
  const vtext = (s2, cx, cy, size) => { const w = tw(s2, size, "b"); cs.push(`BT 0 0 0 rg /F2 ${f(size)} Tf 0 1 -1 0 ${f(cx + size*0.35)} ${f(Hp - cy - w/2)} Tm ${pdfStr(s2)} Tj ET`); };
  const wrap = (s2, first, rest, size, st) => { const out = []; let ln = "", lim = first; for (const w of String(s2 || "").split(/\s+/).filter(Boolean)){ const t = ln ? ln + " " + w : w; if (tw(t, size, st) > lim && ln){ out.push(ln); ln = w; lim = rest; } else ln = t; } if (ln) out.push(ln); return out; };
  const pad = PADS.find(p => p.id === L.pad) || PADS[2], W0 = (L.windows || [])[0] || {};
  const rk = risksOn(), links = [];
  /* header */
  const header = cont => {
    const hw = hdrWins(), hh = cont ? 44 : 100 + Math.max(0, hw.length - 1)*15; box(X0, 16, X1 - X0, hh);
    const ih = cont ? 34 : 86;
    if (seal) { const sw = ih*seal.rw/seal.rh; cs.push(`q ${f(sw)} 0 0 ${f(ih)} ${f(X0 + 8)} ${f(Hp - 16 - (hh - ih)/2 - ih)} cm /Im2 Do Q`); }
    if (logo) { const lw2 = ih*logo.rw/logo.rh; cs.push(`q ${f(lw2)} 0 0 ${f(ih)} ${f(X1 - 8 - lw2)} ${f(Hp - 16 - (hh - ih)/2 - ih)} cm /Im1 Do Q`); }
    const tx = seal ? X0 + 132 : X0 + 14;
    if (cont){ text(`Launch Mission Execution Forecast: ${missionLabel()} (continued)`, tx, 43, 13, "b"); return 16 + hh; }
    text("Launch Mission Execution Forecast", tx, 42, 17, "b");
    [["Mission", missionLabel()], ["Issued", legacyTimes(L.issued || Date.now())], ["Valid", W0.a ? legacyTimes(W0.a, W0.b) : ""]].forEach(([k, v], n) => { text(`${k}:`, tx, 60 + n*15, 11, "b"); if (k !== "Valid") text(v, tx + 62, 60 + n*15, 11); });
    /* every window still ahead, one line each (primary, then backups) */
    hw.forEach((w, k) => text(legacyTimes(w.a, w.b), tx + 62, 90 + k*15, 11));
    return 16 + hh;
  };
  let y = header(false);
  /* forecast discussion */
  { const lab = "Forecast Discussion: ", lw0 = tw(lab, 10.5, "b"), lines = wrap(L.discussion || "", X1 - X0 - 12 - lw0, X1 - X0 - 12, 10.5);
    const h = Math.max(22, 10 + lines.length*13); box(X0, y, X1 - X0, h);
    text(lab, X0 + 6, y + 14, 10.5, "b"); lines.forEach((ln, k) => text(ln, X0 + 6 + (k ? 0 : lw0 + 3), y + 14 + k*13, 10.5)); y += h; }
  /* one section per window */
  const LW = 30, XL = X0 + LW, XR = rk.length ? X1 - 170 : X1, XCL = XL + 186;
  const fit = (s2, maxW, size, st) => { let z = size; while (z > 6 && tw(s2, z, st) > maxW) z -= 0.25; return z; };
  const title = s2 => s2.replace(/\b([a-z])/g, c => c.toUpperCase());
  (L.windows || []).forEach((w, i) => {
    const D = dayData(i), secH = 20 + 34 + 20 + 74, fill = i === 0 ? DARK : LIGHT;
    if (y + secH > Hp - 16 - 72){ pages.push(cs); cs = []; y = header(true); }
    rect(X0, y, LW, secH, fill); box(X0, y, LW, secH); vtext(i === 0 ? "Launch Day" : title(winLabel(i)), X0 + LW/2, y + secH/2, 15);
    /* PoV header */
    rect(XL, y, X1 - XL, 20, fill); box(XL, y, X1 - XL, 20);
    const t1 = "Probability of Violating Weather Constraints", w1 = tw(t1, 11.5, "b"); text(t1, (XL + X1)/2, y + 14.5, 11.5, "b", "c"); if (i === 0) text("1", (XL + X1)/2 + w1/2 + 3, y + 9.5, 7, "b");
    y += 20;
    const PW = D.trend && D.povB != null && !D.past ? 104 : 62;
    box(XL, y, PW, 34); box(XL + PW, y, X1 - XL - PW, 34);
    if (PW > 62){
      const a = `${D.povA}%`, b2 = `${D.povB}%`, wa = tw(a, 15, "b"), wb = tw(b2, 15, "b"), tot = wa + 18 + wb, x0 = XL + PW/2 - tot/2, ya = y + 17;
      text(a, x0, y + 22.5, 15, "b"); cs.push(`0 0 0 RG 0 0 0 rg 1.2 w ${f(x0 + wa + 3)} ${f(Hp - ya)} m ${f(x0 + wa + 12)} ${f(Hp - ya)} l S ${f(x0 + wa + 15)} ${f(Hp - ya)} m ${f(x0 + wa + 10)} ${f(Hp - ya + 3.2)} l ${f(x0 + wa + 10)} ${f(Hp - ya - 3.2)} l f`); text(b2, x0 + wa + 18, y + 22.5, 15, "b");
    } else text(D.past ? "-" : `${D.pov ?? "-"}%`, XL + 31, y + 23, 18, "b", "c");
    const pcw = text("Primary Concerns:", XL + PW + 8, y + 21, 10.5, "b");
    const ctext = String(D.concerns || "None").split(/\s*,\s*/).join(", ");
    text(ctext, XL + PW + 8 + pcw + 6, y + 21, fit(ctext, X1 - XL - PW - 22 - pcw, 10.5, "r")); y += 34;
    /* sub-headers */
    rect(XL, y, X1 - XL, 20, fill); box(XL, y, XR - XL, 20); text("Weather Conditions", (XL + XR)/2, y + 14.5, 11.5, "b", "c");
    if (rk.length){ box(XR, y, X1 - XR, 20); const t2 = "Additional Risk Criteria", w2 = tw(t2, 11.5, "b"); text(t2, (XR + X1)/2, y + 14.5, 11.5, "b", "c"); if (i === 0) text("2", (XR + X1)/2 + w2/2 + 3, y + 9.5, 7, "b"); }
    y += 20;
    const bh = 74; box(XL, y, XR - XL, bh); if (rk.length) box(XR, y, X1 - XR, bh);
    line(XCL, y + 3, XCL, y + bh - 3, .6, true);
    const lift = `${windsName()} (${(L.liftoff && L.liftoff.h) || 200}’)`;
    [["Weather/Visibility", `${D.wx || "-"} / ${D.vis || "-"}`], ["Temp/Humidity", `${D.temp || "-"} / ${D.rh || "-"}`], [lift, D.wind || "-"]].forEach(([k, v], n) => {
      const yy = y + 16 + n*24; text(k + ":", XL + 6, yy, 9.5, "b"); text(v, XL + 102, yy, fit(v, XCL - XL - 108, 9.5, "r"));
    });
    /* clouds */
    text("Clouds", (XCL + XR)/2, y + 11, 9.5, "b", "c");
    const cx = [XCL + 6, XCL + 66, XCL + 118, XCL + 158];
    ["Type", "Coverage", "Base (ft)", "Tops (ft)"].forEach((h, k) => text(h, cx[k], y + 22, 7.5));
    (D.clouds || []).slice(0, 3).forEach((c, r) => { const yy = y + 37 + r*13; [c.type || "", c.cov || "", c.base ? Number(c.base).toLocaleString("en-US") : "", c.tops ? Number(c.tops).toLocaleString("en-US") : ""].forEach((v, k) => text(String(v), cx[k], yy, fit(String(v), (cx[k + 1] || XR - 2) - cx[k] - 4, 9.5, "r"))); });
    /* additional risk criteria */
    /* every criterion gets a line; with more than three the lines close up */
    const rn = Math.max(1, rk.length), gap = Math.min(24, (bh - 12)/rn), rsz = rn > 3 ? 8.5 : 9.5;
    const rvx = Math.min(X1 - 44, XR + 10 + Math.max(0, ...rk.map(r => tw(r.name + ":", rsz, "b"))));
    rk.forEach((r, n) => { const yy = y + 4 + gap*(n + 0.5) + rsz*0.35, nm = r.name + ":"; text(nm, XR + 6, yy, fit(nm, rvx - XR - 12, rsz, "b"), "b"); text((D.risk || {})[r.id] || "Low", rvx, yy, rsz); });
    y += bh;
  });
  /* notes and next forecast */
  if (y + 72 > Hp - 16){ pages.push(cs); cs = []; y = header(true); }
  const nh = 48; box(X0, y, LW, nh); box(XL, y, X1 - XL, nh); vtext("Notes", X0 + LW/2, y + nh/2, 13);
  text("1.", XL + 10, y + 12, 7.5, "i"); text("The Probability of Violation (PoV) is the chance of a local safety or customer constraint violation occurring any random time during the launch window.", XL + 22, y + 12, 7.5, "i");
  if (rk.length){ text("2.", XL + 10, y + 22, 7.5, "i"); text("Additional Risk Criteria, which are not included in the PoV, are mission-specific constraints that may not include all phenomena within each risk factor.", XL + 22, y + 22, 7.5, "i"); }
  { const a = "See Launch FAQ ", b = " for more information", wa = tw(a, 7.5, "bi"), wu = tw(FAQ_URL, 7.5, "r"), wb = tw(b, 7.5, "bi"), x0 = (XL + X1)/2 - (wa + wu + wb)/2, yy = y + 33;
    text(a, x0, yy, 7.5, "bi"); cs.push(`BT 0.02 0.27 0.8 rg /F1 7.5 Tf ${f(x0 + wa)} ${f(Hp - yy)} Td ${pdfStr(FAQ_URL)} Tj ET`); line(x0 + wa, yy + 1, x0 + wa + wu, yy + 1, .4); text(b, x0 + wa + wu, yy, 7.5, "bi");
    links.push({ page: pages.length, x: x0 + wa, y: yy - 7, w: wu, h: 9, url: FAQ_URL }); }
  y += nh;
  box(X0, y, 178, 22); box(X0 + 178, y, X1 - X0 - 178, 22);
  text("Next Forecast Will Be Issued", X0 + 6, y + 15, 10.5, "b"); text(L.next || "As Required", X0 + 184, y + 15, 10.5);
  pages.push(cs);
  return pdfAssemble(pages.map(p => p.join("\n")), logo, W, Hp, { image2: seal || null, links });
}
/* ---------- Word (.docx): the legacy layout as an editable Word table ----------
   Built by hand (WordprocessingML in a zip, like the Excel export), so it needs no library and works offline.
   Same content as the legacy PDF: seal and logo header, every window still ahead, the discussion, one section
   per window, the notes and the next forecast. */
async function imageBytes(src, dataUrl){
  try {
    if (dataUrl){ const bin = atob(dataUrl.split(",")[1]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const mime = dataUrl.slice(5, dataUrl.indexOf(";")); return { bytes:u, ext: /jpe?g/i.test(mime) ? "jpeg" : /gif/i.test(mime) ? "gif" : "png" }; }
    const r = await fetch(src); if (!r.ok) return null;
    const u = new Uint8Array(await r.arrayBuffer()); return { bytes:u, ext: u[0] === 0xFF && u[1] === 0xD8 ? "jpeg" : "png" };
  } catch (e) { return null; }
}
async function docxLMEF(logo, seal){
  const x = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const rk = risksOn(), hasRk = rk.length > 0;
  /* column widths in twips (10,800 = 7.5 in between 0.5 in margins) */
  const SIDE = 560, COLS = hasRk ? [3700, 3840, 2700] : [4700, 5540], TOT = SIDE + COLS.reduce((a, b) => a + b, 0);
  const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.sup ? '<w:vertAlign w:val="superscript"/>' : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}${o.u ? '<w:u w:val="single"/>' : ""}<w:sz w:val="${o.sz || 20}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const par = (runs, o = {}) => `<w:p><w:pPr>${o.tabs ? `<w:tabs>${o.tabs.map(t => `<w:tab w:val="${t < 0 ? "right" : "left"}" w:pos="${Math.abs(t)}"/>`).join("")}</w:tabs>` : ""}<w:spacing w:before="${o.before || 0}" w:after="${o.after ?? 0}"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ""}</w:pPr>${runs}</w:p>`;
  const tab = "<w:r><w:tab/></w:r>";
  const cell = (w, body, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span > 1 ? `<w:gridSpan w:val="${o.span}"/>` : ""}${o.vm ? `<w:vMerge${o.vm === "restart" ? ' w:val="restart"' : ""}/>` : ""}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ""}${o.dir ? `<w:textDirection w:val="${o.dir}"/>` : ""}<w:vAlign w:val="${o.va || "top"}"/></w:tcPr>${body || par("")}</w:tc>`;
  const row = (cells, h) => `<w:tr>${h ? `<w:trPr><w:cantSplit/><w:trHeight w:val="${h}"/></w:trPr>` : "<w:trPr><w:cantSplit/></w:trPr>"}${cells}</w:tr>`;
  const borders = `<w:tblBorders>${["top","left","bottom","right","insideH","insideV"].map(b => `<w:${b} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`).join("")}</w:tblBorders>`;
  const table = (grid, rows, o = {}) => `<w:tbl><w:tblPr><w:tblW w:w="${grid.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${o.noBorder ? "" : borders}<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid.map(g => `<w:gridCol w:w="${g}"/>`).join("")}</w:tblGrid>${rows}</w:tbl>`;
  /* images: the seal on the left, the 45 WS logo on the right */
  const media = [], rels = [];
  const img = (im, name, hIn) => {
    if (!im) return "";
    const id = `rIdImg${media.length + 1}`, n = media.length + 1, file = `${name}.${im.ext}`;
    media.push([`word/media/${file}`, im.bytes]); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${file}"/>`);
    const cy = Math.round(hIn*914400), cx = Math.round(cy*(im.rw && im.rh ? im.rw/im.rh : 1));
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${file}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const sealIm = seal ? await imageBytes(SEAL_SRC, localStorage.getItem("lmef:seal")) : null;
  if (sealIm && seal){ sealIm.rw = seal.rw; sealIm.rh = seal.rh; }
  const logoIm = logo && logo.png ? { bytes:logo.png, ext:"png", rw:logo.rw, rh:logo.rh } : null;
  /* header: seal | title, mission, issued, valid (every window still ahead) | logo */
  const hw = hdrWins(), tabs = [1100];
  const mid = par(run("Launch Mission Execution Forecast", { b:true, sz:34 }), { after:80 })
    + par(run("Mission:", { b:true, sz:22 }) + tab + run(missionLabel(), { sz:22 }), { tabs })
    + par(run("Issued:", { b:true, sz:22 }) + tab + run(legacyTimes(L.issued || Date.now()), { sz:22 }), { tabs })
    + hw.map((w, k) => par((k ? "" : run("Valid:", { b:true, sz:22 })) + tab + run(legacyTimes(w.a, w.b), { sz:22 }), { tabs })).join("");
  const HG = [1700, TOT - 3400, 1700];
  const head = table(HG, row(cell(HG[0], par(img(sealIm, "seal", 0.95), { jc:"center" }), { va:"center" }) + cell(HG[1], mid, { va:"center" }) + cell(HG[2], par(img(logoIm, "logo", 0.95), { jc:"center" }), { va:"center" })));
  /* the body: one table, like the legacy PDF */
  const grid = [SIDE, ...COLS], span = COLS.length;
  let body = row(cell(TOT, par(run("Forecast Discussion: ", { b:true, sz:21 }) + run(L.discussion || "", { sz:21 })), { span: span + 1 }));
  (L.windows || []).forEach((w, i) => {
    const D = dayData(i), fill = i === 0 ? "ABB7C6" : "D5DBE3", side = i === 0 ? "Launch Day" : winLabel(i).replace(/\b([a-z])/g, c => c.toUpperCase());
    const clouds = (D.clouds || []).filter(c => c.type && c.type !== "None").slice(0, 3), lift = `${windsName()} (${(L.liftoff && L.liftoff.h) || 200}’)`;
    const sideCell = vm => cell(SIDE, vm === "restart" ? par(run(side, { b:true, sz:24 }), { jc:"center" }) : "", { vm, fill, dir:"btLr", va:"center" });
    body += row(sideCell("restart") + cell(TOT - SIDE, par(run("Probability of Violating Weather Constraints", { b:true, sz:21 }) + (i === 0 ? run("1", { b:true, sup:true, sz:21 }) : ""), { jc:"center" }), { span, fill }));
    body += row(sideCell("cont") + cell(TOT - SIDE, par(run(D.povText || "–", { b:true, sz: D.trend ? 34 : 40 }) + run("      Primary Concerns: ", { b:true, sz:21 }) + run(String(D.concerns || "None").split(/\s*,\s*/).join(", "), { sz:21 })), { span, va:"center" }));
    body += row(sideCell("cont") + cell(COLS[0] + COLS[1], par(run("Weather Conditions", { b:true, sz:21 }), { jc:"center" }), { span:2, fill }) + (hasRk ? cell(COLS[2], par(run("Additional Risk Criteria", { b:true, sz:21 }) + (i === 0 ? run("2", { b:true, sup:true, sz:21 }) : ""), { jc:"center" }), { fill }) : ""));
    const wxTabs = [1640], w9 = { sz:18 }, b9 = { b:true, sz:18 };
    const wx = par(run("Weather/Visibility:", b9) + tab + run(`${D.wx || "-"} / ${D.vis || "-"}`, w9), { tabs:wxTabs, after:80 })
      + par(run("Temp/Humidity:", b9) + tab + run(`${D.temp || "-"} / ${D.rh || "-"}`, w9), { tabs:wxTabs, after:80 })
      + par(run(`${lift}:`, b9) + tab + run(D.wind || "-", w9), { tabs:wxTabs });
    const CW = COLS[1] - 200, cw = [Math.round(CW*0.29), Math.round(CW*0.26), Math.round(CW*0.225)]; cw.push(CW - cw[0] - cw[1] - cw[2]);
    const ctab = par(run("Clouds", { b:true }), { jc:"center", after:40 }) + table(cw,
      row(["Type", "Coverage", "Base (ft)", "Tops (ft)"].map((h, k) => cell(cw[k], par(run(h, { b:true, sz:16 }), { jc:"center" }))).join(""))
      + (clouds.length ? clouds : [{ type:"None" }]).map(c => row([c.type || "", c.cov || "", c.base ? Number(c.base).toLocaleString("en-US") : "", c.tops ? Number(c.tops).toLocaleString("en-US") : ""].map((v, k) => cell(cw[k], par(run(v, { sz:17 }), { jc:"center" }))).join(""))).join(""));
    const rkc = hasRk ? rk.map(r => par(run(`${r.name}:`, { b:true, sz:16 }) + tab + run((D.risk || {})[r.id] || "Low", { sz:16 }), { tabs:[-(COLS[2] - 170)], after:60 })).join("") : "";
    body += row(sideCell("cont") + cell(COLS[0], wx) + cell(COLS[1], ctab + par("")) + (hasRk ? cell(COLS[2], rkc) : ""));
  });
  /* notes and the next forecast */
  const notes = par(run("1. The Probability of Violation (PoV) is the chance of a local safety or customer constraint violation occurring any random time during the launch window.", { i:true, sz:16 }), { after:40 })
    + (hasRk ? par(run("2. Additional Risk Criteria, which are not included in the PoV, are mission-specific constraints that may not include all phenomena within each risk factor.", { i:true, sz:16 }), { after:40 }) : "")
    + par(run("See Launch FAQ ", { b:true, i:true, sz:16 }) + `<w:hyperlink r:id="rIdFaq">${run(FAQ_URL, { color:"0563C1", u:true, sz:16 })}</w:hyperlink>` + run(" for more information", { b:true, i:true, sz:16 }), { jc:"center" });
  body += row(cell(SIDE, par(run("Notes", { b:true, sz:20 }), { jc:"center" }), { dir:"btLr", va:"center" }) + cell(TOT - SIDE, notes, { span }));
  body += row(cell(SIDE + COLS[0], par(run("Next Forecast Will Be Issued", { b:true, sz:21 })), { span:2 }) + cell(TOT - SIDE - COLS[0], par(run(L.next || "As Required", { sz:21 })), { span: span - 1 }));
  rels.push(`<Relationship Id="rIdFaq" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(FAQ_URL)}" TargetMode="External"/>`);
  rels.push(`<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`);
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${head}${par("")}${table(grid, body)}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
  const exts = [...new Set(media.map(m => m[0].split(".").pop()))];
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map(e => `<Default Extension="${e}" ContentType="image/${e}"/>`).join("")}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(`Launch Mission Execution Forecast: ${missionLabel()}`)}</dc:title><dc:creator>45th Weather Squadron</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  const files = [
    ["[Content_Types].xml", types],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ["docProps/core.xml", core],
    ["word/document.xml", doc],
    ["word/styles.xml", styles],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`],
    ...media
  ];
  return new Blob([zip(files)], { type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
/* optional seal for the left of the legacy header, kept on this computer */
let SEAL_IMG;
async function loadSeal(){
  try {
    const d = localStorage.getItem("lmef:seal");
    if (d){ const bin = atob(d.split(",")[1]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return await decodeImage(u, d.slice(5, d.indexOf(";"))); }
    if (SEAL_IMG !== undefined) return SEAL_IMG;
    const r = await fetch(SEAL_SRC); if (!r.ok) throw new Error("no seal");
    SEAL_IMG = await decodeImage(new Uint8Array(await r.arrayBuffer()), "image/png"); return SEAL_IMG;
  } catch (e) { SEAL_IMG = null; return null; }
}
const sealURL = () => localStorage.getItem("lmef:seal") || SEAL_SRC;
function htmlLMEF(logo){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LMEF ${hesc(missionLabel())}</title><link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700&family=Barlow+Condensed:wght@600;700&display=swap" rel="stylesheet"><style>body{margin:0;padding:24px;background:#EEF2F4}${LM_CSS}@media print{body{background:#fff;padding:0}.lm{box-shadow:none}}</style></head><body>${productHTML(logo)}</body></html>`;
}


/* ---------- setup and product panels ---------- */
const SETUP_HTML = `
<section class="panel lmsetup" id="lmSetup" aria-label="Mission setup">
  <div class="lmcols">
    <div>
      <h3>Mission</h3>
      <div class="edgrid">
        <label class="wide">Upcoming Space Coast launch <select id="lmMission"><option>Loading</option></select></label>
        <label>Provider <select id="lmProv">${Object.keys(PROVIDERS).map(p => `<option>${p}</option>`).join("")}</select></label>
        <label>Mission profile <select id="lmProf"></select></label>
        <p class="wide mut proflin" id="lmProfNote"></p>
        <div class="wide schline"><span class="btn fileb">Upload official launch schedule (CSV)<input type="file" id="lmSchFile" accept=".csv,text/csv"></span> <button type="button" class="btn ghost" id="lmSchTpl">CSV template</button> <button type="button" class="btn ghost" id="lmSchClear" hidden>Clear schedule</button><span class="mut" id="lmSchNote">Uploaded launches appear first in the list. Kept on this computer only.</span></div>
        <label class="wide">Mission name <input id="lmName" autocomplete="off"></label>
        <label>Vehicle <span class="vehw"><select id="lmVehSel"></select><input id="lmVeh" autocomplete="off" placeholder="Vehicle" hidden></span></label>
        <label>Pad <select id="lmPad"></select></label>
        <label class="wide">Issued <input id="lmIss" type="datetime-local"></label>
      </div>
      <h3>Windows <small>local time, opens and closes</small></h3>
      <div id="lmWins" class="wins"></div>
    </div>
    <div>
      <h3>Constraints <small>shown on the product as "Liftoff Winds"</small></h3>
      <div class="edgrid lift" id="lmLift"></div>
      <label class="wrng">Wind range on the product <select id="lmWindRange"><option value="avg">Sustained to peak (window average)</option><option value="minmax">Lowest sustained to highest peak</option><option value="sust">Sustained only (lowest to highest)</option></select></label>
      <label class="chk"><input type="checkbox" id="lmFtp"> This mission has a Flight Through Precipitation constraint</label>
      <label class="chk" title="Only publicly announced launches are kept in the official archive on GitHub, and without the customer's limits"><input type="checkbox" id="lmPubLaunch"> Publicly announced launch (keep exports in the official archive)</label>
      <h3>Additional risk criteria <small>tick to show on the product</small></h3>
      <div id="lmRisks" class="risks"></div>
      <div id="lmSolar" class="soled" hidden></div>
    </div>
    <div>
      <h3>Recovery weather <small>sites and limits for Booster Recovery Weather</small></h3>
      <div id="lmRec" class="recs"></div>
      <p class="mut lmnote">The table and graphs below hold the hourly forecast for every window: one row per NASA-STD-4010B lightning launch commit criterion, the liftoff wind constraint, and the hourly probability of violation built from them. Edit any hour; the product updates as you go.</p>
    </div>
  </div>

</section>`;
const PRODUCT_HTML = `
<section class="panel lmprod" id="lmProduct" aria-label="LMEF product">
  <div class="lmprodhead"><h2>LMEF product</h2><span class="mut">Built from the forecast above. Type in a field to override it for the product; ↺ goes back to the forecast.</span>
    <div class="actions"><button class="btn" id="lmCsv">CSV</button><button class="btn" id="lmXlsx">Excel</button><button class="btn" id="lmDocx" title="The legacy layout as an editable Word document">Word</button><button class="btn" id="lmHtml">HTML</button><label class="pdffmt">PDF format <select id="lmPdfFmt"><option value="legacy">Legacy</option><option value="modern">New</option></select></label><button class="btn primary" id="lmPdf">Download PDF</button><label class="chk pdfcsv" title="The database CSV, one row per window, downloads with every PDF"><input type="checkbox" id="lmPdfCsv"> + database CSV</label><button class="btn" id="lmPublic" title="A public copy for the products page: only for publicly announced launches, without recovery, landing or customer-specific criteria">Public copy</button></div>
    <p class="mut sealrow" id="lmSealRow">Legacy header seal: <span id="lmSealState">Space Force seal</span> <span class="fileb lnk">use a different image<input type="file" id="lmSeal" accept="image/png,image/jpeg"></span> <button type="button" class="lnk" id="lmSealClear" hidden>back to the Space Force seal</button></p></div>
  <div class="lmprodgrid">
    <div class="lmed">
      <h3>Forecast discussion <button type="button" class="lnk" id="lmDiscReset">redraft from the forecast</button></h3>
      <textarea id="lmDisc" rows="7"></textarea>
      <div id="lmDays"></div>
      <h3>Footer</h3>
      <div class="edgrid"><label class="wide">Next forecast will be issued <span class="nxt"><select id="lmNextMode"><option value="req">As Required</option><option value="date">On</option></select><input type="date" id="lmNextDate"><button type="button" class="lnk" id="lmNextAuto" title="As Required within a day of launch, otherwise tomorrow">automatic</button></span></label></div>
      <datalist id="lmConcernList"></datalist>
    </div>
    <div class="lmprev"><div id="lmPreview"></div></div>
  </div>
</section>`;
function mountPanels(){
  const main = document.querySelector("main");
  main.insertAdjacentHTML("afterbegin", SETUP_HTML);
  const tablePanel = document.getElementById("matrix").closest("section") || main.lastElementChild;
  tablePanel.insertAdjacentHTML("afterend", PRODUCT_HTML);
  /* this page has its own outputs */
  ["publish","briefBtn"].forEach(id => { const el = document.getElementById(id); if (el) el.hidden = true; });
  document.querySelectorAll(".plan-only").forEach(x => x.hidden = true);
  const t = document.getElementById("pageTitle"); if (t) t.textContent = "Launch forecast (LMEF)";
  document.title = "Launch Mission Execution Forecast | 45th Weather Squadron";
  document.querySelectorAll('.pagenav a[data-page="lmef"]').forEach(a => a.setAttribute("aria-current", "page"));
}
function lmRenderStatus(){ /* the editor's status line covers guidance loading */ }
/* launches from the uploaded official schedule, ahead of the public list */
function schedLaunches(){
  return loadSched().filter(x => x.type === "launch" && x.b > Date.now() - 6*H).map(x => {
    const pad = PADS.find(p => normLoc(p.name) === normLoc(x.location) || p.match.test(x.location || ""));
    return { id:x.id, name:x.name, vehicle:x.vehicle || x.provider || "", pad: pad ? pad.id : null, padName:x.location || "", net:x.a, w0:x.a, w1:x.b, backup:x.backup, limit:x.limit, landing:x.landing || "", official:true, status:"Official" };
  });
}
function allMissions(){ return [...(SX.official || []), ...(SX.launches || [])]; }
function renderMissions(){
  SX.official = schedLaunches();
  const off = SX.official;
  if ($("lmSchClear")) $("lmSchClear").hidden = !loadSched().some(x => x.type === "launch");
  const optOf = x => `<option value="${hesc(x.id)}" ${x.id === L.missionId ? "selected" : ""}>${hesc(lDate(x.net))} ${lHM(x.net)}L · ${x.vehicle ? hesc(x.vehicle) + " · " : ""}${hesc(x.name)}${x.pad ? "" : " (pad not listed)"}</option>`;
  if (off.length){
    $("lmMission").innerHTML = `<option value="">Custom mission (type the details)</option><optgroup label="Official schedule (uploaded)">${off.map(optOf).join("")}</optgroup>` + (SX.launches.length ? `<optgroup label="Public launch list">${SX.launches.map(optOf).join("")}</optgroup>` : "");
    return;
  }
  if (!SX.launches.length){ $("lmMission").innerHTML = `<option value="">No launch list yet. Run the planning MOS workflow, or type the mission below</option>`; return; }
  $("lmMission").innerHTML = `<option value="">Custom mission (type the details)</option>` + SX.launches.map(x => `<option value="${hesc(x.id)}" ${x.id === L.missionId ? "selected" : ""}>${hesc(lDate(x.net))} ${lHM(x.net)}L · ${hesc(x.vehicle)} · ${hesc(x.name)}${x.pad ? "" : " (pad not listed)"}</option>`).join("");
}
const opt = (list, v) => list.map(x => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("");
/* ---------- solar activity constraints editor (the forecaster's own tables, on this computer) ---------- */
const SOLED = { open:false, sel:null };
function renderSolarEd(){
  const el = $("lmSolar"); if (!el) return;
  el.hidden = !SOLED.open; if (!SOLED.open) return;
  const list = solarList(); if (SOLED.sel && !list.some(t => t.id === SOLED.sel)) SOLED.sel = (list[0] || {}).id || null;
  const t = list.find(x => x.id === SOLED.sel), ro = lv => RISK.map(r => `<option ${r === lv ? "selected" : ""}>${r}</option>`).join("");
  el.innerHTML = `<div class="sohead"><b>Solar activity constraints</b><small>Kept on this computer only. Export to share with other forecasters; Import to load theirs.</small></div>
    <div class="sobar">${list.length ? `<select data-sosel aria-label="Constraint to edit">${list.map(x => `<option value="${hesc(x.id)}" ${x.id === SOLED.sel ? "selected" : ""}>${hesc(x.name)}</option>`).join("")}</select>` : ""}
      <button type="button" class="btn" data-sonew>New</button>${t ? `<button type="button" class="btn" data-sodup>Duplicate</button><button type="button" class="btn" data-sodel>Delete</button>` : ""}
      ${list.length ? `<button type="button" class="btn" data-soexp>Export</button>` : ""}<button type="button" class="btn" data-soimp>Import</button><input type="file" accept=".json,application/json" data-sofile hidden></div>
    ${!t ? `<p class="mut">No constraints yet. <b>New</b> makes one with every level Low: fill in the levels from the customer's constraint, then choose it on the Solar Activity row.</p>` : `
    <label class="soname">Name <input data-soname value="${hesc(t.name)}" placeholder="Constraint name, e.g. the customer or mission"></label>
    <table class="sotab"><caption>Level from the SWPC 3-day S1-or-greater chance on the window's forecast day (the 10% step at or below the chance; under 10% uses the 10% row)</caption>
      <thead><tr><th scope="col">S1+ chance</th><th scope="col">Day 1</th><th scope="col">Day 2</th><th scope="col">Day 3</th></tr></thead>
      <tbody>${SOLAR_ROWS.map(r => `<tr><th scope="row">${r === 99 ? "99% (max alert)" : r + "%"}</th>${[0, 1, 2].map(d => `<td><select data-socell="${r},${d}" aria-label="${r}% day ${d + 1}">${ro((t.rows[r] || [])[d] || "Low")}</select></td>`).join("")}</tr>`).join("")}</tbody></table>
    <div class="sobump"><b>Event under way</b> <small>(current GOES ≥10 MeV flux, used within 12 h of the window; leave pfu empty to skip)</small>
      ${[0, 1].map(k => { const b = (t.bump || [])[k] || { pfu:null, lvl:"Low-Mod" }; return `<div>At or above <input type="number" min="0" step="any" data-sopfu="${k}" value="${b.pfu ?? ""}" aria-label="Flux threshold ${k + 1} in pfu"> pfu, at least <select data-solvl="${k}" aria-label="Level for threshold ${k + 1}">${ro(b.lvl)}</select></div>`; }).join("")}</div>`}`;
}
function bindSolarEd(){
  const el = $("lmSolar"); if (!el) return;
  const upd = f => { const list = solarList(), t = list.find(x => x.id === SOLED.sel); if (!t) return; f(t); solarSave(list); if (L.solarTbl === t.id) refreshProduct(); };
  el.addEventListener("change", e => {
    const d = e.target.dataset;
    if (d.sosel !== undefined){ SOLED.sel = e.target.value; renderSolarEd(); return; }
    if (d.socell){ const [r, k] = d.socell.split(",").map(Number); upd(t => { t.rows[r] = t.rows[r] || ["Low", "Low", "Low"]; t.rows[r][k] = e.target.value; }); return; }
    if (d.sopfu !== undefined){ const v = e.target.value.trim(); upd(t => { t.bump = t.bump || []; t.bump[+d.sopfu] = { ...(t.bump[+d.sopfu] || { lvl:"Low-Mod" }), pfu: v === "" ? null : +v }; }); return; }
    if (d.solvl !== undefined){ upd(t => { t.bump = t.bump || []; t.bump[+d.solvl] = { ...(t.bump[+d.solvl] || { pfu:null }), lvl: e.target.value }; }); return; }
    if (e.target.hasAttribute("data-sofile")){
      const f = e.target.files && e.target.files[0]; if (!f) return;
      f.text().then(txt => {
        let got; try { got = JSON.parse(txt); } catch (err) { toast("That file isn't a constraints export (JSON)"); return; }
        const arr = (Array.isArray(got) ? got : [got]).filter(x => x && typeof x.name === "string" && x.rows && typeof x.rows === "object");
        if (!arr.length){ toast("No constraints found in that file"); return; }
        const list = solarList();
        arr.forEach(x => { const rows = {}; SOLAR_ROWS.forEach(r => rows[r] = [0, 1, 2].map(k => RISK.includes((x.rows[r] || [])[k]) ? x.rows[r][k] : "Low"));
          const bump = [0, 1].map(k => { const b = (x.bump || [])[k] || {}; return { pfu: b.pfu == null || !isFinite(+b.pfu) ? null : +b.pfu, lvl: RISK.includes(b.lvl) ? b.lvl : "Low-Mod" }; });
          const same = list.find(y => y.name === x.name); const id = same ? same.id : "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          const rec = { id, name: x.name.slice(0, 80), rows, bump }; if (same) Object.assign(same, rec); else list.push(rec); });
        solarSave(list); SOLED.sel = list[list.length - 1].id; renderSetup(); renderSolarEd(); refreshProduct();
        toast(`Loaded ${arr.length} constraint${arr.length === 1 ? "" : "s"}`);
      });
      e.target.value = "";
    }
  });
  el.addEventListener("input", e => { if (e.target.hasAttribute("data-soname")){ const v = e.target.value; upd(t => { t.name = v; }); renderSetup(); } });
  el.addEventListener("click", e => {
    const d = e.target.dataset; if (e.target.tagName === "BUTTON") e.target.blur();
    if (d.sonew !== undefined){ const list = solarList(), t = solarBlank(); list.push(t); solarSave(list); SOLED.sel = t.id; renderSetup(); renderSolarEd(); const n = el.querySelector("[data-soname]"); if (n){ n.focus(); n.select(); } }
    if (d.sodup !== undefined){ const list = solarList(), t = list.find(x => x.id === SOLED.sel); if (!t) return; const c = JSON.parse(JSON.stringify(t)); c.id = "s" + Date.now().toString(36); c.name = t.name + " (copy)"; list.push(c); solarSave(list); SOLED.sel = c.id; renderSetup(); renderSolarEd(); }
    if (d.sodel !== undefined){ const list = solarList(), t = list.find(x => x.id === SOLED.sel); if (!t || !confirmDelete(t.name)) return; solarSave(list.filter(x => x.id !== t.id)); if (L.solarTbl === t.id){ L.solarTbl = null; saveL(); } SOLED.sel = null; renderSetup(); renderSolarEd(); refreshProduct(); }
    if (d.soexp !== undefined){ download(new Blob([JSON.stringify(solarList().map(({ name, rows, bump }) => ({ name, rows, bump })), null, 1)], { type:"application/json" }), "LMEF_solar_constraints.json"); }
    if (d.soimp !== undefined) el.querySelector("[data-sofile]").click();
  });
}
/* deleting a constraint asks first (in the page, not a browser dialog) */
function confirmDelete(name){ const b = $("lmSolar").querySelector("[data-sodel]"); if (b && b.dataset.armed === "1") return true; if (b){ b.dataset.armed = "1"; b.textContent = `Delete "${name}"?`; setTimeout(() => { if (b.isConnected){ b.dataset.armed = ""; b.textContent = "Delete"; } }, 4000); } return false; }
function renderSetup(){
  const ae = document.activeElement, set = (id, v) => { if ($(id) !== ae) $(id).value = v ?? ""; };
  if (!L.provider || !PROVIDERS[L.provider]){ const gp = guessProfile("", L.mission, L.vehicle); L.provider = gp.provider; L.profile = L.profile || gp.profile; }
  if ($("lmProv") !== ae) $("lmProv").value = L.provider;
  const profs = PROVIDERS[L.provider] || ["Default"]; if (!profs.includes(L.profile)) L.profile = profs[0];
  if ($("lmProf") !== ae) $("lmProf").innerHTML = profs.map(p => `<option ${p === L.profile ? "selected" : ""}>${p}</option>`).join("");
  $("lmProfNote").textContent = `${PROFILE_DAYS[L.profile] || 2} forecast days; additional risk: ${(PROFILE_RISKS[L.profile] || []).map(id => (BUILTIN_RISKS.find(b => b.id === id) || {}).name).join(", ") || "none"} (plus upper-level wind shear if ticked). Changing the profile resets these; you can still tick criteria below.`;
  set("lmName", L.mission); set("lmVeh", L.vehicle); renderAssets(); set("lmIss", toInput(L.issued || Date.now()));
  if (!$("lmLift").contains(ae)) $("lmLift").innerHTML = `<label>Height <span class="u"><input data-l="h" type="number" min="10" max="600" value="${L.liftoff.h}"> ft</span></label><label>Wind <select data-l="kind">${[["peak","Peak"],["sust","Sustained"]].map(([v, l]) => `<option value="${v}" ${L.liftoff.kind === v ? "selected" : ""}>${l}</option>`).join("")}</select></label><label>Limit <span class="u"><select data-l="op"><option value=">" ${L.liftoff.op === ">" ? "selected" : ""}>&gt;</option><option value=">=" ${L.liftoff.op === ">=" ? "selected" : ""}>≥</option></select><input data-l="v" type="number" min="0" value="${L.liftoff.v}"></span></label><label>Units <select data-l="unit">${Object.keys(LIFT_UNITS).map(u => `<option ${u === L.liftoff.unit ? "selected" : ""}>${u}</option>`).join("")}</select></label>`;
  $("lmFtp").checked = !!L.ftp; if ($("lmPubLaunch")) $("lmPubLaunch").checked = !!L.publicLaunch; if ($("lmWindRange") !== ae) $("lmWindRange").value = L.windRange || "avg";
  if (!$("lmWins").contains(ae)) $("lmWins").innerHTML = (L.windows || []).map((w, i) => `<div class="wrow" data-w="${i}"><span>${winLabel(i)}</span><input type="datetime-local" data-wa="a" value="${toInput(w.a)}"><input type="datetime-local" data-wa="b" value="${toInput(w.b)}">${i ? `<button type="button" class="x" data-delw="${i}" aria-label="Remove ${winLabel(i)}">×</button>` : "<i></i>"}</div>`).join("") + `<button type="button" class="lnk" id="lmAddWin">+ add delay day</button>`;
  if (!$("lmRisks").contains(ae)) $("lmRisks").innerHTML = L.risks.map((r, i) => { const b = BUILTIN_RISKS.find(x => x.id === r.id); return `<div class="rrow" data-r="${i}"><input type="checkbox" data-ron ${r.on ? "checked" : ""} aria-label="Show ${hesc(r.name)}">${b ? `<span>${hesc(r.name)}<small>auto from ${b.auto}${r.id === "proton" ? `, using <select data-solar aria-label="Solar constraint"><option value="">None (set by hand)</option>${solarList().map(t => `<option value="${hesc(t.id)}" ${L.solarTbl === t.id ? "selected" : ""}>${hesc(t.name)}</option>`).join("")}</select> <button type="button" class="lnk" data-solared>${SOLED.open ? "Close" : "Edit"} constraints</button>` : ""}</small></span><i></i>` : `<input data-rname value="${hesc(r.name)}" placeholder="Criterion name"><button type="button" class="x" data-delr="${i}" aria-label="Remove">×</button>`}</div>`; }).join("") + `<button type="button" class="lnk" id="lmAddRisk">+ custom criterion</button>`;
  if (!$("lmRec").contains(ae)) $("lmRec").innerHTML = ((L.recovery || []).length ? `<div class="recrow hd"><span>Site</span><span>Latitude</span><span>Longitude</span><span>Max wind</span><span>Max seas</span><i></i></div>` : `<p class="mut">Add the booster or fairing recovery site to evaluate its winds and seas against your limits.</p>`) + (L.recovery || []).map((r, i) => `<div class="recrow" data-k="${i}"><input data-rc="name" value="${hesc(r.name || "")}" placeholder="Site (e.g. ASDS)"><input data-rc="lat" inputmode="decimal" value="${r.lat ?? ""}" placeholder="Lat"><input data-rc="lon" inputmode="decimal" value="${r.lon ?? ""}" placeholder="Lon"><span class="u"><input data-rc="windKt" type="number" value="${r.windKt ?? ""}" placeholder="Wind"> kt</span><span class="u"><input data-rc="waveFt" type="number" step="0.5" value="${r.waveFt ?? ""}" placeholder="Seas"> ft</span><button type="button" class="x" data-delrec="${i}" aria-label="Remove site">×</button></div>`).join("") + `<button type="button" class="lnk" id="lmAddRec">+ recovery site</button>`;
}
function renderProductEditor(){
  const ae = document.activeElement, box = $("lmDays");
  if ($("lmDisc") !== ae){ if (!L.discussionEdited) L.discussion = draftDiscussion(); $("lmDisc").value = L.discussion || ""; }
  autoNext();
  /* older saves kept free text: read a date out of it if there is one */
  if (L.nextDate === undefined){ const m = String(L.next || "").match(/(\d{1,2})\s+([A-Za-z]{3})\w*\s+(\d{4})/); const mi = m ? MON.findIndex(x => x.toLowerCase() === m[2].slice(0, 3).toLowerCase()) : -1; setNext(m && mi >= 0 ? `${m[3]}-${p2n(mi + 1)}-${p2n(+m[1])}` : null); }
  if ($("lmNextMode") !== ae) $("lmNextMode").value = L.nextDate ? "date" : "req";
  if ($("lmNextDate") !== ae) $("lmNextDate").value = L.nextDate || "";
  $("lmNextDate").disabled = !L.nextDate;
  $("lmNextAuto").hidden = !!L.nextAuto;
  if (box.contains(ae)) return;
  box.innerHTML = (L.windows || []).map((w, i) => {
    const d = derive(i), ov = (L.days[i] && L.days[i].ov) || {}, D = dayData(i);
    if (d.pending) return `<details class="dayed" open><summary>${winLabel(i).replace(/^./, c => c.toUpperCase())}</summary><p class="mut">Waiting for guidance.</p></details>`;
    if (d.past) return `<details class="dayed" open><summary>${winLabel(i).replace(/^./, c => c.toUpperCase())}</summary><p class="warnline">This window (${winText(w.a, w.b)}) has already passed, so there's no forecast for it. Pick an upcoming launch or move the window in the setup above.</p>${fields(i, d, ov)}</details>`;
    if (d.outOfRange) return `<details class="dayed" open><summary>${winLabel(i).replace(/^./, c => c.toUpperCase())}</summary><p class="mut">This window is beyond the guidance (about 8 days). Fill in the product fields by hand.</p>${fields(i, d, ov)}</details>`;
    const top = (d.ranks || []).filter(x => x[1] >= 1).slice(0, 5).map(([k, v]) => `${CONCERN_NAMES[k]} ${Math.round(v)}%`).join(", ");
    return `<details class="dayed" open><summary>${winLabel(i).replace(/^./, c => c.toUpperCase())} <span class="mut">${winText(w.a, w.b)}</span></summary>${fields(i, d, ov)}
      ${d.seg ? `<label class="chk"><input type="checkbox" data-segon="${i}" ${D.showSeg ? "checked" : ""}> Show PoV through the window on the product</label>` : ""}
      ${(() => { const idx = S.rows.map((r, j) => j).filter(j => S.rows[j].b > w.a && S.rows[j].a < w.b); if (!idx.length || typeof crossChecks !== "function") return ""; const cc = crossChecks(SITES[0].id, idx[0], idx[idx.length - 1]);
        return cc.length ? `<p class="warnline">Differs from the planning forecast: ${cc.slice(0, 4).map(x => hesc(x.msg)).join("; ")}${cc.length > 4 ? `; and ${cc.length - 4} more` : ""}. Check it's intended.</p>` : ""; })()}
      ${d.fallback && d.fallback.length ? `<p class="warnline">${hesc(d.fallback.join(" and "))} taken straight from the model members: the forecast table has no value for this window yet. Refresh guidance, or check the table.</p>` : ""}${!d.temp || !d.wind ? `<p class="warnline">No ${[!d.temp && "temperature", !d.wind && "liftoff wind"].filter(Boolean).join(" or ")} in the guidance for this window; fill it in below.</p>` : ""}
      <p class="mut gd">From the forecast: window PoV ${d.pov ?? "–"}% (average of the hourly PoV row). Rule averages: ${top || "all near zero"}.${Object.keys(d.why || {}).length ? " " + Object.entries(d.why).map(([k, v]) => `${(L.risks.find(r => r.id === k) || {}).name || k}: ${v}`).join(". ") + "." : ""}</p></details>`;
  }).join("");
}
/* primary concerns: pick from the rules and constraints in this forecast (or add another) */
function concernOptions(){ return concernOpts().filter(c => c !== "None"); }
const splitC = v => String(v || "").split(/\s*,\s*/).filter(x => x && x !== "None");
function concernPicker(i, d, ov){
  const sel = splitC(ov.concerns !== undefined ? ov.concerns : d.concerns);
  const opts = [...new Set([...concernOptions(), ...sel])];
  return `<div class="wide cpick ${ov.concerns !== undefined ? "ov" : ""}"><span>Primary concerns ${ov.concerns !== undefined ? `<button type="button" class="rs" data-rs="concerns" title="Back to the forecast (${hesc(d.concerns || "None")})">↺</button>` : `<small>from the forecast; click to change</small>`}</span>
    <div class="cchips">${opts.map(c => `<button type="button" class="cc ${sel.includes(c) ? "on" : ""}" data-cc="${hesc(c)}" aria-pressed="${sel.includes(c)}">${hesc(c)}</button>`).join("")}<button type="button" class="cc none ${sel.length ? "" : "on"}" data-cc="None" aria-pressed="${!sel.length}">None</button></div>
    <small class="mut">up to three</small></div>`;
}
function fields(i, d, ov){
  const fld = (f, label, cls) => `<label class="${cls || ""} ${ov[f] !== undefined ? "ov" : ""}">${label}<span class="u"><input data-f="${f}" ${f === "concerns" ? 'list="lmConcernList"' : ""} value="${hesc(ov[f] !== undefined ? ov[f] : ((f === "povA" ? d.povFirst : f === "povB" ? d.povLast : d[f]) ?? ""))}">${ov[f] !== undefined ? `<button type="button" class="rs" data-rs="${f}" title="Back to the forecast value (${hesc(d[f] ?? "")})">↺</button>` : ""}</span></label>`;
  const D = dayData(i);
  /* a fixed-choice field: the product's wording, with the current value kept if it isn't in the list */
  const pick = (f, label, list, cls) => { const v = ov[f] !== undefined ? ov[f] : (d[f] ?? ""); const opts = list.includes(v) || !v ? list : [v, ...list];
    return `<label class="${cls || ""} ${ov[f] !== undefined ? "ov" : ""}">${label}<span class="u"><select data-f="${f}">${opts.map(o2 => `<option ${o2 === v ? "selected" : ""}>${hesc(o2)}</option>`).join("")}</select>${ov[f] !== undefined ? `<button type="button" class="rs" data-rs="${f}" title="Back to the forecast value (${hesc(d[f] ?? "")})">↺</button>` : ""}</span></label>`; };
  return `<div class="edgrid" data-day="${i}">
    ${fld("pov", "PoV %", "pv")}<div class="trend wide">${D.short ? `<span class="mut">Window under 1 hour: one PoV, no trend.</span>` : `<label class="chk"><input type="checkbox" data-trend ${D.trend ? "checked" : ""}> Show a trend on the product</label>`}${D.trend ? `${fld("povA", "From %", "pv")}<span class="arr">→</span>${fld("povB", "To %", "pv")}<span class="mut">${d.multi ? `defaults: first hour ${d.povFirst ?? "–"}%, last hour ${d.povLast ?? "–"}%` : "single-time window: set both values"}</span>` : ""}</div>${concernPicker(i, d, ov)}
    ${pick("wx", "Weather", WX_OPTS)}${pick("vis", "Visibility", VIS_OPTS)}${fld("temp", "Temperature")}${fld("rh", "Humidity")}${fld("wind", `${windsName()} (${(L.liftoff && L.liftoff.h) || 200} ft, ${windUnitLSP() === "kt" ? "kts" : windUnitLSP() === "ft/s" ? "fps" : "mph"})`, "wide")}
    <div class="wide clouds"><span>Clouds ${ov.clouds ? `<button type="button" class="rs" data-rs="clouds" title="Back to the forecast layers">↺</button>` : ""}</span>${(D.cloudsEd || D.clouds || []).map((c, k) => `<div class="crow" data-i="${k}"><select data-c="type" aria-label="Cloud type">${opt(!c.type ? ["", ...CLOUD_TYPES.filter(t => t !== "None")] : CLOUD_TYPES.includes(c.type) ? CLOUD_TYPES : [c.type, ...CLOUD_TYPES], c.type || "")}</select><select data-c="cov">${opt(["", ...CLOUD_COVS], c.cov || "")}</select><input data-c="base" type="number" step="500" value="${c.base ?? ""}" placeholder="Base"><input data-c="tops" type="number" step="500" value="${c.tops ?? ""}" placeholder="Tops"><button type="button" class="x" data-delc="${k}" aria-label="Remove layer">×</button></div>`).join("")}${(D.cloudsEd || D.clouds || []).filter(c => c.type !== "None").length < 3 ? '<button type="button" class="lnk" data-addc="1">+ cloud layer</button>' : '<small class="mut">three cloud layers at most</small>'}</div>
    ${risksOn().map(r => `<label class="${ov.risk && ov.risk[r.id] ? "ov" : ""}">${hesc(r.name)} <select data-risk="${r.id}">${opt(RISK, D.risk[r.id] || "Low")}</select></label>`).join("")}
  </div>`;
}
function renderPreview(){
  const legacy = (L.pdfFmt || "legacy") === "legacy", el = $("lmPreview");
  el.innerHTML = legacy ? productHTMLLegacy() : productHTML(null);
  const h = document.querySelector("#lmPreviewHead, .lm-prevhead"); if (h) h.dataset.fmt = legacy ? "legacy" : "new";
}
/* on-screen preview of the legacy PDF layout */
function productHTMLLegacy(){
  const W0 = (L.windows || [])[0] || {}, rk = risksOn();
  const sec = (w, i) => {
    const D = dayData(i), fill = i === 0 ? "#ABB7C6" : "#D5DBE3", clouds = (D.clouds || []).filter(c => c.type && c.type !== "None").slice(0, 3);
    const lift = `${windsName()} (${(L.liftoff && L.liftoff.h) || 200}’)`;
    return `<tr class="lg-sec"><th class="lg-side" rowspan="4" style="background:${fill}"><span>${i === 0 ? "Launch Day" : hesc(winLabel(i).replace(/\b([a-z])/g, c => c.toUpperCase()))}</span></th>
      <td class="lg-band" colspan="${rk.length ? 3 : 2}" style="background:${fill}">Probability of Violating Weather Constraints${i === 0 ? "<sup>1</sup>" : ""}</td></tr>
      <tr><td colspan="${rk.length ? 3 : 2}" class="lg-pov"><b class="lg-pct${D.trend ? " tr" : ""}">${hesc(D.povText)}</b><span><b>Primary Concerns:</b> ${hesc(String(D.concerns || "None").split(/\s*,\s*/).join(", "))}</span></td></tr>
      <tr><td class="lg-band" colspan="2" style="background:${fill}">Weather Conditions</td>${rk.length ? `<td class="lg-band" style="background:${fill}">Additional Risk Criteria${i === 0 ? "<sup>2</sup>" : ""}</td>` : ""}</tr>
      <tr class="lg-body">
        <td class="lg-wx"><p><b>Weather/Visibility:</b><span class="one${(`${D.wx || "-"} / ${D.vis || "-"}`).length > 26 ? " xs" : (`${D.wx || "-"} / ${D.vis || "-"}`).length > 18 ? " sm" : ""}">${hesc(D.wx || "-")} / ${hesc(D.vis || "-")}</span></p><p><b>Temp/Humidity:</b><span>${hesc(D.temp || "-")} / ${hesc(D.rh || "-")}</span></p><p><b>${hesc(lift)}:</b><span>${hesc(D.wind || "-")}</span></p></td>
        <td class="lg-cl"><div class="lg-clh">Clouds</div><table><tr><th>Type</th><th>Coverage</th><th>Base (ft)</th><th>Tops (ft)</th></tr>${clouds.map(c => `<tr><td>${hesc(c.type)}</td><td>${hesc(c.cov || "")}</td><td>${c.base ? Number(c.base).toLocaleString("en-US") : ""}</td><td>${c.tops ? Number(c.tops).toLocaleString("en-US") : ""}</td></tr>`).join("")}</table></td>
        ${rk.length ? `<td class="lg-rk${rk.length > 3 ? " many" : ""}">${rk.map(r => `<p><b>${hesc(r.name)}:</b><span>${hesc((D.risk || {})[r.id] || "Low")}</span></p>`).join("")}</td>` : ""}
      </tr>`;
  };
  const ncol = rk.length ? 3 : 2;
  return `<div class="lg"><div class="lg-note">Preview of the legacy PDF</div><table class="lg-t">
    <tr><td colspan="${ncol + 1}" class="lg-head"><img src="${hesc(sealURL())}" alt="" class="lg-seal" onerror="this.style.visibility='hidden'"><div class="lg-title"><h2>Launch Mission Execution Forecast</h2>
      <p><b>Mission:</b><span>${hesc(missionLabel())}</span></p><p><b>Issued:</b><span>${hesc(legacyTimes(L.issued || Date.now()))}</span></p><p><b>Valid:</b><span>${hdrWins().map(w => hesc(legacyTimes(w.a, w.b))).join("<br>")}</span></p></div>
      <img src="${hesc(LOGO_SRC)}" alt="" class="lg-logo" onerror="this.style.visibility='hidden'"></td></tr>
    <tr><td colspan="${ncol + 1}" class="lg-disc"><b>Forecast Discussion:</b> ${hesc(L.discussion || "")}</td></tr>
    ${(L.windows || []).map(sec).join("")}
    <tr><th class="lg-side lg-notes"><span>Notes</span></th><td colspan="${ncol}" class="lg-fn"><p>1. The Probability of Violation (PoV) is the chance of a local safety or customer constraint violation occurring any random time during the launch window.</p>${rk.length ? "<p>2. Additional Risk Criteria, which are not included in the PoV, are mission-specific constraints that may not include all phenomena within each risk factor.</p>" : ""}<p class="lg-faq"><b>See Launch FAQ</b> <a href="${FAQ_URL}" target="_blank" rel="noopener">${FAQ_URL}</a> <b>for more information</b></p></td></tr>
    <tr><td colspan="2" class="lg-next"><b>Next Forecast Will Be Issued</b></td><td colspan="${ncol - 1}" class="lg-next">${hesc(L.next || "As Required")}</td></tr>
  </table></div>`;
}
let prodT = null;
function refreshProduct(){ clearTimeout(prodT); prodT = setTimeout(() => { renderSetup(); renderProductEditor(); renderPreview(); }, 120); }
/* settings that change the editor itself (pad, windows, constraints) */
function reconfigure(full){
  saveL();
  EDITOR_HOOKS.config(); rebuildViews();
  prefs.site = SITES[0].id; savePrefs();
  if (!P[prefs.param] && !VIEWS[prefs.param]) prefs.param = "rpov";
  if (full || SX.lastPad !== L.pad){ SX.lastPad = L.pad; loadAll(); loadExtras(); }
  else rebuildGuidance();
  refreshProduct();
}
/* apply a mission profile: number of forecast days and the additional risk criteria shown */
/* the vehicles and pads the chosen customer uses; the current mission's own pad and vehicle stay
   available even if they aren't on the customer's list */
function customerAssets(){
  const A = PROVIDER_ASSETS[L.provider] || PROVIDER_ASSETS.OTHER;
  const pads = A.pads.length ? PADS.filter(p => A.pads.includes(p.id) || p.id === L.pad) : PADS;
  const vehs = A.vehicles.length ? [...A.vehicles] : [...new Set(Object.values(PROVIDER_ASSETS).flatMap(x => x.vehicles))];
  return { pads, vehs };
}
function renderAssets(){
  const { pads, vehs } = customerAssets(), ae = document.activeElement;
  if ($("lmPad") !== ae){ $("lmPad").innerHTML = pads.map(p => `<option value="${p.id}">${p.name} (${p.full})</option>`).join(""); $("lmPad").value = L.pad; }
  const known = vehs.includes(L.vehicle), other = !!L.vehicle && !known;
  if ($("lmVehSel") !== ae){ $("lmVehSel").innerHTML = vehs.map(v => `<option ${v === L.vehicle ? "selected" : ""}>${hesc(v)}</option>`).join("") + `<option value="__other" ${other ? "selected" : ""}>Other…</option>`; }
  $("lmVeh").hidden = !other && $("lmVehSel").value !== "__other";
}
/* a customer change keeps the pad and vehicle only if that customer uses them */
function fitAssets(){
  const A = PROVIDER_ASSETS[L.provider] || PROVIDER_ASSETS.OTHER; let padChanged = false;
  if (A.pads.length && !A.pads.includes(L.pad)){ L.pad = A.pads[0]; padChanged = true; }
  if (A.vehicles.length && !A.vehicles.includes(L.vehicle)) L.vehicle = A.vehicles[0];
  return padChanged;
}
function applyProfile(profile, landing){
  L.profile = profile;
  const want = new Set(PROFILE_RISKS[profile] || []);
  /* no booster recovery criterion when the schedule says there is no landing */
  if (landing !== undefined && (!landing || /^n\/?a$/i.test(landing))) want.delete("recovery");
  L.risks.forEach(r => { if (r.builtin && r.id !== "shear") r.on = want.has(r.id); });
  const days = PROFILE_DAYS[profile] || 2, w = L.windows || [];
  if (w.length && w.length !== days){
    const w0 = w[0], len = w0.b - w0.a;
    L.windows = Array.from({ length:days }, (_, k) => w[k] || { a:w0.a + k*24*H, b:w0.a + k*24*H + len });
  }
}
/* next forecast: as required on L-1 and L-0, otherwise tomorrow's date */
function autoNext(){
  if (!L.nextAuto) return;
  const W0 = (L.windows || [])[0]; if (!W0) return;
  const iss = L.issued || Date.now(), d0 = lp(iss), d1 = lp(W0.a);
  const days = Math.round((Date.UTC(d1.y, d1.mo - 1, d1.d) - Date.UTC(d0.y, d0.mo - 1, d0.d))/86400e3);
  if (days <= 1) setNext(null);
  else { const t = lp(iss + 24*H); setNext(`${t.y}-${p2n(t.mo)}-${p2n(t.d)}`); }
}
/* the product text from the stored choice: "As Required" or the date as dd Mon yyyy */
function setNext(isoDate){
  L.nextDate = isoDate || null;
  if (!isoDate){ L.next = "As Required"; return; }
  const [y, mo, d] = isoDate.split("-").map(Number); L.next = `${p2n(d)} ${MON[mo - 1]} ${y}`;
}
const p2n = n => String(n).padStart(2, "0");
function pickMission(id){
  const x = allMissions().find(l => l.id === id); L.missionId = id || "";
  if (x){
    L.mission = x.name; L.vehicle = x.vehicle; if (x.pad) L.pad = x.pad;
    const b = Math.max(x.w1, x.w0);
    L.windows = [{ a:x.w0, b }, x.backup ? { a:x.backup.a, b:Math.max(x.backup.a, x.backup.b) } : { a:x.w0 + 24*H, b:b + 24*H }];
    if (x.limit){ L.liftoff = Object.assign(L.liftoff || {}, { v:x.limit, unit:"kt" }); }
    const gp = guessProfile(x.provider, x.name, x.vehicle); L.provider = gp.provider; applyProfile(gp.profile, x.official ? (x.landing || "") : undefined);
    if (x.official && !x.pad) setTimeout(() => toast(`${x.name}: the schedule gives no pad, so check the pad below`), 1500);
    if (x.official && x.landing) setTimeout(() => toast(`${x.name}: booster landing ${x.landing}; add the recovery site under Recovery weather if needed`), 3200);
    /* the liftoff wind constraint stays as the forecaster set it */
    L.days = []; L.discussionEdited = false;
  }
  reconfigure(false);
}
function ovOf(i){ L.days[i] = L.days[i] || {}; L.days[i].ov = L.days[i].ov || {}; return L.days[i].ov; }
function bindLM(){
  $("lmMission").onchange = e => pickMission(e.target.value);
  $("lmName").addEventListener("input", e => { L.mission = e.target.value; saveL(); renderPreview(); });
  $("lmVeh").addEventListener("input", e => { L.vehicle = e.target.value; saveL(); renderPreview(); });
  $("lmPad").addEventListener("change", e => { L.pad = e.target.value; reconfigure(true); });
  $("lmIss").addEventListener("change", e => { L.issued = fromInput(e.target.value); saveL(); renderPreview(); });
  const nextChanged = () => {
    const mode = $("lmNextMode").value; let d = $("lmNextDate").value;
    if (mode === "date" && !d){ const t = lp(Date.now() + 24*H); d = `${t.y}-${p2n(t.mo)}-${p2n(t.d)}`; $("lmNextDate").value = d; }
    setNext(mode === "date" ? d : null); L.nextAuto = false; $("lmNextAuto").hidden = false; $("lmNextDate").disabled = mode !== "date"; saveL(); renderPreview();
  };
  $("lmNextMode").addEventListener("change", nextChanged);
  $("lmNextDate").addEventListener("change", () => { $("lmNextMode").value = "date"; nextChanged(); });
  $("lmNextAuto").onclick = () => { L.nextAuto = true; autoNext(); saveL(); renderProductEditor(); renderPreview(); };
  $("lmProv").onchange = e => { L.provider = e.target.value; applyProfile((PROVIDERS[L.provider] || ["Default"])[0]); const moved = fitAssets(); saveL(); reconfigure(moved); };
  $("lmProf").onchange = e => { applyProfile(e.target.value); if (/Starship/.test(e.target.value)) L.vehicle = "Starship"; else if (/Atlas/.test(e.target.value)) L.vehicle = "Atlas V"; else if (/Vulcan/.test(e.target.value)) L.vehicle = "Vulcan"; saveL(); reconfigure(false); };
  $("lmVehSel").onchange = e => { if (e.target.value === "__other"){ $("lmVeh").hidden = false; $("lmVeh").value = ""; $("lmVeh").focus(); return; } L.vehicle = e.target.value; $("lmVeh").hidden = true; saveL(); renderPreview(); };
  $("lmDisc").addEventListener("input", e => { L.discussion = e.target.value; L.discussionEdited = true; saveL(); renderPreview(); });
  $("lmDiscReset").onclick = () => { L.discussionEdited = false; L.discussion = draftDiscussion(); saveL(); $("lmDisc").value = L.discussion; renderPreview(); };
  $("lmLift").addEventListener("change", e => { const k = e.target.dataset.l; if (!k) return; L.liftoff[k] = e.target.type === "number" ? +e.target.value : e.target.value; reconfigure(false); });
  $("lmFtp").onchange = e => { L.ftp = e.target.checked; reconfigure(false); };
  $("lmPubLaunch").onchange = e => { L.publicLaunch = e.target.checked; saveL(); };
  $("lmWindRange").onchange = e => { L.windRange = e.target.value; saveL(); refreshProduct(); };
  $("lmWins").addEventListener("change", e => { const row = e.target.closest("[data-w]"); if (!row || !e.target.dataset.wa) return; const i = +row.dataset.w, v = fromInput(e.target.value); if (v == null) return; L.windows[i][e.target.dataset.wa] = v; if (i === 0){ const dur = L.windows[0].b - L.windows[0].a; L.windows.forEach((w, k) => { if (k && !w.custom){ w.a = L.windows[0].a + k*24*H; w.b = w.a + dur; } }); } else L.windows[i].custom = true; reconfigure(false); });
  $("lmWins").addEventListener("click", e => {
    if (e.target.tagName === "BUTTON") e.target.blur();
    if (e.target.id === "lmAddWin"){ const last = L.windows[L.windows.length - 1]; L.windows.push({ a:last.a + 24*H, b:last.b + 24*H }); reconfigure(false); }
    if (e.target.dataset.delw){ const i = +e.target.dataset.delw; L.windows.splice(i, 1); L.days.splice(i, 1); reconfigure(false); }
  });
  $("lmRisks").addEventListener("change", e => { if (e.target.hasAttribute("data-solar")){ L.solarTbl = e.target.value || null; SOLED.sel = L.solarTbl || SOLED.sel; saveL(); refreshProduct(); renderSolarEd(); return; } const row = e.target.closest("[data-r]"); if (!row) return; const r = L.risks[+row.dataset.r]; if (e.target.hasAttribute("data-ron")) r.on = e.target.checked; if (e.target.hasAttribute("data-rname")) r.name = e.target.value; saveL(); refreshProduct(); });
  bindSolarEd();
  $("lmRisks").addEventListener("input", e => { if (!e.target.hasAttribute("data-rname")) return; L.risks[+e.target.closest("[data-r]").dataset.r].name = e.target.value; saveL(); renderPreview(); });
  $("lmRisks").addEventListener("click", e => {
    if (e.target.tagName === "BUTTON") e.target.blur();
    if (e.target.hasAttribute("data-solared")){ SOLED.open = !SOLED.open; if (!SOLED.sel) SOLED.sel = L.solarTbl || (solarList()[0] || {}).id || null; renderSetup(); renderSolarEd(); return; }
    if (e.target.id === "lmAddRisk"){ L.risks.push({ id:"c" + Date.now().toString(36), name:"", on:true }); saveL(); renderSetup(); renderProductEditor(); const ins = $("lmRisks").querySelectorAll("[data-rname]"); if (ins.length) ins[ins.length - 1].focus(); }
    if (e.target.dataset.delr){ L.risks.splice(+e.target.dataset.delr, 1); saveL(); refreshProduct(); }
  });
  $("lmRec").addEventListener("change", e => { const row = e.target.closest("[data-k]"); if (!row) return; const r = L.recovery[+row.dataset.k], k = e.target.dataset.rc; r[k] = ["lat","lon","windKt","waveFt"].includes(k) ? (e.target.value === "" ? null : +e.target.value) : e.target.value; saveL(); if (k === "lat" || k === "lon") loadRecovery(); else refreshProduct(); });
  $("lmRec").addEventListener("click", e => {
    if (e.target.tagName === "BUTTON") e.target.blur();
    if (e.target.id === "lmAddRec"){ L.recovery.push({ id:"r" + Date.now().toString(36), name:"ASDS", lat:null, lon:null, windKt:25, waveFt:8 }); saveL(); renderSetup(); }
    if (e.target.dataset.delrec){ L.recovery.splice(+e.target.dataset.delrec, 1); saveL(); renderSetup(); loadRecovery(); }
  });
  /* product overrides */
  const box = $("lmDays");
  const upd = e => {
    const grid = e.target.closest("[data-day]"), t = e.target;
    if (t.dataset.segon != null){ const i = +t.dataset.segon; L.days[i] = L.days[i] || {}; L.days[i].showSeg = t.checked; saveL(); renderPreview(); return; }
    if (!grid || (t.hasAttribute && t.hasAttribute("data-cother"))) return; const i = +grid.dataset.day, ov = ovOf(i);
    if (t.hasAttribute && t.hasAttribute("data-trend")){ ov.trend = t.checked; saveL(); t.blur(); renderProductEditor(); renderPreview(); return; }
    if (t.dataset.f) ov[t.dataset.f] = ["pov", "povA", "povB"].includes(t.dataset.f) ? (t.value === "" ? undefined : Math.max(0, Math.min(100, +t.value))) : t.value;
    if (t.dataset.risk){ ov.risk = ov.risk || {}; ov.risk[t.dataset.risk] = t.value; }
    if (t.dataset.c){ const k = +t.closest("[data-i]").dataset.i; if (!ov.clouds) ov.clouds = (dayData(i).clouds || []).map(c => ({ ...c })); ov.clouds[k] = ov.clouds[k] || {}; ov.clouds[k][t.dataset.c] = t.type === "number" ? (t.value === "" ? null : +t.value) : t.value; }
    saveL(); renderPreview();
  };
  box.addEventListener("keydown", e => {
    if (!e.target.hasAttribute || !e.target.hasAttribute("data-cother") || e.key !== "Enter") return;
    e.preventDefault(); const v = e.target.value.trim(); if (!v) return;
    const i = +e.target.closest(".dayed").querySelector("[data-day]").dataset.day, ov = ovOf(i);
    const sel = splitC(ov.concerns !== undefined ? ov.concerns : dayData(i).concerns); if (!sel.includes(v)) sel.push(v);
    ov.concerns = sel.join(", "); saveL(); e.target.blur(); box.innerHTML = ""; refreshProduct();
  });
  box.addEventListener("input", upd); box.addEventListener("change", e => { upd(e); if (e.target.dataset.f || e.target.dataset.risk) { e.target.blur && null; } });
  box.addEventListener("click", e => {
    if (e.target.tagName === "BUTTON") e.target.blur();
    const grid = e.target.closest(".dayed"); if (!grid) return; const g2 = grid.querySelector("[data-day]"); if (!g2) return; const i = +g2.dataset.day, ov = ovOf(i);
    if (e.target.dataset.rs){ delete ov[e.target.dataset.rs]; saveL(); box.innerHTML = ""; refreshProduct(); }
    if (e.target.dataset.cc){
      const c = e.target.dataset.cc; let sel = splitC(ov.concerns !== undefined ? ov.concerns : dayData(i).concerns);
      if (c === "None") sel = []; else if (sel.includes(c)) sel = sel.filter(x => x !== c); else if (sel.length >= 3){ toast("Three primary concerns at most: turn one off first"); return; } else sel = [...sel, c];
      ov.concerns = sel.length ? sel.join(", ") : "None"; saveL(); box.innerHTML = ""; refreshProduct();
    }
    if (e.target.dataset.addc){ const cur = (dayData(i).cloudsEd || []).filter(c => c.type !== "None"); if (cur.length >= 3) return; ov.clouds = cur.map(c => ({ ...c })); ov.clouds.push({ type:"", cov:"", base:null, tops:null }); saveL(); box.innerHTML = ""; refreshProduct(); }
    if (e.target.dataset.delc != null){ if (!ov.clouds) ov.clouds = (dayData(i).clouds || []).map(c => ({ ...c })); ov.clouds.splice(+e.target.dataset.delc, 1); saveL(); box.innerHTML = ""; refreshProduct(); }
  });
  const stamp = () => { const p = lp(Date.now()); return `${p.y}${lpad(p.mo)}${lpad(p.d)}_${lpad(p.h)}${lpad(p.mi)}`; };
  const base = () => `LMEF_${(missionLabel() || "Mission").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}_${stamp()}`;
  $("lmSchFile").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) schedUpload(f, () => { renderMissions(); const n = SX.official.find(x => x.w1 > Date.now()); if (n && !String(L.missionId || "").startsWith("sched:")){ $("lmMission").value = n.id; pickMission(n.id); } }, "launch"); };
  $("lmSchTpl").onclick = () => download(new Blob([SCHED_TEMPLATE], { type:"text/csv" }), "Official_Schedule_template.csv");
  $("lmSchClear").onclick = () => { if (!confirm("Remove the official launches stored on this computer?")) return; saveSched(loadSched().filter(x => x.type !== "launch")); renderMissions(); };
  $("lmPdfFmt").value = L.pdfFmt || "legacy";
  $("lmPdfFmt").onchange = e => { L.pdfFmt = e.target.value; saveL(); showSealRow(); renderPreview(); };
  /* public copy: Solar Activity is the only additional risk criterion shown; recovery, landing and
     customer-specific criteria stay off the public page */
  $("lmPublic").onclick = async () => {
    if (!confirm("Make a public copy of this LMEF?\n\nOnly for a publicly announced launch whose customer agrees to a public forecast. Booster recovery, landing, capsule return, pad escape and ascent corridor criteria are left out.\n\nOK confirms it's cleared for public release.")) return;
    const saved = L.risks; L.risks = L.risks.map(r => ({ ...r, on: r.on && r.id === "proton" }));
    try {
      const logo = await loadLogo(), seal = await loadSeal(), iss = L.issued || Date.now();
      const wins = (L.windows || []).map((w, i) => { const D = dayData(i); return { label: i === 0 ? "Launch day" : `${i * 24}-hour delay`, a: w.a, b: w.b, pov: D.pov, concerns: D.concerns }; });
      const meta = { type:"lmef", key:`lmef:${missionLabel()}`, title: missionLabel() || "Launch forecast", subtitle: (PADS.find(p => p.id === L.pad) || {}).name || "", issued: iss, forecaster:(prefs.initials || "").toUpperCase(),
        headline: wins.map(w => `${w.label}: PoV ${w.pov == null ? "–" : w.pov + "%"}${w.concerns && w.concerns !== "None" ? ` (${w.concerns})` : ""}`).join(" · "), windows: wins.map(w => ({ label:w.label, open:new Date(w.a).toISOString(), close:new Date(w.b).toISOString(), pov:w.pov, concerns:w.concerns })) };
      /* everything is built now, while only Solar Activity is switched on */
      const html = htmlLMEF(logo), pubHtml = htmlLMEF(null), pdf = (L.pdfFmt || "legacy") === "legacy" ? pdfLMEFLegacy(logo, seal) : pdfLMEF(logo);
      const zipFn = async () => { const snap = await publicSnapshot(meta, { html, pdf }); download(snap.blob, snap.name); };
      await showReleaseDialog(meta, { kind:"html", html: pubHtml }, (prefs.initials || "").toUpperCase(), zipFn);
    } finally { L.risks = saved; }
  };
  const csvBlob = () => new Blob([csvLMEFdb()], { type:"text/csv;charset=utf-8" });
  $("lmPdfCsv").checked = L.pdfCsv !== false;
  $("lmPdfCsv").onchange = e => { L.pdfCsv = e.target.checked; saveL(); };
  $("lmPdf").onclick = async () => {
    keepLMEFForVerify(); const logo = await loadLogo(), name = base();
    download((L.pdfFmt || "legacy") === "legacy" ? pdfLMEFLegacy(logo, await loadSeal()) : pdfLMEF(logo), name + ".pdf");
    /* the database CSV with the PDF (a second download a moment later: browsers handle two at once better
       spaced; the first time, the browser may ask to allow multiple downloads from this page) */
    if (L.pdfCsv !== false) setTimeout(() => { download(csvBlob(), name + "_database.csv"); toast("Downloaded the PDF and the database CSV"); }, 600);
  };
  $("lmDocx").onclick = async () => { keepLMEFForVerify(); download(await docxLMEF(await loadLogo(), await loadSeal()), base() + ".docx"); };
  const showSealRow = () => { $("lmSealRow").hidden = (L.pdfFmt || "legacy") !== "legacy"; const has = !!localStorage.getItem("lmef:seal"); $("lmSealState").textContent = has ? "your image" : "Space Force seal"; $("lmSealClear").hidden = !has; renderPreview(); };
  $("lmSeal").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (f.size > 1.5e6){ toast("Use an image under 1.5 MB"); return; }
    const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    try { localStorage.setItem("lmef:seal", url); toast("Image saved on this computer for the legacy header"); } catch (err) { toast("Couldn't save the image (browser storage is full)"); }
    showSealRow();
  };
  $("lmSealClear").onclick = () => { localStorage.removeItem("lmef:seal"); showSealRow(); };
  showSealRow();
  $("lmHtml").onclick = async () => keepLMEFForVerify() || download(new Blob([htmlLMEF(await loadLogo())], { type:"text/html" }), base() + ".html");
  $("lmXlsx").onclick = async () => keepLMEFForVerify() || download(xlsxLMEF(await loadLogo()), base() + ".xlsx");
  $("lmCsv").onclick = () => { keepLMEFForVerify(); download(csvBlob(), base() + "_database.csv"); toast("Downloaded the database CSV, one row per window"); };
  renderAssets();
  $("lmConcernList").innerHTML = [...Object.values(CONCERN_NAMES), "None"].map(c => `<option value="${c}">`).join("");
}
async function initLM(){
  const st = document.createElement("style"); st.textContent = LM_CSS; document.head.appendChild(st);
  mountPanels(); bindLM();
  SX.lastPad = L.pad;
  EDITOR_HOOKS.rendered = refreshProduct;
  /* open on the PoV graph the first time */
  if ((!P[prefs.param] && !VIEWS[prefs.param]) || !L.chartInit){ prefs.param = "rpov"; L.chartInit = true; saveL(); savePrefs(); renderAll(); }
  const sitesNav = document.getElementById("sites"); if (sitesNav) sitesNav.hidden = true;
  refreshProduct(); loadExtras();
  SX.launches = DEMO ? demoLaunches() : await fetchLaunches().catch(() => []);
  renderMissions();
  /* first visit, or the saved launch has already gone: start from the next launch */
  const stale = !(L.windows || []).some(w => w.b > Date.now());
  if ((!L.missionId && !L.mission) || stale){
    const next = allMissions().find(x => x.w1 > Date.now());
    if (next){ if (stale && L.mission) toast(`The saved windows had passed, so this opened on the next launch: ${next.name}`); $("lmMission").value = next.id; pickMission(next.id); }
    else if (stale){ const t = Math.ceil(Date.now()/H)*H + 26*H; L.windows = [{ a:t, b:t + 4*H }, { a:t + 24*H, b:t + 28*H }]; L.days = []; L.missionId = ""; toast("The saved windows had passed; set the mission and windows for the next launch"); reconfigure(false); }
  }
}
function demoLaunches(){ const t = Math.ceil(Date.now()/H)*H + 20*H; return [
  { id:"d1", name:"Starlink Group 10-11", vehicle:"Falcon 9", pad:"slc40", net:t, w0:t, w1:t + 4*H },
  { id:"d2", name:"USSF-106", vehicle:"Vulcan", pad:"slc41", net:t + 50*H, w0:t + 50*H, w1:t + 52*H },
  { id:"d3", name:"Crew-12", vehicle:"Falcon 9", pad:"lc39a", net:t + 100*H, w0:t + 100*H, w1:t + 100*H } ]; }
const lmFit = (t, maxW, size, bold) => { let z = size; while (z > 5 && textW(t, z, bold) > maxW) z -= 0.25; return z; };
initLM();
