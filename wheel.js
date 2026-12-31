// Колесо выбора чисел, как в айфоне. Только на сенсорных экранах: вместо клавиатуры снизу
// выезжают колёса всех чисел одного упражнения. На компьютере поля остаются обычными.

const ITEM = 44; // высота строки колеса, та же, что в style.css
const TOP = { Секунды: 600, Минуты: 180, Метры: 500, Шаги: 500 }; // повторам хватает сотни

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const show = (n) => (n === null ? '—' : String(n).replace('.', ','));
const parse = (s) => { const t = String(s ?? '').trim().replace(',', '.'); return t ? Number(t) : null; };

function el(tag, props, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...kids.flat().filter((x) => x !== null && x !== undefined));
  return node;
}

// null в начале колеса значит «не указано».
function valuesOf(field, extra) {
  const step = field.kind === 'weight' ? 0.5 : 1;
  const max = field.kind === 'weight' ? 300 : field.kind === 'reps' ? TOP[field.label] || 100 : 10;
  const list = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  // 1,25 кг, набранные вручную, тоже должны быть в колесе. Запас и боль только целые.
  if (field.kind === 'weight' || field.kind === 'reps') {
    for (const n of extra) if (Number.isFinite(n) && n >= 0 && !list.includes(n)) list.push(n);
  }
  return [null, ...list.sort((a, b) => a - b)];
}

let seq = 0;

