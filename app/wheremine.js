'use strict';

// Where to Mine tab: where each mineable (ship ores, ground-vehicle gems, hand-mined gems) spawns.
// Data comes from the Star Citizen Wiki API (api.star-citizen.wiki), which reads it from the game files.
// It downloads the first time the tab is opened (or when the saved copy is lost) and when the tab's
// own Update button is pressed. The header Refresh button does not touch it.
(() => {
  const CACHE_KEY = 'sc-tools:wheremine:v1';
  const CACHE_FILE = 'wheremine-v1';
  // Saved copy lives in a file in the app's data folder (localStorage is nearly full from the other tabs).
  async function readCache() {
    try {
      if (window.appCache) { const t = await window.appCache.get(CACHE_FILE); if (t) return JSON.parse(t); }
    } catch (e) { /* ignore */ }
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) { return null; }
  }
  async function writeCache(obj) {
    const text = JSON.stringify(obj);
    try { if (window.appCache) { await window.appCache.set(CACHE_FILE, text); return; } } catch (e) { /* fall back */ }
    try { localStorage.setItem(CACHE_KEY, text); } catch (e) { /* cache is optional */ }
  }
  const RARITY = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const METHODS = [['Ship', 'Ship'], ['Ground Vehicle', 'Ground vehicle'], ['FPS', 'By hand']];
  // Big asteroid fields that the game splits into many small sites. Shown as one row each.
  const FIELDS = {
    HPP_AaronHalo: 'Aaron Halo',
    HPP_Pyro_DeepSpaceAsteroids: 'Deep-space asteroid fields'
  };

  const id = (x) => document.getElementById(x);
  const el = {
    q: id('xq'), clear: id('xclear'), chips: id('x-methods'), seg: id('x-mode'),
    list: id('x-list'), listTitle: id('x-list-title'), count: id('x-count'), listHead: id('x-list-head'), listRows: id('x-list-rows'),
    detail: id('x-detail'), back: id('x-back'), name: id('x-name'), meta: id('x-meta'), systems: id('x-systems'),
    head: id('x-head'), rows: id('x-rows'), empty: id('x-empty')
  };
  const updBtn = id('x-update-btn'), updText = id('x-status');
  const status = (text, busy) => {
    updText.textContent = text; updText.title = text;
    updBtn.disabled = !!busy;
    updBtn.classList.toggle('spin', !!busy);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const fmtTime = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const pct = (n) => n == null ? '—' : `${n >= 10 ? Math.round(n) : n >= 1 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100}%`;
  const sysShort = (s) => String(s || 'Unknown').replace(/ System$/, '');
  const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : '';

  // "Raw Ice" -> "Ice", "Hephaestanite (R)" -> "Hephaestanite", "Copper (Ore)" -> "Copper"
  function cleanName(n) {
    return String(n).replace(/\s*\((ore|raw|r)\)\s*$/i, '').replace(/^raw\s+/i, '').trim();
  }
  function form(n) {
    if (/\(ore\)/i.test(n)) return 'Ore';
    if (/\(raw\)|\(r\)|^raw /i.test(n)) return 'Raw';
    return '';
  }

  // ---------- download ----------
  async function wikiGet(endpoint) {
    if (window.wiki && window.wiki.get) return window.wiki.get(endpoint);
    const res = await fetch('https://api.star-citizen.wiki/api/' + endpoint, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`);
    return res.json();
  }

  async function pool(list, n, fn) {
    const out = new Array(list.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
      while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); }
    }));
    return out;
  }

  // One compact record per mineable: where it spawns and in which rocks.
  function compactOne(d) {
    const locs = [];
    const groups = d.systems_grouped && d.systems_grouped.length ? d.systems_grouped.flatMap((g) => g.locations || []) : (d.locations || []);
    for (const l of groups) {
      const rocks = new Map();
      const providers = new Set();
      for (const r of l.resources || []) {
        (r.provider_names || []).forEach((p) => providers.add(p));
        for (const m of r.materials || []) {
          if (!m.is_current) continue;
          const label = r.label || cleanName(m.name);
          const cur = rocks.get(label) || [m.min_percentage, m.max_percentage];
          cur[0] = Math.min(cur[0], m.min_percentage ?? cur[0]);
          cur[1] = Math.max(cur[1], m.max_percentage ?? cur[1]);
          rocks.set(label, cur);
        }
      }
      locs.push({
        n: l.display_name || l.name, t: l.type || '', p: l.parent_name || '', s: l.system || '',
        g: l.group_probability_percent, r: l.relative_probability_percent,
        q: [l.quality_min, l.quality_max],
        rk: [...rocks].map(([k, v]) => [k, v[0], v[1]]),
        pv: [...providers]
      });
    }
    return {
      slug: d.slug, raw: d.name, tier: d.tier || '', methods: d.methods || [],
      refined: d.refined_version ? d.refined_version.name : '', web: d.web_url || '', locs
    };
  }

  async function download() {
    const all = [];
    for (let page = 1; page < 20; page++) {
      const body = await wikiGet(`commodities?page[size]=100&page[number]=${page}`);
      all.push(...(body.data || []));
      if (!body.meta || page >= body.meta.last_page) break;
    }
    const mineables = all.filter((c) => c.is_mineable && c.kind === 'mineable' && (c.locations || []).length);
    let done = 0;
    const details = await pool(mineables, 4, async (c) => {
      const body = await wikiGet(`commodities/${encodeURIComponent(c.slug)}`);
      status(`Downloading mining data… ${++done} of ${mineables.length}`, true);
      return compactOne(body.data || {});
    });
    return details.filter((x) => x.locs.length);
  }

  // ---------- build the two views ----------
  let minerals = null;     // [{key, name, raw, tier, methods, locs:[place rows]}]
  let places = null;       // [{key, name, typeLabel, system, finds:[{mineral, ...}]}]
  let updated = 0;
  let loading = false;
  let mode = 'mineral';
  let method = 'All';
  let current = null;
  let sysFilter = 'All';
  let listSort = { key: 'name', dir: 1 };
  let rowSort = { key: 'chance', dir: -1 };

  function typeLabel(t, parent, name) {
    if (t === 'Moon') return parent ? `Moon of ${parent}` : 'Moon';
    if (t === 'Planet') return 'Planet';
    if (t === 'Outpost') return parent ? `Outpost on ${parent}` : 'Outpost';
    if (/\bL\d$/.test(name)) return 'Lagrange point';
    if (/ring$/i.test(name)) return 'Asteroid ring';
    if (/belt$/i.test(name)) return 'Asteroid belt';
    if (/cluster$/i.test(name)) return 'Asteroid cluster';
    return 'Asteroids';
  }
  const TYPE_ORDER = (label) => /^Planet/.test(label) ? 0 : /^Moon/.test(label) ? 1 : /^Outpost/.test(label) ? 2 : /^Lagrange/.test(label) ? 3 : 4;

  function build(data) {
    const placeMap = new Map();
    const mins = data.map((m) => {
      const name = cleanName(m.raw);
      const merged = new Map();
      for (const l of m.locs) {
        const field = l.pv.map((p) => FIELDS[p]).find(Boolean);
        const sys = sysShort(l.s);
        const pname = field || l.n;
        const key = `${sys}|${pname}`;
        let row = merged.get(key);
        if (!row) {
          const label = field ? (field === 'Aaron Halo' ? 'Asteroid belt' : 'Asteroids') : typeLabel(l.t, l.p, l.n);
          row = { key, place: pname, system: sys, type: label, chance: 0, group: l.g, qmin: l.q[0], qmax: l.q[1], rocks: new Map(), sites: [] };
          merged.set(key, row);
        }
        if (field && l.t !== 'Star') row.sites.push(l.n);
        row.chance = Math.max(row.chance, ((l.g ?? 0) * (l.r ?? 0)) / 100);
        row.group = Math.max(row.group ?? 0, l.g ?? 0);
        if (l.q[0] != null) row.qmin = Math.min(row.qmin ?? l.q[0], l.q[0]);
        if (l.q[1] != null) row.qmax = Math.max(row.qmax ?? l.q[1], l.q[1]);
        for (const [rk, a, b] of l.rk) {
          const cur = row.rocks.get(rk) || [a, b];
          row.rocks.set(rk, [Math.min(cur[0], a), Math.max(cur[1], b)]);
        }
      }
      const rows = [...merged.values()].map((r) => ({ ...r, rocks: [...r.rocks].map(([k, v]) => ({ name: k, min: v[0], max: v[1] })) }));
      const methods = m.methods.length ? m.methods : ['Ship'];
      const it = {
        key: m.slug, name, raw: m.raw, form: form(m.raw), tier: m.tier, methods, refined: m.refined, web: m.web, rows,
        systems: [...new Set(rows.map((r) => r.system))].sort(),
        best: Math.max(0, ...rows.map((r) => r.chance || 0))
      };
      it.bestCount = rows.filter((r) => r.chance === it.best).length;
      it.search = norm(`${it.name} ${it.raw} ${it.tier} ${methods.join(' ')}`);
      for (const r of rows) {
        let p = placeMap.get(r.key);
        if (!p) { p = { key: r.key, name: r.place, system: r.system, type: r.type, sites: r.sites, finds: [] }; placeMap.set(r.key, p); }
        p.finds.push({ mineral: it, ...r });
      }
      return it;
    }).sort((a, b) => a.name.localeCompare(b.name) || a.form.localeCompare(b.form));
    // Two different mineables can clean to the same name; tell them apart.
    const seen = new Map();
    mins.forEach((m) => seen.set(m.name, (seen.get(m.name) || 0) + 1));
    mins.forEach((m) => { if (seen.get(m.name) > 1 && m.form) m.name = `${m.name} (${m.form})`; });
    const pls = [...placeMap.values()];
    for (const p of pls) {
      p.methods = [...new Set(p.finds.flatMap((f) => f.mineral.methods))];
      p.search = norm(`${p.name} ${p.type} ${p.system} ${p.sites.join(' ')}`);
    }
    minerals = mins;
    places = pls;
  }

  // ---------- list ----------
  const methodOk = (methods) => method === 'All' || methods.includes(method);
  const words = () => norm(el.q.value).split(' ').filter(Boolean);

  function matching(useMethod = true) {
    const w = words();
    if (mode === 'mineral') return minerals.filter((m) => (!useMethod || methodOk(m.methods)) && w.every((x) => m.search.includes(x)));
    return places.filter((p) => (!useMethod || methodOk(p.methods)) && w.every((x) => p.search.includes(x)));
  }

  function renderChips() {
    const c = { All: 0 };
    for (const it of matching(false)) { c.All++; for (const m of it.methods) c[m] = (c[m] || 0) + 1; }
    el.chips.innerHTML = [['All', 'All'], ...METHODS].map(([k, label]) =>
      `<button class="chip ${k === method ? 'on' : ''}" data-m="${esc(k)}">${esc(label)} <span>${(c[k] || 0).toLocaleString()}</span></button>`).join('');
    el.seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  }

  function highlight(name) {
    const w = words().sort((a, b) => b.length - a.length);
    if (!w.length) return esc(name);
    const lower = name.toLowerCase();
    const marks = [];
    for (const x of w) { const at = lower.indexOf(x); if (at >= 0) marks.push([at, at + x.length]); }
    if (!marks.length) return esc(name);
    marks.sort((a, b) => a[0] - b[0]);
    let out = '', pos = 0;
    for (const [s, e] of marks) { if (s < pos) continue; out += esc(name.slice(pos, s)) + '<mark>' + esc(name.slice(s, e)) + '</mark>'; pos = e; }
    return out + esc(name.slice(pos));
  }

  const methodLabel = (m) => (METHODS.find((x) => x[0] === m) || [m, m])[1];
  const rarityCell = (tier) => tier ? `<span class="x-rar r-${esc(tier)}">${esc(cap(tier))}</span>` : '<span class="muted">—</span>';
  const sortHead = (cols, sort) => cols.map(([k, label, cls, title]) =>
    `<th data-xk="${k}" class="${cls || ''} ${sort.key === k ? 'sorted' : ''} ${sort.key === k && sort.dir < 0 ? 'desc' : ''}"${title ? ` title="${esc(title)}"` : ''}>${label}</th>`).join('');
  function sorter(sort, val, tie) {
    return (a, b) => {
      const x = val(a, sort.key), y = val(b, sort.key);
      return ((typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir) || tie(a, b);
    };
  }

  function renderList() {
    el.clear.hidden = !el.q.value;
    renderChips();
    const list = matching();
    const q = el.q.value.trim();
    if (mode === 'mineral') {
      el.q.placeholder = 'Search a mineral, e.g. Quantainium, Hadanite, Laranite';
      el.listTitle.textContent = 'Minerals';
      el.listHead.innerHTML = sortHead([['name', 'Mineral'], ['method', 'Mined by'], ['tier', 'Rarity'], ['n', 'Places', 'num'], ['sys', 'Systems']], listSort);
      const val = (m, k) => k === 'name' ? m.name : k === 'method' ? m.methods.map(methodLabel).join(',') : k === 'tier' ? RARITY.indexOf(m.tier) : k === 'n' ? m.rows.length : m.systems.join(',');
      list.sort(sorter(listSort, val, (a, b) => a.name.localeCompare(b.name)));
      el.listRows.innerHTML = list.length ? list.map((m) =>
        `<tr data-k="${esc(m.key)}" class="clickable"><td class="loc">${highlight(m.name)}${m.refined && m.refined !== m.name ? `<small>Refines into ${esc(m.refined)}</small>` : ''}</td>` +
        `<td>${m.methods.map(methodLabel).map(esc).join(', ')}</td><td>${rarityCell(m.tier)}</td>` +
        `<td class="num">${m.rows.length}</td><td>${m.systems.map(esc).join(', ')}</td></tr>`).join('')
        : `<tr><td colspan="5" class="none-row muted">No mineral matches “${esc(q)}”. Try the Locations view to search by place.</td></tr>`;
      el.count.textContent = `${list.length} mineral${list.length === 1 ? '' : 's'}${q ? ` match “${q}”` : ''}. Click one to see where it spawns.`;
    } else {
      el.q.placeholder = 'Search a place, e.g. Daymar, Aaron Halo, CRU L1, Pyro';
      el.listTitle.textContent = 'Locations';
      el.listHead.innerHTML = sortHead([['name', 'Location'], ['type', 'Type'], ['sys', 'System'], ['n', 'Minerals', 'num']], listSort);
      const val = (p, k) => k === 'name' ? p.name : k === 'type' ? TYPE_ORDER(p.type) * 1000 + p.type.charCodeAt(0) : k === 'sys' ? p.system : p.finds.filter((f) => methodOk(f.mineral.methods)).length;
      list.sort(sorter(listSort, val, (a, b) => a.system.localeCompare(b.system) || TYPE_ORDER(a.type) - TYPE_ORDER(b.type) || a.name.localeCompare(b.name)));
      el.listRows.innerHTML = list.length ? list.map((p) => {
        const finds = p.finds.filter((f) => methodOk(f.mineral.methods));
        return `<tr data-k="${esc(p.key)}" class="clickable"><td class="loc">${highlight(p.name)}${p.sites.length ? `<small>${p.sites.length} asteroid sites</small>` : ''}</td>` +
          `<td>${esc(p.type)}</td><td>${esc(p.system)}</td><td class="num">${finds.length}</td></tr>`;
      }).join('')
        : `<tr><td colspan="4" class="none-row muted">No place matches “${esc(q)}”.</td></tr>`;
      el.count.textContent = `${list.length} location${list.length === 1 ? '' : 's'}${q ? ` match “${q}”` : ''}. Click one to see what you can mine there.`;
    }
    el.detail.hidden = true;
    el.list.hidden = false;
  }

  // ---------- detail ----------
  const rocksCell = (rocks) => rocks.length ? rocks.map((r) => {
    const range = r.min === r.max ? pct(r.min) : `${pct(r.min).replace('%', '')}–${pct(r.max)}`;
    return `<span class="x-rock">${esc(r.name)} rock <span class="muted">${range}</span></span>`;
  }).join('') : '<span class="muted">—</span>';
  const qualityCell = (r) => r.qmin == null ? '—' : `${r.qmin}–${r.qmax}`;
  const placeCell = (name, sites) => `${esc(name)}${sites && sites.length ? `<small title="${esc(sites.join(', '))}">${sites.length} asteroid sites, hover to list</small>` : ''}`;

  function openMineral(m) {
    if (!current || current.key !== m.key) { sysFilter = 'All'; rowSort = { key: 'chance', dir: -1 }; }
    current = m;
    el.name.innerHTML = `${esc(m.name)} ${rarityCell(m.tier)}`;
    el.meta.textContent = `Mined by ${m.methods.map(methodLabel).join(', ').toLowerCase()} · found at ${m.rows.length} place${m.rows.length === 1 ? '' : 's'} in ${m.systems.join(', ')}` +
      (m.refined && m.refined !== m.name ? ` · refines into ${m.refined}` : '');
    paintSystems(m.systems);
    const rows = m.rows.filter((r) => sysFilter === 'All' || r.system === sysFilter);
    el.head.innerHTML = sortHead([['place', 'Location'], ['type', 'Type'], ['system', 'System'],
      ['chance', 'Chance', 'num', 'Share of the rocks that spawn here that carry this mineral (from the game files). Higher means easier to find.'], ['quality', 'Quality', 'num', 'Quality range, 0 to 1000'], ['rocks', 'Found in']], rowSort);
    const val = (r, k) => k === 'chance' ? (r.chance || 0) : k === 'quality' ? (r.qmax || 0) : k === 'type' ? TYPE_ORDER(r.type) : k === 'rocks' ? r.rocks.map((x) => x.name).join(',') : r[k];
    rows.sort(sorter(rowSort, val, (a, b) => a.system.localeCompare(b.system) || TYPE_ORDER(a.type) - TYPE_ORDER(b.type) || a.place.localeCompare(b.place)));
    el.rows.innerHTML = rows.map((r) =>
      `<tr data-p="${esc(r.key)}" class="clickable"><td class="loc">${placeCell(r.place, r.sites)}</td><td>${esc(r.type)}</td><td>${esc(r.system)}</td>` +
      `<td class="num price">${pct(r.chance)}${r.chance && r.chance === m.best && m.bestCount < m.rows.length ? '<small class="good">Best odds</small>' : ''}</td>` +
      `<td class="num">${qualityCell(r)}</td><td>${rocksCell(r.rocks, cleanName(m.raw))}</td></tr>`).join('');
    showDetail();
  }

  function openPlace(p) {
    if (!current || current.key !== p.key) { sysFilter = 'All'; rowSort = { key: 'chance', dir: -1 }; }
    current = p;
    el.name.textContent = p.name;
    const finds = p.finds.filter((f) => methodOk(f.mineral.methods));
    el.meta.textContent = `${p.type} · ${p.system} system · ${finds.length} mineral${finds.length === 1 ? '' : 's'}${method !== 'All' ? ` mined by ${methodLabel(method).toLowerCase()}` : ''}` +
      (p.sites.length ? ` · ${p.sites.length} asteroid sites` : '');
    paintSystems([]);
    el.head.innerHTML = sortHead([['mineral', 'Mineral'], ['method', 'Mined by'], ['tier', 'Rarity'],
      ['chance', 'Chance', 'num', 'Share of the rocks that spawn here that carry this mineral (from the game files). Higher means easier to find.'], ['quality', 'Quality', 'num', 'Quality range, 0 to 1000'], ['rocks', 'Found in']], rowSort);
    const val = (f, k) => k === 'mineral' ? f.mineral.name : k === 'method' ? f.mineral.methods.join(',') : k === 'tier' ? RARITY.indexOf(f.mineral.tier) :
      k === 'chance' ? (f.chance || 0) : k === 'quality' ? (f.qmax || 0) : f.rocks.map((x) => x.name).join(',');
    finds.sort(sorter(rowSort, val, (a, b) => a.mineral.name.localeCompare(b.mineral.name)));
    el.rows.innerHTML = finds.map((f) =>
      `<tr data-m="${esc(f.mineral.key)}" class="clickable"><td class="loc">${esc(f.mineral.name)}</td><td>${f.mineral.methods.map(methodLabel).map(esc).join(', ')}</td>` +
      `<td>${rarityCell(f.mineral.tier)}</td><td class="num price">${pct(f.chance)}</td><td class="num">${qualityCell(f)}</td>` +
      `<td>${rocksCell(f.rocks, cleanName(f.mineral.raw))}</td></tr>`).join('') ||
      `<tr><td colspan="6" class="none-row muted">Nothing mined by ${esc(methodLabel(method).toLowerCase())} here.</td></tr>`;
    showDetail();
  }

  function paintSystems(systems) {
    if (sysFilter !== 'All' && !systems.includes(sysFilter)) sysFilter = 'All';
    el.systems.innerHTML = systems.length > 1 ? ['All', ...systems].map((s) =>
      `<button class="chip ${s === sysFilter ? 'on' : ''}" data-sys="${esc(s)}">${esc(s)}</button>`).join('') : '';
  }

  function showDetail() {
    el.list.hidden = true;
    el.detail.hidden = false;
    window.scrollTo(0, 0);
  }
  const reopen = () => current && (current.finds ? openPlace(current) : openMineral(current));

  function closeDetail() {
    current = null;
    renderList();
    el.q.focus();
  }

  // ---------- load ----------
  function ready() {
    el.empty.hidden = true;
    el.q.disabled = false;
    if (current) {
      const again = (current.finds ? places : minerals).find((x) => x.key === current.key);
      if (again) { current = again; reopen(); } else closeDetail();
    } else renderList();
  }
  const summary = () => `${minerals.length} minerals · ${places.length} places · data from ${fmtTime(updated)}`;

  async function load() {
    if (loading) return;
    loading = true;
    status('Downloading mining data…', true);
    try {
      const data = await download();
      if (!data.length) throw new Error('No mining data in the response');
      updated = Date.now();
      build(data);
      await writeCache({ data, updated });
      status(summary());
    } catch (err) {
      console.error(err);
      if (minerals) status(`Update failed, still using data from ${fmtTime(updated)}`);
      else {
        status('Could not reach the Star Citizen Wiki');
        el.empty.hidden = false;
        el.empty.classList.add('error');
        el.empty.querySelector('p').textContent = 'Could not download mining data from api.star-citizen.wiki. Check your internet connection and press Update mining data.';
      }
    }
    loading = false;
    if (minerals) ready();
  }

  async function loadSaved() {
    const cached = await readCache();
    if (!cached || !Array.isArray(cached.data) || !cached.data.length) return false;
    build(cached.data); updated = cached.updated;
    status(summary());
    ready();
    return true;
  }

  // ---------- events ----------
  let typing = 0;
  el.q.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => { current = null; renderList(); }, 120);
  });
  el.q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { el.q.value = ''; current = null; renderList(); }
    else if (e.key === 'Enter') {
      clearTimeout(typing);
      const list = matching();
      const exact = list.find((x) => norm(x.name) === norm(el.q.value));
      const pick = exact || (list.length === 1 ? list[0] : null);
      if (pick) (mode === 'mineral' ? openMineral : openPlace)(pick); else { current = null; renderList(); }
    }
  });
  el.clear.addEventListener('click', () => { el.q.value = ''; current = null; renderList(); el.q.focus(); });
  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-m]');
    if (!b) return;
    method = b.dataset.m;
    if (current && current.finds) openPlace(current); else { current = null; renderList(); }
  });
  el.seg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode; current = null; el.q.value = ''; listSort = { key: mode === 'mineral' ? 'name' : 'sys', dir: 1 };
    renderList(); el.q.focus();
  });
  el.listRows.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-k]');
    if (!tr) return;
    if (mode === 'mineral') openMineral(minerals.find((x) => x.key === tr.dataset.k));
    else openPlace(places.find((x) => x.key === tr.dataset.k));
  });
  // From a mineral, click a place to see everything there; from a place, click a mineral.
  el.rows.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-p], tr[data-m]');
    if (!tr) return;
    if (tr.dataset.p) { mode = 'location'; openPlace(places.find((x) => x.key === tr.dataset.p)); }
    else { mode = 'mineral'; openMineral(minerals.find((x) => x.key === tr.dataset.m)); }
    renderChips();
  });
  el.back.addEventListener('click', closeDetail);
  el.systems.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sys]');
    if (b) { sysFilter = b.dataset.sys; reopen(); }
  });
  document.querySelector('#x-list thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-xk]');
    if (!th) return;
    const key = th.dataset.xk;
    listSort = listSort.key === key ? { key, dir: -listSort.dir } : { key, dir: key === 'n' || key === 'tier' ? -1 : 1 };
    renderList();
  });
  document.querySelector('#x-detail thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-xk]');
    if (!th) return;
    const key = th.dataset.xk;
    rowSort = rowSort.key === key ? { key, dir: -rowSort.dir } : { key, dir: ['chance', 'quality', 'tier'].includes(key) ? -1 : 1 };
    reopen();
  });

  updBtn.addEventListener('click', load);
  let started = false;
  window.whereMineOpened = () => {
    if (!started) { started = true; loadSaved().then((ok) => { if (!ok) load(); }); }
    if (!el.q.disabled && el.detail.hidden) el.q.focus();
  };
})();
