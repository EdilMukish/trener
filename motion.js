// Плавные переходы после нажатий. Браузер снимает прежний вид и растворяет его в новом:
// что не изменилось, стоит на месте. Где View Transitions нет, экран меняется сразу.
// Как выглядит переход, задано в style.css («Переходы после нажатий»).
export const canSmooth = () => !!document.startViewTransition && !document.hidden;

let running = null; // переход, который идёт сейчас
// update обязан менять экран сразу (без await). Обещание выполняется, когда экран уже новый.
export function smooth(update) {
  // Направление (вперёд или назад) задаёт только смена экрана, прошлое здесь не должно остаться.
  delete document.documentElement.dataset.nav;
  if (!canSmooth()) { update(); return Promise.resolve(); }
  const t = document.startViewTransition(update);
  running = t;
  t.ready.catch(() => {}); // переход пропущен (нажали ещё раз): экран всё равно обновится
  t.finished.finally(() => { if (running === t) running = null; });
  return t.updateCallbackDone;
}

// Пока идёт переход, браузер не отдаёт нажатия странице. Поэтому касание сразу его прерывает,
// а нажатие доходит до кнопки под пальцем: быстрые нажатия подряд не теряются.
let cut = false;
document.addEventListener('pointerdown', () => { cut = !!running; running?.skipTransition(); }, true);
document.addEventListener('click', (e) => {
  if (!cut) return;
  cut = false;
  // Мышь: кнопку нажали поверх перехода, и клик достался всей странице. Отдаём его кнопке.
  if (e.target !== document.documentElement) return;
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('button, a, summary, label, input, select, textarea');
  hit?.focus({ preventScroll: true }); // поле тоже должно получить курсор
  hit?.click();
}, true);

// Проявить то, что сменилось внутри открытого окна. Экран меняется сразу, поэтому порядок не путается.
export function fadeIn(el) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 100 : 200, easing: 'ease' });
}

// Раскрытие и сворачивание карточек (<details>) тем же растворением.
document.addEventListener('click', (e) => {
  const summary = e.target.closest?.('summary');
  if (!summary || e.defaultPrevented || !canSmooth()) return;
  const own = e.target.closest('a, button, input, select, textarea, label');
  if (own && summary.contains(own)) return; // кнопка внутри заголовка работает сама
  const box = summary.parentElement;
  if (box.tagName !== 'DETAILS') return;
  e.preventDefault();
  smooth(() => { box.open = !box.open; });
});
