import { timingSafeEqual, createHash } from 'node:crypto';
import { send } from './push.mjs';

const env = process.env;

// Neon's SQL-over-HTTP endpoint: one fetch per query, no driver to bundle.
async function sql(query, params = []) {
  const res = await fetch(`https://${new URL(env.DATABASE_URL).hostname.replace(/^[^.]+/, 'api')}/sql`, {
    method: 'POST',
    headers: { 'Neon-Connection-String': env.DATABASE_URL },
    body: JSON.stringify({ query, params }),
  });
  if (!res.ok) throw new Error(`sql ${res.status}: ${await res.text()}`);
  return (await res.json()).rows;
}

const DRINKS = { espresso: 'Espresso Shot', latte: 'Cafe Latte', matcha: 'Matcha Latte' };
const FLAVORS = ['vanilla', 'brown-sugar', 'lavender'];
const STATUSES = ['new', 'making', 'ready', 'done', 'cancelled'];
const MAX_ACTIVE = 80;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Only ever deliver to real browser push services.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
};
const json = (body, status = 200) => Response.json(body, { status, headers: cors });
const fail = (status, error) => json({ error }, status);

const sha = (s) => createHash('sha256').update(s).digest();
const isBarista = (req) =>
  timingSafeEqual(sha(req.headers.get('authorization') ?? ''), sha(`Bearer ${env.BOARD_KEY}`));

async function readBody(req) {
  const text = await req.text();
  if (text.length > 4096) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? v : null;
  } catch { return null; }
}

async function getMenu() {
  return (await sql(`SELECT open, closed, to_json(sold_out) AS "soldOut",
      CASE WHEN opens_at > now() THEN (extract(epoch FROM opens_at) * 1000)::float8 END AS "opensAt",
      CASE WHEN opens_at > now() THEN ceil(extract(epoch FROM opens_at - now()))::int END AS "opensIn"
    FROM settings WHERE id = 1`))[0];
}

// The menu page also shows how many of each drink have gone out, and the score from approved reviews.
async function getPublicMenu() {
  const [menu, counts, rating] = await Promise.all([
    getMenu(),
    sql(`SELECT drink, count(*)::int AS n FROM orders WHERE status <> 'cancelled' GROUP BY drink`),
    sql(`SELECT count(*)::int AS n, avg(stars)::float AS avg FROM orders WHERE review_state = 'approved'`),
  ]);
  return { ...menu, open: menu.open && !menu.closed && !menu.opensAt, counts: Object.fromEntries(counts.map((c) => [c.drink, c.n])), rating: rating[0] };
}

async function getReviews() {
  const [tally, reviews] = await Promise.all([
    sql(`SELECT stars, count(*)::int AS n FROM orders WHERE review_state = 'approved' GROUP BY stars`),
    sql(`SELECT name, drink, flavor, stars, review AS text, (extract(epoch FROM reviewed_at) * 1000)::float8 AS at FROM orders
      WHERE review_state = 'approved' ORDER BY reviewed_at DESC LIMIT 100`),
  ]);
  return { tally: Object.fromEntries(tally.map((t) => [t.stars, t.n])), reviews };
}

