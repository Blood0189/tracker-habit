(() => {
'use strict';

/* ---------- 1. Helpers ---------- */
const KEY = 'habit-tracker-v1';
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // 2026-12-01
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const dow = d => (d.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
const range = (a, b) => { const r = []; for (let d = new Date(a); d <= b; d = addDays(d, 1)) r.push(d); return r; };
const today = new Date(); today.setHours(0, 0, 0, 0);
const TODAY = fmt(today);
const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = d => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const short = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 2. Data (saved in localStorage) ---------- */
// data.habits = [{id, name, start}]   data.log = { '2026-12-01': [habitId, ...] }
const EXAMPLES = ['Wake up early', 'Meditation', 'Gym', 'Cold shower', 'Deep work', 'Read 10 pages', 'Study', 'Learn a new skill'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const CATS = ['Education', 'Personal Development', 'Health and Fitness', 'Financial Growth', 'Productivity', 'Other'];
function migrate(d) { // fills in fields added by newer versions, so old saved data keeps working
  d.log = d.log && typeof d.log === 'object' ? d.log : {};
  d.prefs = Object.assign({ remind: true }, d.prefs); d.notified = d.notified || {}; d.mood = d.mood || {};
  d.habits.forEach(h => { h.days = Array.isArray(h.days) && h.days.length ? h.days : [...ALL]; h.cat = h.cat || 'Other'; h.desc = h.desc || ''; h.time = h.time || ''; h.rt = h.rt || ''; h.remind = !!h.remind; });
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.habits)) return migrate(d); } catch (e) {}
  return migrate({ habits: EXAMPLES.map((name, i) => ({ id: 'h' + i, name, start: fmt(monthStart) })), log: {} });
}
const save = (touch = true) => { if (touch) data.updated = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
const data = load();
const ui = { tab: 'dashboard', week: mondayOf(today), month: monthStart, sel: TODAY };

/* ---------- 3. Habit logic ---------- */
const isDone = (id, k) => (data.log[k] || []).includes(id);
const scheduled = (h, d) => fmt(d) >= h.start && d <= today && h.days.includes(dow(d)); // tracked: started, on one of its days, not in the future

function toggle(id, k) {
  const a = data.log[k] || (data.log[k] = []);
  const i = a.indexOf(id);
  i < 0 ? a.push(id) : a.splice(i, 1);
  if (!a.length) delete data.log[k];
  save();
}
const exists = (name, exceptId) => data.habits.some(h => h.id !== exceptId && h.name.toLowerCase() === name.toLowerCase());
function clean(name, exceptId) {
  name = (name || '').trim().replace(/\s+/g, ' ');
  if (!name) return ['', 'Enter a habit name.'];
  if (exists(name, exceptId)) return ['', `"${name}" already exists.`];
  return [name, ''];
}
function addHabit(raw) {
  const [name, err] = clean(raw); if (err) return err;
  data.habits.push({ id: 'h' + Date.now().toString(36), name, start: fmt(monthStart), days: [...ALL], cat: 'Other', desc: '', time: '', rt: '', remind: false });
  save(); return '';
}
const dlg = $('#dlg'), hf = $('#hf'), el = hf.elements, chips = () => [...document.querySelectorAll('#chips input')];
let editing = null;
function syncChips() {
  const cs = chips(), k = el.sched.value;
  if (k === 'daily') cs.forEach(c => { c.checked = true; c.disabled = true; });
  else { cs.forEach(c => c.disabled = false); if (k === 'weekly') { const f = cs.find(c => c.checked); cs.forEach(c => c.checked = c === f); } }
}
function openForm(id) { // id = edit that habit; no id = create a new one
  const h = data.habits.find(x => x.id === id) || { name: '', cat: 'Other', desc: '', time: '', rt: '', remind: false, days: ALL };
  editing = h.id || null; $('#dt').textContent = editing ? 'Edit habit' : 'New habit'; $('#fe').textContent = '';
  el.cat.innerHTML = CATS.map(c => `<option>${c}</option>`).join('');
  $('#chips').innerHTML = DAYS.map((n, i) => `<label class="chip"><input type="checkbox" value="${i}" ${h.days.includes(i) ? 'checked' : ''}>${n}</label>`).join('');
  el.name.value = h.name || $('#add').elements.n.value; el.cat.value = h.cat; el.desc.value = h.desc; el.time.value = h.time; el.rt.value = h.rt; el.remind.checked = h.remind;
  el.sched.value = h.days.length === 7 ? 'daily' : h.days.length === 1 ? 'weekly' : 'custom';
  syncChips(); dlg.showModal();
}
el.sched.addEventListener('change', syncChips);
$('#chips').addEventListener('change', e => { if (el.sched.value === 'weekly') chips().forEach(c => c.checked = c === e.target); });
$('#cancel').onclick = () => dlg.close();
hf.addEventListener('submit', e => {
  e.preventDefault();
  const [name, err] = clean(el.name.value, editing), days = chips().filter(c => c.checked).map(c => +c.value);
  const bad = err || (!days.length && 'Pick at least one day.') || (el.remind.checked && !el.rt.value && 'Set a reminder time.');
  if (bad) { $('#fe').textContent = bad; return; }
  const f = { name, cat: el.cat.value, desc: el.desc.value.trim(), time: el.time.value, rt: el.rt.value, remind: el.remind.checked, days };
  const h = data.habits.find(x => x.id === editing);
  if (h) Object.assign(h, f); else data.habits.push({ id: 'h' + Date.now().toString(36), start: fmt(monthStart), ...f });
  save(); dlg.close(); render();
});
function deleteHabit(id) {
  const h = data.habits.find(x => x.id === id);
  if (!h || !confirm(`Delete "${h.name}" and its history?`)) return;
  data.habits = data.habits.filter(x => x.id !== id);
  for (const k in data.log) { data.log[k] = data.log[k].filter(x => x !== id); if (!data.log[k].length) delete data.log[k]; }
  save();
}

/* ---------- 4. Statistics ---------- */
const pc = (c, s) => s ? Math.round(c / s * 100) : 0;
function dayStat(d) {
  let s = 0, c = 0;
  for (const h of data.habits) if (scheduled(h, d)) { s++; if (isDone(h.id, fmt(d))) c++; }
  return { s, c, p: pc(c, s) };
}
function agg(days) { // totals for a list of days
  let s = 0, c = 0, perfect = 0;
  for (const d of days) { const x = dayStat(d); s += x.s; c += x.c; if (x.s && x.c === x.s) perfect++; }
  return { s, c, perfect, p: pc(c, s) };
}
function habitIn(h, days) { // one habit over a list of days
  let s = 0, c = 0, best = 0, run = 0;
  for (const d of days) {
    if (!scheduled(h, d)) continue;
    s++;
    if (isDone(h.id, fmt(d))) { c++; run++; best = Math.max(best, run); } else if (fmt(d) !== TODAY) run = 0; // today not done yet doesn't break the streak
  }
  return { s, c, best, cur: run, p: pc(c, s) };
}
const life = h => habitIn(h, range(new Date(h.start + 'T00:00'), today)); // a habit's whole history
const lifeAll = () => data.habits.map(h => ({ h, ...life(h) }));
const monthDays = m => range(m, new Date(m.getFullYear(), m.getMonth() + 1, 0));
const totalDone = () => Object.values(data.log).reduce((n, a) => n + a.length, 0);

/* ---------- 5. Drawing pieces ---------- */
function ring(p, size = 92, sw = 8) {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, m = size / 2;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${p}%">
    <circle class="t" cx="${m}" cy="${m}" r="${r}" fill="none" stroke-width="${sw}"/>
    <circle class="v" cx="${m}" cy="${m}" r="${r}" fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${C * p / 100} ${C}" transform="rotate(-90 ${m} ${m})"/>
    <text x="${m}" y="${m}">${p}%</text></svg>`;
}
const nav = (kind, label) => `<span class="mnav"><button class="ghost" data-nav="${kind}:-1" aria-label="Previous">‹</button><button class="ghost" data-nav="${kind}:0">Today</button><button class="ghost" data-nav="${kind}:1" aria-label="Next">›</button><span>${label}</span></span>`;
const empty = '<p class="empty">No habits yet. Type a name above and press Add habit.</p>';

const habitRow = (h, k) => { // one habit on one date: checkbox + status
  const d = new Date(k + 'T00:00'), ok = isDone(h.id, k);
  return `<label class="li td"><input type="checkbox" class="cb" data-id="${h.id}" data-k="${k}" ${ok ? 'checked' : ''} ${d > today ? 'disabled' : ''}><span>${esc(h.name)}<small>${esc(h.cat)}${h.time ? ' · ' + h.time : ''}</small></span><span class="mu">${ok ? 'Completed' : d > today ? 'Upcoming' : k === TODAY ? 'Due today' : 'Missed'}</span></label>`;
};
const bars = wk => wk.map((d, i) => { const p = dayStat(d).p; return `<div class="bcol ${fmt(d) === TODAY ? 'now' : ''}"><span>${p}%</span><div class="bar"><i style="height:${p}%"></i></div><b>${DAYS[i]}</b></div>`; }).join('');

/* ---------- 6. Views ---------- */
const QUOTES = ['Small habits, repeated daily, become who you are.', 'Show up today. Tomorrow will thank you.', 'Discipline is a decision you make again every morning.', 'Consistency beats intensity.', 'Do it tired. Do it anyway.', 'You don\u2019t need motivation, you need a routine.', 'One more rep. One more page. One more day.'];
// Discipline score = 60% last-7-day completion + 40% last-30-day completion (null until there is data)
const rate = (end, n) => agg(range(addDays(end, 1 - n), end));
const score = end => { const a = rate(end, 7), b = rate(end, 30); return b.s ? Math.round(.6 * a.p + .4 * b.p) : null; };

function dashboard() { // the single-screen command center
  const days = monthDays(ui.month), n = days.length, wk = range(mondayOf(today), addDays(mondayOf(today), 6)), H = data.habits.length;
  const t = dayStat(today), L = lifeAll(), ov = agg(range(H ? new Date(data.habits.map(h => h.start).sort()[0] + 'T00:00') : today, today));
  const best = [...L].sort((a, b) => b.cur - a.cur || b.best - a.best)[0];
  const top = data.habits.map(h => ({ h, ...habitIn(h, days) })).filter(x => x.s).sort((a, b) => b.p - a.p || b.c - a.c).slice(0, 5);
  const w7 = rate(today, 7), m30 = rate(today, 30), sc = score(today), prev = score(addDays(today, -7)), delta = sc !== null && prev !== null ? sc - prev : null;
  const rem = data.habits.filter(h => scheduled(h, today) && !isDone(h.id, TODAY)), mood = data.mood[TODAY] || {};
  const pts = days.filter(d => d <= today).map(d => dayStat(d).p);
  const line = pts.map((p, i) => `${(pts.length > 1 ? i / (pts.length - 1) * 300 : 0).toFixed(1)},${(78 - p / 100 * 74).toFixed(1)}`).join(' ');
  const chart = pts.length > 1 ? `<svg class="trend" viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Daily completion this month"><line x1="0" x2="300" y1="4" y2="4" stroke="#222" vector-effect="non-scaling-stroke"/><line x1="0" x2="300" y1="41" y2="41" stroke="#222" vector-effect="non-scaling-stroke"/><polygon points="0,80 ${line} 300,80" fill="rgba(245,204,78,.12)"/><polyline points="${line}" fill="none" stroke="#F5CC4E" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>` : '<p class="empty">The chart appears after two days of data.</p>';
  const cell = (h, d) => { const k = fmt(d), st = d > today ? 'up' : k < h.start || !h.days.includes(dow(d)) ? 'na' : isDone(h.id, k) ? 'done' : k === TODAY ? 'now' : 'miss';
    return `<button class="c2 ${st}" data-id="${h.id}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}"></button>`; };
  const mrow = h => { const on = days.filter(d => fmt(d) >= h.start && h.days.includes(dow(d))), done = on.filter(d => isDone(h.id, fmt(d))).length;
    return `<div class="nm2" title="${esc(h.name)}">${esc(h.name)}</div>${days.map(d => cell(h, d)).join('')}<div class="gl" title="Monthly goal: ${on.length} scheduled days">${done}/${on.length}</div><div class="ac"><button class="ic" data-edit="${h.id}" aria-label="Edit ${esc(h.name)}">\u270e</button><button class="ic" data-del="${h.id}" aria-label="Delete ${esc(h.name)}">\u2715</button></div>`; };
  const strip = key => range(addDays(today, -13), today).map(d => { const v = (data.mood[fmt(d)] || {})[key]; return `<i class="${v ? '' : 'z'}" style="height:${v ? v * 20 : 6}%"></i>`; }).join('');
  const avg = key => { const v = range(addDays(today, -6), today).map(d => (data.mood[fmt(d)] || {})[key]).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '\u2013'; };
  const mo = (key, label) => `<div class="mrow"><span>${label}</span>${[1, 2, 3, 4, 5].map(v => `<button class="mo ${mood[key] === v ? 'on' : ''}" data-mood="${key}:${v}" aria-label="${label} ${v} of 5">${v}</button>`).join('')}<b>${avg(key)}</b><div class="strip">${strip(key)}</div></div>`;
  const kpi = (inner, big, label) => `<div class="kpi">${inner}<div><b>${big}</b><span>${label}</span></div></div>`;
  return `<div class="cc">
  <section class="r1">
    <div class="kpis">
      ${kpi(ring(t.p, 52, 6), `${t.c}/${t.s}`, 'done today')}
      ${kpi('', H, `active habits \u00b7 ${t.s} due today`)}
      ${kpi('', `${best ? best.cur : 0}d`, best && best.cur ? 'streak \u00b7 ' + esc(best.h.name) : 'current streak')}
      ${kpi('', ov.p + '%', 'overall consistency')}
    </div>
    <div class="card"><h2>Discipline score</h2><div class="stat">${ring(sc || 0, 64, 7)}<div class="ds"><div><b>${w7.p}%</b><span>weekly</span></div><div><b>${m30.p}%</b><span>monthly</span></div><div><b class="${delta > 0 ? 'up' : delta < 0 ? 'dn' : ''}">${delta === null ? '\u2013' : (delta > 0 ? '+' : '') + delta}</b><span>vs last week</span></div></div></div>
      <p class="mu fine">${sc === null ? 'Needs a few days of history.' : 'Score = 60% last 7 days + 40% last 30 days.'}</p></div>
    <div class="card"><h2>Top 5 habits <span>${monthName(ui.month)}</span></h2>${top.length ? top.map(x => `<div class="t5"><span title="${esc(x.h.name)}">${esc(x.h.name)}</span><div class="pbar"><i style="width:${x.p}%"></i></div><b>${x.p}%</b></div>`).join('') : '<p class="empty">No data yet.</p>'}</div>
    <div class="card"><h2>Monthly performance <span>${monthName(ui.month)}</span></h2><div class="chart">${chart}</div></div>
  </section>
  <section class="card r2"><h2>Habit matrix <span class="mnav">${nav('month', monthName(ui.month))}</span></h2>
    <div class="mmw" style="--n:${n};--h:${H}">${H ? `<div class="mm"><div></div>${days.map(d => `<span class="dn ${fmt(d) === TODAY ? 'now' : ''}">${d.getDate()}</span>`).join('')}<span class="dn">Goal</span><span></span>${data.habits.map(mrow).join('')}</div>` : empty}</div></section>
  <section class="r3">
    <div class="card"><h2>Weekly breakdown <span>${short(wk[0])} \u2013 ${short(wk[6])}</span></h2><div class="bars wb">${wk.map((d, i) => { const x = dayStat(d); return `<div class="bcol ${fmt(d) === TODAY ? 'now' : ''}"><span>${x.p}%</span><div class="bar"><i style="height:${x.p}%"></i></div><b>${DAYS[i]}</b><small>${x.s ? x.c + '/' + x.s : '\u2013'}</small></div>`; }).join('')}</div></div>
    <div class="card"><h2>Today</h2><div class="cr"><div><b class="okc">${t.c}</b><span>completed</span></div><div><b>${t.s - t.c}</b><span>remaining</span></div></div>
      <div class="chips2">${rem.length ? rem.slice(0, 8).map(h => `<button class="chip2" data-id="${h.id}" data-k="${TODAY}" title="Mark done">${esc(h.name)}</button>`).join('') + (rem.length > 8 ? `<span class="mu">+${rem.length - 8}</span>` : '') : `<span class="mu">${t.s ? 'All habits done today.' : 'Nothing scheduled today.'}</span>`}</div></div>
    <div class="card"><h2>Energy &amp; motivation <span>today, 1\u20135 \u00b7 7-day avg</span></h2>${mo('e', 'Energy')}${mo('m', 'Motivation')}</div>
  </section>
  <footer class="ft"><span>Last data update: ${data.updated ? new Date(data.updated).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'no changes yet'}</span><span><button class="ghost" data-act="export">Export data</button> <button class="ghost" data-tab="settings">Settings</button></span></footer>
  </div>`;
}

function week() {
  const wk = range(ui.week, addDays(ui.week, 6));
  const t = dayStat(today), m = agg(range(monthStart, today)), w = agg(wk), L = lifeAll();
  const best = [...L].sort((a, b) => b.cur - a.cur || b.best - a.best)[0];
  const todays = data.habits.filter(h => scheduled(h, today)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const head = `<div class="row head"><span>Habit</span>${wk.map((d, i) => `<span class="${fmt(d) === TODAY ? 'now' : ''}">${DAYS[i]}<br>${d.getDate()}</span>`).join('')}<span>Progress</span><span></span><span></span></div>`;
  const rows = data.habits.map(h => {
    const x = habitIn(h, wk);
    return `<div class="row"><span>${esc(h.name)}</span>${wk.map(d => {
      const k = fmt(d);
      return `<input type="checkbox" class="cb" data-id="${h.id}" data-k="${k}" ${isDone(h.id, k) ? 'checked' : ''} ${scheduled(h, d) ? '' : 'disabled'} aria-label="${esc(h.name)} ${k}">`;
    }).join('')}<div class="pbar"><i style="width:${x.p}%"></i></div><span class="pct ${x.p === 100 ? 'full' : ''}">${x.p === 100 ? '★ ' : ''}${x.p}%</span>
    <span class="act"><button class="ghost" data-edit="${h.id}">Edit</button><button class="ghost" data-del="${h.id}">Delete</button></span></div>`;
  }).join('');
  return `<div class="grid">
    <div class="card"><h2>Today</h2><div class="stat">${ring(t.p)}<div><div class="big">${t.c}/${t.s}</div><div class="mu">habits done today</div></div></div></div>
    <div class="card"><h2>${monthName(today)}</h2><div class="big">${m.p}%</div><div class="mu">month completion</div>
      <div class="kv"><div><b>${m.perfect}</b><span>perfect days</span></div><div><b>${(m.c / today.getDate()).toFixed(1)}</b><span>avg per day</span></div></div></div>
    <div class="card"><h2>All time</h2><div class="big">${totalDone()}</div><div class="mu">habits completed</div>
      <div class="kv"><div><b>${w.c}/${w.s}</b><span>this week view</span></div><div><b>${w.p}%</b><span>week rate</span></div></div></div>
    <div class="card"><h2>Streaks</h2><div class="big">${best ? best.cur : 0} <span class="mu" style="font-size:14px">days</span></div><div class="mu">${best && best.cur ? 'best current · ' + esc(best.h.name) : 'complete a habit to start a streak'}</div>
      <div class="kv"><div><b>${data.habits.length}</b><span>active habits</span></div><div><b>${Math.max(0, ...L.map(x => x.best))}</b><span>longest ever</span></div></div></div>
  </div>
  <div class="card"><h2>Today's habits <span>${t.c}/${t.s} done</span></h2>${!data.habits.length ? empty : todays.length ? todays.map(h => habitRow(h, TODAY)).join('') : '<p class="empty">Nothing scheduled for today.</p>'}</div>
  <div class="card"><h2>Weekly tracker ${nav('week', `${short(wk[0])} – ${short(wk[6])}`)}</h2>
    <div class="scroll">${data.habits.length ? head + rows : empty}</div></div>
  <div class="card"><h2>Weekly progress</h2><div class="bars">${bars(wk)}</div></div>`;
}

function month() {
  const days = monthDays(ui.month), a = agg(days), n = days.length;
  const elapsed = days.filter(d => d <= today).length;
  const sd = new Date(ui.sel + 'T00:00'), on = data.habits.filter(h => h.start <= ui.sel && h.days.includes(dow(sd)));
  const cell = d => { const k = fmt(d), x = dayStat(d), st = d > today ? 'up' : !x.s ? 'none' : x.c === x.s ? 'full' : k === TODAY ? 'now' : x.c ? 'part' : 'miss';
    return `<button class="dc ${st} ${k === ui.sel ? 'sel' : ''}" data-sel="${k}">${d.getDate()}<small>${x.s ? x.c + '/' + x.s : ''}</small></button>`; };
  const cal = DAYS.map(n => `<div class="dh">${n}</div>`).join('') + '<i></i>'.repeat(dow(days[0])) + days.map(cell).join('');
  const dh = days.map(d => `<div class="dh ${fmt(d) === TODAY ? 'now' : ''}">${'MTWTFSS'[(d.getDay() + 6) % 7]}<br>${d.getDate()}</div>`).join('');
  const rows = data.habits.map(h => `<div class="nm" title="${esc(h.name)}">${esc(h.name)}</div>${days.map(d => {
    const k = fmt(d);
    const st = d > today ? 'up' : k < h.start || !h.days.includes(dow(d)) ? 'na' : isDone(h.id, k) ? 'done' : k === TODAY ? 'now' : 'miss';
    return `<button class="cell ${st}" data-id="${h.id}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}">${st === 'done' ? '✓' : ''}</button>`;
  }).join('')}`).join('');
  return `<div class="grid">
    <div class="card"><h2>Completion</h2><div class="stat">${ring(a.p)}<div><div class="big">${a.c}/${a.s}</div><div class="mu">scheduled habits done</div></div></div></div>
    <div class="card"><h2>Perfect days</h2><div class="big">${a.perfect}</div><div class="mu">of ${elapsed} days so far</div></div>
    <div class="card"><h2>Average per day</h2><div class="big">${elapsed ? (a.c / elapsed).toFixed(1) : '0.0'}</div><div class="mu">habits completed</div></div>
  </div>
  <div class="card"><h2>Calendar ${nav('month', monthName(ui.month))}</h2><div class="cal">${cal}</div>
    <div class="legend"><span><i style="background:var(--gold)"></i>All done</span><span><i style="border-color:var(--gold)"></i>Partial</span><span><i style="background:var(--miss)"></i>Missed</span><span><i style="border-style:dashed;border-color:var(--gold)"></i>Due today</span></div></div>
  <div class="card"><h2>${sd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>${on.length ? on.map(h => habitRow(h, ui.sel)).join('') : '<p class="empty">Nothing scheduled on this day.</p>'}</div>
  <div class="card"><h2>Habit matrix <span>${monthName(ui.month)}</span></h2>
    <div class="scroll mxwrap">${data.habits.length ? `<div class="mx" style="--n:${n}"><div></div>${dh}${rows}</div>` : empty}</div>
    <div class="legend"><span><i style="background:var(--gold)"></i>Completed</span><span><i style="background:var(--miss)"></i>Missed</span><span><i style="border-color:var(--gold)"></i>Due today</span><span><i style="border-style:dashed"></i>Upcoming / not scheduled</span></div></div>`;
}

function analytics() {
  const days = monthDays(ui.month), wkNow = range(mondayOf(today), today);
  const d = dayStat(today), w = agg(wkNow), m = agg(days);
  const ov = agg(range(data.habits.length ? new Date(data.habits.map(h => h.start).sort()[0] + 'T00:00') : today, today));
  const L = lifeAll(), ranked = L.filter(x => x.s).sort((a, b) => b.p - a.p || b.c - a.c), most = ranked[0], least = ranked[ranked.length - 1];
  const hc = (title, x) => `<div class="card"><h2>${title}</h2>${x ? `<div class="big">${esc(x.h.name)}</div><div class="mu">${x.p}% · ${x.c} of ${x.s} scheduled days</div>` : '<p class="empty">No data yet.</p>'}</div>`;
  const stats = data.habits.map(h => ({ h, ...habitIn(h, days) }));
  const top = [...stats].sort((a, b) => b.p - a.p || b.c - a.c).slice(0, 5);
  const streak = [...stats].sort((a, b) => b.best - a.best).slice(0, 5);
  const pts = days.filter(x => x <= today).map(x => dayStat(x).p);
  let trend = '<p class="empty">The trend appears once the month has two days of data.</p>';
  if (pts.length > 1) {
    const line = pts.map((p, i) => `${(i / (pts.length - 1) * 600).toFixed(1)},${(166 - p / 100 * 160).toFixed(1)}`).join(' ');
    trend = `<svg class="trend" viewBox="0 0 600 170" preserveAspectRatio="none" role="img" aria-label="Daily completion trend">
      ${[6, 86, 166].map(y => `<line x1="0" x2="600" y1="${y}" y2="${y}" stroke="#161618" vector-effect="non-scaling-stroke"/>`).join('')}
      <polygon points="0,170 ${line} 600,170" fill="rgba(245,204,78,.12)"/>
      <polyline points="${line}" fill="none" stroke="#F5CC4E" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const r = (label, x, sub) => `<div class="card"><h2>${label}</h2><div class="stat">${ring(x)}<div class="mu">${sub}</div></div></div>`;
  return `<div class="grid">
    ${r('Daily rate', d.p, `${d.c} of ${d.s} today`)}
    ${r('Weekly rate', w.p, `${w.c} of ${w.s} this week`)}
    ${r('Monthly rate', m.p, `${m.c} of ${m.s} in ${monthName(ui.month)}`)}
    ${r('Overall consistency', ov.p, `${ov.c} of ${ov.s} since you started`)}
    <div class="card"><h2>Total completed</h2><div class="big">${totalDone()}</div><div class="mu">all time · ${m.c} in ${monthName(ui.month)}</div></div>
  </div>
  <div class="card"><h2>Consistency trend ${nav('month', monthName(ui.month))}</h2>${trend}<div class="mu">Daily completion, % of habits done each day</div></div>
  <div class="grid">${hc('Most consistent habit', most)}${hc('Least consistent habit', ranked.length > 1 ? least : null)}</div>
  <div class="card"><h2>This week</h2><div class="bars">${bars(range(mondayOf(today), addDays(mondayOf(today), 6)))}</div></div>
  <div class="card"><h2>Habit stats</h2><div class="scroll">${L.length ? `<div class="st h"><span>Habit</span><span>Category</span><span>Streak</span><span>Record</span><span>Done</span><span>Rate</span></div>` + L.map(x => `<div class="st"><span>${esc(x.h.name)}</span><span class="mu">${esc(x.h.cat)}</span><b>${x.cur}</b><b>${x.best}</b><span>${x.c}</span><b>${x.p}%</b></div>`).join('') : empty}</div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h2>Best-performing habits</h2>${top.length ? top.map((x, i) => `<div class="li"><span class="mu">${i + 1}</span><span>${esc(x.h.name)}</span><span class="mu">${x.c}/${x.s}</span><b>${x.p}%</b></div>`).join('') : empty}</div>
    <div class="card"><h2>Most consistent (longest streak)</h2>${streak.length ? streak.map(x => `<div class="li two"><span>${esc(x.h.name)}</span><div class="pbar"><i style="width:${pc(x.best, pts.length)}%"></i></div><b>${x.best} d</b></div>`).join('') : empty}</div>
  </div>`;
}

function settings() {
  const ok = 'Notification' in window, perm = ok ? Notification.permission : 'unsupported';
  const note = { granted: 'Allowed. Reminders only fire while this app is open in a browser tab or window; a closed app cannot notify you.', denied: 'Blocked. Allow notifications for this site in your browser settings to use reminders.', default: 'Not enabled yet.', unsupported: 'This browser does not support notifications, so reminders cannot fire here.' }[perm];
  const rem = data.habits.filter(h => h.remind);
  return `<div class="card"><h2>Reminders</h2><p>${note}</p>
    <label class="chk"><input type="checkbox" id="prem" ${data.prefs.remind ? 'checked' : ''}> Reminders on</label>
    <div class="act2"><button class="ghost" data-act="perm" ${perm === 'default' ? '' : 'disabled'}>Enable notifications</button><button class="ghost" data-act="test" ${perm === 'granted' ? '' : 'disabled'}>Send test</button></div>
    ${rem.length ? rem.map(h => `<div class="li two"><span>${esc(h.name)}</span><span class="mu">${h.rt}</span><button class="ghost" data-edit="${h.id}">Edit</button></div>`).join('') : '<p class="empty">No habit has a reminder yet. Turn one on in a habit\u2019s Edit dialog.</p>'}</div>
  <div class="card"><h2>Data</h2><p class="mu">Everything is stored in this browser. Export a backup to keep it safe or move it to another device.</p>
    <div class="act2"><button class="ghost" data-act="export">Export JSON</button><button class="ghost" data-act="import">Import JSON</button><button class="ghost" data-act="reset">Delete all data</button></div><input type="file" id="file" accept="application/json,.json" hidden></div>`;
}
function replace(d) { Object.keys(data).forEach(k => delete data[k]); Object.assign(data, migrate(d)); save(); render(); }
function act(a) {
  if (a === 'perm') Notification.requestPermission().then(render);
  else if (a === 'test') new Notification('Habit Tracker', { body: 'Notifications are working.' });
  else if (a === 'import') $('#file').click();
  else if (a === 'export') {
    const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: u, download: `habit-tracker-${TODAY}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  else if (a === 'reset' && confirm('Delete ALL habits and history? Export a backup first. This cannot be undone.')) replace({ habits: [], log: {} });
}
function checkReminders() { // runs every 30s while the app is open
  const now = new Date(), k = fmt(now);
  if (k !== TODAY) return location.reload(); // a new day started: refresh "today"
  if (!data.prefs.remind || !('Notification' in window) || Notification.permission !== 'granted') return;
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), nowM = now.getHours() * 60 + now.getMinutes();
  for (const h of data.habits) {
    const key = k + h.id, diff = h.rt ? nowM - mins(h.rt) : -1;
    if (!h.remind || diff < 0 || diff > 15 || data.notified[key] || isDone(h.id, k) || h.start > k || !h.days.includes(dow(now))) continue;
    Object.keys(data.notified).filter(x => !x.startsWith(k)).forEach(x => delete data.notified[x]);
    data.notified[key] = 1; save(false);
    new Notification(h.name, { body: h.desc || 'Time for your habit.', tag: key });
  }
}

/* ---------- 7. Rendering and events ---------- */
const msg = t => { $('#msg').textContent = t; };
function render() {
  document.body.classList.toggle('cmd', ui.tab === 'dashboard');
  $('#quote').textContent = QUOTES[Math.floor(today.getTime() / 864e5) % QUOTES.length];
  $('#today').textContent = today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#view').innerHTML = { dashboard, week, month, analytics, settings }[ui.tab]();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-nav],[data-edit],[data-del],[data-sel],[data-act],[data-mood],.cell,.c2,.chip2'); if (!t) return;
  const d = t.dataset; msg('');
  if (d.tab) ui.tab = d.tab;
  else if (d.nav) {
    const [kind, v] = d.nav.split(':'), n = +v;
    if (kind === 'week') ui.week = n ? addDays(ui.week, 7 * n) : mondayOf(today);
    else ui.month = n ? new Date(ui.month.getFullYear(), ui.month.getMonth() + n, 1) : monthStart;
  }
  else if (d.sel) ui.sel = d.sel;
  else if (d.mood) { const [k, v] = d.mood.split(':'), m = data.mood[TODAY] || (data.mood[TODAY] = {}); m[k] === +v ? delete m[k] : (m[k] = +v); if (!Object.keys(m).length) delete data.mood[TODAY]; save(); }
  else if (d.act) { act(d.act); return; }
  else if (d.edit) { openForm(d.edit); return; }
  else if (d.del) deleteHabit(d.del);
  else if (!t.disabled) toggle(d.id, d.k);
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.classList.contains('cb')) { toggle(t.dataset.id, t.dataset.k); render(); }
  else if (t.id === 'prem') { data.prefs.remind = t.checked; save(); }
  else if (t.id === 'file' && t.files[0]) t.files[0].text().then(txt => {
    const d = JSON.parse(txt);
    if (!Array.isArray(d.habits) || !d.habits.every(h => h && typeof h.id === 'string' && typeof h.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.start))) throw 0;
    if (confirm(`Replace your current data with ${d.habits.length} imported habits?`)) { msg(''); replace(d); }
  }).catch(() => msg('That file is not a valid Habit Tracker export.'));
});
$('#add').addEventListener('submit', e => {
  e.preventDefault();
  const input = e.target.elements.n, err = addHabit(input.value);
  msg(err); if (!err) input.value = '';
  render();
});

$('#more').onclick = () => openForm();
setInterval(checkReminders, 30000); checkReminders();
render();
})();
