// Mining tab: a searchable, filterable rock table (values transcribed from Mike's chart).
(() => {
  // [name, rarity, col1..col6]. Bold columns per rarity follow the original chart.
  const ROCKS = [
    ['Ice', 'Common', 4300, 8600, 12900, 17200, 21500, 25800],
    ['Aluminum', 'Common', 4285, 8570, 12855, 17140, 21425, 25710],
    ['Iron', 'Common', 4270, 8540, 12810, 17080, 21350, 25620],
    ['Silicon', 'Common', 4255, 8510, 12765, 17020, 21275, 25530],
    ['Copper', 'Common', 4240, 8480, 12720, 16960, 21200, 25440],
    ['Corundum', 'Common', 4225, 8450, 12675, 16900, 21125, 25350],
    ['Quartz', 'Common', 4210, 8420, 12630, 16840, 21050, 25260],
    ['Tin', 'Common', 4195, 8390, 12585, 16780, 20975, 25170],
    ['Hephaestanite', 'Common', 4180, 8360, 12540, 16720, 20900, 25080],
    ['Torite', 'Uncommon', 3900, 7800, 11700, 15600, 19500, 23400],
    ['Agricium', 'Uncommon', 3885, 7770, 11655, 15540, 19425, 23310],
    ['Tungsten', 'Uncommon', 3870, 7740, 11610, 15480, 19350, 23220],
    ['Titanium', 'Uncommon', 3855, 7710, 11565, 15420, 19275, 23130],
    ['Aslarite', 'Uncommon', 3840, 7680, 11520, 15360, 19200, 23040],
    ['Laranite', 'Uncommon', 3825, 7650, 11475, 15300, 19125, 22950],
    ['Bexalite', 'Rare', 3600, 7200, 10800, 14400, 18000, 21600],
    ['Gold', 'Rare', 3585, 7170, 10755, 14340, 17925, 21510],
    ['Borase', 'Rare', 3570, 7140, 10710, 14280, 17850, 21420],
    ['Taranite', 'Rare', 3555, 7110, 10665, 14220, 17775, 21330],
    ['Beryl', 'Rare', 3540, 7080, 10620, 14160, 17700, 21240],
    ['Lindinium', 'Epic', 3400, 6800, 10200, 13600, 17000, 20400],
    ['Riccite', 'Epic', 3385, 6770, 10155, 13540, 16925, 20310],
    ['Ouratite', 'Epic', 3370, 6740, 10110, 13480, 16850, 20220],
    ['Savrilium', 'Legendary', 3200, 6400, 9600, 12800, 16000, 19200],
    ['Stileron', 'Legendary', 3185, 6370, 9555, 12740, 15925, 19110],
    ['Quantainium', 'Legendary', 3170, 6340, 9510, 12680, 15850, 19020],
  ];
  const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
  const BOLD = { Common: [4, 5, 6], Uncommon: [3, 4, 5], Rare: [2, 3, 4], Epic: [1, 2, 3], Legendary: [1, 2] };
  const rows = ROCKS.map(([name, rarity, ...vals], i) => ({ i, name, rarity, r: RARITIES.indexOf(rarity), vals }));

  const $ = (id) => document.getElementById(id);
  const q = $('mq'), clear = $('mclear'), body = $('m-rows'), chips = $('m-rarity'), count = $('m-count');
  const on = new Set(RARITIES);
  let sort = { key: 'order', dir: 1 };

  chips.innerHTML = RARITIES.map((r) => `<button class="chip r-${r.toLowerCase()} on" data-r="${r}">${r}</button>`).join('');
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-r]');
    if (!b) return;
    const r = b.dataset.r;
    // First click isolates one rarity; after that clicks toggle.
    if (on.size === RARITIES.length) { on.clear(); on.add(r); }
    else if (on.has(r)) { on.delete(r); if (!on.size) RARITIES.forEach((x) => on.add(x)); }
    else on.add(r);
    chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', on.has(x.dataset.r)));
    render();
  });

  document.querySelector('.mine-table thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-key]');
    if (!th) return;
    const key = th.dataset.key;
    sort = sort.key === key ? { key, dir: -sort.dir } : { key, dir: key === 'name' || key === 'order' ? 1 : -1 };
    render();
  });

  q.addEventListener('input', render);
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; render(); } });
  clear.addEventListener('click', () => { q.value = ''; render(); q.focus(); });

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render() {
    const text = q.value.trim().toLowerCase();
    clear.hidden = !text;
    const digits = text.replace(/[,\s]/g, '');
    const numeric = /^\d+$/.test(digits);
    let list = rows.filter((row) => on.has(row.rarity));
    if (text) {
      list = list.filter((row) => numeric
        ? row.vals.some((v) => String(v).includes(digits))
        : row.name.toLowerCase().includes(text) || row.rarity.toLowerCase() === text);
    }
    const val = (row) => sort.key === 'order' ? row.i : sort.key === 'name' ? row.name
      : sort.key === 'rarity' ? row.r * 100 + row.i : row.vals[+sort.key - 1];
    list.sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
    });
    document.querySelectorAll('.mine-table th').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.key === sort.key);
      th.classList.toggle('desc', th.dataset.key === sort.key && sort.dir < 0);
    });
    count.textContent = `${list.length} of ${rows.length} rocks`;
    if (!list.length) {
      body.innerHTML = `<tr><td colspan="8" class="none-row muted">No rocks match “${esc(q.value)}”.</td></tr>`;
      return;
    }
    body.innerHTML = list.map((row) => {
      const cls = `r-${row.rarity.toLowerCase()}`;
      const bold = BOLD[row.rarity];
      let name = esc(row.name);
      if (text && !numeric) {
        const at = row.name.toLowerCase().indexOf(text);
        if (at >= 0) name = esc(row.name.slice(0, at)) + '<mark>' + esc(row.name.slice(at, at + text.length)) + '</mark>' + esc(row.name.slice(at + text.length));
      }
      const cells = row.vals.map((v, k) => {
        const hit = numeric && String(v).includes(digits);
        return `<td class="num${bold.includes(k + 1) ? ' b' : ''}${hit ? ' hit' : ''}">${v}</td>`;
      }).join('');
      return `<tr class="${cls}"><td class="m-name">${name}</td><td class="m-rar">${row.rarity}</td>${cells}</tr>`;
    }).join('');
  }

  window.miningOpened = () => q.focus();
  render();
})();
