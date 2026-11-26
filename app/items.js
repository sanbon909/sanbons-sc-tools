'use strict';

// Items tab: ship weapons and ship components with every stat the Star Citizen Wiki API gives.
// Data comes from api.star-citizen.wiki (read from the game files). It downloads the first time
// the tab is opened (or when the saved copy is lost) and when the tab's own Update button is pressed.
(() => {
  const CACHE_KEY = 'sc-tools:items:v1';
  const CACHE_FILE = 'items-v1';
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

  // ---------- turning API items into table rows ----------
  const g = (o, ...p) => { for (const k of p) { if (o == null) return null; o = o[k]; } return o ?? null; };
  const r = (v, n = 1) => {
    if (v == null || typeof v === 'string') return v ?? null;
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (typeof v !== 'number' || !isFinite(v)) return null;
    const f = 10 ** n; return Math.round(v * f) / f;
  };
  const div = (v, by, n) => (v ? r(v / by, n) : null);
  const pct = (v) => (v == null ? null : r(v * 100, 0));
  function powerUse(i) {
    for (const s of g(i, 'resource_network', 'states') || []) {
      for (const d of s.deltas || []) if (d.resource === 'Power' && (d.type === 'Consumption' || d.type === 'Conversion')) return d.rate;
    }
    return null;
  }
  const dmgType = (m) => {
    if (!m) return null;
    const t = Object.entries(m).filter(([, v]) => v).map(([k]) => k[0].toUpperCase() + k.slice(1));
    return t.length ? t.join(' + ') : null;
  };
  const head = (i, type) => [['Name', i.name], ['Type', type], ['Size', i.size ?? null], ['Grade', i.grade ?? null],
    ['Class', i.class ?? null], ['Maker', g(i, 'manufacturer', 'name')]];
  const tail = (i) => [['Health', r(g(i, 'durability', 'health'), 0)], ['Power use', r(powerUse(i))],
    ['EM sig', r(g(i, 'emission', 'em_max'), 0)], ['IR sig', r(g(i, 'emission', 'ir'), 0)],
    ['Distortion cap', r(g(i, 'distortion', 'max'), 0)], ['Shutdown s', r(g(i, 'distortion', 'shutdown_time'))],
    ['Mass kg', r(i.mass, 0)], ['Craftable', r(i.is_craftable)]];

  const CATS = [
    ['weapons', 'Weapons', 'WeaponGun', (i) => {
      const w = i.vehicle_weapon || {}, dm = w.damage || {};
      return [...head(i, w.type || i.sub_type_label || null),
        ['DPS', r(dm.burst)], ['DPS 60s', r(dm.sustained_60s)], ['Alpha', r(dm.alpha_total)], ['Damage type', dmgType(dm.alpha)],
        ['RPM', r(w.rpm, 0)], ['Range m', r(w.range, 0)], ['Speed m/s', r(g(w, 'ammunition', 'speed'), 0)], ['Ammo', r(w.capacity, 0)],
        ['Ammo regen', r(w.regeneration)], ['Heat/shot', r(g(w, 'heat', 'per_shot'), 2)], ['Overheat shots', r(g(w, 'heat', 'overheat_max_shots'), 0)],
        ['Overheat s', r(g(w, 'heat', 'overheat_max_time'), 2)], ['Cooldown s', r(g(w, 'heat', 'overheat_cooldown'), 2)],
        ['Spread min', r(g(w, 'spread', 'min'), 2)], ['Spread max', r(g(w, 'spread', 'max'), 2)],
        ['Penetration m', r(g(w, 'ammunition', 'max_penetration_thickness'), 2)], ...tail(i)];
    }],
    ['missiles', 'Missiles', 'Missile', (i) => {
      const m = i.missile || {};
      return [...head(i, i.sub_type_label || i.classification_label || null),
        ['Damage', r(m.damage_total, 0)], ['Damage type', dmgType(m.damage_map)], ['Tracking', m.signal_type ?? null],
        ['Lock time s', r(m.lock_time)], ['Lock range m', r(m.lock_range_max, 0)], ['Min range m', r(m.lock_range_min, 0)],
        ['Lock angle°', r(m.lock_angle)], ['Speed m/s', r(m.speed, 0)], ['Range m', r(g(m, 'flight', 'range'), 0)],
        ['Lifetime s', r(g(m, 'flight', 'max_lifetime'))], ['Arm time s', r(g(m, 'delays', 'arm_time'))],
        ['Blast radius m', r(m.explosion_radius_max)], ['Cluster', r(m.cluster_size, 0)], ...tail(i)];
    }],
    ['shields', 'Shields', 'Shield', (i) => {
      const s = i.shield || {};
      return [...head(i, 'Shield'),
        ['Shield HP', r(s.max_health, 0)], ['Regen/s', r(s.regen_rate, 0)], ['Full regen s', r(s.regen_time, 2)],
        ['Hit delay s', r(g(s, 'regen_delay', 'damage'), 2)], ['Downed delay s', r(g(s, 'regen_delay', 'downed'), 2)],
        ['Reserve regen/s', r(g(s, 'reserve_pool', 'regen_rate'), 0)],
        ['Phys absorb %', pct(g(s, 'absorption', 'physical', 'max'))], ['Energy absorb %', pct(g(s, 'absorption', 'energy', 'max'))],
        ['Dist absorb %', pct(g(s, 'absorption', 'distortion', 'max'))], ['Phys resist %', pct(g(s, 'resistance', 'physical', 'max'))],
        ['Energy resist %', pct(g(s, 'resistance', 'energy', 'max'))], ['Dist resist %', pct(g(s, 'resistance', 'distortion', 'max'))], ...tail(i)];
    }],
    ['power', 'Power Plants', 'PowerPlant', (i) => [...head(i, 'Power plant'),
      ['Power output', r(g(i, 'power_plant', 'power_segment_generation'), 0)], ['EM per segment', r(g(i, 'emission', 'em_per_segment'), 0)],
      ['Overheat °C', r(g(i, 'temperature', 'overheat_threshold'), 0)], ...tail(i)]],
    ['coolers', 'Coolers', 'Cooler', (i) => [...head(i, 'Cooler'),
      ['Coolant output', r(g(i, 'cooler', 'coolant_segment_generation'), 0)], ['IR suppression', r(g(i, 'cooler', 'suppression_ir_factor'), 2)], ...tail(i)]],
    ['quantum', 'Quantum Drives', 'QuantumDrive', (i) => {
      const q = i.quantum_drive || {}, s = q.standard_jump || {}, sp = q.spline_jump || {};
      return [...head(i, 'Quantum drive'),
        ['Speed Mm/s', div(s.drive_speed, 1e6, 1)], ['Spool s', r(s.spool_up_time)], ['Cooldown s', r(s.cooldown_time)],
        ['Accel 1 Mm/s²', div(s.stage_one_accel_rate, 1e6, 2)], ['Accel 2 Mm/s²', div(s.stage_two_accel_rate, 1e6, 2)],
        ['Fuel use', r(q.quantum_fuel_requirement, 4)], ['Spline speed km/s', div(sp.drive_speed, 1e3, 0)], ['Spline spool s', r(sp.spool_up_time)],
        ['Disconnect km', div(q.disconnect_range, 1e3, 0)], ['Interdict s', r(s.interdiction_effect_time)], ...tail(i)];
    }],
    ['radar', 'Radars', 'Radar', (i) => {
      const d = i.radar || {};
      return [...head(i, 'Radar'),
        ['IR sens', r(g(d, 'sensitivity', 'infrared'), 2)], ['EM sens', r(g(d, 'sensitivity', 'electromagnetic'), 2)],
        ['CS sens', r(g(d, 'sensitivity', 'cross_section'), 2)], ['Ground sens', r(g(d, 'ground_vehicle_sensitivity', 'infrared'), 2)],
        ['IR pierce', r(g(d, 'piercing', 'infrared'), 2)], ['EM pierce', r(g(d, 'piercing', 'electromagnetic'), 2)],
        ['CS pierce', r(g(d, 'piercing', 'cross_section'), 2)], ['Ping cooldown s', r(d.cooldown)],
        ['Aim assist min m', r(g(d, 'aim_assist', 'distance_min_assignment'), 0)], ['Aim assist max m', r(g(d, 'aim_assist', 'distance_max_assignment'), 0)], ...tail(i)];
    }]
  ];

  // Keep a column only if some item has a value for it; drop Type when every item shares it.
  function compact(id, label, items, fn) {
    const rows = items.map(fn);
    if (!rows.length) return { id, label, cols: [{ l: 'Name', n: false }], rows: [] };
    const labels = rows[0].map(([k]) => k);
    const keep = labels.map((l, j) => j).filter((j) => {
      const l = labels[j];
      if (l === 'Name' || l === 'Size') return true;
      if (l === 'Type' && new Set(rows.map((x) => x[j][1])).size === 1) return false;
      return rows.some((x) => x[j][1] != null && x[j][1] !== '' && x[j][1] !== 0);
    });
    const cols = keep.map((j) => {
      const vals = rows.map((x) => x[j][1]).filter((v) => v != null);
      return { l: labels[j], n: vals.length > 0 && vals.every((v) => typeof v === 'number') };
    });
    return { id, label, cols, rows: rows.map((x) => keep.map((j) => x[j][1])) };
  }

  // ---------- download ----------
  async function wikiGet(endpoint) {
    if (window.wiki && window.wiki.get) return window.wiki.get(endpoint);
    const res = await fetch('https://api.star-citizen.wiki/api/' + endpoint, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`);
    return res.json();
  }
  async function fetchType(type) {
    const all = [];
    for (let page = 1; page <= 20; page++) {
      const d = await wikiGet(`items?filter[type]=${type}&page[size]=200&page[number]=${page}`);
      all.push(...(d.data || []));
      const last = g(d, 'meta', 'last_page') || 1;
      if (page >= last) break;
    }
    return all;
  }

  // ---------- page ----------
  const id = (x) => document.getElementById(x);
  const el = { q: id('iq'), clear: id('iclear'), cats: id('i-cats'), sizes: id('i-sizes'), count: id('i-count'),
    head: id('i-head'), rows: id('i-rows'), list: id('i-list'), empty: id('i-empty') };
  const updBtn = id('i-update-btn'), updText = id('i-status');
  const status = (text, busy) => { updText.textContent = text; updText.title = text; updBtn.disabled = !!busy; updBtn.classList.toggle('spin', !!busy); };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtTime = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  let data = null, updated = 0, loading = false;
  let cat = 'weapons', sizes = new Set(), sort = { i: -1, dir: -1 };

  const C = () => data.find((c) => c.id === cat) || data[0];
  const summary = () => `${data.reduce((n, c) => n + c.rows.length, 0)} items · updated ${fmtTime(updated)}`;
  function hl(s) {
    const q = el.q.value.trim(); s = String(s);
    if (!q) return esc(s);
    const i = s.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length));
  }
  function cell(v, l) {
    if (v == null || v === '') return '–';
    if (l === 'Size') return `<span class="i-sz">S${esc(v)}</span>`;
    if (l === 'Grade') return `<span class="i-gr i-g${esc(v)}">${esc(v)}</span>`;
    if (typeof v === 'number') return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return hl(v);
  }

  function render() {
    if (!data) return;
    const c = C();
    cat = c.id;
    el.cats.innerHTML = data.map((x) => `<button data-c="${x.id}" class="${x.id === cat ? 'on' : ''}">${esc(x.label)}<span class="n">${x.rows.length}</span></button>`).join('');
    const si = c.cols.findIndex((x) => x.l === 'Size');
    const all = [...new Set(c.rows.map((x) => x[si]).filter((v) => v != null))].sort((a, b) => a - b);
    el.sizes.innerHTML = (all.length ? '<span class="muted i-szl">Size</span>' : '') +
      all.map((s) => `<button class="chip ${sizes.has(s) ? 'on' : ''}" data-s="${s}">S${s}</button>`).join('');
    el.head.innerHTML = c.cols.map((x, i) => `<th data-i="${i}" class="${x.n ? 'num' : ''}${sort.i === i ? ' sorted' + (sort.dir < 0 ? ' desc' : '') : ''}">${esc(x.l)}</th>`).join('');
    const q = el.q.value.trim().toLowerCase();
    el.clear.hidden = !q;
    let rows = c.rows.filter((x) => (!sizes.size || sizes.has(x[si])) &&
      (!q || c.cols.some((col, i) => !col.n && x[i] != null && String(x[i]).toLowerCase().includes(q))));
    const i = sort.i;
    rows = rows.slice().sort(i >= 0 ? (a, b) => {
      const x = a[i], y = b[i];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    } : (a, b) => String(a[0]).localeCompare(String(b[0])));
    el.count.textContent = `${rows.length} of ${c.rows.length} ${c.label.toLowerCase()} · ${c.cols.length} columns, scroll sideways for more`;
    el.rows.innerHTML = rows.length
      ? rows.map((x) => '<tr>' + c.cols.map((col, j) => `<td class="${col.n ? 'num' : ''}${x[j] == null ? ' blank' : ''}">${j === 0 ? hl(x[j]) : cell(x[j], col.l)}</td>`).join('') + '</tr>').join('')
      : `<tr><td class="i-none" colspan="${c.cols.length}">No ${esc(c.label.toLowerCase())} match that search.</td></tr>`;
  }

  function ready() {
    el.empty.hidden = true; el.list.hidden = false; el.q.disabled = false;
    render();
  }

  async function load() {
    if (loading) return;
    loading = true;
    status('Downloading item data…', true);
    try {
      const out = [];
      let n = 0;
      for (const [cid, label, type, fn] of CATS) {
        status(`Downloading item data… ${++n} of ${CATS.length}`, true);
        out.push(compact(cid, label, await fetchType(type), fn));
      }
      if (!out.some((c) => c.rows.length)) throw new Error('No items came back');
      data = out; updated = Date.now();
      await writeCache({ v: 1, updated, data });
      status(summary());
    } catch (e) {
      console.error(e);
      if (data) status(`Update failed, still using data from ${fmtTime(updated)}`);
      else {
        status('Could not reach the Star Citizen Wiki');
        el.empty.innerHTML = '<p class="error">Could not download item data from the Star Citizen Wiki. Check your connection and press Update item data.</p>';
      }
    }
    loading = false;
    if (data) ready();
  }

  async function loadSaved() {
    const cached = await readCache();
    if (!cached || cached.v !== 1 || !Array.isArray(cached.data) || !cached.data.length) return false;
    data = cached.data; updated = cached.updated;
    status(summary());
    ready();
    return true;
  }

  // ---------- events ----------
  let typing = 0;
  el.q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(render, 120); });
  el.q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { el.q.value = ''; render(); } });
  el.clear.addEventListener('click', () => { el.q.value = ''; render(); el.q.focus(); });
  el.cats.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (!b || b.dataset.c === cat) return;
    cat = b.dataset.c; sizes.clear(); sort = { i: -1, dir: -1 };
    render(); id('i-wrap').scrollLeft = 0; id('i-wrap').scrollTop = 0;
  });
  el.sizes.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]');
    if (!b) return;
    const s = +b.dataset.s;
    if (sizes.has(s)) sizes.delete(s); else sizes.add(s);
    render();
  });
  el.head.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-i]');
    if (!th) return;
    const i = +th.dataset.i;
    sort = sort.i === i ? { i, dir: -sort.dir } : { i, dir: C().cols[i].n ? -1 : 1 };
    render();
  });

  updBtn.addEventListener('click', load);
  let started = false;
  window.itemsOpened = () => {
    if (!started) { started = true; loadSaved().then((ok) => { if (!ok) load(); }); }
    if (!el.q.disabled) el.q.focus();
  };
})();
