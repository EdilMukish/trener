// Дуга: каждый отрезок — тренировка недели или неделя цикла. Время идёт слева направо, от лавандового к мятному.
const NS = 'http://www.w3.org/2000/svg';
const LAV = [127, 130, 243], SKY = [74, 152, 222], MINT = [38, 166, 120];
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
// keep < 1 — темнее: на таком фоне белые буквы читаются (4.5:1).
export const spectrum = (t, keep = 1) => `rgb(${mix([11, 16, 48], t < .5 ? mix(LAV, SKY, t * 2) : mix(SKY, MINT, (t - .5) * 2), keep).join(' ')})`;

// segs: [{ t: место на шкале 0..1, state, brk: начало новой группы, thin: разгрузка }]
export function arcSvg(segs, label) {
  const CX = 160, CY = 158, R1 = 127, R2 = 147;
  const n = Math.max(1, segs.length), many = n > 24;
  const BRK = many ? .022 : .02, breaks = segs.filter((s, i) => i && s.brk).length;
  const step = (Math.PI - breaks * BRK) / n, gap = many ? Math.min(.013, step * .32) : .026, r = many ? 1.2 : 3.5;
  const p = (rad, a) => `${(CX + rad * Math.cos(a)).toFixed(2)} ${(CY - rad * Math.sin(a)).toFixed(2)}`;
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); return e; };
  const svg = el('svg', { viewBox: '0 0 320 182', class: 'arc__svg', role: 'img', 'aria-label': label });
  svg.append(el('path', { d: `M ${p(137, Math.PI)} A 137 137 0 0 1 ${p(137, 0)}`, class: 'arc__tray' }));
  let a = Math.PI;
  segs.forEach((s, i) => {
    if (i && s.brk) a -= BRK;
    const lo = (s.thin ? R1 + 5 : R1) + r, hi = (s.thin ? R2 - 5 : R2) - r;
    const a0 = a - gap / 2 - r / 137, a1 = a - step + gap / 2 + r / 137;
    svg.append(el('path', { d: `M ${p(hi, a0)} A ${hi} ${hi} 0 0 1 ${p(hi, a1)} L ${p(lo, a1)} A ${lo} ${lo} 0 0 0 ${p(lo, a0)} Z`, class: `arc__seg is-${s.state}`, style: `--c:${spectrum(s.t)};--i:${i / n}`, 'stroke-width': 2 * r }));
    a -= step;
  });
  return svg;
}
