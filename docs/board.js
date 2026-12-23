import { api, colorOf, describe, DRINKS, keepAwake, ORDER_URL, reducedMotion } from './config.js';
import { createCup, replay } from './cup.js?v=3';
import { bell, soundOn, unlockSound } from './sound.js';
import { openingTime } from './hours.js';

const $ = (q) => document.querySelector(q);
const KEY = 'work-perk.board';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* private mode */ } };

// The private link carries the key after the #, which browsers never send to a server. Keep it, then tidy the address bar.
let key = decodeURIComponent(location.hash.slice(1)) || read();
if (location.hash) history.replaceState(null, '', location.pathname);

const NEXT = { new: ['making', 'Start'], making: ['ready', 'Done'], ready: ['done', 'Picked up'] };
const BACK = { new: ['cancelled', 'Remove'], making: ['new', 'Back'], ready: ['making', 'Back'] };
const tickets = new Map();
let state, timer, seq = 0, misses = 0, primed = false, toastTimer, undo;

async function load() {
  clearTimeout(timer);
  const mine = ++seq;
  try {
    const data = await api('/board', null, key);
    if (mine === seq) render(data);
    misses = 0;
  } catch (err) {
    if (err.status === 401) return lockOut();
    misses++;
  }
  $('#offline').hidden = misses < 2;
  if (mine === seq) timer = setTimeout(load, 2000);
}
async function change(path, body) {
  clearTimeout(timer);
  const mine = ++seq; // ignore any poll already in flight
  try {
    const data = await api(path, body, key);
    if (mine === seq) render(data);
    return true;
  } catch (err) {
    if (err.status === 401) lockOut(); else toast(err.message);
    return false;
  } finally {
    clearTimeout(timer);
    timer = setTimeout(load, 2000);
  }
}
function lockOut() {
  if (key) $('#gate-note').textContent = "That key didn't work. Check your private board link.";
  key = null; write(null);
  $('#app').hidden = true; $('#gate').hidden = false;
}

