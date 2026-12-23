import { api, colorOf, describe, DRINKS, keepAwake, reducedMotion, VAPID_PUBLIC } from './config.js';
import { createCup, replay } from './cup.js?v=3';
import { confetti } from './confetti.js';
import { unlockSound, chime } from './sound.js';
import { countdown, openingTime } from './hours.js';

const $ = (q) => document.querySelector(q);
const counter = $('#counter'), menu = $('#menu'), form = $('#form'), nameInput = $('#name');
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const ORDER = 'work-perk.order', NAME = 'work-perk.name';
const TITLE = document.title;
const closed = $('#closed');
const MINUTES_PER_DRINK = 7;

let cup, draft, order, pollTimer, titleTimer, sending = false, misses = 0, session = 0;

/* ---------- Menu ---------- */
let letterIndex = 0;
document.querySelectorAll('.word').forEach((w) => {
  w.replaceChildren(...[...w.textContent].map((ch) => {
    const s = document.createElement('span');
    s.className = 'letter'; s.textContent = ch; s.style.setProperty('--i', letterIndex++);
    return s;
  }));
});
const menuCups = {};
for (const panel of document.querySelectorAll('.panel')) {
  const cup = menuCups[panel.dataset.drink] = createCup({ drink: panel.dataset.drink });
  panel.querySelector('.panel-cup').append(cup.el);
  panel.dataset.sub = panel.querySelector('.panel-sub').textContent;
  panel.addEventListener('click', (e) => {
    if (panel.getAttribute('aria-disabled') === 'true') {
      if (panel.classList.contains('asleep')) replay($('#opens'), 'bump');
      return;
    }
    unlockSound();
    const r = panel.getBoundingClientRect();
    startDraft(panel.dataset.drink, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
  });
}
const tagline = $('#tagline').innerHTML;
async function refreshMenu() {
  if (document.hidden || !counter.hidden) return;
  try {
    const { open, soldOut, counts = {}, rating, closed: shut, opensAt, opensIn } = await api('/menu');
    if (!counter.hidden) return;
    showClosed(!!shut, counts);
    const early = !shut && !!opensAt;
    opensTarget = early ? Date.now() + opensIn * 1000 : 0;
    $('#opens').hidden = !early;
    tick();
    if (early) $('#tagline').textContent = `Shhh. Orders open at ${openingTime(opensAt)}.`;
    else if (open) $('#tagline').innerHTML = tagline;
    else $('#tagline').textContent = 'The bar is taking a break. Back soon.';
    for (const p of document.querySelectorAll('.panel')) {
      const gone = soldOut.includes(p.dataset.drink);
      const nap = early && !gone;
      if (p.classList.contains('asleep') !== nap) { p.classList.toggle('asleep', nap); menuCups[p.dataset.drink].mood(nap ? 'asleep' : ''); }
      p.setAttribute('aria-disabled', String(gone || !open));
      p.querySelector('.panel-sub').textContent = gone ? 'Sold out. Too good.' : p.dataset.sub;
      const n = counts[p.dataset.drink] ?? 0, badge = p.querySelector('.panel-count'), text = `${n} ordered so far`;
      badge.hidden = !n;
      if (n && badge.textContent !== text) { badge.textContent = text; replay(badge, 'bump'); }
    }
    const stars = $('#reviews-link .stars');
    stars.hidden = !rating?.n;
    if (rating?.n) {
      stars.style.setProperty('--v', rating.avg);
      $('#reviews-text').textContent = `${rating.avg.toFixed(1)} from ${rating.n} ${rating.n === 1 ? 'review' : 'reviews'}`;
    } else $('#reviews-text').textContent = 'Customer reviews';
  } catch { /* the menu still works; ordering will report any real problem */ }
}

// Before opening: count down, then check with the bar so everyone wakes up together.
let opensTarget = 0;
function tick() {
  if (!opensTarget) return;
  const left = opensTarget - Date.now();
  $('#opens-in').textContent = countdown(left);
  if (left <= 0) { opensTarget = 0; setTimeout(refreshMenu, 300); }
}
setInterval(tick, 1000);

// After hours: the closed sign and three cups that would rather not be poked.
const QUIPS = ['Shhh.', "We're closed.", 'Five more minutes.', 'The machine is off. Go home.', 'This is how you get decaf.', 'Fine. Come back next time.'];
let pokes = 0;
for (const drink of ['espresso', 'latte', 'matcha']) {
  const b = document.createElement('button'), cup = createCup({ drink });
  let nap;
  b.setAttribute('aria-label', `Poke the ${DRINKS[drink].short}`);
  cup.mood('asleep');
  b.append(cup.el);
  b.addEventListener('click', () => {
    clearTimeout(nap);
    cup.mood('');
    replay(b, 'awake');
    $('#closed-line').textContent = QUIPS[pokes++ % QUIPS.length];
    replay($('#closed-line'), 'swap');
    nap = setTimeout(() => { cup.mood('asleep'); b.classList.remove('awake'); }, 1700);
  });
  $('#sleepers').append(b);
}
function showClosed(on, counts) {
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  $('#closed-stats').textContent = n ? `${n} ${n === 1 ? 'drink' : 'drinks'} ordered. $0.00 earned.` : '';
  if (closed.hidden !== on) return;
  closed.hidden = !on;
  menu.inert = on;
  document.body.classList.toggle('is-closed', on);
  document.body.style.overflow = on ? 'hidden' : '';
  $('meta[name=theme-color]').content = on ? '#2b0f14' : '#ff9cc8';
}
refreshMenu();
setInterval(refreshMenu, 20000);

/* ---------- Counter ---------- */
function openCounter(x = innerWidth / 2, y = innerHeight / 2) {
  counter.style.setProperty('--x', `${x}px`);
  counter.style.setProperty('--y', `${y}px`);
  counter.classList.remove('closing');
  counter.hidden = false;
  counter.scrollTop = 0;
  menu.inert = closed.inert = true;
  document.body.style.overflow = 'hidden';
  replay(counter, 'opening');
}
function paint(o) {
  const color = colorOf(o);
  counter.style.setProperty('--c', color);
  $('meta[name=theme-color]').content = color;
}
function setCup(options) {
  cup = createCup(options);
  $('#cup-slot').replaceChildren(cup.el);
  cup.fit();
}
function setHeadline(text) {
  const h = $('#headline');
  if (h.textContent === text) return;
  h.textContent = text;
  replay(h, 'swap');
}
function closeCounter() {
  session++;
  clearTimeout(pollTimer);
  stopTitle();
  keepAwake(false);
  order = draft = null;
  store.set(ORDER, null);
  counter.classList.remove('opening', 'typing');
  void counter.offsetWidth;
  counter.classList.add('closing');
  closed.inert = false;
  menu.inert = !closed.hidden;
  document.body.style.overflow = closed.hidden ? '' : 'hidden';
  $('meta[name=theme-color]').content = closed.hidden ? '#ff9cc8' : '#2b0f14';
  const done = () => { if (counter.classList.contains('closing')) { counter.hidden = true; counter.classList.remove('closing'); refreshMenu(); } };
  setTimeout(done, reducedMotion() ? 0 : 380);
}

/* ---------- Placing an order ---------- */
function startDraft(drink, x, y) {
  draft = { id: crypto.randomUUID(), drink, flavor: null, name: store.get(NAME) || '' };
  delete counter.dataset.status;
  $('#status').hidden = true;
  form.hidden = false;
  form.reset();
  $('#error').textContent = '';
  $('#flavors').hidden = drink !== 'latte';
  $('#back').hidden = false;
  nameInput.value = draft.name;
  $('#headline').textContent = DRINKS[drink].name;
  $('#submit').textContent = 'Order it';
  paint(draft);
  openCounter(x, y);
  setCup({ ...draft, fill: 1 });
  $('#headline').focus({ preventScroll: true });
  history.pushState({ counter: true }, '');
}
form.addEventListener('change', (e) => {
  if (e.target.name !== 'flavor') return;
  draft.flavor = e.target.value || null;
  cup.setFlavor(draft.flavor);
  paint(draft);
  cup.el.animate?.(reducedMotion() ? [] : [{ transform: 'scale(1)' }, { transform: 'scale(1.08, .9)' }, { transform: 'scale(.96, 1.06)' }, { transform: 'scale(1)' }], 420);
});
nameInput.addEventListener('input', () => {
  $('#error').textContent = '';
  draft.name = nameInput.value.trim();
  cup.setName(draft.name);
  cup.el.style.setProperty('--lx', '0px');
  cup.el.style.setProperty('--ly', '5px');
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (sending) return;
  if (!draft.name) {
    $('#error').textContent = 'Your cup needs a name.';
    nameInput.focus();
    return;
  }
  sending = true;
  unlockSound();
  nameInput.blur();
  $('#error').textContent = '';
  $('#submit').textContent = 'Sending it over…';
  $('#submit').setAttribute('aria-disabled', 'true');
  try {
    const placed = await api('/orders', draft);
    store.set(NAME, draft.name);
    store.set(ORDER, placed.id);
    track(placed);
  } catch (err) {
    $('#error').textContent = err.status ? err.message : "Couldn't reach the coffee bar. Check your connection and try again.";
    $('#submit').textContent = 'Try again';
  } finally {
    sending = false;
    $('#submit').removeAttribute('aria-disabled');
  }
});

/* ---------- Following an order ---------- */
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const first = (n) => n.split(' ')[0];
// Everyone ahead of you, plus your own drink.
function waitTime(ahead) {
  const total = (ahead + 1) * MINUTES_PER_DRINK, h = Math.floor(total / 60), m = total % 60;
  return `about ${[h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ')}`;
}

function track(o) {
  order = null;
  form.hidden = true;
  $('#status').hidden = false;
  $('#link-note').textContent = '';
  resetReview();
  counter.classList.remove('typing');
  keepAwake(true);
  show(o);
  $('#headline').focus({ preventScroll: true });
  schedule();
}
function show(o) {
  const was = order?.status;
  order = o;
  counter.dataset.status = o.status;
  const waiting = o.status === 'new' || o.status === 'making';
  $('#ping').hidden = !(waiting && canPush && !o.push && Notification.permission !== 'denied');
  const askReview = o.status === 'done' && !o.reviewed;
  $('#review').hidden = !askReview;
  $('#see-reviews').hidden = !(o.status === 'done' && o.reviewed);
  $('#again').hidden = waiting;
  $('#pickup').hidden = !(waiting || o.status === 'ready');
  $('#again').classList.toggle('quiet', o.status === 'done');
  $('#back').hidden = true;
  const keep = o.push ? "We'll send you a notification. You can close this page." : "Keep this page open and it'll make some noise when your drink is up.";
  const drink = describe(o).toLowerCase();
  const [head, sub] = {
    new: [o.ahead === 0 ? "You're up next" : o.ahead === 1 ? 'There is 1 order ahead of yours' : `There are ${o.ahead} orders ahead of yours`, `One ${drink} for ${o.name}. ${keep}`],
    making: ['Making yours right now', `One ${drink}, coming up. ${keep}`],
    ready: [`Ready, ${first(o.name)}!`, `Your ${drink} is done. Come grab it while it's good.`],
    done: o.reviewed
      ? ['Thank you for your feedback', "Your review is with our moderation team. That's the barista. It goes up once it's approved."]
      : ['Enjoy it!', 'How did we do? Your feedback helps us serve you better.'],
    cancelled: ['This one got cancelled', 'Check with the barista, or order something else.'],
  }[o.status];
  setHeadline(head);
  const wait = o.status === 'new' ? waitTime(o.ahead) : '';
  $('#wait').hidden = !wait;
  if (wait && $('#wait-time').textContent !== wait) { $('#wait-time').textContent = wait; replay($('#wait'), 'pop'); }
  if ($('#status-sub').textContent !== sub) { $('#status-sub').textContent = sub; }
  if (was === o.status) return;

  $('#live').textContent = wait ? `${head}. Estimated wait: ${wait}.` : head;
  cup.setFill({ new: 0.06, making: 0.8, ready: 1, done: 1, cancelled: 0 }[o.status]);
  cup.el.classList.toggle('pouring', o.status === 'making');
  cup.mood(o.status === 'ready' || o.status === 'done' ? 'happy' : '');
  if (o.status === 'ready') celebrate(); else stopTitle();
  if (!waiting && o.status !== 'ready') keepAwake(false);
  if (o.status === 'cancelled') store.set(ORDER, null); // a picked-up order stays until it's reviewed or skipped
}
function celebrate() {
  chime();
  navigator.vibrate?.([200, 90, 200, 90, 420]);
  confetti(order.drink, order.flavor);
  let on = false;
  stopTitle();
  titleTimer = setInterval(() => { document.title = (on = !on) ? '☕ Your drink is ready!' : TITLE; }, 900);
}
function stopTitle() { clearInterval(titleTimer); document.title = TITLE; }

function schedule(ms = 2500) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, ms);
}
async function poll() {
  clearTimeout(pollTimer);
  if (!order || order.status === 'done' || order.status === 'cancelled') return;
  const mine = session, id = order.id;
  try {
    const o = await api(`/orders/${id}`);
    if (mine !== session || order?.id !== id) return;
    misses = 0;
    $('#link-note').textContent = '';
    show(o);
  } catch (err) {
    if (mine !== session) return;
    if (err.status === 404) return closeCounter();
    if (++misses === 3) $('#link-note').textContent = 'Lost the connection. Still trying, your order is safe.';
  }
  schedule(misses ? Math.min(2500 * misses, 10000) : 2500);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) order ? poll() : refreshMenu(); });