function openWheel(title, fields, tapped) {
  const id = ++seq;
  const cols = fields.map((f, c) => {
    const start = f.el.value;
    const now = parse(start);
    // Пустое поле: колесо встаёт на план или прошлый раз, но в поле это попадёт только по «Готово».
    const hint = now === null && Number.isFinite(parse(f.suggest)) ? parse(f.suggest) : null;
    const values = valuesOf(f, [now, hint]);
    const items = values.map((v, i) => el('div', { class: 'wheel__item', role: 'option', id: `wheel${id}-${c}-${i}`, 'aria-selected': 'false', 'aria-label': v === null ? 'не указано' : null }, show(v)));
    const list = el('div', { class: 'wheel__col', role: 'listbox', tabindex: '0', 'aria-label': f.label }, items);
    return { f, start, hint, values, items, list, at: -1, home: Math.max(0, values.indexOf(now ?? hint)), touched: false, raf: 0, timer: 0 };
  });
  let last = cols[tapped], closed = false;

  const index = (col) => Math.max(0, Math.min(col.values.length - 1, Math.round(col.list.scrollTop / ITEM)));
  const write = (col, text) => {
    if (col.f.el.value === text) return;
    col.f.el.value = text;
    col.f.el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const take = (col) => { const v = col.values[index(col)]; write(col, v === null ? '' : show(v)); };
  // Строка в середине выбрана; соседние бледнее и отворачиваются, как на барабане.
  const paint = (col) => {
    const mid = col.list.scrollTop / ITEM;
    const at = index(col);
    if (at !== col.at) {
      col.items[col.at]?.classList.remove('is-on');
      col.items[col.at]?.setAttribute('aria-selected', 'false');
      col.items[at].classList.add('is-on');
      col.items[at].setAttribute('aria-selected', 'true');
      col.list.setAttribute('aria-activedescendant', col.items[at].id);
      col.at = at;
    }
    const flat = calm();
    for (let i = Math.max(0, Math.floor(mid) - 4); i <= Math.min(col.items.length - 1, Math.ceil(mid) + 4); i++) {
      const d = i - mid;
      col.items[i].style.opacity = String(Math.max(0.2, 1 - Math.abs(d) * 0.3));
      col.items[i].style.transform = flat ? '' : `rotateX(${Math.max(-70, Math.min(70, -d * 22))}deg)`;
    }
  };
  const roll = (col, i) => col.list.scrollTo({ top: i * ITEM, behavior: calm() ? 'auto' : 'smooth' });

  // how: cancel — вернуть как было; done — взять и то, на чём колесо стоит само; out и type — только тронутое.
  const close = (how) => {
    if (closed) return;
    closed = true;
    removeEventListener('hashchange', leave);
    for (const col of cols) {
      clearTimeout(col.timer);
      cancelAnimationFrame(col.raf);
      if (how === 'cancel') write(col, col.start);
      else if (col.touched || (how === 'done' && col.start === '' && col.values[index(col)] !== null)) take(col);
    }
    Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, y);
    if (how !== 'type') fields[tapped].el.focus({ preventScroll: true });
    wrap.classList.add('is-closing');
    box.inert = true;
    setTimeout(() => wrap.remove(), 200);
  };
  const leave = () => close('out');
  // Клавиатуру iOS открывает только прямо по нажатию, поэтому фокус ставим сразу.
  const type = () => {
    const input = last.f.el;
    close('type');
    input.blur();
    input.readOnly = false;
    input.setAttribute('inputmode', input.dataset.mode);
    input.focus({ preventScroll: true });
    input.addEventListener('blur', () => { input.readOnly = true; input.setAttribute('inputmode', 'none'); }, { once: true });
  };

  const btn = (cls, text, onclick) => el('button', { type: 'button', class: cls, onclick }, text);
  const box = el('div', { class: 'sheet__box wheel' },
    el('div', { class: 'wheel__head' },
      btn('btn btn--ghost btn--small', 'Отмена', () => close('cancel')),
      el('h2', { class: 'wheel__title' }, title),
      btn('btn btn--primary btn--small', 'Готово', () => close('done'))),
    el('div', { class: 'wheel__labels', 'aria-hidden': 'true' }, cols.map((col) => el('div', {}, el('span', {}, col.f.label), col.hint === null ? null : el('small', {}, col.f.from)))),
    el('div', { class: 'wheel__cols' }, el('div', { class: 'wheel__band', 'aria-hidden': 'true' }), cols.map((col) => col.list)),
    btn('btn btn--ghost btn--small wheel__type', 'Набрать вручную', type));
  const wrap = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, box);

  for (const col of cols) {
    const mine = () => { col.touched = true; last = col; };
    col.list.addEventListener('pointerdown', mine);
    col.list.addEventListener('wheel', mine, { passive: true });
    col.list.addEventListener('scroll', () => {
      col.raf ||= requestAnimationFrame(() => { col.raf = 0; paint(col); });
      clearTimeout(col.timer);
      col.timer = setTimeout(() => { if (col.touched) take(col); }, 120);
    }, { passive: true });
    col.list.addEventListener('click', (e) => { const i = col.items.indexOf(e.target); if (i >= 0) roll(col, i); });
    col.list.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); return close('done'); }
      const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10, Home: -col.values.length, End: col.values.length }[e.key];
      if (!step) return;
      e.preventDefault();
      mine();
      col.list.scrollTop = Math.max(0, Math.min(col.values.length - 1, index(col) + step)) * ITEM;
    });
  }

  wrap.addEventListener('click', (e) => { if (e.target === wrap) close('out'); });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return close('cancel');
    if (e.key !== 'Tab') return;
    const stops = [...box.querySelectorAll('button, [tabindex="0"]')];
    const next = stops.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1);
    if (next < 0 || next >= stops.length) { e.preventDefault(); stops[(next + stops.length) % stops.length].focus(); }
  });
  // Касание вне колёс не должно листать страницу под шторкой.
  wrap.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.wheel__col')) e.preventDefault(); }, { passive: false });

  const y = window.scrollY;
  document.body.append(wrap);
  Object.assign(document.body.style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%' });
  for (const col of cols) { col.list.scrollTop = col.home * ITEM; paint(col); }
  cols[tapped].list.focus({ preventScroll: true });
  addEventListener('hashchange', leave);
}

// fields: [{ el, kind: 'weight' | 'reps' | 'rir' | 'pain', label, suggest, from }]
export function wheelFields(title, fields) {
  if (!matchMedia('(pointer: coarse)').matches) return;
  fields.forEach((f, i) => {
    const input = f.el;
    input.dataset.mode = input.getAttribute('inputmode') || 'decimal';
    input.readOnly = true;
    input.setAttribute('inputmode', 'none');
    input.setAttribute('aria-haspopup', 'dialog');
    const open = () => { if (input.readOnly) openWheel(title, fields, i); };
    input.addEventListener('click', open);
    input.addEventListener('keydown', (e) => { if (input.readOnly && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } });
  });
}
