import { reducedMotion } from './config.js';
const COLORS = { vanilla: ['#fffdf2', '#ffb31a'], 'brown-sugar': ['#a4532a', '#dd9355'], lavender: ['#7a55e0', '#fff'], matcha: ['#3f7a1d', '#fbf6e3'], latte: ['#fffdf6', '#ff5436'], espresso: ['#ffc629', '#fffdf6'] };
export function confetti(drink, flavor) {
  if (reducedMotion()) return;
  const c = document.querySelector('#confetti'), g = c.getContext('2d'), dpr = Math.min(devicePixelRatio, 2);
  const W = (c.width = innerWidth * dpr), H = (c.height = innerHeight * dpr);
  const colors = COLORS[flavor || drink];
  const bits = Array.from({ length: 130 }, (_, i) => {
    const side = i % 2 ? 1 : -1, a = -Math.PI / 2 - side * (0.15 + Math.random() * 0.65), v = (0.9 + Math.random() * 0.9) * H * 0.021;
    return { x: side > 0 ? 0 : W, y: H * 0.8, vx: Math.abs(Math.cos(a)) * v * side * 0.8, vy: Math.sin(a) * v, r: (6 + Math.random() * 8) * dpr, rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.3, bean: i % 3 !== 0, color: colors[i % colors.length] };
  });
  const start = performance.now();
  let last = start;
  (function frame(now) {
    const k = Math.min((now - last) / 16.7, 3) || 1;
    last = now;
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += H * 0.00034 * k; b.vx *= 0.992 ** k; b.x += b.vx * k; b.y += b.vy * k; b.rot += b.vr * k;
      g.save(); g.translate(b.x, b.y); g.rotate(b.rot);
      g.fillStyle = b.bean ? '#5b2418' : b.color;
      g.beginPath(); g.ellipse(0, 0, b.r, b.r * 0.68, 0, 0, 7); g.fill();
      if (b.bean) { g.strokeStyle = '#e3a56b'; g.lineWidth = b.r * 0.16; g.beginPath(); g.moveTo(-b.r * 0.8, 0); g.bezierCurveTo(-b.r * 0.3, b.r * 0.35, b.r * 0.3, -b.r * 0.35, b.r * 0.8, 0); g.stroke(); }
      g.restore();
    }
    if (now - start < 6000) requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
  })(start);
}
