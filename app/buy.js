'use strict';

// Where to Buy tab: every shop that sells ships, weapons, armor, components and other items.
// Data comes from the public UEX API (uexcorp.space). It is a big download, so it only downloads
// the first time (or when the saved copy is lost) and when the tab's own Update button is pressed.
// The header Refresh button does not touch it.
// Commodities are left out on purpose.
(() => {
  const API = 'https://api.uexcorp.uk/2.0/';
  const CACHE_KEY = 'sc-tools:buy:v1';
  const LIST_LIMIT = 300;   // rows shown at once in the item list

  // Tabs of the list, in order. Item categories are grouped by UEX "section".
  const GROUPS = [
    ['Ships', null],
    ['Ship Rentals', null],
    ['Personal Weapons', ['Personal Weapons']],
    ['Weapon Attachments', null],
    ['Armor', ['Armor']],
    ['Undersuits', ['Undersuits']],
    ['Clothing', ['Clothing']],
    ['Ship Weapons', ['Vehicle Weapons']],
    ['Ship Components', ['Systems', 'Propulsion', 'Avionics']],
    ['Utility & Mining', ['Utility']],
    ['Food, Drink & Misc', ['Miscellaneous', 'Technology', 'Module', 'Decorations', 'Flair', 'Liveries']]
  ];
  const ATTACHMENTS_CAT = 17;

  const id = (x) => document.getElementById(x);
  const el = {
    q: id('wq'), clear: id('wclear'), chips: id('w-cats'), listWrap: id('w-list'), listHead: id('w-list-title'),
    count: id('w-count'), listRows: id('w-list-rows'), more: id('w-more'),
    detail: id('w-detail'), back: id('w-back'), name: id('w-name'), meta: id('w-meta'), systems: id('w-systems'),
    rows: id('w-rows'), priceHead: id('w-price-head'), empty: id('w-empty')
  };
  const updBtn = id('w-update-btn'), updText = id('w-status');
  const status = (text, busy) => {
    updText.textContent = text; updText.title = text;
    updBtn.disabled = !!busy;
    updBtn.classList.toggle('spin', !!busy);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const fmtTime = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fmtDate = (ts) => ts ? new Date(ts).toLocaleDateString([], { dateStyle: 'medium' }) : '—';

  function timeAgo(ts) {
    if (!ts) return '';
    const d = Math.floor((Date.now() - ts) / 86400000);
    if (d < 1) return 'today';
    if (d === 1) return 'yesterday';
    if (d < 60) return `${d} days ago`;
    return `${Math.round(d / 30)} months ago`;
  }

  let items = null;        // [{key, name, group, cat, shops: [row], low, systems, n}]
  let updated = 0;
  let loading = false;
  let group = 'All';
  let current = null;
  let sysFilter = 'All';
  let listSort = { key: 'name', dir: 1 };
  let shopSort = { key: 'price', dir: 1 };
  let showAll = false;

  async function getJSON(endpoint) {
    const res = await fetch(API + endpoint, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`);
    const body = await res.json();
    if (body.status !== 'ok') throw new Error(`${endpoint}: ${body.status}`);
    return body.data;
  }

  // Turn the raw UEX lists into compact shop rows: [itemKey, name, group, category, terminalId, price, reportedSec].
  function compact(raw) {
    const cats = new Map(raw.categories.map((c) => [c.id, c]));
    const commodityNames = new Set(raw.commodities.map((c) => norm(c.name)));
    const sectionGroup = new Map();
    for (const [g, sections] of GROUPS) (sections || []).forEach((s) => sectionGroup.set(s, g));
    const veh = new Map(raw.vehicles.map((v) => [v.id, v]));
    const out = [];
    for (const p of raw.items) {
      if (!(p.price_buy > 0)) continue;
      const c = cats.get(p.id_category);
      if (!c || c.type !== 'item') continue;
      const g = p.id_category === ATTACHMENTS_CAT ? 'Weapon Attachments' : sectionGroup.get(c.section);
      if (!g) continue;   // commodities and anything without a group
      // UEX lists some harvestables (Pitambu, Decari Pod…) as shop items too. They are commodities, so skip them.
      if (c.section === 'Miscellaneous' && commodityNames.has(norm(p.item_name))) continue;
      out.push(['i' + p.id_item, p.item_name, g, c.name, p.id_terminal, p.price_buy, p.date_modified || 0]);
    }
    const vName = (p) => { const v = veh.get(p.id_vehicle); return (v && v.name_full) || p.vehicle_name; };
    const vType = (p) => { const v = veh.get(p.id_vehicle); return v && v.is_ground_vehicle ? 'Ground vehicle' : 'Ship'; };
    for (const p of raw.purchases) if (p.price_buy > 0) out.push(['v' + p.id_vehicle, vName(p), 'Ships', vType(p), p.id_terminal, p.price_buy, p.date_modified || 0]);
    for (const p of raw.rentals) if (p.price_rent > 0) out.push(['r' + p.id_vehicle, vName(p), 'Ship Rentals', vType(p), p.id_terminal, p.price_rent, p.date_modified || 0]);
    const terminals = {};
    const used = new Set(out.map((r) => r[4]));
    for (const t of raw.terminals) {
      if (!used.has(t.id) || t.is_available_live === 0) continue;
      terminals[t.id] = [
        t.city_name || t.space_station_name || t.outpost_name || t.displayname || t.name,   // location
        t.moon_name || t.planet_name || t.orbit_name || '—',                                   // planet / moon
        t.moon_name ? (t.planet_name || '') : '',                                               // parent planet
        t.star_system_name || 'Unknown',
        t.company_name || t.name,                                                               // shop
        t.displayname && t.displayname !== (t.city_name || t.space_station_name || t.outpost_name) ? t.displayname : ''
      ];
    }
    return { rows: out.filter((r) => terminals[r[4]]), terminals };
  }

  function build(data) {
    const map = new Map();
    for (const [key, name, g, cat, tid, price, ts] of data.rows) {
      const t = data.terminals[tid];
      let it = map.get(key);
      if (!it) { it = { key, name, group: g, cat, shops: [] }; map.set(key, it); }
      it.shops.push({ location: t[0], body: t[1], parent: t[2], system: t[3], shop: t[4], place: t[5], price, reported: ts * 1000 });
    }
    const list = [...map.values()];
    for (const it of list) {
      it.low = Math.min(...it.shops.map((s) => s.price));
      it.high = Math.max(...it.shops.map((s) => s.price));
      it.systems = [...new Set(it.shops.map((s) => s.system))].sort();
      it.n = it.shops.length;
      it.search = norm(`${it.name} ${it.cat}`);
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  async function load() {
    if (loading) return;
    loading = true;
    status('Downloading shop data…', true);
    try {
      const [itemsRaw, purchases, rentals, vehicles, terminals, categories, commodities] = await Promise.all([
        getJSON('items_prices_all'), getJSON('vehicles_purchases_prices_all'), getJSON('vehicles_rentals_prices_all'),
        getJSON('vehicles'), getJSON('terminals'), getJSON('categories'), getJSON('commodities')
      ]);
      const data = compact({ items: itemsRaw, purchases, rentals, vehicles, terminals, categories, commodities });
      updated = Date.now();
      items = build(data);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data, updated })); } catch (e) { /* cache is optional */ }
      status(`${items.length.toLocaleString()} items · data from ${fmtTime(updated)}`);
    } catch (err) {
      console.error(err);
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) { /* ignore */ }
      if (cached && cached.data) {
        items = build(cached.data); updated = cached.updated;
        status(`Offline: using shop data from ${fmtTime(updated)}`);
      } else if (!items) {
        status('Could not reach UEX');
        el.empty.hidden = false;
        el.empty.classList.add('error');
        el.empty.querySelector('p').textContent = 'Could not download shop data from uexcorp.space. Check your internet connection and press Refresh.';
      } else {
        status(`Refresh failed, still using data from ${fmtTime(updated)}`);
      }
    }
    loading = false;
    if (items) {
      el.empty.hidden = true;
      el.q.disabled = false;
      renderChips();
      if (current) {
        const again = items.find((x) => x.key === current.key);
        if (again) openItem(again); else closeItem();
      } else renderList();
    }
  }

  // ---------- item list ----------
  function counts() {
    const c = { All: 0 };
    for (const it of matching(false)) { c.All++; c[it.group] = (c[it.group] || 0) + 1; }
    return c;
  }

  function matching(useGroup = true) {
    const words = norm(el.q.value).split(' ').filter(Boolean);
    return items.filter((it) => (!useGroup || group === 'All' || it.group === group) &&
      words.every((w) => it.search.includes(w)));
  }

  function renderChips() {
    const c = counts();
    el.chips.innerHTML = ['All', ...GROUPS.map((g) => g[0])].map((g) =>
      `<button class="chip ${g === group ? 'on' : ''}" data-g="${esc(g)}">${esc(g)} <span>${(c[g] || 0).toLocaleString()}</span></button>`).join('');
  }

  function highlight(name) {
    const words = norm(el.q.value).split(' ').filter(Boolean).sort((a, b) => b.length - a.length);
    let html = esc(name);
    if (!words.length) return html;
    const lower = name.toLowerCase();
    const marks = [];
    for (const w of words) { const at = lower.indexOf(w); if (at >= 0) marks.push([at, at + w.length]); }
    if (!marks.length) return html;
    marks.sort((a, b) => a[0] - b[0]);
    let out = '', pos = 0;
    for (const [s, e] of marks) { if (s < pos) continue; out += esc(name.slice(pos, s)) + '<mark>' + esc(name.slice(s, e)) + '</mark>'; pos = e; }
    return out + esc(name.slice(pos));
  }

  function renderList() {
    el.clear.hidden = !el.q.value;
    renderChips();
    const list = matching();
    const { key, dir } = listSort;
    const val = (it) => key === 'name' ? it.name : key === 'cat' ? `${it.group} ${it.cat}` : key === 'n' ? it.n : key === 'low' ? it.low : it.systems.join(',');
    list.sort((a, b) => {
      const x = val(a), y = val(b);
      return ((typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir) || a.name.localeCompare(b.name);
    });
    el.listHead.textContent = group === 'All' ? 'All items' : group;
    el.count.textContent = `${list.length.toLocaleString()} item${list.length === 1 ? '' : 's'}${el.q.value.trim() ? ` match “${el.q.value.trim()}”` : ''}` +
      (list.length > LIST_LIMIT && !showAll ? ` · showing the first ${LIST_LIMIT}` : '');
    const shown = showAll ? list : list.slice(0, LIST_LIMIT);
    el.listRows.innerHTML = shown.length ? shown.map((it) =>
      `<tr data-k="${esc(it.key)}" class="clickable">` +
      `<td class="loc">${highlight(it.name)}</td>` +
      `<td><span class="w-group">${esc(it.group)}</span>${it.cat !== it.group ? `<small>${esc(it.cat)}</small>` : ''}</td>` +
      `<td class="num">${it.n}</td>` +
      `<td class="num price">${it.low.toLocaleString()} aUEC${it.high !== it.low ? `<small>up to ${it.high.toLocaleString()}</small>` : ''}</td>` +
      `<td>${it.systems.map(esc).join(', ')}</td></tr>`).join('')
      : `<tr><td colspan="5" class="none-row muted">Nothing for sale matches “${esc(el.q.value.trim())}”${group !== 'All' ? ` in ${esc(group)}` : ''}.</td></tr>`;
    el.more.hidden = showAll || list.length <= LIST_LIMIT;
    el.more.textContent = `Show all ${list.length.toLocaleString()}`;
    document.querySelectorAll('#w-list th[data-wk]').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.wk === key);
      th.classList.toggle('desc', th.dataset.wk === key && dir < 0);
    });
    el.detail.hidden = true;
    el.listWrap.hidden = false;
  }

  // ---------- one item ----------
  function openItem(it) {
    if (!current || current.key !== it.key) { sysFilter = 'All'; shopSort = { key: 'price', dir: 1 }; }
    current = it;
    const rent = it.group === 'Ship Rentals';
    el.name.textContent = it.name;
    const sysText = it.systems.length === 1 ? '1 system' : `${it.systems.length} systems`;
    el.meta.textContent = `${rent ? 'Rent' : 'Buy'} at ${it.n} place${it.n === 1 ? '' : 's'} in ${sysText} · ${it.group}${it.cat !== it.group && it.cat !== 'Ship' ? ` · ${it.cat}` : ''}`;
    el.priceHead.textContent = rent ? 'Rent price' : 'Price';
    el.priceHead.title = rent ? 'Latest reported rental price' : 'Latest reported buy price';
    if (sysFilter !== 'All' && !it.systems.includes(sysFilter)) sysFilter = 'All';
    el.systems.innerHTML = it.systems.length > 1 ? ['All', ...it.systems].map((s) =>
      `<button class="chip ${s === sysFilter ? 'on' : ''}" data-sys="${esc(s)}">${esc(s)}</button>`).join('') : '';
    const rows = it.shops.filter((s) => sysFilter === 'All' || s.system === sysFilter);
    const { key, dir } = shopSort;
    rows.sort((a, b) => {
      const x = a[key], y = b[key];
      return ((typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir) || a.price - b.price;
    });
    el.rows.innerHTML = rows.map((s) =>
      `<tr><td class="loc">${esc(s.shop)}</td>` +
      `<td class="loc">${esc(s.location)}${s.place ? `<small>${esc(s.place)}</small>` : ''}</td>` +
      `<td>${esc(s.body)}${s.parent ? `<small class="muted"> · ${esc(s.parent)}</small>` : ''}</td>` +
      `<td>${esc(s.system)}</td>` +
      `<td class="num price">${s.price.toLocaleString()} aUEC${s.price === it.low && it.n > 1 ? '<small class="good">Cheapest</small>' : ''}</td>` +
      `<td class="num" title="${s.reported ? esc(fmtTime(s.reported)) : ''}">${fmtDate(s.reported)}<small>${timeAgo(s.reported)}</small></td></tr>`).join('');
    document.querySelectorAll('#w-detail th[data-wk]').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.wk === key);
      th.classList.toggle('desc', th.dataset.wk === key && dir < 0);
    });
    el.listWrap.hidden = true;
    el.detail.hidden = false;
    window.scrollTo(0, 0);
  }

  function closeItem() {
    current = null;
    renderList();
    el.q.focus();
  }

  // ---------- events ----------
  let typing = 0;
  el.q.addEventListener('input', () => {
    showAll = false;
    clearTimeout(typing);
    typing = setTimeout(() => { if (current) current = null; renderList(); }, 120);
  });
  el.q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { el.q.value = ''; current = null; renderList(); }
    else if (e.key === 'Enter') {
      clearTimeout(typing);
      const list = matching();
      if (list.length === 1 || (list.length && norm(list[0].name) === norm(el.q.value))) openItem(list[0]);
      else { current = null; renderList(); }
    }
  });
  el.clear.addEventListener('click', () => { el.q.value = ''; current = null; showAll = false; renderList(); el.q.focus(); });
  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-g]');
    if (!b) return;
    group = b.dataset.g; showAll = false; current = null;
    renderList();
  });
  el.listRows.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-k]');
    if (tr) openItem(items.find((x) => x.key === tr.dataset.k));
  });
  el.more.addEventListener('click', () => { showAll = true; renderList(); });
  el.back.addEventListener('click', closeItem);
  el.systems.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sys]');
    if (b) { sysFilter = b.dataset.sys; openItem(current); }
  });
  document.querySelector('#w-list thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-wk]');
    if (!th) return;
    const key = th.dataset.wk;
    listSort = listSort.key === key ? { key, dir: -listSort.dir } : { key, dir: key === 'n' ? -1 : 1 };
    renderList();
  });
  document.querySelector('#w-detail thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-wk]');
    if (!th) return;
    const key = th.dataset.wk;
    shopSort = shopSort.key === key ? { key, dir: -shopSort.dir } : { key, dir: key === 'reported' ? -1 : 1 };
    openItem(current);
  });

  function loadSaved() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) { /* ignore */ }
    if (!cached || !cached.data) return false;
    items = build(cached.data); updated = cached.updated;
    status(`${items.length.toLocaleString()} items · data from ${fmtTime(updated)}`);
    el.empty.hidden = true;
    el.q.disabled = false;
    renderList();
    return true;
  }

  updBtn.addEventListener('click', load);
  window.buyOpened = () => { if (!el.q.disabled && el.detail.hidden) el.q.focus(); };
  if (!loadSaved()) load();
})();
