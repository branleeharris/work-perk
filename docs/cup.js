// The cup is the whole app: menu item, live preview, and progress bar. All drawn here.
let uid = 0;
const SVG = 'http://www.w3.org/2000/svg';
const CX = 120, BOTTOM = 284;
const SHAPES = {
  espresso: { h: 142, top: 72, base: 54, eyes: 40, label: [104, 44, 68] },
  latte: { h: 224, top: 82, base: 58, eyes: 74, label: [116, 60, 104] },
  matcha: { h: 212, top: 72, base: 64, eyes: 70, label: [116, 60, 98] },
};
const POUR = {
  espresso: { foam: '#e39a4b', stops: [['0', '#a4532a'], ['.22', '#5b2418'], ['1', '#34100f']] },
  latte: { foam: '#fff3dc', stops: [['0', '#e9bd8a'], ['.45', '#c98a55'], ['1', '#8d4a2b']] },
  vanilla: { foam: '#fff6c9', stops: [['0', '#f2d39a'], ['.45', '#d9a463'], ['1', '#a5663a']] },
  'brown-sugar': { foam: '#ffe3bd', stops: [['0', '#d99a5e'], ['.45', '#a55f34'], ['1', '#5f2716']] },
  lavender: { foam: '#e6d9ff', stops: [['0', '#d3b6d8'], ['.45', '#b98a8f'], ['1', '#80485a']] },
  matcha: { foam: '#d5ea8f', stops: [['0', '#7fb52f'], ['.5', '#6aa324'], ['.62', '#cfe0a0'], ['.74', '#fbf6e3'], ['1', '#fbf6e3']] },
};

const body = (s, inset = 0) => {
  const y0 = BOTTOM - s.h, y1 = BOTTOM - inset, t = s.top - inset, b = s.base - inset, r = 20 - inset / 2;
  return `M${CX - t} ${y0}L${CX - b} ${y1 - r}Q${CX - b + 1} ${y1} ${CX - b + r} ${y1}H${CX + b - r}Q${CX + b - 1} ${y1} ${CX + b} ${y1 - r}L${CX + t} ${y0}Z`;
};