addEventListener('online', () => { if (order) poll(); });

$('#ping').addEventListener('click', async () => {
  const id = order.id;
  unlockSound();
  $('#ping').disabled = true;
  try {
    if ((await Notification.requestPermission()) !== 'granted') {
      $('#link-note').textContent = 'No problem. Just keep this page open.';
      $('#ping').hidden = true;
      return;
    }
    $('#ping').textContent = 'Setting it up…';
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID_PUBLIC.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const subscription = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await api(`/orders/${id}/push`, { subscription });
    if (order?.id === id) show({ ...order, push: true });
  } catch {
    $('#link-note').textContent = "Notifications wouldn't turn on here. Keep this page open instead.";
    $('#ping').hidden = true;
  } finally {
    $('#ping').textContent = "Ping me when it's ready";
    $('#ping').disabled = false;
  }
});

/* ---------- Leaving a review ---------- */
const RATINGS = ['', 'Very dissatisfied', 'Somewhat dissatisfied', 'Neither satisfied nor dissatisfied', 'Very satisfied', 'Extremely satisfied'];
const review = $('#review');
function resetReview() {
  review.reset();
  $('#rate-word').textContent = 'Verified purchase: $0.00';
  $('#review-error').textContent = '';
  $('#review-submit').textContent = 'Submit review';
}
review.addEventListener('change', (e) => {
  if (e.target.name !== 'stars') return;
  $('#rate-word').textContent = RATINGS[e.target.value];
  $('#review-error').textContent = '';
});
review.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (sending) return;
  const stars = Number(review.elements.stars.value), id = order.id, mine = session;
  if (!stars) { $('#review-error').textContent = 'Pick a star rating first.'; return; }
  sending = true;
  $('#review-error').textContent = '';
  $('#review-submit').textContent = 'Submitting…';
  $('#review-submit').setAttribute('aria-disabled', 'true');
  try {
    const saved = await api(`/orders/${id}/review`, { stars, text: $('#review-text').value });
    if (mine !== session) return;
    store.set(ORDER, null);
    show(saved);
    counter.scrollTop = 0;
    if (stars >= 4) confetti(saved.drink, saved.flavor);
    $('#headline').focus({ preventScroll: true });
  } catch (err) {
    $('#review-error').textContent = err.status ? err.message : "That didn't send. Check your connection and try again.";
    $('#review-submit').textContent = 'Try again';
  } finally {
    sending = false;
    $('#review-submit').removeAttribute('aria-disabled');
  }
});

