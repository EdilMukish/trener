// Paper Fold: загрузчик «листы» с подписью.
// Original by UI Moments · MIT, Copyright (c) 2026 guanmo-ai. Полный текст лицензии в paperfold.css.

// size — сторона в px; color — любой цвет CSS, без него цвет текста вокруг; duration — один круг в секундах.
// label читает экранный диктор; showLabel: false прячет подпись только с экрана.
export function paperFold({ size = 69, color, duration = 2.4, label = 'Загрузка…', showLabel = true, className = '' } = {}) {
  const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
  const box = el('div', `um-loader ${className}`.trim());
  box.setAttribute('role', 'status');
  const art = el('span', 'um-paper-fold');
  art.setAttribute('aria-hidden', 'true');
  art.style.setProperty('--pf-size', `${size}px`);
  art.style.setProperty('--pf-period', `${duration}s`);
  if (color) art.style.setProperty('--pf-color', color);
  art.append(...['back', 'middle', 'front'].map((x) => el('span', `leaf leaf-${x}`)));
  const text = el('span', showLabel ? 'um-loader__text' : 'um-loader__text um-loader__text--hidden');
  // Сначала пустая область status, потом текст: так экранный диктор его читает.
  setTimeout(() => { text.textContent = label; }, 100);
  box.append(art, text);
  return box;
}
