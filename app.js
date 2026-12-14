// County child care: a single-page app with no build step.
// Reads data/latest.csv and data/previous.csv (two monthly snapshots of the
// Nebraska DHHS child care roster) and summarizes them by county and city.

const LICENSE_TYPES = [
  ["SAOC", "School-age-only center"],
  ["CCC", "Child care center"],
  ["FII", "Family child care home II"],
  ["FI", "Family child care home I"],
  ["PRE", "Preschool"],
];

const state = { latest: [], previous: [], county: "", search: "", sort: { key: "slots", dir: -1 }, current: null };
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");
const pct = (n) => (isFinite(n) ? Math.round(n * 100) + "%" : "–");

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

function titleCase(s) {
  return s.trim().toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function clean(rows) {
  return rows.map((r) => {
    const lic = r.License_Number.trim();
    const type = (LICENSE_TYPES.find(([p]) => lic.startsWith(p)) || [null, r.License_Type || "Unknown"])[1];
    return {
      license: lic,
      name: r.Provider_Name.trim(),
      county: titleCase(r.County),
      city: titleCase(r.City),
      zip: r.Zip_Code.trim(),
      type,
      slots: parseInt(r.Capacity, 10) || 0,
      subsidy: r.Currently_Accepts_Subsidy === "Y",
      date: r.Download_Date,
    };
  });
}

function summarize(rows, keyFn) {
  const out = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (!out.has(k)) out.set(k, { providers: 0, slots: 0, subsidy: 0 });
    const s = out.get(k);
    s.providers++; s.slots += r.slots; if (r.subsidy) s.subsidy++;
  }
  return out;
}

function table(rowsIn, keyFn, keyLabel) {
  const now = summarize(rowsIn.latest, keyFn);
  const before = summarize(rowsIn.previous, keyFn);
  const keys = new Set([...now.keys(), ...before.keys()]);
  return [...keys].map((k) => {
    const n = now.get(k) || { providers: 0, slots: 0, subsidy: 0 };
    const b = before.get(k) || { providers: 0, slots: 0, subsidy: 0 };
    return {
      [keyLabel]: k,
      providers: n.providers,
      slots: n.slots,
      providerChange: n.providers - b.providers,
      slotChange: n.slots - b.slots,
      subsidyShare: n.providers ? n.subsidy / n.providers : NaN,
    };
  });
}

function signed(n) {
  if (n === 0) return `<span>0</span>`;
  return `<span class="${n > 0 ? "up" : "down"}">${n > 0 ? "+" : "−"}${fmt(Math.abs(n))}</span>`;
}

function statCards(cards) {
  return cards.map(([num, label]) => `<div class="stat"><div class="num">${num}</div><div class="label">${label}</div></div>`).join("");
}

function changes() {
  const before = new Map(state.previous.map((r) => [r.license, r]));
  const now = new Map(state.latest.map((r) => [r.license, r]));
  return {
    opened: state.latest.filter((r) => !before.has(r.license)),
    closed: state.previous.filter((r) => !now.has(r.license)),
  };
}

function renderStatewide() {
  const slots = state.latest.reduce((a, r) => a + r.slots, 0);
  const prevSlots = state.previous.reduce((a, r) => a + r.slots, 0);
  const { opened, closed } = changes();
  $("statewide").innerHTML = statCards([
    [fmt(state.latest.length), "licensed providers in Nebraska"],
    [fmt(slots), "licensed slots statewide"],
    [`+${fmt(opened.length)} / −${fmt(closed.length)}`, "providers opened and closed since the last roster"],
    [signed(slots - prevSlots), "change in licensed slots since the last roster"],
  ]);
}

function sortRows(rows) {
  const { key, dir } = state.sort;
  return rows.sort((a, b) => (typeof a[key] === "string" ? a[key].localeCompare(b[key]) : (a[key] - b[key])) * dir);
}

const COLS = [
  ["providers", "Providers", true],
  ["slots", "Licensed slots", true],
  ["providerChange", "Change in providers", true],
  ["slotChange", "Change in slots", true],
  ["subsidyShare", "Share taking subsidy", true],
];