const minutes = (s) => (s < 60 ? 'Just now' : `Waiting ${Math.floor(s / 60)} min`);
function makeTicket(o) {
  const el = document.createElement('article');
  el.className = 'ticket';
  el.style.setProperty('--c', colorOf(o));
  const info = document.createElement('div'), acts = document.createElement('div');
  const [h, what, age] = ['h3', 'p', 'p'].map((t) => document.createElement(t));
  h.textContent = o.name; what.textContent = describe(o); what.className = 'what'; age.className = 'age'; acts.className = 'acts';
  info.append(h, what, age);
  const cup = createCup({ drink: o.drink, flavor: o.flavor });
  el.append(cup.el, info, acts);
  return { el, age, acts, cup };
}
function render(data) {
  state = data;
  $('#gate').hidden = true; $('#app').hidden = false;
  const before = new Map([...tickets].map(([id, t]) => [id, t.el.getBoundingClientRect()]));
  const seen = new Set();
  let arrived = false;
  for (const o of data.orders) {
    seen.add(o.id);
    let t = tickets.get(o.id);
    if (!t) {
      t = makeTicket(o);
      tickets.set(o.id, t);
      if (primed) { t.el.classList.add('new-in'); if (o.status === 'new') arrived = true; }
    }
    t.age.textContent = o.status === 'ready' ? (o.push ? 'Pinged on their device' : 'No ping set up, so call their name') : minutes(o.age);
    if (t.status !== o.status) {
      t.status = o.status;
      t.cup.mood(o.status === 'ready' ? 'happy' : '');
      const mk = ([to, label], cls) => {
        const b = document.createElement('button');
        b.textContent = label; b.className = cls;
        b.setAttribute('aria-label', `${label}: ${describe(o)} for ${o.name}`);
        b.onclick = () => move(o, to);
        return b;
      };
      t.acts.replaceChildren(mk(BACK[o.status], ''), mk(NEXT[o.status], 'go'));
    }
  }
  for (const [id, t] of tickets) if (!seen.has(id)) { t.el.remove(); tickets.delete(id); }
  for (const col of document.querySelectorAll('[data-col]')) {
    const mine = data.orders.filter((o) => o.status === col.dataset.col), list = col.querySelector('.list');
    mine.forEach((o, i) => { const el = tickets.get(o.id).el; if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null); });
    const b = col.querySelector('b');
    if (b.textContent !== String(mine.length)) { b.textContent = mine.length; replay(b, 'bump'); }
  }
  if (!reducedMotion()) for (const [id, was] of before) {
    const el = tickets.get(id)?.el;
    if (!el) continue;
    const now = el.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
    if (Math.abs(dx) + Math.abs(dy) > 2) {
      el.classList.remove('new-in');
      el.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 480, easing: 'cubic-bezier(.3, 1.35, .5, 1)' });
    }
  }
  const line = data.orders.filter((o) => o.status !== 'ready').length;
  $('#tally').textContent = `${data.served} ${data.served === 1 ? 'drink' : 'drinks'} made today`;
  document.title = line ? `(${line}) Order board` : 'Order board';
  const mode = data.closed ? 'closed' : data.opensAt ? 'early' : data.open ? 'open' : 'paused';
  $('#open').dataset.mode = mode;
  const label = { closed: 'Closed for the day', early: data.opensAt && `Opens at ${openingTime(data.opensAt)}`, open: 'Taking orders', paused: 'Orders paused' }[mode];
  if ($('#open').textContent !== label) $('#open').textContent = label;
  for (const b of $('#stock').children) {
    const out = data.soldOut.includes(b.dataset.drink);
    b.setAttribute('aria-pressed', String(!out));
    b.textContent = DRINKS[b.dataset.drink].name + (out ? ' (sold out)' : '');
  }
  renderReviews(data.reviews ?? []);
  if (arrived) bell();
  primed = true;
}
const REVIEW_STATE = { pending: 'Waiting for you', approved: 'On the reviews page', declined: 'Not shown' };
let reviewsShown = '';
function renderReviews(reviews) {
  const waiting = reviews.filter((r) => r.state === 'pending').length;
  $('#reviews').textContent = waiting ? `Reviews: ${waiting} to approve` : 'Reviews';
  $('#reviews').classList.toggle('on', waiting > 0);
  const now = JSON.stringify(reviews);
  if (now === reviewsShown) return; // leave the buttons alone between polls
  reviewsShown = now;
  const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  $('#review-list').replaceChildren(...(reviews.length ? reviews.map((r) => {
    const el = make('article', 'review', ''), stars = make('span', 'stars', ''), acts = make('div', 'acts', '');
    el.style.setProperty('--c', r.state === 'declined' ? '#e6dccb' : colorOf(r));
    stars.style.setProperty('--v', r.stars);
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${r.stars} out of 5 stars`);
    const button = (label, state, cls) => {
      const b = make('button', cls, label);
      b.setAttribute('aria-label', `${label}: review from ${r.name}`);
      b.onclick = () => { el.setAttribute('aria-busy', 'true'); change(`/board/reviews/${r.id}`, { state }).then(() => el.removeAttribute('aria-busy')); };
      return b;
    };
    if (r.state !== 'declined') acts.append(button(r.state === 'approved' ? 'Take down' : 'Decline', 'declined', ''));
    if (r.state !== 'approved') acts.append(button('Approve', 'approved', 'go'));
    el.append(make('h3', '', r.name), stars, make('p', 'age', `${describe(r)} · ${REVIEW_STATE[r.state]}`));
    if (r.text) el.append(make('p', 'said', r.text));
    el.append(acts);
    return el;
  }) : [make('p', 'reviews-help', 'Nothing yet. People get asked for a review when you mark their drink picked up.')]));
}
async function move(o, to) {
  const t = tickets.get(o.id), from = t.status;
  t.el.setAttribute('aria-busy', 'true');
  const ok = await change(`/board/orders/${o.id}`, { status: to });
  t.el.removeAttribute('aria-busy');
  if (ok && (to === 'cancelled' || to === 'done'))
    toast(to === 'done' ? `${o.name} picked up` : `Removed ${o.name}'s order`, () => change(`/board/orders/${o.id}`, { status: from }));
}
function toast(text, onUndo) {
  clearTimeout(toastTimer);
  undo = onUndo;
  $('#toast span').textContent = text;
  $('#toast button').hidden = !onUndo;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 7000);
}
$('#toast button').onclick = () => { $('#toast').hidden = true; undo?.(); };

for (const d of Object.keys(DRINKS)) {
  const b = document.createElement('button');
  b.className = 'btn'; b.dataset.drink = d;
  b.onclick = () => {
    const out = new Set(state.soldOut);
    out.has(d) ? out.delete(d) : out.add(d);
    change('/board/settings', { open: state.open, soldOut: [...out] });
  };
  $('#stock').append(b);
}

// Bar hours: open now, open later, take a break, or close for the day.
async function setHours(next, said) {
  const was = { open: state.open, closed: !!state.closed, opensAt: state.opensAt ?? null };
  $('#hours-dialog').close();
  if (await change('/board/settings', { ...next, soldOut: state.soldOut }))
    toast(said, () => change('/board/settings', { ...was, soldOut: state.soldOut }));
}
// The next time the clock reads this: today if it's still ahead, otherwise tomorrow.
function chosenTime() {
  const [h, m] = $('#hours-time').value.split(':').map(Number);
  if (!Number.isInteger(h)) return null;
  const at = new Date();
  at.setHours(h, m, 0, 0);
  if (at <= new Date()) at.setDate(at.getDate() + 1);
  return at.getTime();
}
const preview = () => { const at = chosenTime(); $('#hours-preview').textContent = at ? `Orders will open at ${openingTime(at)}.` : ''; };
$('#hours-time').oninput = preview;
$('#open').onclick = () => {
  if (state.opensAt) { const d = new Date(state.opensAt); $('#hours-time').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
  $('#hours-now').textContent = `Right now: ${$('#open').textContent}`;
  preview();
  $('#hours-dialog').showModal();
};
$('#hours-form').onsubmit = (e) => { e.preventDefault(); const at = chosenTime(); if (at) setHours({ open: true, closed: false, opensAt: at }, `Orders open at ${openingTime(at)}`); };
for (const b of document.querySelectorAll('[data-mode].choice')) b.onclick = () => ({
  open: () => setHours({ open: true, closed: false, opensAt: null }, "You're taking orders"),
  paused: () => setHours({ open: false, closed: false, opensAt: null }, 'Orders paused'),
  closed: () => setHours({ open: true, closed: true, opensAt: null }, 'Closed for the day. Nice work.'),
})[b.dataset.mode]();

const showSound = () => { const on = soundOn(); $('#sound').classList.toggle('on', on); $('#sound').textContent = on ? 'Bell is on' : 'Turn on the bell'; };
$('#sound').onclick = () => { unlockSound(); setTimeout(() => { bell(); showSound(); }, 120); };
addEventListener('pointerdown', () => { unlockSound(); setTimeout(showSound, 200); });

$('#qr-url').textContent = ORDER_URL.replace('https://', '');
$('#qr').onclick = () => $('#qr-dialog').showModal();
$('#reviews').onclick = () => $('#reviews-dialog').showModal();
$('#gate').onsubmit = (e) => { e.preventDefault(); key = $('#key').value.trim(); write(key); load(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && key) load(); });

keepAwake(true);
if (key) { write(key); load(); } else $('#gate').hidden = false;