async function saveReview(req, id) {
  const b = await readBody(req);
  if (!b || !Number.isInteger(b.stars) || b.stars < 1 || b.stars > 5) return fail(400, 'Pick a star rating first.');
  const text = String(b.text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if ([...text].length > 280) return fail(400, 'That review is a little long. Keep it under 280 characters.');
  const rows = await sql(
    `UPDATE orders SET stars = $2, review = $3, reviewed_at = now(), review_state = 'pending'
      WHERE id = $1 AND status = 'done' AND review_state IS NULL RETURNING id`, [id, b.stars, text]);
  if (rows.length) return json(await getOrder(id), 201);
  const order = await getOrder(id);
  if (order?.reviewed) return json(order); // a retry of a review that already landed
  return order ? fail(409, 'You can leave a review once your drink is picked up.') : fail(404, 'Order not found');
}

async function setReview(req, id) {
  const { state } = (await readBody(req)) ?? {};
  if (!['approved', 'declined'].includes(state)) return fail(400, 'Bad review state');
  const rows = await sql('UPDATE orders SET review_state = $2 WHERE id = $1 AND review_state IS NOT NULL RETURNING id', [id, state]);
  return rows.length ? json(await getBoard()) : fail(404, 'Review not found');
}

async function getOrder(id) {
  const rows = await sql(
    `SELECT o.id, o.drink, o.flavor, o.name, o.status, o.push IS NOT NULL AS push,
       o.review_state IS NOT NULL AS reviewed,
       (SELECT count(*)::int FROM orders p
         WHERE p.status IN ('new','making') AND p.seq < o.seq AND p.created_at > now() - interval '18 hours') AS ahead
     FROM orders o WHERE o.id = $1`, [id]);
  return rows[0];
}

async function createOrder(req) {
  const b = await readBody(req);
  if (!b || !UUID.test(b.id ?? '')) return fail(400, 'That order got scrambled. Try again.');
  const name = String(b.name ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!name) return fail(400, 'We need a name for the cup.');
  if ([...name].length > 24) return fail(400, 'That name is too long for the cup.');
  if (!Object.hasOwn(DRINKS, b.drink)) return fail(400, 'That drink is not on the menu.');
  const flavor = b.flavor ?? null;
  if (flavor !== null && (b.drink !== 'latte' || !FLAVORS.includes(flavor))) return fail(400, 'That flavor is not on the menu.');

  // The browser picks the id, so a retried request returns the same order instead of making a second one.
  const existing = await getOrder(b.id);
  if (existing) return json(existing);
  const menu = await getMenu();
  if (menu.closed) return fail(409, 'The bar just closed for the day.');
  if (menu.opensAt) return fail(409, "Orders aren't open yet. Hang tight.");
  if (!menu.open) return fail(409, 'The bar is taking a break. Try again in a bit.');
  if (menu.soldOut.includes(b.drink)) return fail(409, `${DRINKS[b.drink]} just sold out.`);
  const rows = await sql(
    `SELECT count(*)::int AS n FROM orders WHERE status IN ('new','making') AND created_at > now() - interval '18 hours'`);
  if (rows[0].n >= MAX_ACTIVE) return fail(429, 'The line is out the door. Try again in a few minutes.');
  await sql(
    'INSERT INTO orders (id, drink, flavor, name) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING',
    [b.id, b.drink, flavor, name]);
  return json(await getOrder(b.id), 201);
}

async function savePush(req, id) {
  const s = (await readBody(req))?.subscription;
  let url;
  try { url = new URL(s.endpoint); } catch { return fail(400, 'Bad subscription'); }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname)) return fail(400, 'Unknown push service');
  if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string') return fail(400, 'Bad subscription');
  const rows = await sql(
    `UPDATE orders SET push = $2 WHERE id = $1 AND status IN ('new','making','ready') RETURNING id`,
    [id, JSON.stringify({ endpoint: url.href, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } })]);
  return rows.length ? json({ ok: true }) : fail(404, 'Order not found');
}

async function sendReadyPush(order) {
  if (!order.push) return;
  try {
    await send(order.push, JSON.stringify({
      title: `${order.name}, your drink is ready!`,
      body: `One ${DRINKS[order.drink]}, waiting on the counter.`,
      tag: order.id,
    }), { pub: env.VAPID_PUBLIC, priv: env.VAPID_PRIVATE, sub: env.SITE_URL });
  } catch (err) {
    console.error('push failed', err.message);
  }
}

