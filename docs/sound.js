// Browsers only allow sound after a tap, so we warm the audio up on the first one.
let ctx;
export function unlockSound() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* no audio here */ }
  return ctx;
}
export const soundOn = () => ctx?.state === 'running';
function note(freq, at, len = 0.5, gain = 0.28) {
  for (const [mult, vol] of [[1, 1], [2.76, 0.22], [5.4, 0.07]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + len + 0.05);
  }
}
export function chime() {
  if (!ctx) return;
  ctx.resume?.();
  for (let r = 0; r < 3; r++) [659, 784, 988, 1319].forEach((f, i) => note(f, r * 1.3 + i * 0.12, 0.7));
}
export function bell() {
  if (!ctx) return;
  note(1568, 0, 0.9, 0.3); note(2093, 0.14, 1.1, 0.3);
}