function renderTable(rows, keyLabel, caption, linkCounties) {
  const max = Math.max(...rows.map((r) => r.slots), 1);
  const head = [[keyLabel, keyLabel === "county" ? "County" : "City", false], ...COLS]
    .map(([k, label, num]) => {
      const active = state.sort.key === k;
      const aria = active ? ` aria-sort="${state.sort.dir > 0 ? "ascending" : "descending"}"` : "";
      return `<th scope="col" class="${num ? "n" : ""}"${aria}><button type="button" data-sort="${k}">${label}${active ? (state.sort.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
    }).join("");
  const body = sortRows(rows).map((r) => {
    const place = linkCounties
      ? `<button type="button" class="link" data-county="${r[keyLabel]}">${r[keyLabel]}</button>`
      : r[keyLabel];
    return `<tr><th scope="row">${place}</th><td class="n">${fmt(r.providers)}</td>
      <td class="n">${fmt(r.slots)}<span class="bar" style="width:${Math.round((r.slots / max) * 60)}px" aria-hidden="true"></span></td>
      <td class="n">${signed(r.providerChange)}</td><td class="n">${signed(r.slotChange)}</td>
      <td class="n">${pct(r.subsidyShare)}</td></tr>`;
  }).join("");
  return `<div class="table-wrap"><table><caption>${caption}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderView() {
  const q = state.search.trim().toLowerCase();
  let html = "";
  if (!state.county) {
    let counties = table(state, (r) => r.county, "county");
    if (q) counties = counties.filter((r) => r.county.toLowerCase().includes(q));
    html += `<h3>Counties</h3>`;
    html += counties.length
      ? renderTable(counties, "county", `${counties.length} counties. Pick a county name for its cities and this month's openings and closings.`, true)
      : `<p class="note">No county matches “${escapeHtml(state.search)}”.</p>`;
    let cities = [];
    if (q) {
      cities = table(state, (r) => `${r.city}, ${r.county} County`, "city").filter((r) => r.city.toLowerCase().includes(q));
      if (cities.length) html += `<h3>Cities</h3>` + renderTable(cities, "city", `Cities matching “${escapeHtml(state.search)}”.`, false);
    }
    state.current = counties.concat(cities);
  } else {
    const c = state.county;
    const sub = { latest: state.latest.filter((r) => r.county === c), previous: state.previous.filter((r) => r.county === c) };
    const t = table(sub, () => c, "county")[0] || { providers: 0, slots: 0, providerChange: 0, slotChange: 0, subsidyShare: NaN };
    html += `<p><button type="button" class="link" data-county="">← All counties</button></p>`;
    html += `<h3>${c} County</h3><div class="stats">${statCards([
      [fmt(t.providers), "licensed providers"],
      [fmt(t.slots), "licensed slots"],
      [signed(t.slotChange), "change in slots since the last roster"],
      [pct(t.subsidyShare), "of providers currently take child care subsidy"],
    ])}</div>`;
    let cities = table(sub, (r) => r.city, "city");
    if (q) cities = cities.filter((r) => r.city.toLowerCase().includes(q));
    html += renderTable(cities, "city", `Cities in ${c} County.`, false);

    const types = summarize(sub.latest, (r) => r.type);
    html += `<h3>By kind of provider</h3><div class="table-wrap"><table><caption>Licensed providers in ${c} County by license type.</caption>
      <thead><tr><th scope="col">License type</th><th scope="col" class="n">Providers</th><th scope="col" class="n">Licensed slots</th></tr></thead><tbody>
      ${[...types].sort((a, b) => b[1].slots - a[1].slots).map(([k, v]) => `<tr><th scope="row">${k}</th><td class="n">${fmt(v.providers)}</td><td class="n">${fmt(v.slots)}</td></tr>`).join("")}
      </tbody></table></div>`;

    const { opened, closed } = changes();
    const list = (rows) => rows.length
      ? `<ul>${rows.map((r) => `<li>${escapeHtml(r.name)}, ${r.city} (${r.type.toLowerCase()}, ${fmt(r.slots)} slots)</li>`).join("")}</ul>`
      : `<p class="note">None.</p>`;
    html += `<h3>Since the last roster</h3><div class="changes">
      <div><h4>Opened</h4>${list(opened.filter((r) => r.county === c))}</div>
      <div><h4>Closed or no longer listed</h4>${list(closed.filter((r) => r.county === c))}</div></div>`;
    state.current = cities;
  }
  $("view").innerHTML = html;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function toCSV(rows) {
  if (!rows || !rows.length) return "";
  const keys = Object.keys(rows[0]);
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(k === "subsidyShare" ? (isFinite(r[k]) ? r[k].toFixed(3) : "") : r[k])).join(","))].join("\n");
}

function download() {
  const blob = new Blob([toCSV(state.current)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = state.county ? `child-care-${state.county.toLowerCase().replace(/\s+/g, "-")}-county.csv` : "child-care-by-county.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

function setCounty(c) {
  state.county = c;
  $("county").value = c;
  history.replaceState(null, "", c ? `#county=${encodeURIComponent(c)}` : location.pathname);
  renderView();
}

async function init() {
  const [a, b] = await Promise.all(["data/latest.csv", "data/previous.csv"].map((u) => fetch(u).then((r) => r.text())));
  state.latest = clean(parseCSV(a));
  state.previous = clean(parseCSV(b));

  const counties = [...new Set(state.latest.map((r) => r.county))].sort();
  $("county").insertAdjacentHTML("beforeend", counties.map((c) => `<option>${c}</option>`).join(""));
  const asOf = state.latest[0]?.date, before = state.previous[0]?.date;
  $("asof").textContent = `Newest roster downloaded ${asOf}; changes compare it with the roster downloaded ${before}.`;

  $("county").addEventListener("change", (e) => setCounty(e.target.value));
  $("search").addEventListener("input", (e) => { state.search = e.target.value; renderView(); });
  $("dl-view").addEventListener("click", download);
  $("view").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) {
      const k = s.dataset.sort;
      state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : (k === "county" || k === "city" ? 1 : -1) };
      renderView();
      return;
    }
    const c = e.target.closest("[data-county]");
    if (c) { state.search = ""; $("search").value = ""; setCounty(c.dataset.county); }
  });

  renderStatewide();
  const m = location.hash.match(/county=([^&]+)/);
  const fromHash = m ? decodeURIComponent(m[1]) : "";
  setCounty(counties.includes(fromHash) ? fromHash : "");
}

init().catch((err) => {
  $("view").innerHTML = `<p class="note">The data didn't load. ${escapeHtml(String(err))}</p>`;
});
