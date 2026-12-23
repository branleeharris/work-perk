export const API = 'https://br-dawn-frost-bnq67v7r-orders.compute.c-10.us-east-2.aws.neon.tech';
export const VAPID_PUBLIC = 'BK-HpHV2t8ITPuif-wXQyI0EXXwNKCHcv3nSRJ0kFycuZ-t_Pw5s9pj0ouVg2xeIVBcbBjoJ2njx-JUeFI80FKQ';
export const ORDER_URL = 'https://branleeharris.github.io/work-perk/';

export const DRINKS = {
  espresso: { name: 'Espresso Shot', short: 'espresso', color: '#ff5436' },
  latte: { name: 'Cafe Latte', short: 'latte', color: '#ffc629' },
  matcha: { name: 'Matcha Latte', short: 'matcha', color: '#a6dc3a' },
};
export const FLAVORS = {
  vanilla: { name: 'Vanilla', color: '#ffe48a' },
  'brown-sugar': { name: 'Brown Sugar', color: '#ff9f45' },
  lavender: { name: 'Lavender', color: '#c4b0ff' },
};
export const colorOf = (o) => (o.flavor && FLAVORS[o.flavor].color) || DRINKS[o.drink].color;
export const describe = (o) => (o.flavor ? `${FLAVORS[o.flavor].name} latte` : DRINKS[o.drink].name);

export async function api(path, body, key) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { Authorization: `Bearer ${key}` }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went sideways. Try again.'), { status: res.status });
  return data;
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Keeps the screen on while someone is waiting (or making drinks). Quietly does nothing where unsupported.
let lock, wantLock = false;
export async function keepAwake(on) {
  wantLock = on;
  try {
    if (!on) { await lock?.release(); lock = null; return; }
    if (document.visibilityState === 'visible' && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
  } catch { /* low battery or not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (wantLock) keepAwake(true); });
