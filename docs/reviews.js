import { api, colorOf, describe } from './config.js';
import { createCup } from './cup.js?v=3';

const $ = (q) => document.querySelector(q);
const make = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
function setStars(el, value) {
  el.style.setProperty('--v', value);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${value} out of 5 stars`);
  return el;
}
function card(r, i) {
  const el = make('article', 'review'), who = make('div', '');
  el.style.setProperty('--c', colorOf(r));
  el.style.setProperty('--i', i);
  who.append(make('h2', '', r.name), setStars(make('span', 'stars'), r.stars));
  const cup = createCup({ drink: r.drink, flavor: r.flavor });
  if (r.stars >= 4) cup.mood('happy');
  el.append(who, cup.el);
  if (r.text) el.append(make('blockquote', '', r.text));
  const meta = make('p', 'meta');
  meta.append(make('b', '', 'Verified purchase'), ` · ${describe(r)} · ${new Date(r.at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`);
  el.append(meta);
  return el;
}
async function load() {
  try {
    const { tally, reviews } = await api('/reviews');
    const n = Object.values(tally).reduce((a, b) => a + b, 0);
    $('#summary').hidden = !n;
    $('#note').textContent = n ? '' : 'No reviews yet. Order something, drink it, and have an opinion.';
    $('#note').hidden = !!n;
    if (!n) return;
    const avg = (Object.entries(tally).reduce((sum, [stars, count]) => sum + stars * count, 0) / n).toFixed(1);
    $('#avg').textContent = avg;
    setStars($('#avg-stars'), avg);
    $('#total').textContent = `${n} verified ${n === 1 ? 'review' : 'reviews'}`;
    $('#bars').replaceChildren(...[5, 4, 3, 2, 1].map((s) => {
      const li = make('li', ''), bar = make('i', '');
      bar.style.setProperty('--w', `${((tally[s] ?? 0) / n) * 100}%`);
      li.append(make('span', '', s === 1 ? '1 star' : `${s} stars`), bar, make('span', '', String(tally[s] ?? 0)));
      return li;
    }));
    $('#list').replaceChildren(...reviews.map(card));
  } catch {
    $('#note').hidden = false;
    $('#note').textContent = "Couldn't load the reviews. Check your connection and refresh.";
  }
}
load();
