// Значки: тонкие линии одной толщины, сетка 24×24. Общие для кабинета и страницы клиента.
export const ICONS = {
  users: 'M9 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM2.5 20c0-3.4 2.8-5.6 6.5-5.6s6.5 2.2 6.5 5.6M15.8 4.3a3.75 3.75 0 0 1 0 6.9M18 14.9c2.1.8 3.5 2.6 3.5 5.1',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z',
  door: 'M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17M14.5 12v.5',
  down: 'M12 5v14M6 13l6 6 6-6', up: 'M12 19V5M6 11l6-6 6 6', x: 'M6 6l12 12M18 6L6 18',
  fill: 'M4 12h14M13 6l6 6-6 6', back: 'M15 6l-6 6 6 6', alert: 'M12 8v5M12 16.5v.5M10.3 3.9 2.6 17.4A2 2 0 0 0 4.3 20.4h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  next: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6', chevDown: 'M6 9l6 6 6-6', check: 'M5 12.5l4.5 4.5L19 7',
  cal: 'M8 3v3M16 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  more: 'M5 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM19 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  book: 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20M8 7h8',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', info: 'M12 11v5M12 8v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  // Где тренируется и кто отмечает.
  dumbbell: 'M6 7a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7ZM15 7a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1V7ZM6 9H3.5v6H6M18 9h2.5v6H18M9 12h6', home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  pullup: 'M3 4h18M6.5 4l3 7h5l3-7M12 6.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 1 0 0-2.6M12 11v5l-2.5 5M12 16l2.5 5',
  phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3ZM11 18h2',
  pencil: 'M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3',
  // Сигналы и состояния.
  checkCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12.5l2.8 2.8L16.5 9.5', xCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9l6 6M15 9l-6 6',
  alertCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7.5v5.5M12 16v.5', bolt: 'M13 3L5 13.5h6L10 21l9-11h-6V3Z',
  trendUp: 'M3 17l6-6 4 4 8-8M15 7h6v6', trendDown: 'M3 7l6 6 4-4 8 8M15 17h6v-6', equal: 'M5 9h14M5 15h14',
  level: 'M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4l8-4.6ZM8.5 13.7 12 10.2l3.5 3.5',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 5M16 6h3a3 3 0 0 1-3 5M12 13v4M10 17h4M8 20h8',
  comment: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-4.5 3.5V17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', send: 'M21 3l-7 18-3.5-7.5L3 10l18-7ZM10.5 13.5L21 3',
  play: 'M7 5l12 7-12 7V5Z', flag: 'M5 21V4M5 4.5h12l-2.5 4 2.5 4H5', hourglass: 'M7 3h10M7 21h10M8 3v4l4 5 4-5V3M8 21v-4l4-5 4 5v4',
  listPlus: 'M4 7h11M4 12h8M4 17h8M18 13v7M14.5 16.5h7', repeat: 'M4 12a8 8 0 0 1 14-5.3M19 3v4.5h-4.5M20 12a8 8 0 0 1-14 5.3M5 21v-4.5h4.5',
  shield: 'M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3ZM12 8.5v6M9 11.5h6',
  // Действия.
  plus: 'M12 5v14M5 12h14', search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5L20 20', archive: 'M4 4h16v5H4V4ZM5.5 9v11h13V9M10 13h4',
  share: 'M12 15V3.5M8 7l4-4 4 4M8 11H6v10h12V11h-2', form: 'M9 3.5h6v3H9v-3ZM9 5H6v16h12V5h-3M9 12h6M9 16h4',
  swap: 'M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5',
};
export function icon(name, label) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico');
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