const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-11" rx="7.5" ry="11" transform="rotate(${a})" fill="#fffdf2"/>`).join('');
const BITS = {
  vanilla: `${petals}<circle r="6" fill="#ffb31a"/>`,
  'brown-sugar': `<path d="M0-15 15-7V9L0 17-15 9V-7Z" fill="#a4532a"/><path d="M0-15 15-7 0 1-15-7Z" fill="#dd9355"/><path d="M0 1 15-7V9L0 17Z" fill="#7c3516"/><circle cx="-7" cy="5" r="1.6" fill="#dd9355"/><circle cx="-10" cy="-1" r="1.4" fill="#dd9355"/>`,
  lavender: `<path d="M0 26V-14" stroke="#4e8a3c" stroke-width="3.4" stroke-linecap="round"/>${[[-6, 4], [6, 1], [-6, -6], [6, -9], [-4, -16], [4, -18], [0, -26]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="6.5" fill="${y % 2 ? '#7a55e0' : '#9576f2'}"/>`).join('')}`,
};
// Clear of the cup itself: x, y, scale, rotation.
const SPOTS = [[14, 118, 1, -18], [228, 92, 1.15, 16], [24, 218, 0.8, 24], [222, 208, 0.9, -20]];

export function createCup({ drink, flavor = null, name = null, fill = 1 }) {
  const s = SHAPES[drink], id = `cup${++uid}`, y0 = BOTTOM - s.h;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 240 300');
  svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `cup cup-${drink}`);
  const [lw, lh, ly] = s.label, eyeY = y0 + s.eyes - (name === null ? -14 : 0);
  const wave = `M-240 8${'q30-12 60 0t60 0'.repeat(5)}V340H-240Z`;
  svg.innerHTML = `
    <defs>
      <clipPath id="${id}c"><path d="${body(s, 7)}"/></clipPath>
      <linearGradient id="${id}g" x1="0" x2="0" y1="0" y2="1"></linearGradient>
    </defs>
    <ellipse class="cup-shadow" cx="120" cy="287" rx="${s.base + 22}" ry="9"/>
    <g class="cup-steam" transform="translate(120 ${y0 - 12})">
      <path d="M-28 0q-12-14 0-28t0-28"/><path d="M0-6q-12-14 0-28t0-28"/><path d="M28 0q-12-14 0-28t0-28"/>
    </g>
    <g class="cup-zzz" transform="translate(${CX + s.top - 22} ${y0 - 8})"><path d="M0 0H22L0 24H22"/><path d="M0 0H22L0 24H22"/><path d="M0 0H22L0 24H22"/></g>
    <g class="cup-bits"></g>
    <rect class="cup-pour" x="113" y="-900" width="14" height="${900 + BOTTOM - 14}" rx="7"/>
    <g class="cup-body">
      <path d="${body(s)}" fill="#fff" fill-opacity=".38"/>
      <g clip-path="url(#${id}c)">
        <g class="cup-liquid">
          <g transform="translate(0 ${y0 + 20})">
            <g class="cup-wave"><path class="cup-foam" d="${wave}"/></g>
            <g transform="translate(0 ${drink === 'latte' ? 24 : 13})"><g class="cup-wave slow"><path d="${wave}" fill="url(#${id}g)"/></g></g>
            <g class="cup-bubbles"><circle cx="82" cy="150" r="4"/><circle cx="150" cy="170" r="6"/><circle cx="118" cy="130" r="3"/><circle cx="164" cy="110" r="3.5"/></g>
          </g>
        </g>
      </g>
      <path d="M${CX - s.top + 14} ${y0 + 20}L${CX - s.base + 11} ${BOTTOM - 34}" stroke="#fff" stroke-opacity=".6" stroke-width="7" stroke-linecap="round"/>
      <path d="M${CX - s.top} ${y0}H${CX + s.top}" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
      <g class="cup-face" transform="translate(120 ${eyeY})">
        ${[-23, 23].map((x) => `<g transform="translate(${x} 0)"><g class="cup-eye">
          <circle r="${drink === 'espresso' ? 15 : 13}" fill="#fff"/><g class="cup-pupil"><circle r="${drink === 'espresso' ? 6 : 7}" fill="#2b0f14"/><circle cx="2.4" cy="-2.6" r="2.2" fill="#fff"/></g>
          ${drink === 'matcha' ? '<path d="M-13.6 1A13.6 13.6 0 0 1 13.6 1Q0-3-13.6 1Z" fill="#4f8420"/>' : ''}</g>
          <path class="cup-happy" d="M-11 5Q0-12 11 5" /><path class="cup-asleep" d="M-11 0Q0 10 11 0"/></g>`).join('')}
        <path class="cup-mouth" d="M-9 17Q0 26 9 17"/>
      </g>
      <g class="cup-label" transform="translate(120 ${y0 + ly + lh / 2}) rotate(-4)"${name === null ? ' display="none"' : ''}>
        <g class="cup-label-in"><rect x="${-lw / 2}" y="${-lh / 2}" width="${lw}" height="${lh}" rx="9" fill="#fffdf6"/>
        <text text-anchor="middle" y="2" dominant-baseline="central"></text></g>
      </g>
    </g>`;

  const $ = (q) => svg.querySelector(q);
  const text = $('.cup-label text'), bits = $('.cup-bits');
  let current;
  const fit = () => {
    if (!text.textContent) return;
    const max = lh * 0.72;
    text.style.fontSize = `${max}px`;
    const len = text.getComputedTextLength();
    if (len) text.style.fontSize = `${Math.min(max, (max * (lw - 16)) / len)}px`;
  };
  const cup = {
    el: svg,
    setFlavor(f) {
      const p = POUR[f || drink];
      $('.cup-foam').style.fill = p.foam;
      $('.cup-pour').style.fill = drink === 'matcha' ? '#7fb52f' : p.stops.at(-1)[1];
      $(`#${id}g`).innerHTML = p.stops.map(([o, c]) => `<stop offset="${+o * 0.62}" stop-color="${c}"/>`).join('');
      if (f === current) return;
      current = f;
      bits.innerHTML = f ? SPOTS.map(([x, y, k, r], i) =>
        `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><g class="cup-bit" style="--i:${i}">${BITS[f]}</g></g>`).join('') : '';
    },
    setName(n) {
      text.textContent = n || 'name?';
      text.classList.toggle('empty', !n);
      fit();
      if (n) replay($('.cup-label-in'), 'thunk');
    },
    setFill(v) { svg.style.setProperty('--drop', `${(1 - v) * (s.h - 8)}px`); svg.classList.toggle('steaming', v > 0.95); },
    mood(m) { svg.dataset.mood = m || ''; },
    fit,
  };
  cup.setFlavor(flavor);
  if (name !== null) { text.textContent = name || 'name?'; text.classList.toggle('empty', !name); }
  cup.setFill(fill);
  document.fonts?.ready.then(fit);
  eyes.add(svg);
  return cup;
}

export function replay(el, cls) {
  el.classList.remove(cls);
  el.getBoundingClientRect();
  el.classList.add(cls);
}

// Every cup on screen watches the cursor or the last tap.
const eyes = new Set();
let queued = false;
function look(e) {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    for (const svg of eyes) {
      if (!svg.isConnected) { eyes.delete(svg); continue; }
      const r = svg.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.45);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(5, d / 18);
      svg.style.setProperty('--lx', `${(dx / d) * k}px`);
      svg.style.setProperty('--ly', `${(dy / d) * k}px`);
    }
  });
}
addEventListener('pointermove', look, { passive: true });
addEventListener('pointerdown', look, { passive: true });