/* ---------- Leaving ---------- */
$('#back').addEventListener('click', () => history.state?.counter ? history.back() : closeCounter());
$('#again').addEventListener('click', () => { closeCounter(); if (history.state?.counter) history.back(); });
addEventListener('popstate', () => {
  if (counter.hidden || counter.classList.contains('closing')) return;
  // The phone's back button must not throw away an order that's still being made.
  if (sending || (order && ['new', 'making', 'ready'].includes(order.status))) history.pushState({ counter: true }, '');
  else closeCounter();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && draft && !order && !sending) $('#back').click(); });

/* ---------- Phone keyboard ---------- */
const vv = window.visualViewport;
vv?.addEventListener('resize', () => {
  const small = innerWidth < 820 && document.activeElement === nameInput && vv.height < 560;
  counter.classList.toggle('typing', small);
  counter.style.setProperty('--vh', vv.scale > 1.01 ? '100dvh' : `${vv.height}px`);
  if (small) scrollTo(0, 0);
});

/* ---------- Pick up where you left off ---------- */
const saved = store.get(ORDER);
if (saved) {
  api(`/orders/${saved}`).then((o) => {
    if (!counter.hidden) return;
    if ((o.status === 'done' && o.reviewed) || o.status === 'cancelled') return store.set(ORDER, null);
    paint(o);
    openCounter();
    setCup({ ...o, fill: 0.06 });
    track(o);
  }).catch((err) => { if (err.status === 404) store.set(ORDER, null); });
}
