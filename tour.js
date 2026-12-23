// Тренажёр: затемняет экран, подсвечивает одну настоящую кнопку и ждёт, пока её нажмут.
// Шаг: { find: () => элемент, text, done?: () => bool, enter?: (el) => void, next?: true }
//   done — шаг пройден, когда на экране случилось нужное; без done шаг проходят нажатием на подсвеченное;
//   next — показать, а не нажать: дальше ведёт кнопка в подсказке, сам элемент не работает.
const GAP = 12, PAD = 6;
const el = (tag, cls, text) => { const x = document.createElement(tag); x.className = cls; if (text) x.textContent = text; return x; };

export function runTour(steps, { onDone, onExit, exitText = 'Выйти' }) {
  const spot = el('div', 'tour__spot');
  const bubble = el('div', 'tour__bubble');
  const layer = el('div', 'tour');
  const text = el('p', 'tour__text');
  const count = el('span', 'tour__count num');
  const exit = el('button', 'btn btn--ghost btn--small', exitText);
  const next = el('button', 'btn btn--primary btn--small', 'Дальше');
  const foot = el('div', 'tour__foot');
  text.setAttribute('role', 'status');
  exit.type = next.type = 'button';
  foot.append(count, exit, next);
  bubble.append(text, foot);
  layer.append(spot, bubble);
  document.body.append(layer);

  let i = -1, target = null, raf = 0, over = false, scrolled = 0;
  const step = () => steps[i];

  function stop() {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    for (const t of BLOCK) document.removeEventListener(t, guard, true);
    document.removeEventListener('keydown', keys, true);
    layer.remove();
  }
  function advance() {
    i += 1; target = null;
    layer.classList.remove('is-on');
    if (i >= steps.length) { stop(); onDone?.(); return; }
    text.textContent = step().text;
    count.textContent = `${i + 1} из ${steps.length}`;
    next.hidden = !step().next;
    exit.hidden = !!step().next && i === steps.length - 1;
    next.textContent = i === steps.length - 1 ? 'Понятно' : 'Дальше';
  }

  // Работает только подсвеченное и сама подсказка. Прокрутку пальцем не трогаем.
  const BLOCK = ['click', 'pointerdown', 'mousedown', 'touchstart'];
  function guard(e) {
    if (bubble.contains(e.target)) return;
    if (target?.contains(e.target) && !step().next) {
      if (e.type === 'click' && !step().done) { const at = i; setTimeout(() => { if (!over && i === at) advance(); }, 0); }
      return;
    }
    e.stopImmediatePropagation();
    if (e.type === 'click' || e.type === 'mousedown') e.preventDefault();
  }
  function keys(e) {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); exit.click(); return; }
    if (e.key !== 'Tab') return;
    // Tab ходит между подсвеченной кнопкой и подсказкой.
    const ring = [step().next ? null : target, ...foot.querySelectorAll('button:not([hidden])')].filter(Boolean);
    e.stopImmediatePropagation(); e.preventDefault();
    const at = ring.indexOf(document.activeElement);
    ring[(at + (e.shiftKey ? -1 : 1) + ring.length) % ring.length]?.focus();
  }

  function frame() {
    if (over) return;
    raf = requestAnimationFrame(frame);
    if (step().done?.()) { advance(); return; }
    const found = step().find();
    if (!found) { target = null; layer.classList.remove('is-on'); return; }
    if (found !== target) {
      const fresh = !target;
      target = found;
      if (fresh) step().enter?.(found);
      const b = found.getBoundingClientRect();
      if (b.top < 80 || b.bottom > innerHeight - 160) { found.scrollIntoView({ block: 'center' }); scrolled = performance.now(); }
      (step().next ? next : found).focus({ preventScroll: true });
    }
    let r = found.getBoundingClientRect();
    // Закрытая шторка возвращает прежнюю прокрутку, и цель может оказаться за экраном: подтягиваем её снова.
    if ((r.bottom < 0 || r.top > innerHeight) && performance.now() - scrolled > 400) {
      found.scrollIntoView({ block: 'center' }); scrolled = performance.now(); r = found.getBoundingClientRect();
    }
    Object.assign(spot.style, { left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px` });
    const w = bubble.offsetWidth, tall = bubble.offsetHeight;
    const below = r.bottom + PAD + GAP;
    const y = below + tall < innerHeight - GAP ? below : Math.max(GAP, r.top - PAD - GAP - tall);
    const x = Math.min(Math.max(GAP, r.left + r.width / 2 - w / 2), innerWidth - w - GAP);
    Object.assign(bubble.style, { left: `${x}px`, top: `${y}px` });
    layer.classList.add('is-on');
  }

  exit.onclick = () => { stop(); onExit?.(); };
  next.onclick = () => advance();
  for (const t of BLOCK) document.addEventListener(t, guard, true);
  document.addEventListener('keydown', keys, true);
  advance();
  frame();
  return stop;
}
