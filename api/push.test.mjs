// Decrypts our payload with the reference library to prove the encryption is right.
import { createRequire } from 'node:module'; import { createECDH, createPublicKey, verify, randomBytes } from 'node:crypto';
import { encrypt, vapid } from './push.mjs';
const require = createRequire(import.meta.url); const ece = require('http_ece'); const wp = require('web-push');
const ua = createECDH('prime256v1'); ua.generateKeys(); const auth = randomBytes(16).toString('base64url');
const msg = JSON.stringify({ title: 'Zoë ☕ ready' });
const out = ece.decrypt(encrypt({ p256dh: ua.getPublicKey('base64url'), auth }, msg), { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString();
if (out !== msg) throw new Error('decrypt mismatch: ' + out);
const k = wp.generateVAPIDKeys(); const h = vapid('https://fcm.googleapis.com/fcm/send/x', { pub: k.publicKey, priv: k.privateKey, sub: 'https://example.com/' });
const [a, b, c] = h.match(/t=([^,]+)/)[1].split('.'); const p = Buffer.from(k.publicKey, 'base64url');
const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') } });
if (!verify('sha256', Buffer.from(`${a}.${b}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(c, 'base64url'))) throw new Error('bad jwt');
console.log('push crypto ok');