async function getBoard() {
  const [menu, orders, tally, reviews] = await Promise.all([
    getMenu(),
    sql(`SELECT id, drink, flavor, name, status, push IS NOT NULL AS push,
        extract(epoch FROM now() - created_at)::int AS age
      FROM orders WHERE status IN ('new','making','ready') AND created_at > now() - interval '18 hours' ORDER BY seq`),
    sql(`SELECT count(*)::int AS n FROM orders WHERE status IN ('ready','done') AND created_at > now() - interval '18 hours'`),
    sql(`SELECT id, name, drink, flavor, stars, review AS text, review_state AS state FROM orders
      WHERE review_state IS NOT NULL ORDER BY review_state = 'pending' DESC, reviewed_at DESC LIMIT 60`),
  ]);
  return { ...menu, orders, served: tally[0].n, reviews };
}

async function setStatus(req, id) {
  const { status } = (await readBody(req)) ?? {};
  if (!STATUSES.includes(status)) return fail(400, 'Bad status');
  const rows = await sql(
    `UPDATE orders o SET status = $2, updated_at = now()
       FROM (SELECT id, status AS was FROM orders WHERE id = $1 FOR UPDATE) old
      WHERE o.id = old.id RETURNING o.id, o.name, o.drink, o.push, old.was`, [id, status]);
  if (!rows[0]) return fail(404, 'Order not found');
  if (status === 'ready' && rows[0].was !== 'ready') await sendReadyPush(rows[0]);
  return json(await getBoard());
}

async function setSettings(req) {
  const b = (await readBody(req)) ?? {};
  if (typeof b.open !== 'boolean' || !Array.isArray(b.soldOut) || !b.soldOut.every((d) => Object.hasOwn(DRINKS, d)))
    return fail(400, 'Bad settings');
  if (b.closed !== undefined && typeof b.closed !== 'boolean') return fail(400, 'Bad settings');
  const at = b.opensAt;
  if (at != null && !(Number.isFinite(at) && at < Date.now() + 8 * 864e5)) return fail(400, 'Pick an opening time in the next week.');
  // Fields left out keep their current value.
  await sql(`UPDATE settings SET open = $1, sold_out = $2, closed = COALESCE($3::boolean, closed),
      opens_at = CASE WHEN $4::boolean THEN to_timestamp($5::float8 / 1000) ELSE opens_at END WHERE id = 1`,
    [String(b.open), `{${[...new Set(b.soldOut)]}}`, b.closed === undefined ? null : String(b.closed), String(at !== undefined), at == null ? null : String(at)]);
  return json(await getBoard());
}

async function route(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const parts = new URL(req.url).pathname.split('/').filter(Boolean);
  const at = `${req.method} ${parts[0] ?? ''}`;

  if (at === 'GET menu') return json(await getPublicMenu());
  if (at === 'GET reviews') return json(await getReviews());
  if (at === 'POST orders' && parts.length === 1) return createOrder(req);
  if (parts[0] === 'orders' && UUID.test(parts[1] ?? '')) {
    if (req.method === 'GET' && parts.length === 2) {
      const o = await getOrder(parts[1]);
      return o ? json(o) : fail(404, 'Order not found');
    }
    if (req.method === 'POST' && parts[2] === 'push') return savePush(req, parts[1]);
    if (req.method === 'POST' && parts[2] === 'review') return saveReview(req, parts[1]);
  }
  if (parts[0] === 'board') {
    if (!isBarista(req)) return fail(401, 'Baristas only');
    if (req.method === 'GET' && parts.length === 1) return json(await getBoard());
    if (req.method === 'POST' && parts[1] === 'settings') return setSettings(req);
    if (req.method === 'POST' && parts[1] === 'orders' && UUID.test(parts[2] ?? '')) return setStatus(req, parts[2]);
    if (req.method === 'POST' && parts[1] === 'reviews' && UUID.test(parts[2] ?? '')) return setReview(req, parts[2]);
  }
  return fail(404, 'Not found');
}

const handler = {
  async fetch(req) {
    try { return await route(req); } catch (err) {
      console.error(err);
      return fail(500, 'The machine hiccuped. Try again.');
    }
  },
};
export default handler;
