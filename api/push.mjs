// Web Push without dependencies: RFC 8291 (aes128gcm) encryption + RFC 8292 (VAPID) auth.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = (v) => Buffer.from(v).toString('base64url');
const raw = (v) => Buffer.from(v, 'base64url');
const hkdf = (salt, key, info, len) => Buffer.from(hkdfSync('sha256', key, salt, info, len));

export function encrypt({ p256dh, auth }, text) {
  const ecdh = createECDH('prime256v1');
  const mine = ecdh.generateKeys();
  const theirs = raw(p256dh);
  const salt = randomBytes(16);
  const ikm = hkdf(raw(auth), ecdh.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32);
  const cipher = createCipheriv('aes-128-gcm',
    hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
  const header = Buffer.concat([salt, Buffer.from([0, 0, 16, 0, 65]), mine]);
  return Buffer.concat([header, cipher.update(text), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

export function vapid(endpoint, { pub, priv, sub }) {
  const p = raw(pub);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)), d: priv } });
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub };
  const body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify(claims))}`;
  return `vapid t=${body}.${b64(sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }))}, k=${pub}`;
}

export async function send(sub, text, keys) {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      TTL: '1800', Urgency: 'high', 'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream', Authorization: vapid(sub.endpoint, keys),
    },
    body: encrypt(sub.keys, text),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`push service said ${res.status}`);
}
