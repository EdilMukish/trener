// Кабинет тренера.
import {
  WEEKS, MESO_WEEKS, WORKOUTS, PLACES, FLAGS, FMS_TESTS, CLIENT_FORMATS, formatOf, placeOf, selfLogs,
  isoDate, fmtDay, toDate, addDays, weekInfo, mesoOf, wimOf, weekStart, mesoInfo, weekMeta,
  planFor, fillWeight, fmtPlan, fmtWeight, targetReps, weightHint, fmsResult, activeFlags, rowWarnings, parqStatus,
  LEVELS, levelName, levelNum, levelOrder, equipOf, equipList, MUSCLES, exMatch, exerciseTrends, attendance, FLAT, strengthSince, planProgress, weekBoard, nextStep, dayFull, fmtLong, fmtRange, clientStatus, shortName, rowsFor, workoutsWithRows, daysBetween,
  PICK_NAME, isPlaceholder, isUnload, nextWorkout, trainingDays, weekday, dayName, inCycle, nextCycle, repsUnit, trainerContact, periodization, planFact, FOOD_GOALS, FOOD_ACTIVITY, FOOD_NUMBERS, foodDefaults, foodCalc, foodGap, foodTips, plural, repRange, chatLink,
} from './logic.js';
import { GOAL_KINDS, goalOf, goalTitle, goalState, goalPoints, fmtGoal, fmtSet, unitOf, lower, recordList, recordNote, pathWeeks, dayResult, praiseOf, praiseText } from './path.js';
import { TEAM_MIN, TEAM_MAX, gameOf, pastTally, points as pointsText, leftText, mondayOf, mateWeek, standing, teamText, mateNames } from './game.js';
import { icon } from './icons.js';
import { PREP_KINDS, prepFor, prepOptions, prepWarn, insertPrep } from './prep.js';
import { demoApi } from './demo.js';
import { runTour } from './tour.js';
import { smooth, fadeIn } from './motion.js';
import { arcSvg, spectrum } from './arc.js';
import { paperFold } from './paperfold.js';
import { nameEn, nameRu, youtubeSearch, nameHas, norm } from './names-en.js';

const APP_VERSION = 'v77'; // менять вместе с VERSION в api/_lib.js
const PW_KEY = 'trener.pw';
const DEMO = new URLSearchParams(location.search).has('demo');

const PARQ = [
  'Говорил ли врач, что у вас есть заболевание сердца и заниматься можно только по его рекомендации?',
  'Бывают ли боли в груди во время физической нагрузки?',
  'Были ли боли в груди в покое в течение последнего месяца?',
  'Бывают ли головокружения или потеря сознания?',
  'Есть ли проблемы с костями или суставами, которые ухудшаются от нагрузки?',
  'Назначал ли врач лекарства от давления или сердца?',
  'Есть ли другая причина, по которой вам не следует заниматься (беременность, недавняя операция и т. п.)?',
];

const S = {
  pw: localStorage.getItem(PW_KEY) || '',
  data: null,
  q: '',
  showArchived: false,
  fmt: '',          // фильтр по формату на главной
  tab: {},          // вкладка по клиенту
  meso: {},         // открытый мезоцикл по клиенту
  prepOpen: new Set(), // раскрытые разминки и заминки
  macroWeek: {},    // выбранная неделя на графике макроцикла
  macroMore: false, // раскрыта таблица макроцикла
  logSel: {},       // выбор недели/тренировки в журнале
  day: '',          // выбранный день в «Неделе» на главной
  fold: {},         // развёрнутые строки в списке этого дня
  attn: false,      // на главной только те, кто требует внимания
  libQ: '',
  libPattern: '', libPlace: '', libLevel: '', libEquip: '', libMuscle: '',
};

const $ = (s) => document.querySelector(s);

// ---------- DOM ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'selected') el.selected = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const markLanes = () => h('span', { class: 'mark__lanes', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

// Инициалы вместо фото: «Айгерим Сапарова» → «АС».
const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase();
// Свой цвет клиента по номеру его записи. Без номера (список дня) цвет кружка показывает состояние.
const tint = (id) => [...String(id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % 6;
const avatar = (name, cls = '', id = '') => h('span', { class: `av${cls ? ` ${cls}` : ''}${id ? ` av--c${tint(id)}` : ''}`, 'aria-hidden': 'true', text: initials(name) });

// Значок вместо слова. Для скринридера и подсказки мышью слова остаются.
const sig = (name, label, text = null, cls = '') => h('span', { class: `sig${cls ? ` ${cls}` : ''}`, role: 'img', 'aria-label': label, 'data-tip': label },
  icon(name), text === null ? null : h('span', { text }));
const FMT_ICON = { gym: 'dumbbell', home: 'home', outdoor: 'pullup' };
const PLACE_ICON = { Зал: 'dumbbell', Дом: 'home', Площадка: 'pullup' };
const STEP_ICON = { parq: 'shield', pain: 'bolt', meso: 'listPlus', regress: 'trendDown', program: 'listPlus', date: 'cal', send: 'send', write: 'comment', note: 'comment', prep: 'listPlus', restart: 'repeat', ok: 'checkCircle', wait: 'hourglass' };

// Сигнал коротко: значок говорит, о чём он, словами остаётся то, что значком не скажешь.
function signal(a) {
  switch (a.kind) {
    case 'parq': return ['shield', 'нужен допуск врача'];
    case 'meso': return ['listPlus', `МЦ${a.meso} без программы`];
    case 'idle': return ['clock', a.days === null ? (a.self ? 'отметок пока нет' : 'тренировок не было') : `${a.days} дн. ${a.self ? 'без отметок' : 'без тренировок'}`];
    case 'pain': return ['bolt', `боль 4+, ${a.n} ${plural(a.n, 'раз', 'раза', 'раз')}`];
    case 'regress': return ['trendDown', a.names];
    case 'note': return ['comment', `«${a.said}»${a.more ? ` +${a.more}` : ''}`];
    case 'prep': return ['listPlus', `пора готовить МЦ${a.meso}`];
    case 'finished': return ['flag', '12 недель пройдены'];
    case 'program': return ['listPlus', 'программы нет'];
    case 'send': return ['send', 'программа не отправлена'];
    default: return ['info', a.text];
  }
}

// После «из N»: 1 и 21 — «тренировки», остальное — «тренировок».
const ofWorkouts = (n) => plural(n, 'тренировки', 'тренировок', 'тренировок');

// 12 недель столбиками: высота — доля сделанных тренировок, оранжевая — текущая неделя.
function weekBars(pp, cls = '') {
  const label = pp.started ? `Неделя ${Math.min(pp.week, WEEKS)} из ${WEEKS}, сделано ${pp.done} из ${pp.due} ${ofWorkouts(pp.due)}` : 'Программа ещё не началась';
  const tip = (w) => (w.state === 'next' ? 'впереди' : w.state === 'blank' || w.state === 'miss' ? 'записей нет' : `${w.fact} из ${w.plan}`);
  const flat = pp.weeks.every((w) => w.state === 'next' || w.state === 'blank');
  return h('div', { class: `wk${cls}${flat ? ' wk--flat' : ''}`, role: 'img', 'aria-label': label }, pp.weeks.map((w, i) => h('i', {
    class: `is-${w.state} is-m${mesoOf(w.week)}${w.unload ? ' is-unload' : ''}`,
    style: `--i:${i};--r:${w.ratio}`,
    title: `Неделя ${w.week}${w.unload ? ', разгрузка' : ''}: ${tip(w)}`,
  })));
}

const chip = (text, tone = '', ic = null, label = null) => (!tone || tone === 'muted' || tone === 'strong'
  // Обычная подпись — серый текст; пилюля только у статусов, где цвет что-то значит.
  ? h('span', { class: `meta${tone === 'strong' ? ' meta--strong' : ''}`, text })
  : h('span', { class: `chip chip--${tone}`, role: ic ? 'img' : null, 'aria-label': ic ? label : null, 'data-tip': ic ? label : null }, ic ? icon(ic) : null, text));
// Уровень упражнения: столбики и слово. Без цвета: жёлтый и красный в кабинете значат «проблема».
const levelTag = (n) => h('span', { class: 'lvl' },
  h('span', { class: 'lvl__bars', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i <= n ? 'is-on' : null }))), levelName(n));
const LEVEL_OPTIONS = LEVELS.map((t, i) => [String(i + 1), t]);
// Кнопка-иконка: квадрат 44×44, имя для скринридера и подсказка при наведении и фокусе с клавиатуры.
function iconBtn(label, ic, onclick, props = {}) {
  return h('button', { type: 'button', class: 'icon', 'aria-label': label, 'data-tip': label, onclick, ...props }, icon(ic));
}
// Одна подсказка на всё приложение: [data-tip] показывает её при наведении мышью и при фокусе с клавиатуры.
(() => {
  const tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
  document.body.append(tip);
  let cur = null;
  const show = (el) => {
    cur = el;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect(); const t = tip.getBoundingClientRect();
    const x = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8);
    const below = r.top - t.height - 8 < 8;
    tip.style.left = `${x}px`;
    tip.style.top = `${below ? r.bottom + 8 : r.top - t.height - 8}px`;
  };
  const hide = () => { cur = null; tip.hidden = true; };
  document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-tip]'); if (e.pointerType === 'mouse' && el && el !== cur) show(el); });
  document.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip]'); if (el?.matches(':focus-visible')) show(el); });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  addEventListener('scroll', hide, { passive: true, capture: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) hide(); });
})();
function field(label, input) { return h('label', { class: 'field' }, h('span', { text: label }), input); }
// Проверка полей: пока человек печатает, молчим; проверяем, когда он ушёл из поля;
// ошибку убираем с первой правки. Кнопки отправки не блокируем: по нажатию ведём к первой ошибке.
let errSeq = 0;
function markInvalid(el, msg) {
  clearInvalid(el);
  const id = `ferr${++errSeq}`;
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', id);
  (el.closest('.field') || el.parentElement).append(h('span', { class: 'field__err', id, role: 'alert', text: msg }));
}
function clearInvalid(el) {
  if (el.getAttribute('aria-invalid') !== 'true') return;
  el.removeAttribute('aria-invalid');
  document.getElementById(el.getAttribute('aria-describedby'))?.remove();
  el.removeAttribute('aria-describedby');
}
function guard(el, check) { // check(value) → текст ошибки или ''
  el.addEventListener('blur', () => { const m = check(el.value); if (m) markInvalid(el, m); });
  el.addEventListener('input', () => clearInvalid(el));
  el.check = () => { const m = check(el.value); if (m) markInvalid(el, m); return !m; };
  return el;
}
// Проверить поля по нажатию «Сохранить»: true — всё в порядке, иначе фокус на первую ошибку.
function checkFields(els) {
  const bad = els.filter((el) => !el.check());
  if (bad[0]) { bad[0].scrollIntoView({ block: 'center', behavior: scrollMode() }); bad[0].focus({ preventScroll: true }); }
  return !bad.length;
}
// В повторах один подход: «10/10/8» объясняем, а не называем ошибкой в числе.
const repsErr = (v) => (numErr(v) ? 'Одно число: лучший подход' : '');
function numErr(v, mode = 'decimal') {
  const t = String(v ?? '').trim();
  if (!t) return '';
  const n = Number(t.replace(',', '.'));
  if (Number.isFinite(n) && n >= 0) return '';
  return mode === 'numeric' ? 'Впиши число цифрами, например 29' : 'Впиши число, например 72,5';
}
// «Запас» и «Боль» в базе целые числа: «1,5» не сохранится, поэтому говорим об этом у поля.
function wholeErr(v) {
  const t = String(v ?? '').trim().replace(',', '.');
  return !t || (Number.isInteger(Number(t)) && Number(t) >= 0 && Number(t) <= 10) ? '' : 'Целое от 0 до 10';
}
function input(value, on, { requiredMsg, ...props } = {}) {
  if (props.type === 'date') { const { type, ...rest } = props; return dateInput(value, on, rest); }
  const numeric = props.inputmode === 'decimal' || props.inputmode === 'numeric';
  const el = h('input', { class: 'input', value: value ?? '', onchange: (e) => { if (numeric && numErr(e.target.value)) return; on(e.target.value); }, ...props });
  if (requiredMsg) guard(el, (v) => (String(v).trim() ? '' : requiredMsg));
  else if (numeric) guard(el, (v) => numErr(v, props.inputmode));
  return el;
}
// ---------- Телефон с кодом страны ----------
// len: цифр в номере без кода; groups: как разбивать при показе.
const PHONE_CODES = [
  { id: 'KZ', code: '7', name: 'Казахстан', len: 10, groups: [3, 3, 2, 2], ex: '701 234 56 78' },
  { id: 'RU', code: '7', name: 'Россия', len: 10, groups: [3, 3, 2, 2], ex: '912 345 67 89' },
  { id: 'KG', code: '996', name: 'Кыргызстан', len: 9, groups: [3, 3, 3], ex: '700 123 456' },
  { id: 'UZ', code: '998', name: 'Узбекистан', len: 9, groups: [2, 3, 2, 2], ex: '90 123 45 67' },
  { id: 'TJ', code: '992', name: 'Таджикистан', len: 9, groups: [2, 3, 2, 2], ex: '90 123 45 67' },
  { id: 'BY', code: '375', name: 'Беларусь', len: 9, groups: [2, 3, 2, 2], ex: '29 123 45 67' },
  { id: 'UA', code: '380', name: 'Украина', len: 9, groups: [2, 3, 2, 2], ex: '50 123 45 67' },
  { id: 'GE', code: '995', name: 'Грузия', len: 9, groups: [3, 2, 2, 2], ex: '555 12 34 56' },
  { id: 'AM', code: '374', name: 'Армения', len: 8, groups: [2, 3, 3], ex: '77 123 456' },
  { id: 'AZ', code: '994', name: 'Азербайджан', len: 9, groups: [2, 3, 2, 2], ex: '50 123 45 67' },
  { id: 'TR', code: '90', name: 'Турция', len: 10, groups: [3, 3, 2, 2], ex: '532 123 45 67' },
  { id: 'AE', code: '971', name: 'ОАЭ', len: 9, groups: [2, 3, 4], ex: '50 123 4567' },
];
const phoneGroups = (digits, groups) => { const out = []; let i = 0; for (const g of groups) { if (i < digits.length) out.push(digits.slice(i, i + g)); i += g; } return out.join(' '); };
// Разбор сохранённого значения: страна и номер без кода. Не номер (например @ник) — оставляем как есть.
function parsePhone(v) {
  const raw = String(v || '').trim();
  const kz = PHONE_CODES[0];
  if (!raw) return { cc: kz, rest: '' };
  if (/[a-zа-яё@]/i.test(raw)) return { cc: kz, rest: raw };
  const d = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) {
    const cc = [...PHONE_CODES].sort((a, b) => b.code.length - a.code.length).find((x) => d.startsWith(x.code));
    if (cc) {
      const rest = d.slice(cc.code.length);
      // +7: 6xx и 7xx — Казахстан, остальное — Россия.
      const real = cc.code === '7' ? (/^[67]/.test(rest) ? PHONE_CODES[0] : PHONE_CODES[1]) : cc;
      return { cc: real, rest: phoneGroups(rest, real.groups) };
    }
  }
  return { cc: kz, rest: raw };
}
function phoneField(value, on) {
  const st = parsePhone(value);
  const id = `ph${++errSeq}`;
  const num = h('input', { class: 'input', id, type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', value: st.rest, placeholder: st.cc.ex });
  const code = h('select', { class: 'select', 'aria-label': 'Код страны', autocomplete: 'tel-country-code' },
    PHONE_CODES.map((x) => h('option', { value: x.id, text: `+${x.code} ${x.name}`, selected: x.id === st.cc.id })));
  const cc = () => PHONE_CODES.find((x) => x.id === code.value);
  // Номер без кода: вставили целиком с кодом или с 8 в начале — срезаем.
  const digits = () => {
    let d = num.value.replace(/\D/g, '');
    const c = cc();
    if (d.length === c.len + c.code.length && d.startsWith(c.code)) d = d.slice(c.code.length);
    else if (c.code === '7' && d.length === 11 && d.startsWith('8')) d = d.slice(1);
    return d;
  };
  guard(num, () => {
    const t = num.value.trim();
    if (!t) return '';
    if (/[a-zа-яё@]/i.test(t)) return `Впиши номер цифрами, например ${cc().ex}`;
    const n = digits().length;
    return n === cc().len ? '' : `В номере ${cc().len} цифр без кода, например ${cc().ex}`;
  });
  const commit = () => {
    if (!num.value.trim()) return on('');
    // Вставили номер с «+» и кодом: страну берём из него.
    if (num.value.trim().startsWith('+')) { const p = parsePhone(num.value); code.value = p.cc.id; num.value = p.rest; num.placeholder = p.cc.ex; }
    if (!num.check()) return;
    const d = digits();
    num.value = phoneGroups(d, cc().groups);
    on(`+${cc().code} ${num.value}`);
  };
  num.addEventListener('change', commit);
  code.addEventListener('change', () => { num.placeholder = cc().ex; clearInvalid(num); if (num.value.trim()) commit(); });
  return h('div', { class: 'field' }, h('label', { for: id, text: 'Телефон' }), h('div', { class: 'phone' }, code, num));
}
// ---------- Дата: поле ДД.ММ.ГГГГ и свой календарь у иконки ----------
// Встроенный календарь браузера открывается где попало и по-английски, поэтому свой.
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const ruOf = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
// «21.12.2026», «21.12.26», «2026-12-21» → ISO; пусто → ''; не дата → null.
function parseRuDate(t) {
  t = String(t || '').trim();
  if (!t) return '';
  let y, mo, d, m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [, y, mo, d] = m;
  else if ((m = /^(\d{1,2})[.\/\-\s](\d{1,2})[.\/\-\s](\d{2}|\d{4})$/.exec(t))) [, d, mo, y] = m;
  else return null;
  y = Number(y); if (y < 100) y += 2000;
  const dt = new Date(y, Number(mo) - 1, Number(d));
  return dt.getFullYear() === y && dt.getMonth() === Number(mo) - 1 && dt.getDate() === Number(d) ? isoOf(dt) : null;
}
function dateInput(value, on, props = {}) {
  const el = h('input', { class: 'input', inputmode: 'numeric', autocomplete: 'off', placeholder: 'ДД.ММ.ГГГГ', value: ruOf(value), ...props });
  guard(el, (v) => (parseRuDate(v) === null ? 'Впиши дату так: 21.12.2026' : ''));
  let cur = value || '';
  const set = (iso) => { cur = iso; el.value = ruOf(iso); clearInvalid(el); on(iso); };
  el.addEventListener('change', () => { const iso = parseRuDate(el.value); if (iso === null) return; el.value = ruOf(iso); if (iso !== cur) { cur = iso; on(iso); } });
  const btn = h('button', { type: 'button', class: 'datebox__btn', 'aria-label': 'Открыть календарь', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-tip': 'Открыть календарь' }, icon('cal'));
  const box = h('div', { class: 'datebox' }, el, btn);
  let pop = null;
  const close = (focus = true) => {
    if (!pop) return;
    const old = pop; pop = null;
    old.classList.add('is-closing'); old.inert = true;
    setTimeout(() => old.remove(), 150);
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (focus) btn.focus();
  };
  const outside = (e) => { if (!box.contains(e.target)) close(false); };
  const open = () => {
    const sel = parseRuDate(el.value) || cur || '';
    const today = isoOf(new Date());
    let focusIso = sel || today;
    let view = new Date(Number(focusIso.slice(0, 4)), Number(focusIso.slice(5, 7)) - 1, 1);
    pop = h('div', { class: 'cal', role: 'dialog', 'aria-label': 'Выбор даты' });
    const draw = (focusDay) => {
      const y = view.getFullYear(), m = view.getMonth();
      const start = new Date(y, m, 1 - ((new Date(y, m, 1).getDay() + 6) % 7));
      const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
      const shift = (n) => { view = new Date(y, m + n, 1); focusIso = isoOf(new Date(view.getFullYear(), view.getMonth(), Math.min(Number(focusIso.slice(8)), new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()))); draw(false); };
      pop.replaceChildren(
        h('div', { class: 'cal__head' },
          h('b', { class: 'cal__title', 'aria-live': 'polite', text: `${MONTHS[m]} ${y}` }),
          iconBtn('Предыдущий месяц', 'prev', () => shift(-1)),
          iconBtn('Следующий месяц', 'next', () => shift(1))),
        h('div', { class: 'cal__grid', role: 'grid' },
          WDAYS.map((w) => h('span', { class: 'cal__wd', 'aria-hidden': 'true', text: w })),
          days.map((d) => {
            const iso = isoOf(d);
            return h('button', { type: 'button', role: 'gridcell', class: `cal__day${d.getMonth() !== m ? ' is-out' : ''}${iso === today ? ' is-today' : ''}${iso === sel ? ' is-on' : ''}`,
              tabindex: iso === focusIso ? '0' : '-1', 'aria-selected': String(iso === sel), 'aria-label': `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`, 'data-iso': iso, text: String(d.getDate()),
              onclick: () => { set(iso); close(); } });
          })),
        h('div', { class: 'cal__foot' },
          h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Очистить дату', onclick: () => { set(''); close(); } }),
          h('button', { type: 'button', class: 'btn btn--small', text: 'Выбрать сегодня', onclick: () => { set(today); close(); } })));
      if (focusDay !== false) pop.querySelector(`[data-iso="${focusIso}"]`)?.focus({ preventScroll: true });
    };
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
      const t = e.target.dataset?.iso;
      if (!t) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      const d = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, Number(t.slice(8)));
      if (step) d.setDate(d.getDate() + step);
      else if (e.key === 'PageUp') d.setMonth(d.getMonth() - 1);
      else if (e.key === 'PageDown') d.setMonth(d.getMonth() + 1);
      else return;
      e.preventDefault();
      focusIso = isoOf(d);
      view = new Date(d.getFullYear(), d.getMonth(), 1);
      draw();
    });
    // Поле лежит внутри <label>: клик по пустому месту календаря не должен прыгать в поле.
    pop.addEventListener('click', (e) => { if (!e.target.closest('button')) e.preventDefault(); });
    box.append(pop);
    draw();
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    // Под полем у иконки; не помещается — над полем. По горизонтали держим в пределах окна.
    let clip = box.parentElement;
    while (clip && clip !== document.body && !/(auto|scroll|hidden)/.test(getComputedStyle(clip).overflowY)) clip = clip.parentElement;
    const lim = (clip && clip !== document.body ? clip : document.documentElement).getBoundingClientRect();
    const b = box.getBoundingClientRect(), pr = pop.getBoundingClientRect();
    const bottom = Math.min(lim.bottom, innerHeight), top = Math.max(lim.top, 0);
    if (b.bottom + 8 + pr.height > bottom && b.top - 8 - pr.height >= top) pop.classList.add('is-up');
    const left = pr.left;
    if (left < 8) pop.style.transform = `translateX(${8 - left}px)`;
  };
  btn.addEventListener('click', () => (pop ? close() : open()));
  return box;
}
// Готовые цели мезоцикла: коротко, чтобы помещались в список на телефоне.
const MESO_GOALS = [
  'Втягивание: техника и адаптация',
  'Восстановление после перерыва',
  'Мобильность и контроль движений',
  'Набор мышц: растим объём',
  'Сила: растим рабочие веса',
  'Снижение веса: сила и шаги',
  'Выносливость: растим объём работы',
  'Разгрузка: меньше объём и веса',
  'Закрепление и контрольные замеры',
];
// Выбор из готовых вариантов; своё значение — только через «Другое…».
// options: ['8–12', ['90', '90 с']]; empty — подпись пустого варианта (например, значение по схеме).
function pick(options, value, on, { empty = '—', label, cls = '', custom = true } = {}) {
  const norm = options.map((o) => (Array.isArray(o) ? o : [String(o), String(o)]));
  const cur = value === null || value === undefined ? '' : String(value);
  if (cur && !norm.some(([v]) => v === cur)) norm.push([cur, cur]);
  const el = h('select', { class: `select ${cls}`, 'aria-label': label },
    h('option', { value: '', text: empty, selected: cur === '' }),
    norm.map(([v, t]) => h('option', { value: v, text: t, selected: v === cur })),
    custom ? h('option', { value: '__other', text: 'Другое…' }) : null);
  el.addEventListener('change', () => {
    if (el.value !== '__other') return on(el.value);
    const v = prompt(label ? `${label}: своё значение` : 'Своё значение', cur);
    if (v === null || !v.trim()) { el.value = cur; return; }
    on(v.trim());
  });
  return el;
}

function select(options, value, on, props = {}) {
  return h('select', { class: `select ${props.class || ''}`, onchange: (e) => on(e.target.value), 'aria-label': props.label },
    options.map((o) => {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      return h('option', { value: v, text: t, selected: String(v) === String(value ?? '') });
    }));
}

let toastTimer, toastHide;
function hideToast() {
  const t = $('#toast');
  t.classList.add('toast--out');
  toastHide = setTimeout(() => { t.hidden = true; t.classList.remove('toast--out'); }, 220);
}
// action: { label, run } — кнопка «Отменить» прямо в тосте
function toast(text, bad = false, action = null) {
  const t = $('#toast');
  clearTimeout(toastTimer); clearTimeout(toastHide);
  t.className = `toast${bad ? ' toast--bad' : ''}`;
  t.replaceChildren(text);
  if (action) t.append(h('button', { class: 'toast__act', text: action.label, onclick: () => { clearTimeout(toastTimer); hideToast(); action.run(); } }));
  t.hidden = false;
  toastTimer = setTimeout(hideToast, bad ? (action ? 9000 : 6000) : action ? 6000 : 2000);
}

// ---------- Ошибки ----------
// Человеку: что случилось и что делать. Технические детали не показываем, а даём скопировать.
const TECH = /supabase|vercel|environment|неизвестн|неверный (id|запрос)|не хватает данных|^ошибка \d|^ии:|fetch|network|json/i;
function appError(op, status, raw) {
  const e = new Error(raw);
  e.detail = { op, status, error: raw, at: new Date().toISOString(), page: location.hash || '#/', version: APP_VERSION };
  const what = op === 'load' ? 'Данные не загрузились' : op === 'ai' ? 'ИИ сейчас не ответил' : 'Изменения не сохранились';
  if (status === 0) e.message = `${what}: нет связи с сервером. Проверь интернет и повтори.`;
  else if (status === 413) e.message = 'ИИ не справился: у клиента слишком много записей. Спроси про один мезоцикл или упражнение.';
  else if (/ANTHROPIC_API_KEY|В Vercel не задан|SUPABASE_URL/.test(raw)) e.message = raw; // настройка: тренер исправит сам
  else if (status >= 500 || TECH.test(raw)) { e.message = `${what}. Повтори через минуту, а если не выйдет, скопируй детали ошибки.`; e.tech = true; }
  return e;
}
function showError(e) {
  if (e.message === 'demo') return;
  toast(e.message, true, e.tech ? { label: 'Скопировать детали', run: () => copyText(JSON.stringify(e.detail, null, 2), 'Детали ошибки скопированы') } : null);
}
const BAD_PW = 'Пароль не подошёл. Проверь раскладку и введи ещё раз.';

// ---------- Сервер ----------
async function api(op, payload = {}) {
  if (DEMO) return demoApi(() => S.data)(op, payload);
  const write = op !== 'load';
  if (write) { writes += 1; sending += 1; }
  let r;
  try {
    r = await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-password': S.pw },
      body: JSON.stringify({ op, ...payload }),
    });
  } catch (err) { throw appError(op === 'load' ? 'load' : 'save', 0, err.message); }
  finally { if (write) sending -= 1; }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { logout(BAD_PW); throw new Error(BAD_PW); }
  if (!r.ok) throw appError(op === 'load' ? 'load' : 'save', r.status, data.error || `Ошибка ${r.status}`);
  return data;
}

async function save(table, row, quiet = false) {
  try {
    const { row: out } = await api('save', { table, row });
    const list = S.data[table];
    const i = list.findIndex((x) => x.id === out.id);
    if (i >= 0) list[i] = out; else list.push(out);
    if (!quiet) flashSaved();
    return out;
  } catch (e) {
    showError(e);
    throw e;
  }
}
async function remove(table, id) {
  await api('delete', { table, id });
  S.data[table] = S.data[table].filter((x) => x.id !== id);
}

// Удаляет и даёт 6 секунд на «Отменить»: вместо блокирующего confirm().
async function removeWithUndo(table, row, label, after = render) {
  await remove(table, row.id);
  after();
  toast(label, false, { label: 'Отменить', run: async () => {
    const { id, created_at, ...rest } = row;
    await save(table, rest);
    after();
  } });
}

// Сразу после сохранения экран часто перерисовывается: новая шапка тоже должна показать «Сохранено».
let savedUntil = 0, savedTimer = 0;
function flashSaved() {
  savedUntil = Date.now() + 900;
  document.querySelector('.saved')?.classList.add('is-on');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => document.querySelector('.saved')?.classList.remove('is-on'), 900);
}

// ---------- Вход ----------
function logout(msg) {
  localStorage.removeItem(PW_KEY);
  S.pw = '';
  S.data = null;
  // Выход стирает пароль из поля и снова его прячет.
  $('#pw').value = ''; $('#pw').type = 'password';
  $('#pwShow').setAttribute('aria-pressed', 'false'); $('#pwShow').setAttribute('aria-label', 'Показать пароль');
  showLock(msg);
}
function showLock(msg) {
  smooth(() => {
    $('#app').hidden = true;
    $('#lock').hidden = false;
    $('#lockError').hidden = !msg;
    $('#lockError').textContent = msg || '';
  });
  fetch('/api/version', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('#ver').textContent = `Версия ${v.version}`; }).catch(() => {});
}

$('#pwShow').addEventListener('click', (e) => {
  const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true';
  $('#pw').type = on ? 'text' : 'password';
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Скрыть пароль' : 'Показать пароль');
});

$('#lockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  S.pw = $('#pw').value.trim();
  try {
    await busy($('#lockForm button[type=submit]'), 'Вхожу…', () => boot());
    localStorage.setItem(PW_KEY, S.pw);
  } catch (err) {
    showLock(err.message);
  }
});

async function boot(withSkeleton = false) {
  if (withSkeleton) { $('#app').hidden = false; $('#app').replaceChildren(...skPage().flat()); }
  S.data = await api('load');
  loadedAt = Date.now();
  // Замок или заготовка растворяются в кабинете.
  await smooth(() => {
    $('#lock').hidden = true;
    $('#app').hidden = false;
    if (DEMO && !$('.demo-bar')) $('#app').before(h('div', { class: 'demo-bar' }, h('span', { text: TOUR ? 'Тренажёр: учебные данные, ничего не сохраняется.' : 'Демо: выдуманные клиенты, ничего не сохраняется.' }), h('a', { href: '/', text: TOUR ? 'Выйти' : 'Выйти из демо' })));
    if (TOUR && location.hash.length > 2) history.replaceState(null, '', location.pathname + location.search);
    render(true);
    if (TOUR) startTour(); else offerTour();
  });
}

// Новая версия на сервере — перезагрузить, чтобы не работать со старым кодом.
async function checkVersion() {
  try {
    const v = await (await fetch('/api/version', { cache: 'no-store' })).json();
    if (v.version && v.version !== APP_VERSION) location.reload();
  } catch { /* офлайн */ }
}
// iOS Safari включает :active только если на странице есть touchstart, без этого нажатия не анимируются
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkVersion(); refresh(); } });
window.addEventListener('focus', () => refresh());

// ---------- Свежие данные ----------
// Клиент отмечает тренировки со своего телефона: при возврате на вкладку и на главную берём данные заново.
let writes = 0; // сколько раз кабинет что-то отправлял на сервер
let sending = 0; // сколько отправок ещё не дошло
let typed = false; // на экране есть ввод, который перерисовка могла бы стереть
let loadedAt = 0;
let refreshing = false;
document.addEventListener('input', (e) => { if (e.target.closest?.('#app') && e.target.type !== 'search') typed = true; }, true);

// Перерисовывать можно, только когда тренер ничего не печатает, не подтверждает и не ждёт ответа.
function canRedraw() {
  return !!S.data && !sending && !typed
    && !document.querySelector('.sheet, .cal, .confirm-row__text, [aria-busy="true"]')
    && !document.activeElement?.matches?.('#app input:not([type="search"]), #app textarea, #app select');
}

async function refresh() {
  if (DEMO || refreshing || Date.now() - loadedAt < 5000 || !canRedraw()) return;
  refreshing = true;
  const mark = writes;
  try {
    const data = await api('load');
    // Пока грузили, тренер мог что-то изменить или начать печатать: тогда оставляем как есть.
    if (mark !== writes || !canRedraw()) return;
    loadedAt = Date.now();
    if (JSON.stringify(data) === JSON.stringify(S.data)) return;
    // Раскрытые тренировки в журнале остаются раскрытыми.
    const open = new Set([...document.querySelectorAll('#app details[open][data-key]')].map((d) => d.dataset.key));
    S.data = data;
    render(true); // без проявления: тренер ничего не нажимал, экран не должен мигать
    for (const d of document.querySelectorAll('#app details[data-key]')) if (open.has(d.dataset.key)) d.open = true;
  } catch { /* нет связи: остаются прежние данные */ } finally { refreshing = false; }
}

// ---------- Данные ----------
const byId = (list, id) => list.find((x) => x.id === id);
const schemeOf = (c) => byId(S.data.schemes, c.scheme_id) || null;
const exByName = (name) => S.data.exercises.find((e) => e.name === name);
const exOf = (row) => byId(S.data.exercises, row.exercise_id) || exByName(row.name);
// Уровней нет, пока в базе не выполнен новый schema.sql: тогда их не показываем и не сохраняем.
const hasLevels = () => DEMO || !S.data.exercises.length || S.data.exercises.some((e) => 'level' in e);
// «Проще» и «сложнее» в библиотеке — другое упражнение или подсказка словами («Меньше вес»). Заменять можно только на упражнение.
const linkOf = (ex, key) => (ex?.[key] ? { to: exByName(ex[key]) || null, text: ex[key] } : null);
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);
const rowsOf = (c) => S.data.plan_rows.filter((r) => r.client_id === c.id);
// Программа клиента — только строки с выбранным упражнением.
const programOf = (c) => rowsOf(c).filter((r) => !isPlaceholder(r));
// Журнал клиента: весь — для истории и «Прошлый раз», текущего цикла — для недель, очереди и прогресса.
const allLogsOf = (c) => S.data.logs.filter((l) => l.client_id === c.id);
const logsOf = (c) => allLogsOf(c).filter(inCycle(c));
// Всё для «Пути»: цель, недели и рекорды считаются по тем же данным, что у клиента.
const pointsOf = (c, goal = goalOf(c)) => goalPoints(goal, S.data.measurements.filter((m) => m.client_id === c.id), c.weight);
const pathOf = (c) => ({ client: c, scheme: schemeOf(c), rows: programOf(c), logs: allLogsOf(c), points: pointsOf(c) });
const levelOfClient = (c) => gameOf({ ...pathOf(c), base: pastTally({ client: c, schemes: S.data.schemes, logs: allLogsOf(c), cycles: (S.data.cycles || []).filter((x) => x.client_id === c.id) }) });
// Программа у клиента: ссылка выпущена или клиент уже сам отмечал тренировки.
const sentTo = (c, logs = S.data.logs) => !!c.share_token || logs.some((l) => l.client_id === c.id && l.by_client);
const today = () => new Date();

// ---------- Маршруты ----------
// Свайп «назад» браузер анимирует сам: второй переход поверх него не нужен.
let swiped = false;
// Нижнее меню работает как вкладки: раздел меняется сразу, без перехода.
let calm = false;
window.addEventListener('popstate', (e) => { swiped = !!e.hasUAVisualTransition; });
window.addEventListener('hashchange', () => {
  render(swiped || calm);
  swiped = calm = false;
  if ((location.hash || '#/') === '#/') refresh();
});
function go(hash) { location.hash = hash; }

let lastKey = '', lastDepth = 0, lastScreen = '';
// Глубина экрана: главная, потом клиент и разделы, потом вложенные. По ней видно, идём вперёд или назад.
const depthOf = (view, c, id) => (c ? (SUBVIEWS[S.tab[c.id]] ? 2 : 1) : view === 'ref' ? (id ? 2 : 1) : view ? 1 : 0);
// quiet: без перехода и сразу. Так перерисовываем по нажатию на вкладку или переключатель,
// пока печатают в поиске и при фоновом обновлении.
function render(quiet = false) {
  if (!S.data) return;
  if (quiet || !lastKey) paint(quiet); else smooth(() => paint(quiet));
}
function paint(quiet) {
  if (!S.data) return;
  typed = false;
  const app = $('#app');
  const [, view, id] = (location.hash || '#/').split('/');
  const c = view === 'c' ? byId(S.data.clients, id) : null;
  const parts = c ? viewClient(c) : view === 'lib' ? viewLibrary() : view === 'ref' ? viewRef(id) : viewHome();
  // Тот же экран и вкладка: остаёмся на месте. Другой экран или вкладка: наверх.
  const key = `${c ? `c/${c.id}/${S.tab[c.id] || ''}` : view === 'ref' ? `ref/${id || ''}/${REF.sections ? 1 : 0}` : view || 'home'}`;
  const keep = key === lastKey, first = lastKey === '', y = window.scrollY;
  const fk = focusKey(app);
  // Лента фильтров не должна отматываться в начало после нажатия на чип.
  const strip = '.seg--filter, .ref-seg', sx = app.querySelector(strip)?.scrollLeft;
  // Другой экран чуть въезжает: вглубь справа, назад слева. На том же экране только растворение.
  const depth = depthOf(view, c, id);
  if (!first && !keep && depth !== lastDepth) document.documentElement.dataset.nav = depth > lastDepth ? 'forward' : 'back';
  lastKey = key;
  lastDepth = depth;
  // Графики вырастают один раз, когда экран открывают: не после нажатий и не при смене вкладки.
  const screen = `${view || ''}/${id || ''}`;
  app.classList.toggle('is-enter', screen !== lastScreen);
  lastScreen = screen;
  // Пустые части (null) пропускаем, иначе браузер печатает их словом «null».
  app.replaceChildren(...parts.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  window.scrollTo({ top: keep ? y : 0 });
  restoreFocus(app, fk);
  if (keep && sx) app.querySelector(strip)?.scrollTo({ left: sx });
  // Браузер без View Transitions: проявляем только новый экран, тот же самый не должен мигать.
  if (!document.startViewTransition && !first && !keep && quiet !== true && !reduced()) {
    app.getAnimations().forEach((a) => a.cancel());
    app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
}

function topBar(...right) {
  return h('header', { class: 'top' },
    h('button', { class: 'mark', onclick: () => go('#/'), 'aria-label': 'Клиенты' }, markLanes(), 'trainee'),
    h('div', { class: 'top__right' }, right, h('span', { class: `saved${Date.now() < savedUntil ? ' is-on' : ''}`, text: 'Сохранено' })));
}

// Пустое состояние: что здесь будет, зачем, и что сделать прямо сейчас.
function emptyState(title, text, ...actions) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty__title', text: title }),
    text ? h('p', { class: 'empty__text', text }) : null,
    actions.some(Boolean) ? h('div', { class: 'empty__actions' }, actions) : null);
}
function act(label, onclick, primary = false) {
  return h('button', { class: `btn btn--small${primary ? ' btn--primary' : ''}`, text: label, onclick });
}

// ---------- Клавиатура ----------
// После перерисовки фокус остаётся на «той же» кнопке, а не улетает в начало страницы.
const sigOf = (x) => [x.tagName, x.id, x.getAttribute('aria-label') || '', x.getAttribute('role') || '', (x.textContent || '').trim().slice(0, 60), String(x.className).replace(/\bis-\S+/g, '').trim()].join('|');
function focusKey(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return null;
  const same = [...root.querySelectorAll(el.tagName)].filter((x) => sigOf(x) === sigOf(el));
  return { tag: el.tagName, sig: sigOf(el), i: same.indexOf(el) };
}
function restoreFocus(root, k) {
  if (!k || (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement))) return;
  const same = [...root.querySelectorAll(k.tag)].filter((x) => sigOf(x) === k.sig);
  (same[k.i] || same[0])?.focus({ preventScroll: true });
}
// Вкладки: стрелки влево/вправо, Home/End; в порядке Tab только выбранная.
function tabKeys(nav) {
  const tabs = [...nav.querySelectorAll('[role=tab]')];
  tabs.forEach((t) => { const on = t.classList.contains('is-active'); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
  nav.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const t = tabs[(j + tabs.length) % tabs.length];
    t.focus(); t.click();
  });
  return nav;
}
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function trapFocus(box, e) {
  if (e.key !== 'Tab') return;
  const els = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!els.length) { e.preventDefault(); return; }
  const first = els[0], last = els[els.length - 1];
  if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// «/» — сразу в поиск (клиенты, упражнения, справочник), если не печатаешь в поле.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('.sheet')) return;
  const box = $('#search') || $('#libq') || $('#refq');
  if (box) { e.preventDefault(); box.focus(); box.select(); }
});

// ---------- Загрузка ----------
// Меньше 100 мс — ничего не показываем (заглушки и подписи появляются с задержкой через CSS .sk-in).
// До секунды — подпись и кружок на самой кнопке. Дольше — заглушки в форме будущего содержимого.
const sk = (w, ht = 12, style = '') => h('div', { class: 'sk', style: `width:${w};height:${ht}px;${style}` });
const skStatus = (text) => h('span', { class: 'sr-only', role: 'status', text });
function skCards(n = 3) {
  return h('div', { class: 'cards sk-in', 'aria-hidden': 'true' }, Array.from({ length: n }, () =>
    h('div', { class: 'card sk-card' }, sk('55%', 16), sk('80%'), sk('45%'), sk('100%', 6, 'margin-top:8px'))));
}
function skTable(n = 4) { return h('div', { class: 'dt sk-in', 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('div', { class: 'dt__row sk-card', style: 'grid-template-columns:2fr 1fr 1fr;cursor:default;margin:0' }, h('div', { class: 'sk-lines', style: 'margin:0' }, sk('60%', 14), sk('85%', 10)), sk('70%', 12), sk('80%', 12)))); }
function skLines(n = 4) {
  return h('div', { class: 'sk-lines sk-in', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => sk(i === n - 1 ? '60%' : '100%')));
}
function skProgram(workouts = 2, rows = 3) {
  return h('div', { class: 'sk-in', 'aria-hidden': 'true' }, Array.from({ length: workouts }, () => h('div', { style: 'margin-bottom:16px' },
    sk('90px', 20, 'margin-bottom:8px'),
    Array.from({ length: rows }, () => h('div', { class: 'prow sk-card' }, h('div', { style: 'display:flex;gap:8px;align-items:center' }, sk('44px', 32), sk('45%', 32)), sk('100%', 32))))));
}
function skPage() {
  const client = (location.hash || '').startsWith('#/c/');
  return [skStatus('Загружаю данные…'), h('div', { class: 'sk-in', 'aria-hidden': 'true' },
    h('header', { class: 'top' }, h('span', { class: 'mark' }, markLanes(), 'trainee')),
    client
      ? [sk('40%', 28, 'margin:8px 0 8px'), sk('55%', 14, 'margin-bottom:24px'), h('div', { style: 'display:flex;gap:8px;margin-bottom:16px' }, Array.from({ length: 5 }, () => sk('90px', 36, 'border-radius:999px'))), skProgram(1, 3)]
      : [sk('140px', 22, 'margin:8px 0 16px'), sk('100%', 44, 'margin-bottom:16px;border-radius:10px'), skTable(4)])];
}
// Кнопка на время запроса: сразу не нажимается повторно, через 100 мс — кружок и подпись «…ю».
async function busy(btn, label, fn) {
  const kids = [...btn.childNodes];
  const solo = btn.classList.contains('icon');
  const had = document.activeElement === btn;
  btn.setAttribute('aria-busy', 'true');
  const t = setTimeout(() => { btn.disabled = true; btn.classList.add('is-loading'); if (!solo) btn.textContent = label; }, 100);
  try { return await fn(); } finally {
    clearTimeout(t);
    btn.removeAttribute('aria-busy'); btn.disabled = false; btn.classList.remove('is-loading');
    if (!solo && btn.textContent === label) btn.replaceChildren(...kids);
    // Выключенная кнопка теряет фокус: возвращаем, если он никуда больше не перешёл.
    if (had && document.activeElement === document.body) btn.focus({ preventScroll: true });
  }
}

// Пользователь попросил меньше движения: без плавной прокрутки, сдвигов и масштаба.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollMode = () => (reduced() ? 'auto' : 'smooth');

// ---------- Таблицы ----------
const sortKey = (t) => t.replace(/^[«»"'\s]+/, '');
// Строки в рамке с линиями; вся строка кликабельна, главная ячейка — кнопка цвета ссылки (для клавиатуры).
function dataTable(cls, head, rows, empty) {
  return h('div', { class: `dt ${cls}` },
    h('div', { class: 'dt__head', 'aria-hidden': 'true' }, head.map((x) => h('span', { text: x }))),
    rows.length ? rows : h('div', { class: 'dt__empty' }, empty));
}
function dtRow(open, cells) {
  return h('div', { class: 'dt__row', onclick: (e) => { const t = e.target.closest('button, a'); if (t && !t.classList.contains('dt__link')) return; open(); } }, cells);
}
// Пагинация видна всегда; неактивные кнопки сохраняют подписи.
function pager(total, page, per, onPage) {
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages <= 1) return null; // одна страница: листать нечего
  const p = Math.min(page, pages);
  const from = total ? (p - 1) * per + 1 : 0, to = Math.min(total, p * per);
  return h('nav', { class: 'pager', 'aria-label': 'Страницы' },
    h('span', { class: 'muted small', text: `${from}–${to} из ${total}` }),
    h('button', { class: 'btn btn--small', text: '← Назад', disabled: p <= 1, onclick: () => onPage(p - 1) }),
    h('span', { class: 'small', text: `${p} / ${pages}` }),
    h('button', { class: 'btn btn--small', text: 'Вперёд →', disabled: p >= pages, onclick: () => onPage(p + 1) }));
}

// ---------- Главная ----------
// Из «Недели» тренер идёт сразу в запись; всё остальное открываем в журнале.
function openDay(c, week, record) {
  delete S.meso[c.id];
  if (!record) S.tab[c.id] = 'history';
  else { S.tab[c.id] = 'log'; S.logSel[c.id] = { week, workout: null, date: isoDate(today()), from: 'home' }; }
  go(`#/c/${c.id}`);
}

const DAY_STATE = { done: 'проведена', missed: 'нет записи', today: 'ждёт сегодня', planned: 'по плану' };
const STATE_ICON = { done: 'checkCircle', missed: 'xCircle', today: 'phone', planned: 'clock' };
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Больше четырёх человек в дне: блоки без инициалов, над стеком счётчик.
const BUSY = 4;
const LIST_MAX = 5; // столько ждущих видно в списке дня, остальные под строкой «Ещё»
const TALLY = [['done', 'check', 'проведено'], ['missed', 'x', 'нет записи'], ['today', 'clock', 'ждут'], ['planned', 'clock', 'по плану']];

// Неделя по дням: счёт за неделю, стеки тренировок, рядом список выбранного дня с кнопкой записи.
function weekCard(entries, t) {
  const days = weekBoard([...entries].sort((a, b) => a.client.name.localeCompare(b.client.name, 'ru'))
    .map((e) => ({ ...e, logs: e.logs.filter(inCycle(e.client)) })), t);
  const all = days.flatMap((d) => d.items);
  // Пока ни у кого нет программы с датой старта, смотреть не на что.
  if (!all.length && !entries.some((e) => e.client.start_date && e.rows.length)) return null;
  const now = isoDate(t);
  if (!days.some((d) => d.iso === S.day)) S.day = now;
  const sel = days.find((d) => d.iso === S.day);

  // Стек блоков, как на тренажёре: блок = тренировка. Залит, если проведена; пустой, если записи нет.
  const busy = days.some((d) => d.items.length > BUSY);
  const ORDER = { done: 0, today: 1, planned: 2, missed: 3 };
  const dayBtn = (d, k) => {
    const n = (state) => d.items.filter((x) => x.status === state).length;
    const summary = busy ? TALLY.filter(([state]) => n(state)).map(([state, , word]) => `${word} ${n(state)}`).join(', ') || 'никого'
      : d.items.map((x) => `${x.client.name}, ${DAY_STATE[x.status]}`).join('; ') || 'никого';
    return h('button', {
      type: 'button', class: `wday${d.iso === sel.iso ? ' is-on' : ''}${d.iso === now ? ' is-today' : ''}`,
      style: `--day:${spectrum(k / 6)};--deep:${spectrum(k / 6, .74)}`,
      'aria-pressed': String(d.iso === sel.iso),
      'aria-label': `${upperFirst(dayFull(d.date))}, ${fmtLong(d.date)}: ${summary}`,
      'data-tip': d.items.length ? upperFirst(summary) : null,
      onclick: () => { S.day = d.iso; render(true); },
    },
    h('span', { class: `stack${busy ? '' : ' stack--names'}`, 'aria-hidden': 'true' },
      busy && d.items.length ? h('span', { class: 'stack__n' }, h('b', { text: d.iso > now ? d.items.length : n('done') }), d.iso <= now && n('done') < d.items.length ? `/${d.items.length}` : null) : null,
      [...d.items].sort((x, y) => ORDER[y.status] - ORDER[x.status])
        .map((x, i, a) => h('i', { class: `is-${x.status}`, style: `--i:${a.length - i}`, text: busy ? null : initials(x.client.name) }))),
    h('span', { class: 'wday__wd', text: dayName(weekday(d.date)) }),
    h('b', { class: 'wday__n', text: d.date.getDate() }));
  };

  const who = (x) => {
    const record = x.status === 'today' && !selfLogs(x.client);
    const place = x.workout ? placeOf(x.client, mesoOf(x.week), x.workout.split(', ')[0]) : null;
    const fmt = formatOf(x.client);
    return h('li', {},
      h('button', { type: 'button', class: 'dlist__who', onclick: () => openDay(x.client, x.week, false) },
        avatar(x.client.name, `av--${x.status}`),
        h('span', { class: 'dlist__text' }, h('b', { text: x.client.name }),
          h('span', { class: 'muted small dlist__sub' },
            place ? [h('span', { text: x.workout }), sig(PLACE_ICON[place], place)] : sig(FMT_ICON[fmt.id], fmt.label)))),
      record
        ? h('button', { type: 'button', class: 'btn btn--primary btn--small', text: 'Записать', 'aria-label': `Записать тренировку: ${x.client.name}`, onclick: () => openDay(x.client, x.week, true) })
        : sig(STATE_ICON[x.status], x.status === 'today' ? 'Отмечает сам, отметки пока нет' : upperFirst(DAY_STATE[x.status]), null, `dlist__state is-${x.status}`));
  };

  // Кого ещё надо записать — сверху: сначала те, кого записываешь ты.
  const mine = (x) => x.status === 'today' && !selfLogs(x.client);
  const rest = sel.items.filter((x) => x.status !== 'done').sort((a, b) => mine(b) - mine(a));
  const closed = sel.items.filter((x) => x.status === 'done');
  // В загруженный день проведённые и длинная очередь сворачиваются в одну строку, чтобы клиенты не уезжали вниз.
  const foldClosed = sel.items.length > BUSY && closed.length > 1;
  const cut = rest.length > LIST_MAX + 1 ? LIST_MAX : rest.length;
  const fold = (key, label, ic, tone, items) => {
    const open = S.fold[key] === sel.iso;
    return [h('li', {}, h('button', { type: 'button', class: `dlist__fold${tone ? ` is-${tone}` : ''}`, 'aria-expanded': String(open), onclick: () => { S.fold[key] = open ? '' : sel.iso; render(); } },
      icon(ic), h('span', { text: label }), h('span', { class: 'dlist__chev', 'aria-hidden': 'true' }, icon('chevDown')))),
    open ? items.map(who) : null];
  };
  const [moreLabel, moreIc] = sel.iso === now ? ['Ещё ждут', 'clock'] : sel.iso < now ? ['Ещё без записи', 'xCircle'] : ['Ещё по плану', 'clock'];

  const done = all.filter((x) => x.status === 'done').length;
  const range = fmtRange(days[0].date, days[6].date);
  const lost = all.filter((x) => x.status === 'missed').length;
  const wait = all.filter((x) => x.status === 'today').length;
  return h('section', { class: 'week', 'aria-labelledby': 'week-h' },
    h('div', { class: 'week__body' }, h('div', { class: 'week__track' },
      h('div', { class: 'week__head' },
        h('h2', { class: 'week__title', id: 'week-h', 'aria-label': `Неделя ${range}`, text: range }),
        h('p', { class: 'week__sum' }, all.length ? ['Проведено ', h('b', { text: done }), ` из ${all.length}`] : 'Тренировок нет'),
        wait || lost ? h('ul', { class: 'week__key' },
          wait ? h('li', {}, h('i', { class: 'is-today' }), `ждём сегодня: ${wait}`) : null,
          lost ? h('li', {}, h('i', { class: 'is-missed' }), `без записи: ${lost}`) : null) : null),
      h('div', { class: 'week__days', style: `--max:${Math.max(1, ...days.map((d) => d.items.length))}` }, days.map(dayBtn))),
      h('div', { class: 'dlist' },
        h('h3', { class: 'dlist__h', text: `${sel.iso === now ? 'Сегодня' : upperFirst(dayFull(sel.date))}, ${fmtLong(sel.date)}` }),
        sel.items.length
          ? h('ul', {}, rest.slice(0, cut).map(who),
            cut < rest.length ? fold('more', `${moreLabel}: ${rest.length - cut}`, moreIc, sel.iso < now ? 'bad' : null, rest.slice(cut)) : null,
            foldClosed ? fold('done', `Проведено: ${closed.length}`, 'checkCircle', 'good', closed) : closed.map(who))
          : h('p', { class: 'muted small', text: 'В этот день по расписанию никого.' }))));
}

// ---------- Тренажёр ----------
// Проходит путь «клиент → программа → ссылка» на настоящих экранах, но с данными демо: в базу ничего не попадает.
const TOUR = DEMO && new URLSearchParams(location.search).has('tour');
const TOUR_KEY = 'trainee.tour';
const openTour = () => { localStorage.setItem(TOUR_KEY, '1'); location.href = '/?demo&tour'; };

// Первый вход в пустой кабинет: предлагаем один раз, дальше тренажёр ждёт внизу главной.
function offerTour() {
  if (DEMO || S.data.clients.length || localStorage.getItem(TOUR_KEY)) return;
  localStorage.setItem(TOUR_KEY, '1');
  sheet('Попробуй на учебном клиенте', h('p', { style: 'margin:0', text: 'За минуту добавишь клиента, соберёшь ему программу и получишь ссылку. В твой кабинет ничего не запишется.' }), (wrap) => [
    h('button', { class: 'btn btn--ghost', text: 'Позже', onclick: () => wrap.remove() }),
    h('button', { class: 'btn btn--primary', text: 'Начать', onclick: openTour })]);
}

function startTour() {
  const known = new Set(S.data.clients.map((c) => c.id));
  const mine = () => S.data.clients.find((c) => !known.has(c.id));
  const inSheet = (q) => $(`.sheet:not(.is-closing) ${q}`);
  const named = (q, t) => [...document.querySelectorAll(q)].find((b) => b.textContent.trim() === t);
  const onClient = () => mine() && location.hash === `#/c/${mine().id}`;
  runTour([
    { text: 'Начни с клиента. Нажми «+ Клиент».', find: () => $('#app [data-tour="add-client"]'), done: () => !!inSheet('.sheet__foot') },
    { text: 'Имя уже вписано, остальное можно поменять потом. Сохрани.', find: () => inSheet('.sheet__foot .btn--primary'), done: onClient,
      enter: () => { const i = inSheet('input'); i.value = 'Учебный клиент'; i.dispatchEvent(new Event('input', { bubbles: true })); } },
    { text: 'Это анкета: здоровье и ограничения. С живым клиентом заполни её первой, а сейчас открой программу.', find: () => (onClient() ? named('#app [role=tab]', 'Программа') : null), done: () => S.tab[mine()?.id] === 'program' },
    { text: 'T1 — первая тренировка недели. Добавь в неё упражнение.', find: () => $('#app .wo .wo__head > .btn'), done: () => !!inSheet('.picklist') },
    { text: 'Здесь вся библиотека, с поиском и фильтрами. Выбери первое упражнение.', find: () => inSheet('.picklist button'), done: () => programOf(mine()).length > 0 },
    { text: 'Программа есть. Отправь её клиенту.', find: () => (inSheet('.sheet__box') ? null : $('#app .next-step .btn--primary')), done: () => !!inSheet('input[readonly]') },
    { text: 'Скопируй ссылку: её ты пришлёшь клиенту в мессенджер. Пароль ему не нужен.', find: () => inSheet('.sheet__foot .btn--primary') },
  ], {
    onExit: () => { location.href = '/'; },
    onDone: () => {
      document.querySelectorAll('.sheet').forEach((x) => x.remove());
      sheet('Готово, это весь путь', h('p', { style: 'margin:0', text: 'Отметки клиента придут в «Журнал», а главная подскажет, кому нужно внимание. Теперь добавь настоящего клиента.' }), () => [
        h('button', { class: 'btn btn--primary', text: 'Перейти в кабинет', onclick: () => { location.href = '/'; } })]);
    },
  });
}

function viewHome() {
  const t = today();
  const clients = S.data.clients.filter((c) => !!c.archived === S.showArchived);
  // Главная рисуется заново на каждую букву поиска, поэтому журнал раскладываем по клиентам один раз.
  const book = new Map(clients.map((c) => [c.id, { client: c, scheme: schemeOf(c), rows: programOf(c), logs: [], points: pointsOf(c) }]));
  for (const l of S.data.logs) book.get(l.client_id)?.logs.push(l);
  const info = new Map(clients.map((c) => {
    const { scheme, rows, logs } = book.get(c.id), st = clientStatus(c, scheme, logs, t, rows);
    return [c.id, { st, step: nextStep(c, st, { hasProgram: rows.length > 0, sent: sentTo(c, logs) }) }];
  }));
  const needs = (c) => info.get(c.id).step.rank < 3;
  const waiting = S.showArchived ? 0 : clients.filter(needs).length;
  if (!waiting) S.attn = false; // разбирать некого: фильтр выключается сам
  const q = S.q.trim().toLowerCase();
  const shown = clients.filter((c) => (!S.attn || needs(c)) && (!S.fmt || formatOf(c).id === S.fmt) && (!q || `${c.name} ${c.goal || ''}`.toLowerCase().includes(q)))
    // Сначала те, кому нужно внимание; в архиве срочного нет.
    .sort((a, b) => (S.showArchived ? 0 : info.get(a.id).step.rank - info.get(b.id).step.rank) || a.name.localeCompare(b.name, 'ru'));

  const PER = 25;
  const page = Math.min(S.page || 1, Math.max(1, Math.ceil(shown.length / PER)));
  const empty = !S.data.clients.length
      ? emptyState('Клиентов пока нет', 'Добавь клиента, чтобы собрать ему программу на 12 недель и следить за прогрессом.', act('Добавить клиента', () => newClientSheet(), true), act('Пройти тренажёр', openTour))
      : q || S.fmt || S.attn
        ? emptyState('Никого не нашлось', `${S.showArchived ? 'В архиве нет' : 'Нет'} клиентов${q ? ` по запросу «${S.q.trim()}»` : ''}${S.fmt ? ` в формате «${CLIENT_FORMATS.find((f) => f.id === S.fmt)?.label || S.fmt}»` : ''}${S.attn ? ' среди тех, кто требует внимания' : ''}.`,
          act('Сбросить фильтры', () => { S.q = ''; S.fmt = ''; S.attn = false; render(); }, true), S.showArchived ? null : act('Добавить клиента', () => newClientSheet()))
        : S.showArchived
          ? emptyState('В архиве пусто', 'Сюда попадают клиенты, с которыми работа закончена. Их записи сохраняются.', act('К активным клиентам', () => { S.showArchived = false; render(); }, true))
          : emptyState('Все клиенты в архиве', 'Верни клиента из архива или добавь нового.', act('Открыть архив', () => { S.showArchived = true; render(); }), act('Добавить клиента', () => newClientSheet(), true));
  const list = [dataTable('dt--clients', ['Клиент', '12 недель', 'Сила с начала', S.showArchived ? '' : 'Что сделать', ''],
    shown.slice((page - 1) * PER, page * PER).map((c) => clientRow(book.get(c.id), info.get(c.id).st, info.get(c.id).step)), empty),
    pager(shown.length, page, PER, (p) => { S.page = p; render(); })];

  return [
    topBar(dock(0), iconBtn('Выйти из кабинета', 'door', () => logout())),
    S.showArchived ? null : [weekCard([...book.values()], t), praiseCard([...book.values()], t), teamCard(book, t)],
    h('div', { class: 'section tools' },
      h('div', { class: 'section__title' },
        S.showArchived ? iconBtn('Вернуться к активным клиентам', 'back', () => { S.showArchived = false; render(); }, { class: 'icon section__back' }) : null,
        h('h2', { class: 'h2', text: S.showArchived ? 'Архив' : 'Клиенты' }),
        waiting ? h('button', { type: 'button', class: 'attention', 'aria-pressed': String(S.attn), 'aria-label': `Только требующие внимания: ${waiting}`, 'data-tip': `Только требующие внимания: ${waiting}`, onclick: () => { S.attn = !S.attn; S.page = 1; render(true); } },
          icon('alertCircle'), h('span', { text: waiting })) : null),
    h('div', { class: 'search' }, icon('search'),
      h('input', { class: 'input', type: 'search', 'aria-label': 'Найти клиента', placeholder: 'Имя или цель', value: S.q, oninput: (e) => { S.q = e.target.value; S.page = 1; rerenderList(); }, id: 'search' })),
    h('div', { class: 'seg seg--filter' }, [['', 'Все'], ...CLIENT_FORMATS.map((f) => [f.id, f.label])].map(([id, label]) => {
      const n = id ? clients.filter((c) => formatOf(c).id === id).length : 0;
      const on = id ? S.fmt === id : !S.fmt && !S.attn; // «Все» горит, только когда показаны все
      // Формат показан значком; у выбранного фильтра рядом появляется название.
      return h('button', { type: 'button', class: on ? 'is-active' : '', 'aria-pressed': String(on), 'data-tip': id && !on ? label : null, onclick: () => { S.fmt = id; if (!id) S.attn = false; S.page = 1; render(true); } },
        id ? icon(FMT_ICON[id]) : null,
        h('span', { class: id ? 'seg__l' : null, text: label }),
        n ? h('span', { class: 'seg__n', text: n }) : null);
    })),
      h('div', { class: 'row tools__acts' },
        S.showArchived ? null : iconBtn('Открыть архив', 'archive', () => { S.showArchived = true; render(); }),
        h('button', { type: 'button', class: 'btn btn--primary btn--small', 'data-tour': 'add-client', 'aria-label': 'Добавить клиента', onclick: newClientSheet }, icon('plus'), 'Клиент'))),
    h('div', { id: 'list' }, list),
    S.showArchived ? null : [teamStart(), contactBox()],
    S.showArchived || TOUR || !S.data.clients.length ? null : h('button', { class: 'btn btn--ghost btn--small tour-again', text: 'Пройти тренажёр', onclick: openTour }),
  ];
}

// ---------- Кого похвалить ----------
// Цель, рекорд или возвращение за последние дни. Кому уже написано, помнит это устройство, и строка исчезает.
const PRAISED_KEY = 'trainee:praised'; // { «клиент|день|повод»: когда написал }
const PRAISE_MAX = 3; // столько строк видно сразу, остальные под «Ещё»
const praiseKey = (c, r) => `${c.id}|${r.day}|${r.kind}`;
const praised = () => { try { return JSON.parse(localStorage.getItem(PRAISED_KEY)) || {}; } catch { return {}; } };
function markPraised(c, r) {
  const since = isoDate(addDays(today(), -14));
  const recent = Object.entries(praised()).filter(([, at]) => at >= since);
  try { localStorage.setItem(PRAISED_KEY, JSON.stringify({ ...Object.fromEntries(recent), [praiseKey(c, r)]: isoDate(today()) })); } catch {}
}

function praiseCard(entries, t) {
  const seen = praised(), RANK = ['goal', 'record', 'back'];
  const list = entries.map((e) => ({ c: e.client, rows: e.rows, r: praiseOf(e, t) })).filter(({ c, r }) => r && !seen[praiseKey(c, r)])
    .sort((a, b) => RANK.indexOf(a.r.kind) - RANK.indexOf(b.r.kind) || b.r.day.localeCompare(a.r.day) || a.c.name.localeCompare(b.c.name, 'ru'));
  if (!list.length) return null;
  const why = ({ rows, r }) => (r.kind === 'goal' ? `Цель достигнута: ${lower(goalTitle(r.goal))}`
    : r.kind === 'back' ? 'Серия вернулась' : `Рекорд: ${lower(shortName(r.recs[0].name))} ${fmtSet(r.recs[0].log, unitOf(rows, r.recs[0].log))}`);
  const more = list.length > PRAISE_MAX + 1, open = !!S.fold.praise;
  return h('section', { class: 'dlist praise', 'aria-labelledby': 'praise-h' },
    h('h2', { class: 'dlist__h', id: 'praise-h', text: 'Кого похвалить' }),
    h('ul', {}, (more && !open ? list.slice(0, PRAISE_MAX) : list).map((x) => h('li', {},
      h('button', { type: 'button', class: 'dlist__who', onclick: () => { S.tab[x.c.id] = 'history'; go(`#/c/${x.c.id}`); } },
        avatar(x.c.name, '', x.c.id), h('span', { class: 'dlist__text' }, h('b', { text: x.c.name }), h('span', { class: 'muted small num', text: why(x) }))),
      h('button', { type: 'button', class: 'btn btn--small', text: 'Написать', 'aria-label': `Написать клиенту: ${x.c.name}`, onclick: () => praiseSheet(x.c, x.r) }))),
    more ? h('li', {}, h('button', { type: 'button', class: 'dlist__fold', 'aria-expanded': String(open), onclick: () => { S.fold.praise = !open; render(); } },
      icon('trophy'), h('span', { text: open ? 'Свернуть' : `Ещё: ${list.length - PRAISE_MAX}` }), h('span', { class: 'dlist__chev', 'aria-hidden': 'true' }, icon('chevDown')))) : null));
}

// Готовое сообщение можно поправить; отправляет его тренер сам, из своего чата с клиентом.
function praiseSheet(c, r) {
  const text = h('textarea', { class: 'textarea', rows: 5, value: praiseText(c.name, r, programOf(c)) });
  const link = h('a', { class: 'btn btn--primary', target: '_blank', rel: 'noopener', text: `Отправить в ${chatLink(c.contact, '').app}` });
  const aim = () => { link.href = chatLink(c.contact, text.value).href; };
  text.addEventListener('input', aim);
  aim();
  sheet('Похвалить клиента', h('div', { class: 'meso-box', style: 'margin:0' }, field('Сообщение', text),
    trainerContact(c.contact) ? null : h('p', { class: 'muted small', style: 'margin:0', text: 'Номера клиента в анкете нет, поэтому чат выберешь сам в WhatsApp.' })), (wrap) => {
    // Строка исчезает вместе с кнопкой: фокус переходит на следующую, а когда хвалить больше некого, на день недели.
    const done = () => { markPraised(c, r); wrap.remove(); render(true); ($('.praise .btn') || $('.wday.is-on'))?.focus({ preventScroll: true }); };
    link.addEventListener('click', () => setTimeout(done)); // сначала откроется чат
    return [h('button', { class: 'btn btn--ghost', text: 'Скопировать текст', onclick: async () => { if (await copyText(text.value, 'Текст скопирован')) done(); } }), link];
  });
}

// ---------- Вызов недели ----------
// Мини-группа из двух-трёх клиентов. Архивный в ней не виден; остался один, значит вызова нет и он свободен.
function teamList() {
  const map = new Map();
  for (const c of S.data.clients) if (c.team && c.team_ok && !c.archived) map.set(c.team, [...(map.get(c.team) || []), c]);
  return [...map].filter(([, list]) => list.length >= TEAM_MIN).map(([id, list]) => ({ id, list }));
}
// Кого ещё можно позвать: активные и не занятые в другой группе.
const teamFree = (id = null) => {
  const taken = new Set(teamList().filter((x) => x.id !== id).flatMap((x) => x.list));
  return S.data.clients.filter((c) => !c.archived && !taken.has(c)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
};
const teamNames = (list) => mateNames(list.map((c) => c.name));
const andList = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}` : names[0] || '');

function teamCard(book, t) {
  const teams = teamList(), monday = mondayOf(t);
  if (!teams.length) return null;
  return h('section', { class: 'dlist crew', 'aria-labelledby': 'crew-h' },
    h('div', { class: 'crew__top' }, h('h2', { class: 'dlist__h', id: 'crew-h', text: 'Вызов недели' }),
      teamFree().length >= TEAM_MIN ? iconBtn('Собрать ещё группу', 'plus', () => teamSheet()) : null),
    h('ul', {}, teams.map(({ id, list }) => {
      const open = S.fold.crew === id, week = standing(list.map((c) => ({ c, ...mateWeek(book.get(c.id), monday) })));
      return [h('li', {}, h('button', { type: 'button', class: 'dlist__fold', 'data-team': id, 'aria-expanded': String(open), onclick: () => { S.fold.crew = open ? '' : id; render(); } },
        icon(week.closed ? 'checkCircle' : 'users'),
        h('span', { class: 'dlist__text' }, h('b', { text: teamNames(list).join(', ') }), h('span', { class: `small num ${week.closed ? 'crew__won' : 'muted'}`, text: teamText(week, t) })),
        h('span', { class: 'dlist__chev', 'aria-hidden': 'true' }, icon('chevDown')))),
      open ? [week.list.map(({ c, done, plan }) => h('li', {},
        h('button', { type: 'button', class: 'dlist__who', onclick: () => { S.tab[c.id] = 'history'; go(`#/c/${c.id}`); } },
          avatar(c.name, '', c.id), h('span', { class: 'dlist__text' }, h('b', { text: c.name }), h('span', { class: 'muted small num', text: plan ? `${done} из ${plan}` : 'Пока без программы' }))),
        plan ? h('span', { class: 'cells', 'aria-hidden': 'true' }, Array.from({ length: plan }, (_, i) => h('i', { class: i < done ? 'is-on' : null }))) : null)),
      h('li', {}, h('button', { type: 'button', class: 'btn btn--small', text: 'Изменить группу', onclick: () => teamSheet(id) }))] : null];
    })));
}

// Группы ещё нет: предложение стоит под списком клиентов и не отодвигает его.
function teamStart() {
  if (teamList().length || teamFree().length < TEAM_MIN) return null;
  const draft = teamDraft(null), asked = draft && teamFree().filter((c) => draft.includes(c.id));
  // Поля нет в базе, пока не выполнен schema.sql: говорим об этом, а не роняем сохранение.
  const ready = DEMO || S.data.clients[0].team !== undefined;
  return h('section', { class: 'meso-box contact-box', 'aria-labelledby': 'crew-h' },
    h('h2', { class: 'path__name', id: 'crew-h', text: 'Вызов недели' }),
    h('p', { class: 'muted small', style: 'margin:0', text: asked?.length ? `Ждём согласия: ${andList(teamNames(asked))}.`
      : `Двое или трое клиентов закрывают неделю вместе и видят, кто сколько сделал из своего плана.${ready ? '' : ' Чтобы собрать группу, выполни файл schema.sql в Supabase → SQL Editor ещё раз, потом обнови страницу.'}` }),
    ready ? h('button', { type: 'button', class: 'btn btn--small ask', text: 'Собрать группу', onclick: () => teamSheet() }) : null);
}

// Согласия ждут часами, поэтому выбор живёт 3 дня, как другие черновики. Отметку о согласии не запоминаем: её ставят осознанно.
const teamKey = (id) => `trainee:team:${id || 'new'}`;
const teamDraft = (id) => { const d = draftGet(teamKey(id))?.rows; return Array.isArray(d) ? d : null; };
const TEAM_ASK = 'Здравствуйте! Предлагаю вызов недели: двое-трое моих клиентов закрывают неделю вместе. Участники увидят ваше имя и сколько тренировок сделано из плана. Веса, упражнения и самочувствие не видны, выйти можно в любой момент. Участвуете?';

function teamSheet(id = null) {
  const was = (teamList().find((x) => x.id === id)?.list || []).map((c) => c.id), free = teamFree(id);
  // Номер новой группы придумываем заранее: повтор после обрыва связи попадёт в неё же.
  const group = id || crypto.randomUUID?.() || null;
  const known = (list) => Array.from({ length: TEAM_MAX }, (_, i) => (free.some((c) => c.id === list[i]) ? list[i] : ''));
  let ids = known(teamDraft(id) || was);
  const picked = () => ids.filter(Boolean), fresh = () => picked().filter((x) => !was.includes(x));
  const same = () => picked().length === was.length && !fresh().length;

  const pickers = ids.map((_, i) => guard(h('select', { class: 'select', onchange: (e) => { ids[i] = e.target.value; agree.checked = false; clearInvalid(agree); keep(); sync(); } }),
    () => (i >= TEAM_MIN || picked().length >= TEAM_MIN || ids[i] ? '' : `Выбери ${['первого', 'второго'][i]} участника`)));
  const agree = h('input', { type: 'checkbox', onchange: () => clearInvalid(agree) });
  guard(agree, () => (!fresh().length || agree.checked ? '' : 'Сначала спроси клиентов, потом отметь согласие'));
  const ask = h('div', { class: 'crew__ask' },
    h('div', { class: 'field' }, h('div', { class: 'crew__top' }, h('span', { text: 'Вопрос клиенту' }), iconBtn('Скопировать вопрос', 'copy', () => copyText(TEAM_ASK, 'Вопрос скопирован'))),
      h('p', { class: 'small', text: TEAM_ASK })),
    h('div', { class: 'field' }, h('label', { class: 'check crew__ok' }, agree, h('span', { text: 'Все согласны показать друг другу имя и число тренировок' }))));
  const young = h('p', { class: 'flow-warn', role: 'status' }), idle = h('p', { class: 'muted small', style: 'margin:0', role: 'status' });
  const reset = h('button', { type: 'button', class: 'btn btn--ghost btn--small crew__reset', text: 'Сбросить выбор', onclick: () => { ids = known(was); agree.checked = false; pickers.concat(agree).forEach(clearInvalid); keep(); sync(); pickers[0].focus(); } });
  const keep = () => { draftPut(teamKey(id), picked(), !same() && picked().length > 0); render(true); }; // под шторкой видно, кого ждём
  const sync = () => {
    pickers.forEach((el, i) => {
      el.replaceChildren(...[['', i < TEAM_MIN ? 'Выбери клиента' : 'Без третьего'], ...free.filter((c) => c.id === ids[i] || !ids.includes(c.id)).map((c) => [c.id, c.name])].map(([v, text]) => h('option', { value: v, text })));
      el.value = ids[i];
      if (picked().length >= TEAM_MIN) clearInvalid(el);
    });
    const list = picked().map((x) => byId(S.data.clients, x)), teens = list.filter((c) => fresh().includes(c.id) && Number(c.age) > 0 && Number(c.age) < 18);
    const off = list.filter((c) => !mateWeek(pathOf(c), mondayOf(today())).plan);
    ask.hidden = id && !fresh().length;
    young.hidden = !teens.length;
    young.textContent = `До 18 лет нужно и согласие родителей: ${andList(teamNames(teens))}.`;
    idle.hidden = !off.length;
    idle.textContent = `На этой неделе без программы: ${andList(teamNames(off))}. В общий счёт не войдёт, пока программа не начнётся.`;
    reset.hidden = same() || !picked().length;
  };

  // После записи: новые строки клиентов вместо старых, черновик не нужен, фокус на карточке группы.
  const write = async (btn, label, body, done) => {
    if (btn.getAttribute('aria-busy') === 'true') return;
    let out;
    try { out = await busy(btn, label, () => api('team', { team: group, day: isoDate(today()), ...body })); } catch (e) { showError(e); btn.focus(); return; }
    for (const row of out.rows) Object.assign(byId(S.data.clients, row.id), row);
    draftDrop(teamKey(id));
    S.fold.crew = out.team || '';
    wrap.remove();
    render(true);
    // Распустили одну из групп: фокус на оставшейся, а если групп больше нет, на «Собрать группу».
    (document.querySelector(`[data-team="${out.team}"]`) || $('.crew .dlist__fold') || $('#crew-h ~ .btn'))?.focus({ preventScroll: true });
    toast(done);
  };
  const wrap = sheet(id ? 'Группа вызова' : 'Новая группа', h('div', { class: 'meso-box' },
    pickers.map((el, i) => field(['Первый участник', 'Второй участник', 'Третий участник, если нужен'][i], el)),
    reset, young, idle, ask), () => [
    id ? h('button', { type: 'button', class: 'btn btn--ghost btn--danger', text: 'Распустить группу', onclick: (e) => inlineConfirm(e.currentTarget.parentElement, {
      text: `Распустить группу? ${andList(teamNames(was.map((x) => byId(S.data.clients, x))))} больше не увидят отметки друг друга.`, verb: 'Распустить',
      onConfirm: (ev) => write(ev.currentTarget, 'Распускаю…', { ids: [] }, 'Группа распущена') }) })
      : h('button', { type: 'button', class: 'btn btn--ghost', text: 'Отмена', onclick: () => wrap.remove() }),
    h('button', { type: 'button', class: 'btn btn--primary', text: id ? 'Сохранить группу' : 'Собрать группу', onclick: (e) => {
      if (!checkFields([...pickers, agree])) return;
      if (id && same()) return wrap.remove();
      write(e.currentTarget, id ? 'Сохраняю…' : 'Собираю…', { ids: picked(), agreed: agree.checked }, id ? 'Группа сохранена' : 'Группа собрана');
    } })]);
  sync();
}

// Куда ведёт кнопка «Написать тренеру» у клиента. Хранится в базе: другой тренер впишет свой.
function contactBox() {
  const box = (...kids) => h('div', { class: 'meso-box contact-box' }, kids);
  if (!S.data.settings) return box(h('p', { class: 'muted small', style: 'margin:0', text: 'Чтобы указать свой контакт для клиентов, выполни файл schema.sql в Supabase → SQL Editor ещё раз.' }));
  const check = (v) => (trainerContact(v) === null ? 'Впиши телефон или @имя в Telegram' : '');
  const el = guard(h('input', { class: 'input', autocomplete: 'off', value: S.data.settings.contact, placeholder: '+7 701 123 45 67 или @имя', onchange: async (e) => {
    const contact = trainerContact(e.target.value);
    if (contact === null) return;
    try {
      S.data.settings = (await api('settings', { contact })).settings;
      e.target.value = contact;
      flashSaved();
    } catch (err) { showError(err); }
  } }), check);
  return box(field('Твой контакт для клиентов', el),
    h('p', { class: 'muted small', style: 'margin:0', text: 'На него ведёт кнопка «Написать тренеру» на странице клиента. Его увидят все, у кого есть ссылка клиента.' }));
}

function rerenderList() {
  const pos = $('#search')?.selectionStart;
  render(true);
  const s = $('#search');
  if (s) { s.focus(); s.setSelectionRange(pos, pos); }
}

function openClient(c, alert) {
  // В тексте комментария клиента могут быть любые слова, поэтому его узнаём по kind, а не по тексту.
  const about = !alert || alert.kind === 'note' ? '' : alert.text;
  if (alert?.kind === 'note' || /Боль|Регресс/.test(about)) S.tab[c.id] = 'history';
  if (alert?.kind === 'parq') S.tab[c.id] = 'profile';
  if (/мезоцикл|Программа не/.test(about)) S.tab[c.id] = 'program';
  // Открываем на текущем мезоцикле; «Пора готовить мезоцикл N» — сразу на N.
  const next = about.match(/мезоцикл (\d)/);
  if (next) S.meso[c.id] = Number(next[1]); else delete S.meso[c.id];
  go(`#/c/${c.id}`);
}

// Мини-график силы: вверх растёт, вниз падает, по полоске на упражнение.
const ofExercises = (n) => plural(n, 'упражнения', 'упражнений', 'упражнений');
function strengthMini(s, any) {
  if (!s.rows.length) {
    const why = any ? 'Сила: пока мало данных' : 'Сила: записей нет';
    return h('span', { class: 'muted small mini__none', role: 'img', 'aria-label': why, 'data-tip': why, text: '—' });
  }
  const of = `из ${s.rows.length} ${ofExercises(s.rows.length)}`;
  // Красным только когда падает половина упражнений или больше. Если меньше, значок серый: и не тревога, и не «всё растёт».
  const [ic, tone, count, label] = s.down * 2 >= s.rows.length ? ['trendDown', 'bad', s.down, `Сила падает: ${s.down} ${of}`]
    : s.up ? ['trendUp', s.down ? 'muted' : 'good', s.up, `Сила растёт: ${s.up} ${of}${s.down ? `, падает: ${s.down}` : ''}`]
      : s.down ? ['trendDown', 'muted', s.down, `Сила падает: ${s.down} ${of}`] : ['equal', 'muted', null, 'Сила без изменений'];
  const shown = s.rows.length > 12 ? [...s.rows.slice(0, 6), ...s.rows.slice(-6)] : s.rows;
  return h('div', { class: 'mini' },
    h('div', { class: 'mini__bars', 'aria-hidden': 'true' }, shown.map((x, i) => h('i', {
      class: x.change > FLAT ? 'is-up' : x.change < -FLAT ? 'is-down' : null,
      style: `--i:${i};--h:${Math.round(5 + Math.min(1, Math.abs(x.change) / 0.4) * 10)}px`,
    }))),
    sig(ic, label, count === null ? null : `${count} из ${s.rows.length}`, `mini__text is-${tone}`));
}

// «Что сделать»: значок дела и глагол; когда делать нечего, хватает одного значка.
function todoCell(step) {
  const quiet = step.kind === 'ok' || step.kind === 'wait';
  return [
    quiet ? sig(STEP_ICON[step.kind], step.text, null, `todo todo--solo is-${step.tone}`)
      : h('b', { class: `todo is-${step.tone}` }, icon(STEP_ICON[step.kind]), h('span', { text: step.text })),
    step.lines.slice(0, 3).map((a) => { const [ic, short] = signal(a); return sig(ic, a.text, short, 'todo__line'); }),
    step.lines.length > 3 ? h('span', { class: 'todo__line', text: `и ещё ${step.lines.length - 3}` }) : null];
}

function clientRow({ client: c, scheme, logs: all }, st, step) {
  const logs = all.filter(inCycle(c));
  const fmt = formatOf(c);
  // Под столбиками только то, чего на них не видно: номер недели и когда занимались.
  const where = !c.start_date ? sig('cal', 'Нет даты старта', '—')
    : !st.started ? sig('play', `Старт ${fmtDay(c.start_date)}`, fmtDay(c.start_date))
      : st.finished ? sig('flag', '12 недель пройдено', '12 недель')
        : sig('cal', `Неделя ${st.week} из ${WEEKS}`, `${st.week} из ${WEEKS}`);
  const d = st.daysSince;
  const when = !st.lastDate ? ['Тренировок ещё не было', '—'] : d === 0 ? ['Последняя тренировка сегодня', 'сегодня']
    : d === 1 ? ['Последняя тренировка вчера', 'вчера'] : [`Последняя тренировка ${d} дн. назад`, `${d} дн. назад`];
  return dtRow(() => openClient(c, step.from), [
    h('div', { class: 'dt__main cr__main' }, avatar(c.name, '', c.id),
      h('div', {},
        h('button', { class: 'dt__link', text: c.name }),
        h('div', { class: 'muted small cr__sub' }, sig(FMT_ICON[fmt.id], fmt.label), h('span', { text: c.goal || 'Цель не указана' })))),
    h('div', { class: 'cr__weeks' }, weekBars(planProgress(c, scheme, logs, today())),
      h('div', { class: 'muted small cr__meta' }, where, st.started && !st.finished ? sig('clock', when[0], when[1]) : null)),
    h('div', { class: 'cr__force' }, strengthMini(strengthSince(exerciseTrends(logs, (w) => isUnload(c, scheme, w))), logs.length > 0)),
    h('div', { class: 'cr__todo' }, S.showArchived ? null : todoCell(step)),
    h('span', { class: 'dt__chev', 'aria-hidden': 'true' }, icon('next'))]);
}

// Пружина по Apple: response (с) и damping ratio. Стартует с текущего значения и скорости пальца.
function spring(from, to, velocity, { response = 0.3, damping = 1 } = {}, onUpdate, onDone) {
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  let x = from, v = velocity, last = performance.now(), raf;
  const step = (now) => {
    let dt = Math.min((now - last) / 1000, 0.05); last = now;
    for (; dt > 0; dt -= 1 / 240) { const d = Math.min(dt, 1 / 240); v += (-k * (x - to) - c * v) * d; x += v * d; }
    onUpdate(x);
    if (Math.abs(x - to) < 0.4 && Math.abs(v) < 8) { onUpdate(to); onDone?.(); } else raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
const project = (v, rate = 0.998) => (v / 1000) * rate / (1 - rate);           // куда долетит бросок
const rubberband = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o)); // мягкая граница

// Пока открыта шторка, страница под ней не прокручивается (iOS Safari иначе листает фон).
let sheetLocks = 0, lockedY = 0;
function lockPage() {
  if (sheetLocks++) return;
  lockedY = window.scrollY;
  Object.assign(document.body.style, { position: 'fixed', top: `-${lockedY}px`, left: '0', right: '0', width: '100%' });
}
function unlockPage() {
  if (sheetLocks === 0 || --sheetLocks) return;
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
  window.scrollTo(0, lockedY);
}

function sheet(title, body, actions) {
  const wrap = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  // Фокус: внутри шторки по кругу, после закрытия — обратно на кнопку, которая её открыла.
  const opener = document.activeElement;
  const openerKey = focusKey($('#app'));
  const box = h('div', { class: 'sheet__box' }, h('div', { class: 'sheet__grab', 'aria-hidden': 'true' }, h('i')), h('h2', { class: 'h2', text: title }), body, h('div', { class: 'row sheet__foot' }, h('span', { class: 'spacer' }), actions(wrap)));
  const nativeRemove = wrap.remove.bind(wrap);
  let closing = false, stop = null, gone = false, returned = false;
  // Фокус возвращаем сразу при закрытии, не дожидаясь конца анимации.
  const giveBack = () => {
    if (returned) return; returned = true;
    if (opener?.isConnected) opener.focus({ preventScroll: true }); else restoreFocus($('#app'), openerKey);
  };
  const finish = () => {
    if (gone) return; gone = true; nativeRemove(); unlockPage(); giveBack();
  };

  // Закрытие симметрично открытию: уезжает туда же, откуда выехала.
  wrap.remove = () => {
    if (closing) return; closing = true;
    stop?.();
    if (!wrap.isConnected) return finish();
    box.style.transition = ''; box.style.transform = ''; wrap.style.removeProperty('--scrim');
    wrap.classList.add('is-closing');
    box.inert = true; giveBack();
    setTimeout(finish, 200);
  };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') wrap.remove(); else trapFocus(box, e); });
  // Касание затемнённого фона не должно листать страницу.
  wrap.addEventListener('touchmove', (e) => { if (!box.contains(e.target)) e.preventDefault(); }, { passive: false });

  // Свайп вниз: 1:1 за пальцем, на отпускании — бросок с инерцией и передачей скорости.
  const grab = box.firstChild;
  let y0 = 0, dy = 0, hist = [];
  const paint = (y) => { dy = y; box.style.transform = `translateY(${y}px)`; wrap.style.setProperty('--scrim', String(Math.max(0, 1 - y / box.offsetHeight))); };
  const begin = (y, t) => { stop?.(); box.style.transition = 'none'; y0 = y - dy; hist = [[t, y]]; };
  const move = (y, t) => {
    const raw = y - y0;
    paint(raw < 0 ? rubberband(raw, box.offsetHeight) : raw);
    hist.push([t, y]); if (hist.length > 6) hist.shift();
  };
  const settle = () => { box.style.transition = ''; box.style.transform = ''; wrap.style.removeProperty('--scrim'); dy = 0; };
  const end = () => {
    const [t1, p1] = hist[0], [t2, p2] = hist[hist.length - 1];
    const v = t2 > t1 ? (p2 - p1) / (t2 - t1) * 1000 : 0;           // px/с
    const H = box.offsetHeight;
    if (dy + project(v) > H * 0.4 || (v > 900 && dy > 24)) {          // решаем по проекции, не по точке отпускания
      closing = true; wrap.style.pointerEvents = 'none'; box.inert = true; giveBack();
      if (reduced()) { settle(); wrap.classList.add('is-closing'); setTimeout(finish, 150); return; }
      stop = spring(dy, H, Math.max(v, 0), { response: 0.3, damping: 1 }, paint, finish);
    } else if (reduced()) settle();
    else stop = spring(dy, 0, v, { response: 0.3, damping: 1 }, paint, settle);
  };

  // Ручка сверху: мышь и палец.
  grab.addEventListener('pointerdown', (e) => {
    if (closing || e.pointerType === 'touch') return;
    grab.setPointerCapture(e.pointerId); begin(e.clientY, e.timeStamp);
  });
  grab.addEventListener('pointermove', (e) => { if (grab.hasPointerCapture(e.pointerId)) move(e.clientY, e.timeStamp); });
  const release = (e) => { if (!grab.hasPointerCapture(e.pointerId)) return; grab.releasePointerCapture(e.pointerId); end(); };
  grab.addEventListener('pointerup', release);
  grab.addEventListener('pointercancel', release);

  // Палец по всей шторке: тянем вниз, только когда содержимое прокручено до самого верха.
  let touch = null; // { id, y, x, mode: 'wait' | 'drag' | 'scroll' }
  box.addEventListener('touchstart', (e) => {
    if (closing || e.touches.length > 1) { touch = null; return; }
    const t = e.touches[0];
    const fromGrab = grab.contains(e.target);
    touch = { id: t.identifier, y: t.clientY, x: t.clientX, mode: fromGrab ? 'drag' : 'wait', top: box.scrollTop <= 0 };
    if (fromGrab) begin(t.clientY, e.timeStamp);
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const t = [...e.changedTouches].find((x) => x.identifier === touch.id);
    if (!t) return;
    if (touch.mode === 'wait') {
      const ddy = t.clientY - touch.y, ddx = t.clientX - touch.x;
      if (!ddy && !ddx) return;
      // Решаем на первом же движении: потом iOS уже не даст отменить свою прокрутку.
      if (e.cancelable && ddy > 0 && ddy >= Math.abs(ddx) && touch.top && box.scrollTop <= 0 && !e.target.closest?.('input[type=range], textarea')) {
        touch.mode = 'drag'; begin(t.clientY, e.timeStamp);
      } else { touch.mode = 'scroll'; return; }
    }
    if (touch.mode === 'drag') { e.preventDefault(); move(t.clientY, e.timeStamp); }
  }, { passive: false });
  const touchEnd = (e) => {
    if (!touch) return;
    if (![...e.changedTouches].some((x) => x.identifier === touch.id)) return;
    const wasDrag = touch.mode === 'drag'; touch = null;
    if (wasDrag) end();
  };
  box.addEventListener('touchend', touchEnd);
  box.addEventListener('touchcancel', touchEnd);

  wrap.append(box);
  lockPage();
  document.body.append(wrap);
  // Шторка выезжает снизу: фокус на поле в этот момент прокручивал её до конца.
  // Открываем всегда сверху, а клавиатуру на телефоне сами не поднимаем.
  box.scrollTop = 0;
  box.tabIndex = -1;
  const firstField = matchMedia('(hover: hover) and (pointer: fine)').matches && wrap.querySelector('input:not([readonly]),select,textarea');
  (firstField || box).focus({ preventScroll: true });
  return wrap;
}

// Подтверждение: заголовок называет объект, кнопка — глагол действия (красная, если необратимо).
// Фокус сразу на «Отмене», Escape закрывает без действия. Возвращает true/false.
function confirmDialog({ title, text, verb, danger = true }) {
  return new Promise((resolve) => {
    let done = false;
    const end = (v, wrap) => { if (done) return; done = true; resolve(v); wrap.remove(); };
    const wrap = sheet(title, text ? h('p', { class: 'muted', style: 'margin:0', text }) : h('span'), (w) => [
      h('button', { class: 'btn btn--ghost', 'data-cancel': '', text: 'Отмена', onclick: () => end(false, w) }),
      h('button', { class: `btn ${danger ? 'btn--danger-solid' : 'btn--primary'}`, text: verb, onclick: () => end(true, w) })]);
    wrap.setAttribute('role', 'alertdialog');
    const nativeRemove = wrap.remove;
    wrap.remove = () => { if (!done) { done = true; resolve(false); } nativeRemove.call(wrap); };
    wrap.querySelector('[data-cancel]').focus({ preventScroll: true });
  });
}
// Подтверждение прямо в шторке: вместо второй шторки поверх первой меняем ряд кнопок.
function inlineConfirm(row, { text, verb, onConfirm }) {
  const old = [...row.childNodes];
  const back = () => { row.replaceChildren(...old); trigger?.focus(); };
  const trigger = document.activeElement;
  const cancel = h('button', { class: 'btn btn--ghost', text: 'Отмена', onclick: back });
  row.replaceChildren(h('span', { class: 'confirm-row__text', role: 'alert', text }), cancel,
    h('button', { class: 'btn btn--danger-solid', text: verb, onclick: onConfirm }));
  cancel.focus();
}

function newClientSheet() {
  const d = { name: '', goal: '', format: 'gym', scheme_id: S.data.schemes[0]?.id || '', start_date: isoDate(nextMonday()) };
  const nameIn = input('', (v) => { d.name = v; }, { required: true, autocomplete: 'off', requiredMsg: 'Впиши имя клиента, например Айгерим Сапарова', oninput: (e) => { d.name = e.target.value; } });
  const nameEl = field('Имя и фамилия', nameIn);
  sheet('Новый клиент', h('div', { class: 'meso-box' },
    nameEl,
    field('Цель', input('', (v) => { d.goal = v; }, { placeholder: 'Например: похудение, первые подтягивания' })),
    field('Где тренируется', select(CLIENT_FORMATS.map((f) => [f.id, f.label]), d.format, (v) => { d.format = v; })),
    field('Схема на 12 недель', select([['', 'Без схемы'], ...S.data.schemes.map((s) => [s.id, s.name])], d.scheme_id, (v) => { d.scheme_id = v; })),
    field('Дата старта', input(d.start_date, (v) => { d.start_date = v; }, { type: 'date' }))),
  (wrap) => [
    h('button', { class: 'btn btn--ghost', onclick: () => wrap.remove(), text: 'Отмена' }),
    h('button', { class: 'btn btn--primary', text: 'Добавить', onclick: async (e) => {
      const btn = e.currentTarget;
      // Пока карточка создаётся, второе нажатие не должно завести дубль.
      if (btn.getAttribute('aria-busy') === 'true' || !checkFields([nameIn])) return;
      let c;
      try {
        c = await busy(btn, 'Добавляю…', () => save('clients', { name: d.name.trim(), goal: d.goal.trim() || null, format: d.format, scheme_id: d.scheme_id || null, start_date: d.start_date || null, weeks: [], meso: [] }));
      } catch { return btn.focus(); } // ошибку уже показал save(), введённое остаётся в шторке
      wrap.remove();
      S.tab[c.id] = 'profile';
      go(`#/c/${c.id}`);
    } }),
  ]);
}

// ---------- Новый цикл ----------
const NEED_SCHEMA = 'Сначала выполни файл schema.sql в Supabase → SQL Editor, потом обнови страницу.';

// После запуска и отмены программа другая: берём всё заново и открываем «Программу».
async function cycleChanged(c, text) {
  if (!DEMO) S.data = await api('load');
  delete S.meso[c.id];
  delete S.logSel[c.id];
  S.tab[c.id] = 'program';
  render();
  toast(text);
}

function cycleSheet(c) {
  if (c.cycle === undefined) return toast(NEED_SCHEMA, true);
  const next = nextCycle(c, schemeOf(c), rowsOf(c), allLogsOf(c));
  let start = isoDate(nextMonday());
  const workouts = [...new Set(next.rows.map((r) => r.workout))];
  const body = h('div', {},
    field('Дата старта', input(start, (v) => { start = v; }, { type: 'date' })),
    h('p', { class: 'muted small', style: 'margin:12px 0 0', text: `Упражнения мезоцикла ${next.from} станут мезоциклом 1 с рабочими весами. МЦ2 и МЦ3 составишь по ходу. Журнал, анкета и ссылка клиента остаются.${goalOf(c) ? ' Цель на новый цикл поставь заново.' : ''}` }),
    workouts.map((w) => h('div', {},
      h('b', { class: 'cyc__head', text: w }),
      next.rows.filter((r) => r.workout === w).map((r) => h('div', { class: 'cyc' },
        h('span', { text: r.name }),
        h('span', { class: 'num muted', text: [r.sets ? `${r.sets} × ${r.reps || '—'}` : r.reps, r.loads[0] === null ? null : fmtWeight(r.loads[0])].filter(Boolean).join(', ') }))))));
  sheet('Новый цикл', body, (w) => [
    h('button', { class: 'btn btn--ghost', text: 'Отмена', onclick: () => w.remove() }),
    h('button', { class: 'btn btn--primary', text: 'Начать новый цикл', onclick: async (e) => {
      const btn = e.currentTarget;
      if (!start) return toast('Укажи дату старта', true);
      if (btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      try {
        await api('cycleStart', { client_id: c.id, start, from: c.cycle, meso: next.meso, places: next.places, rows: next.rows });
        w.remove();
        await cycleChanged(c, `Начат цикл ${c.cycle + 1}`);
      } catch (err) { showError(err); btn.removeAttribute('aria-busy'); }
    } })]);
}

async function undoCycle(c) {
  const ok = await confirmDialog({ title: 'Вернуть прошлый цикл?', text: 'Новая программа удалится вместе с правками в ней, вернётся прежняя.', verb: 'Вернуть' });
  if (!ok) return;
  try {
    await api('cycleUndo', { client_id: c.id, cycle: c.cycle });
    await cycleChanged(c, 'Прошлый цикл возвращён');
  } catch (e) { showError(e); }
}

function nextMonday() {
  const t = today();
  const wd = (t.getDay() + 6) % 7;
  return addDays(t, wd === 0 ? 0 : 7 - wd);
}

// ---------- Клиент ----------
// Четыре вкладки: план, факт, питание, подсказки. Анкета и запись тренировки — подэкраны со своей кнопкой «назад».
const TABS = [['program', 'Программа'], ['history', 'Журнал'], ['food', 'Питание'], ['ai', 'Помощник']];
const SUBVIEWS = { profile: { title: 'Анкета' }, log: { title: 'Запись тренировки', parent: 'history' } };

// Путь работы с клиентом: анкета → программа → отправка → мониторинг ↔ правки.
// Первые три шага делаются один раз, дальше цикл до конца 12 недель.
function clientFlow(c, st) {
  const parq = Array.from({ length: 7 }, (_, i) => (c.parq || [])[i] ?? null);
  const anketa = parq.every((a) => a !== null) && fmsResult(c.fms).complete;
  const rows = programOf(c).length;
  const sent = sentTo(c);
  const idle = st.alerts.find((a) => a.tone === 'warn');
  const fix = st.alerts.find((a) => a.kind !== 'note' && (a.tone === 'bad' || /мезоцикл|закончилась/.test(a.text)));
  const last = !st.lastDate ? 'Тренировок не было' : st.daysSince === 0 ? 'Тренировка сегодня' : `Тренировка ${st.daysSince} дн. назад`;
  const steps = [
    { n: 1, name: 'Анкета', done: anketa, hint: anketa ? 'Заполнена' : 'PAR-Q и FMS', go: () => { S.tab[c.id] = 'profile'; render(); } },
    { n: 2, name: 'Программа', done: rows > 0, hint: rows ? `${rows} ${plural(rows, 'упражнение', 'упражнения', 'упражнений')}` : 'Не составлена', go: () => { S.tab[c.id] = 'program'; render(); } },
    { n: 3, name: 'Отправка', done: sent, hint: sent ? 'Ссылка у клиента' : 'Не отправлена', go: (e) => shareSheet(c, e.currentTarget) },
    { n: 4, name: 'Мониторинг', done: false, warn: !!idle, hint: idle ? idle.text : last, go: () => { S.tab[c.id] = 'history'; render(); } },
    { n: 5, name: 'Правки', done: false, warn: !!fix, hint: fix ? fix.text : 'Пока не нужны', go: () => {
      const next = fix && fix.text.match(/мезоцикл (\d)/);
      if (next) S.meso[c.id] = Number(next[1]);
      S.tab[c.id] = /Боль|Регресс/.test(fix?.text || '') ? 'history' : 'program'; render();
    } },
  ];
  // Недозаполненная анкета не держит работающего клиента на шаге 1: она просто остаётся без галочки.
  const cur = !rows ? steps[anketa ? 1 : 0] : !sent ? steps[2] : fix ? steps[4] : steps[3];
  return { steps, cur, anketa, rows, sent };
}

// Главное из анкеты, что нужно на каждой тренировке: допуск, ограничения, FMS.
function anketaBrief(c, flow) {
  const ps = parqStatus(c.parq, c.med_clearance);
  const fms = fmsResult(c.fms);
  const flags = activeFlags(c);
  const asym = fms.rows.filter((x) => x.asym).length;
  return [
    ps.tone === 'bad' ? chip('нужен допуск врача', 'bad', 'shield', 'PAR-Q: нужен допуск врача') : null,
    flags.length ? chip(flags.join(', '), 'warn', 'alert', `Ограничения: ${flags.join(', ')}`) : null,
    fms.complete ? chip(`FMS ${fms.total} из 21${asym ? `, асимметрия в ${asym} ${plural(asym, 'тесте', 'тестах', 'тестах')}` : ''}`, fms.risk ? 'warn' : 'muted') : null,
  ];
}

// Редкие и опасные действия убраны в меню: на телефоне шапка не должна занимать пол-экрана.
function clientMenu(c) {
  let wrap;
  const item = (text, run, extra = '') => h('button', { type: 'button', class: `btn ${extra}`, text, onclick: async () => { wrap.remove(); await run(); } });
  wrap = sheet(c.name, h('div', { class: 'menu' },
    item(c.archived ? 'Вернуть из архива' : 'В архив', async () => { await save('clients', { id: c.id, archived: !c.archived }); render(); }),
    item('Удалить клиента', () => deleteClient(c), 'btn--danger')),
  (w) => [h('button', { type: 'button', class: 'btn btn--ghost', text: 'Закрыть', onclick: () => w.remove() })]);
}

function viewClient(c) {
  const st = clientStatus(c, schemeOf(c), allLogsOf(c), today(), rowsOf(c));
  const flow = clientFlow(c, st);
  // Новый клиент открывается на анкете, клиент без программы — на программе, рабочий — на тренировках.
  let tab = S.tab[c.id] || (!flow.anketa && !flow.rows ? 'profile' : flow.rows ? 'history' : 'program');
  if (tab === 'weeks') tab = 'program'; // «Недели» теперь внутри «Программы»
  if (tab === 'progress') tab = 'history'; // «Прогресс» теперь внутри «Журнала»
  const sub = SUBVIEWS[tab];
  const open = (id) => { S.tab[c.id] = id; render(); };
  // В зале тренеру нужно первое поле, а не карточка клиента: от шапки остаётся имя и предупреждение о допуске.
  const logging = tab === 'log';
  const parq = st.alerts.find((a) => a.kind === 'parq');
  const head = logging ? h('div', {},
    h('button', { class: 'back', onclick: () => open(sub.parent) }, icon('back'), TABS.find(([id]) => id === sub.parent)[1]),
    h('h1', { class: 'h2', style: 'margin:4px 0 8px', text: c.name }),
    parq ? h('p', { class: 'flow-warn', style: 'margin:0 0 8px', text: parq.text }) : null) : h('div', {},
    h('div', { class: 'navrow' },
      h('button', { class: 'back', onclick: () => go('#/') }, icon('back'), 'Клиенты'),
      h('div', { class: 'navrow__actions' },
        // Точка на значке вместо подписи «Анкета не заполнена».
        tab === 'profile' ? null : iconBtn(flow.anketa ? 'Открыть анкету' : 'Открыть анкету: не заполнена', 'form', () => open('profile'), flow.anketa ? {} : { class: 'icon icon--dot' }),
        iconBtn('Поделиться ссылкой', 'share', (e) => shareSheet(c, e.currentTarget)),
        iconBtn('Действия с клиентом', 'more', () => clientMenu(c)))),
    h('div', { class: 'who' }, avatar(c.name, 'av--lg', c.id),
      h('div', {},
        h('h1', { class: 'h1', text: c.name }),
        h('div', { class: 'muted who__sub' },
          sig(FMT_ICON[formatOf(c).id], formatOf(c).label, null, 'meta-ico'),
          // В «Журнале» это видно в сводке, словами.
          selfLogs(c) && tab !== 'history' ? sig('phone', 'Отмечает сам по ссылке', null, 'meta-ico') : null,
          h('span', { text: [c.goal, schemeOf(c)?.name].filter(Boolean).join(', ') || 'Цель не указана' })))),
    h('div', { class: 'client__meta' },
      // В «Журнале» неделя, боль и регресс уже на экране крупнее.
      st.started && !st.finished && tab !== 'history' ? chip(`Неделя ${st.week} из ${WEEKS}, МЦ${st.meso}`) : null,
      !st.started && c.start_date ? chip(fmtDay(c.start_date), 'info', 'play', `Старт ${fmtDay(c.start_date)}`) : null,
      anketaBrief(c, flow),
      // Комментарий клиента в пилюлю не кладём: он целиком виден в журнале. PAR-Q уже показывает anketaBrief.
      st.alerts.filter((a) => a.kind !== 'note' && a.kind !== 'parq' && !(tab === 'history' && /^(Боль|Регресс)/.test(a.text)))
        .map((a) => { const [ic, short] = signal(a); return chip(short, a.tone, ic, a.text); })),
    st.finished && programOf(c).length ? h('div', { class: 'next-step' },
      h('p', { text: '12 недель пройдено. Новый цикл начнётся с упражнений последнего мезоцикла и рабочих весов.' }),
      h('button', { class: 'btn btn--primary', text: 'Начать новый цикл', onclick: () => cycleSheet(c) })) : null);
  const active = sub ? sub.parent : tab;
  const tabs = tabKeys(h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Разделы клиента' }, TABS.map(([id, name]) =>
    h('button', { class: `tab${active === id ? ' is-active' : ''}`, role: 'tab', 'aria-selected': String(active === id), text: name, onclick: () => { S.tab[c.id] = id; render(true); } }))));
  // Подэкран: кнопка назад ведёт к вкладке-родителю (анкета — к программе или тренировкам).
  const back = sub && (sub.parent || (flow.rows ? 'history' : 'program'));
  const subHead = sub ? h('div', { class: 'subhead' },
    h('button', { class: 'back', onclick: () => open(back) }, icon('back'), TABS.find(([id]) => id === back)[1]),
    h('h2', { class: 'h2', text: sub.title })) : null;
  const body = { log: tabLog, program: tabProgram, history: tabHistory, food: tabFood, profile: tabProfile, ai: tabChat }[tab](c);
  const top = topBar(dock(0, ' dock--inner'));
  return logging ? [top, head, body] : [top, head, tabs, subHead, body];
}

// Одна тренировка = записи одного дня по одной тренировке программы от одного автора.
function sessionsOf(c) {
  const map = new Map();
  for (const l of allLogsOf(c)) {
    const key = `${l.date}|${l.workout}|${l.by_client ? 1 : 0}|${l.cycle || 1}`;
    if (!map.has(key)) map.set(key, { date: l.date, workout: l.workout, week: l.week, cycle: l.cycle || 1, by_client: !!l.by_client, items: [] });
    map.get(key).items.push(l);
  }
  return [...map.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

// ---------- Журнал: сначала выводы, потом список ----------
// Где клиент сейчас — одним блоком, тут же запись тренировки.
function journalSummary(c) {
  const pp = planProgress(c, schemeOf(c), logsOf(c), today());
  const last = allLogsOf(c).reduce((m, l) => (!m || l.date > m ? l.date : m), null);
  const since = last ? daysBetween(last, today()) : null;
  const where = !c.start_date ? 'Нет даты старта' : !pp.started ? `Старт ${fmtDay(c.start_date)}` : pp.finished ? '12 недель пройдено' : `Неделя ${pp.week} из ${WEEKS}`;
  const game = last ? levelOfClient(c) : null;
  const when = since === null ? ['Тренировок ещё не было', 'ещё не было'] : since === 0 ? ['Последняя тренировка сегодня', 'сегодня']
    : since === 1 ? ['Последняя тренировка вчера', 'вчера'] : [`Последняя тренировка ${since} дн. назад`, `${since} дн. назад`];
  return h('section', { class: 'sum', 'aria-label': 'Сводка' },
    h('div', { class: 'sum__top' },
      h('div', { class: 'arc' },
        arcSvg(pp.weeks.map((w, i) => ({ t: i / 11, state: w.state, brk: i % 4 === 0, thin: w.unload })), pp.due ? `${where}, ${pp.done} из ${pp.due} ${ofWorkouts(pp.due)} по плану` : where),
        h('div', { class: 'arc__in', 'aria-hidden': 'true' }, pp.started && !pp.finished ? [h('b', { text: pp.week }), h('span', { text: `неделя из ${WEEKS}` })] : h('b', { class: 'is-text', text: where }))),
      pp.weeks.some((w) => w.unload) ? h('p', { class: 'arc__key', text: 'Узкие деления: разгрузка' }) : null,
      pp.due ? sig('checkCircle', `${pp.done} из ${pp.due} ${ofWorkouts(pp.due)} по плану`, `${pp.done} из ${pp.due} ${ofWorkouts(pp.due)}`, 'sum__done') : null),
    h('div', { class: 'sum__foot' },
      h('div', { class: 'sum__sub sum__facts' }, sig('clock', when[0], when[1]), selfLogs(c) ? sig('phone', 'Отмечает сам по ссылке', 'отмечает сам') : null,
        game ? sig('level', `Уровень ${game.level}: ${pointsText(game.points)}, ${leftText(game)}`, `уровень ${game.level}`) : null),
      h('button', { type: 'button', class: 'btn sum__btn', 'aria-label': 'Записать тренировку', onclick: () => { delete S.logSel[c.id]?.from; S.tab[c.id] = 'log'; render(); } }, icon('plus'), 'Записать')));
}

// Боль 4+ за две недели — сразу под сводкой, с заменой упражнения в одно нажатие.
function painCard(c) {
  const recent = allLogsOf(c).filter((l) => Number(l.pain) >= 4 && daysBetween(l.date, today()) <= 14)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.pain - a.pain);
  const top = recent[0];
  if (!top) return null;
  const times = new Set(recent.filter((l) => l.name === top.name).map((l) => l.date)).size;
  const rows = programOf(c);
  const meso = mesoOf(Math.min(Math.max(weekInfo(c.start_date, today()).week, 1), WEEKS));
  const row = rows.find((r) => r.meso === meso && r.workout === top.workout && r.name === top.name);
  const was = !row && rows.find((r) => r.id === top.plan_row_id && r.name !== top.name);
  return h('section', { class: 'card pain' },
    h('h2', { class: 'pain__head' }, icon('bolt'), `Боль ${top.pain} из 10`),
    h('p', { class: 'small', text: [shortName(top.name), fmtDay(top.date), times > 1 ? `${times} ${plural(times, 'тренировка', 'тренировки', 'тренировок')} за 2 недели` : null].filter(Boolean).join(', ') }),
    top.comment ? h('p', { class: 'small muted pain__note' }, icon('comment'), h('span', { class: 'sr-only', text: 'Комментарий: ' }), h('span', { text: `«${top.comment}»` })) : null,
    row ? h('button', { type: 'button', class: 'btn btn--small', 'aria-label': 'Заменить упражнение', onclick: () => exercisePicker(c, row, placeOf(c, meso, row.workout)) }, icon('swap'), 'Заменить')
      : was ? h('p', { class: 'small muted pain__note' }, icon('check'), h('span', { text: `В программе уже «${was.name}».` })) : null);
}

const pctText = (v) => { const n = Math.round(v * 100); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`; };

// Сила с начала цикла: одна диаграмма вместо карточек, подробности по нажатию.
function strengthBlock(c) {
  const scheme = schemeOf(c);
  const trends = exerciseTrends(logsOf(c), (w) => isUnload(c, scheme, w));
  if (!trends.length) return null;
  const s = strengthSince(trends);
  const neg = Math.max(0, ...s.rows.map((t) => -t.change));
  const span = Math.max(0.2, neg + Math.max(0, ...s.rows.map((t) => t.change)));
  const zero = (neg / span) * 100;
  const item = (t, i) => {
    const last = t.pts[t.pts.length - 1];
    const v = t.change;
    const label = t.regress ? `Регресс: ${t.why}` : t.trend === 'up' ? 'К прошлой рабочей неделе растёт' : t.trend === 'down' ? 'Ниже прошлой рабочей недели'
      : t.trend === 'flat' ? 'К прошлой рабочей неделе без изменений' : t.pts.length > 1 ? 'Пока не с чем сравнить' : 'Пока одна запись';
    const tone = t.regress || t.trend === 'down' ? 'bad' : t.trend === 'up' ? 'good' : 'muted';
    // Стрелка говорит «растёт» или «ниже», словами остаётся только с чем сравнили.
    const [trendIc, short] = t.regress ? ['trendDown', label]
      : t.trend ? [{ up: 'trendUp', down: 'trendDown', flat: 'equal' }[t.trend], 'к прошлой рабочей неделе'] : ['clock', label];
    const rir = last.rir !== null && last.rir !== undefined && last.rir !== '' ? `, запас ${last.rir}` : '';
    return h('details', { class: 'force', 'data-key': `force|${t.name}` },
      h('summary', {},
        h('span', { class: 'force__name' }, t.regress ? sig('trendDown', 'Регресс', null, 'force__flag') : null, shortName(t.name)),
        // Пока сравнивать не с чем, вместо пустой шкалы — последний результат.
        v === null ? h('span', { class: 'force__last', text: `${fmtWeight(last.weight)} × ${last.reps}` }) : [
          h('span', { class: 'force__track', 'aria-hidden': 'true' }, h('u', { style: `left:${zero}%` }),
            h('i', { class: v > FLAT ? 'is-up' : v < -FLAT ? 'is-down' : null, style: `--i:${i};${v < -FLAT ? `right:${100 - zero}%` : `left:${zero}%`};width:${(Math.abs(v) / span) * 100}%` })),
          h('b', { class: 'force__val', text: pctText(v) })]),
      h('div', { class: 'force__more' },
        h('div', { class: 'small', text: `Неделя ${last.week}${last.deload ? ', разгрузка' : ''}: ${fmtWeight(last.weight)} × ${last.reps}${rir}` }),
        sig(trendIc, label, short, `small force__trend is-${tone}`),
        spark(t.line, tone === 'bad')));
  };
  // Как считается — по значку «i», чтобы абзац не висел под диаграммой.
  const how = s.rows.length ? h('p', { class: 'muted small strength__note', hidden: !S.how, text: 'Расчётный максимум по весу, повторам и запасу. Разгрузочные недели не сравниваются. Регресс значит, что результат падает две рабочие недели подряд или запас упал при том же весе.' }) : null;
  const howBtn = how ? iconBtn('Как считается', 'info', () => smooth(() => {
    S.how = how.hidden;
    how.hidden = !S.how;
    howBtn.setAttribute('aria-expanded', String(S.how));
  }), { 'aria-expanded': String(!!S.how) }) : null;
  return h('section', { class: 'card strength' },
    h('div', { class: 'strength__top' }, h('h2', { class: 'strength__h', text: 'Сила с начала цикла' }), howBtn),
    how,
    h('div', {}, [...s.rows, ...trends.filter((t) => t.change === null)].map(item)),
    s.rows.length ? null : h('p', { class: 'muted small strength__note', text: 'Динамика появится, когда будет вторая рабочая неделя с записями.' }));
}

function tabHistory(c) {
  if (!programOf(c).length && !allLogsOf(c).length) return emptyState('Программа ещё пустая', 'Тренировки записываются по упражнениям программы. Сначала составь её.',
    act('Составить программу', () => { S.tab[c.id] = 'program'; render(); }, true));
  const all = sessionsOf(c);
  const more = S.histMore?.[c.id];
  const shown = more ? all : all.slice(0, 5);
  const logs = logsOf(c);
  const best = new Set(recordList(allLogsOf(c)).map((r) => r.log.id)); // за всё время, как видит клиент
  const item = (s) => {
    const pain = Math.max(0, ...s.items.map((l) => Number(l.pain) || 0));
    const n = new Set(s.items.map((l) => l.name)).size;
    const rec = s.items.some((l) => best.has(l.id));
    return h('details', { class: 'sess', 'data-key': `${s.date}|${s.workout || ''}` },
      h('summary', {},
        h('span', { class: 'sess__date num', text: fmtDay(s.date) }),
        h('span', { class: 'sess__main' }, h('b', { text: s.workout || 'Тренировка' }),
          h('span', { class: 'muted small sess__meta' },
            s.cycle !== (c.cycle || 1) ? h('span', { text: `цикл ${s.cycle}` }) : null,
            s.week ? h('span', { text: `нед. ${s.week}` }) : null,
            sig('dumbbell', `${n} ${plural(n, 'упражнение', 'упражнения', 'упражнений')}`, String(n)),
            s.by_client ? sig('phone', 'Отметил клиент') : sig('pencil', 'Записал тренер'),
            s.items.some((l) => l.comment) ? sig('comment', 'Есть комментарий') : null,
            rec ? sig('trophy', 'Личный рекорд', null, 'is-record') : null,
            pain ? sig('bolt', `Боль ${pain} из 10`, String(pain), pain >= 4 ? 'is-bad' : 'is-warn') : null))),
      h('ul', { class: 'sess__list' }, s.items.map((l) => h('li', {},
        h('span', {}, shortName(l.name), best.has(l.id) ? sig('trophy', 'Личный рекорд', null, 'sess__record') : null),
        h('span', { class: 'num muted', text: [l.weight ? fmtWeight(l.weight) : null, l.reps ? `× ${l.reps}` : null].filter(Boolean).join(' ') || 'отмечено' }),
        l.comment ? h('span', { class: 'sess__note', text: `«${l.comment}»` }) : null))));
  };
  const pains = logs.filter((l) => Number(l.pain) >= 1).slice(0, 10);
  return h('div', { class: 'journal' },
    h('div', { class: 'journal__col' }, journalSummary(c), painCard(c), strengthBlock(c)),
    h('div', { class: 'journal__col' },
      h('section', {},
        h('div', { class: 'journal__head' }, h('h2', { class: 'h2', text: 'Последние тренировки' }), all.length ? h('span', { class: 'muted small num' }, h('span', { class: 'sr-only', text: 'всего ' }), String(all.length)) : null),
        all.length
          ? [shown.map(item), all.length > shown.length ? h('button', { class: 'btn btn--ghost btn--small', text: `Показать все ${all.length}`, onclick: () => { (S.histMore ||= {})[c.id] = true; render(); } }) : null]
          : emptyState('Тренировок пока нет', selfLogs(c)
            ? 'Когда клиент отметит тренировку по своей ссылке, она появится здесь.'
            : 'Запиши первую тренировку, и здесь появится история и рост силы.')),
      logs.length ? aiReviewCard(c) : null,
      pains.length ? h('section', {},
        h('div', { class: 'journal__head' }, h('h2', { class: 'h2', text: 'Боль на тренировках' })),
        h('table', { class: 'table' }, h('tr', {}, h('th', { text: 'Дата' }), h('th', { text: 'Упражнение' }), h('th', { text: 'Боль' }), h('th', { text: 'Комментарий' })),
          pains.map((l) => h('tr', {}, h('td', { class: 'num', text: fmtDay(l.date) }), h('td', { text: shortName(l.name) }), h('td', {}, chip(String(l.pain), Number(l.pain) >= 4 ? 'bad' : 'warn')), h('td', { class: 'muted', text: l.comment || '' }))))) : null,
      logs.length || ['weight', 'waist'].includes(goalOf(c)?.kind) ? measurementsBlock(c) : null));
}

// Ссылки клиентам всегда на основной адрес: тестовые адреса Vercel (trainee-xxxx-….vercel.app)
// закрыты входом в Vercel, и клиент вместо программы увидит просьбу зарегистрироваться.
const SHARE_ORIGIN = location.hostname.endsWith('.vercel.app') ? 'https://trainee-psi-three.vercel.app' : location.origin;

async function shareSheet(c, btn) {
  let cur = c;
  // Пустую программу не отправляем: клиент открыл бы пустую страницу. Строки без упражнения тоже пустые.
  const ready = programOf(c).length;
  const blank = rowsOf(c).length - ready;
  if (!cur.share_token && !ready) {
    sheet('Сначала программа', h('p', { class: 'muted', style: 'margin:0', text: `Ссылка покажет клиенту программу на неделю. ${blank ? 'В строках пока не выбраны упражнения' : 'Пока в программе нет упражнений'}, отправлять нечего.` }),
      (wrap) => [h('button', { class: 'btn btn--ghost', onclick: () => wrap.remove(), text: 'Отмена' }), h('button', { class: 'btn btn--primary', text: blank ? 'Выбрать упражнения' : 'Составить программу', onclick: () => { wrap.remove(); S.tab[c.id] = 'program'; render(); } })]);
    return;
  }
  if (!cur.share_token) {
    let row;
    try { ({ row } = await (btn ? busy(btn, 'Создаю ссылку…', () => api('share', { client_id: c.id })) : api('share', { client_id: c.id }))); }
    catch (e) { showError(e); return; }
    Object.assign(c, row);
    cur = c;
    render(); // шаг «Отправка» отмечается сразу
  }
  const url = `${SHARE_ORIGIN}/c/${cur.share_token}`;
  sheet('Ссылка для клиента', h('div', { class: 'meso-box' },
    h('p', { class: 'muted', style: 'margin:0', text: 'По ссылке клиент видит тренировку на сегодня, программу на неделю и «Путь»: цель, рекорды, уровень и вызов недели. Анкеты, FMS и твоих заметок там нет. Правки в программе он увидит по этой же ссылке.' }),
    !ready ? h('p', { class: 'flow-warn', text: 'Программа пока пустая: клиент откроет ссылку и ничего не увидит. Сначала добавь упражнения во вкладке «Программа».' })
      : blank ? h('p', { class: 'flow-warn', text: `Строки «${PICK_NAME}» клиент не увидит, сейчас их ${blank}.` }) : null,
    parqStatus(cur.parq, cur.med_clearance).tone === 'bad' ? h('p', { class: 'flow-warn', text: 'В анкете есть ответ «Да», а допуск врача не отмечен. Получи допуск до того, как клиент начнёт тренироваться.' }) : null,
    h('input', { class: 'input', value: url, readonly: true, onfocus: (e) => e.target.select() })),
  (wrap) => [
    h('button', { class: 'btn btn--ghost btn--danger', text: 'Выпустить новую ссылку', onclick: (e) => inlineConfirm(e.currentTarget.parentElement, {
      text: `Выпустить новую ссылку для ${c.name}? Старая перестанет работать.`, verb: 'Выпустить новую',
      onConfirm: async (ev) => {
        try { const { row } = await busy(ev.currentTarget, 'Выпускаю…', () => api('share', { client_id: c.id })); Object.assign(c, row); }
        catch (err) { showError(err); return; }
        wrap.remove();
        shareSheet(c);
      } }) }),
    h('button', { class: 'btn btn--primary', text: 'Скопировать ссылку', onclick: async () => {
      try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast('Выдели ссылку и скопируй вручную'); }
    } }),
  ]);
}

// Черновики записей: введённое не теряется при смене вкладки, перерисовке и перезагрузке.
// Хранятся 3 дня, стираются после сохранения или по «Сбросить».
const DRAFT_TTL = 3 * 864e5;
function draftGet(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key) || 'null');
    if (!d || Date.now() - d.at > DRAFT_TTL) { localStorage.removeItem(key); return null; }
    return d;
  } catch { return null; }
}
function draftPut(key, rows, has = Object.values(rows).some((d) => d.weight !== '' || d.reps !== '' || d.rir !== '' || d.pain !== '' || d.comment)) {
  try { has ? localStorage.setItem(key, JSON.stringify({ at: Date.now(), rows })) : localStorage.removeItem(key); } catch {}
}
function draftDrop(key) { try { localStorage.removeItem(key); } catch {} }
function draftAgo(at) {
  const m = Math.round((Date.now() - at) / 6e4);
  return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : 'вчера или раньше';
}

// ---------- Подэкран «Запись тренировки»: результаты в зале ----------
function tabLog(c) {
  const scheme = schemeOf(c);
  const rows = programOf(c);
  if (!rows.length) return emptyState('Программа ещё пустая', 'Добавь упражнения в программу, и здесь можно будет записывать веса и повторы на тренировке.', act('Составить программу', () => { S.tab[c.id] = 'program'; render(); }, true));
  const wi = weekInfo(c.start_date, today());
  const sel = S.logSel[c.id] ||= { week: Math.min(Math.max(wi.week, 1), WEEKS), workout: null, date: isoDate(today()) };
  const meso = mesoOf(sel.week);
  const wos = workoutsWithRows(rows, meso);
  // Та же очередь, что видит клиент: по кругу после последней записанной.
  if (!wos.includes(sel.workout)) sel.workout = nextWorkout(rows, logsOf(c), meso, sel.date);
  const info = mesoInfo(c, scheme, meso);
  const meta = weekMeta(c, scheme, sel.week);
  const list = rowsFor(rows, meso, sel.workout);
  const logs = logsOf(c);
  const history = allLogsOf(c);
  const drafts = new Map();
  const numEls = [];
  const repsEls = new Map();
  const fills = new Map(); // вес, вписанный в поле каждого упражнения
  const fillers = []; // «Как в плане» для каждого упражнения дня
  const allBtn = h('button', { type: 'button', class: 'btn btn--small', text: 'Всё по плану', 'aria-label': 'Всё по плану: вписать вес и повторы во все упражнения', onclick: () => fillers.forEach((f) => f.fill()) });
  // Кнопка не пропадает из раскладки, а прячется, когда вписывать больше нечего.
  const offerAll = () => { allBtn.style.visibility = fillers.some((f) => f.empty().length) ? '' : 'hidden'; };
  const dKey = `trener.draft.${c.id}.${sel.date}`;
  const stored = draftGet(dKey);
  // В черновик идёт только то, что отличается от записанного, иначе форма пишет о несохранённом вводе на пустом месте.
  const keep = () => draftPut(dKey, Object.fromEntries([...draftAll.entries()].flatMap(([id, d]) => {
    const row = { weight: d.weight, reps: d.reps, rir: d.rir, pain: d.pain, comment: d.comment };
    const was = logs.find((l) => l.plan_row_id === id && l.date === sel.date);
    return Object.entries(row).some(([k, v]) => String(v ?? '') !== String(was?.[k] ?? '')) ? [[id, row]] : [];
  })));
  // все упражнения дня (из любой тренировки), чтобы смена Т1/Т2 не стирала чужой черновик
  const draftAll = new Map(Object.entries(stored?.rows || {}));

  const controls = h('div', { class: 'grid3' },
    field('Неделя', select(Array.from({ length: WEEKS }, (_, i) => [i + 1, `${i + 1}${i + 1 === wi.week ? ', сейчас' : ''}`]), sel.week, (v) => { sel.week = Number(v); render(); })),
    field('Тренировка', select(wos.map((w) => [w, `${w}, ${placeOf(c, meso, w).toLowerCase()}`]), sel.workout, (v) => { sel.workout = v; render(); })),
    // Запись за прошлый день берёт план и вес той недели, а не нынешней.
    field('Дата', input(sel.date, (v) => { sel.date = v; const at = v && weekInfo(c.start_date, v); if (at?.started && !at.finished) sel.week = at.week; render(); }, { type: 'date' })));

  const cards = list.map((r) => {
    const p = planFor(r, sel.week, c, scheme);
    const existing = logs.find((l) => l.plan_row_id === r.id && l.date === sel.date);
    const before = history.filter((l) => l.date < sel.date || (l.date === sel.date && l.plan_row_id !== r.id));
    const prev = before.filter((l) => l.name === r.name).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const record = recordNote(r, sel.week, c, scheme, existing, before);
    const w = fillWeight(r, sel.week, c, scheme, history, sel.date);
    fills.set(r.id, w);
    const d = { weight: existing?.weight ?? '', reps: existing?.reps ?? '', rir: existing?.rir ?? '', pain: existing?.pain ?? '', comment: existing?.comment ?? '', id: existing?.id, ...(draftAll.get(r.id) || {}) };
    drafts.set(r.id, d);
    draftAll.set(r.id, d);
    const hintEl = h('div', { class: 'hint' });
    const actEl = h('div', { class: 'row' });
    const update = () => {
      const hint = weightHint({ planWeight: p.weight, factWeight: d.weight === '' ? null : d.weight, reps: d.reps, target: targetReps(p.reps), rir: d.rir, pain: d.pain, unload: p.unload });
      hintEl.className = `hint${hint ? ` hint--${hint.tone}` : ''}`;
      hintEl.textContent = hint?.text || '';
      actEl.replaceChildren();
      const wim = wimOf(sel.week);
      const lifted = d.weight === '' ? w : Number(d.weight);
      if (hint?.tone === 'good' && wim < 4 && lifted > 0) {
        // От того, что реально подняли, а не только от плана: иначе после тяжёлого подхода план шёл вниз.
        const base = Math.max(Number(p.weight) || 0, lifted), next = base + (base >= 20 ? 2.5 : 1);
        actEl.append(h('button', { class: 'btn btn--small', text: `Поставить ${fmtWeight(next)} с недели ${sel.week + 1}`, onclick: async (e) => {
          const loads = [...(r.loads || [null, null, null, null])];
          for (let k = wim; k < 4; k++) loads[k] = Math.max(Number(loads[k]) || 0, next);
          await save('plan_rows', { id: r.id, loads });
          e.target.disabled = true;
          e.target.textContent = 'Вес на следующих неделях поднят';
        } }));
      }
      if (hint?.tone === 'bad' || hint?.tone === 'warn') {
        const easier = linkOf(exOf(r), 'regression');
        if (easier && !easier.to) actEl.append(h('span', { class: 'small', text: `Сделать проще: ${lowerFirst(easier.text)}` }));
        else if (easier && !rowWarnings(easier.to, activeFlags(c), placeOf(c, meso, sel.workout), levelNum(c.level)).length) actEl.append(h('button', { class: 'btn btn--small btn--wrap', text: `Заменить на проще: ${easier.text}`, onclick: async () => { await swapExercise(r, easier.text); toast(`Теперь: ${easier.text}`); render(); } }));
      }
    };
    const num = (key, label, props = {}) => {
      const isWhole = key === 'rir' || key === 'pain';
      // Вес из плана (или прошлый) сразу в поле, серым: это ещё не запись, пока нет повторов.
      const shown = key === 'weight' && !existing && d.weight === '' && w !== null;
      const el = guard(h('input', { class: `input num${shown ? ' is-planned' : ''}`, 'data-num': key, inputmode: isWhole ? 'numeric' : 'decimal', value: shown ? w : d[key], placeholder: props.ph ?? '', onfocus: (e) => { if (e.target.classList.contains('is-planned')) e.target.select(); }, oninput: (e) => { e.target.classList.remove('is-planned'); d[key] = e.target.value.replace(',', '.'); update(); keep(); } }), isWhole ? wholeErr : key === 'reps' ? repsErr : numErr);
      numEls.push(el);
      if (key === 'reps') repsEls.set(r.id, el);
      return h('label', {}, h('span', { class: 'prow__lbl', text: label }), el);
    };
    update();
    const warns = rowWarnings(exOf(r), activeFlags(c), placeOf(c, meso, sel.workout), levelNum(c.level));
    // Вес и повторы из плана — только в пустые поля. Запас и боль не выдумываем: это ощущения клиента.
    const planned = { weight: w, reps: targetReps(p.reps) };
    // Повторы уже вписаны: вес в поле запишется и без кнопки.
    const empty = () => Object.keys(planned).filter((k) => planned[k] !== null && planned[k] !== undefined && d[k] === '' && !(k === 'weight' && d.reps !== ''));
    const fillBtn = h('button', { type: 'button', class: 'btn btn--small lrow__fill', text: 'Как в плане', 'aria-label': `Как в плане: ${r.name}` });
    const offer = () => { fillBtn.style.visibility = empty().length ? '' : 'hidden'; };
    const fill = () => {
      for (const k of empty()) { const el = card.querySelector(`[data-num="${k}"]`); el.value = String(planned[k]); el.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    // С клавиатуры ведём дальше к запасу; касанием фокус не переносим, чтобы не выскакивала клавиатура.
    fillBtn.addEventListener('click', (e) => { fill(); if (e.detail === 0) card.querySelector('[data-num="rir"]').focus({ preventScroll: true }); });
    fillers.push({ fill, empty });
    const missing = S.missing?.date === sel.date && S.missing.ids.has(r.id) ? h('div', { class: 'hint hint--warn', text: 'Не записано' }) : null;
    const card = h('div', { class: 'lrow', oninput: () => { offer(); offerAll(); missing?.remove(); } },
      missing,
      h('div', {},
        h('div', { class: 'lrow__name' }, r.block ? h('span', { class: 'ex-card__block', text: r.block }) : null, r.name, warns.length ? h('span', { class: 'warn', text: `  ${warns.join('. ')}` }) : null),
        h('div', { class: 'lrow__planrow' },
          h('div', { class: 'lrow__plan num', text: [`План: ${fmtPlan(p)}`, p.tempo && `темп ${p.tempo}`, p.rest && `отдых ${p.rest}`, p.unload && 'разгрузка'].filter(Boolean).join(', ') }),
          fillBtn),
        prev ? h('div', { class: 'lrow__prev num', text: `Прошлый раз ${fmtDay(prev.date)}${prev.by_client ? ' (отметил клиент)' : ''}: ${fmtWeight(prev.weight)} × ${prev.reps ?? '—'}, запас ${prev.rir ?? '—'}${Number(prev.pain) ? `, боль ${prev.pain}` : ''}${prev.comment ? `, «${prev.comment}»` : ''}` }) : null,
        record ? h('div', { class: `lrow__rec num${record.done ? ' is-done' : ''}` }, icon('trophy'), h('span', {}, `${record.label} `, h('b', { text: record.set }))) : null,
        r.note ? h('div', { class: 'lrow__prev', text: r.note }) : null),
      h('div', { class: 'small muted', text: 'Лучший подход' }),
      h('div', { class: 'lrow__inputs' },
        num('weight', 'Вес, кг', { ph: w ?? '' }), num('reps', repsUnit(p.reps), { ph: targetReps(p.reps) ?? '' }), num('rir', 'Запас'), num('pain', 'Боль 0–10')),
      h('label', {}, h('span', { class: 'prow__lbl', text: 'Комментарий' }), h('input', { class: 'input', value: d.comment, placeholder: 'Например: последний подход тяжело', oninput: (e) => { d.comment = e.target.value; keep(); } })),
      hintEl, actEl);
    offer();
    return card;
  });
  offerAll();

  const saveAll = async (btn) => {
    const todo = list.filter((r) => { const d = drafts.get(r.id); return d.reps !== '' || d.weight !== '' || d.pain !== '' || d.comment; });
    if (!checkFields(numEls)) return;
    if (!todo.length) {
      const el = repsEls.get(list[0].id);
      markInvalid(el, 'Впиши повторы, чтобы сохранить тренировку');
      el.scrollIntoView({ block: 'center', behavior: scrollMode() }); el.focus({ preventScroll: true });
      return;
    }
    try {
      await busy(btn, 'Сохраняю…', async () => { for (const r of todo) {
        const d = drafts.get(r.id);
        const n = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
        const row = { client_id: c.id, plan_row_id: r.id, name: r.name, week: sel.week, workout: sel.workout, date: sel.date,
          weight: d.weight === '' ? fills.get(r.id) : n(d.weight), reps: n(d.reps), rir: n(d.rir), pain: n(d.pain), comment: d.comment || null };
        const { row: out } = await api('log', { row });
        const i = S.data.logs.findIndex((l) => l.id === out.id);
        if (i >= 0) S.data.logs[i] = out; else S.data.logs.unshift(out);
      } });
      for (const r of todo) draftAll.delete(r.id);
      keep();
      // Неполная запись не должна выглядеть полной: считаем по всем упражнениям дня и отмечаем пустые.
      const empty = list.filter((r) => !allLogsOf(c).some((l) => l.plan_row_id === r.id && l.date === sel.date)).map((r) => r.id);
      S.missing = empty.length ? { date: sel.date, ids: new Set(empty) } : null;
      if (empty.length) return render(); // остаёмся дописывать: пустые отмечены, счёт над кнопками
      const { kind, goal, recs = [] } = dayResult({ ...pathOf(c), day: sel.date }) || {};
      leaveLog(c);
      hud('Всё сохранено', `${c.name}, ${fmtDay(sel.date)}`, kind === 'goal' ? `Цель достигнута: ${lower(goalTitle(goal))}`
        : kind === 'record' ? `Новый рекорд: ${lower(shortName(recs[0].name))} ${fmtSet(recs[0].log, unitOf(rows, recs[0].log))}` : '');
    } catch (e) {
      showError(e);
    }
  };

  const left = S.missing?.date === sel.date ? list.filter((r) => S.missing.ids.has(r.id)).length : 0;
  return h('div', {},
    controls,
    h('div', { class: 'row', style: 'margin:12px 0' },
      chip(`МЦ${meso}, неделя ${wimOf(sel.week)} из 4`),
      info.rir ? chip(`Запас ${info.rir}`) : null,
      info.reps_rest ? chip(repsRest(info.reps_rest)) : null,
      meta.type === 'Разгрузка' ? chip('Разгрузочная неделя', 'info') : null),
    stored && list.some((r) => stored.rows[r.id]) ? h('div', { class: 'draft-note' },
      h('span', { text: `Восстановлен несохранённый ввод, ${draftAgo(stored.at)}` }),
      h('button', { class: 'btn btn--ghost btn--small', text: 'Сбросить ввод', onclick: () => { draftDrop(dKey); render(); } })) : null,
    list.length ? cards : emptyState(`В ${sel.workout || 'тренировке'} нет упражнений на МЦ${meso}`, 'Выбери другую тренировку выше или добавь упражнения в программе.', act('Открыть программу', () => { S.tab[c.id] = 'program'; S.meso[c.id] = meso; render(); }, true)),
    list.length ? h('div', { class: 'sticky-save sticky-save--log' },
      left ? h('div', { class: 'saved-bar', role: 'status' },
        h('span', {}, icon('check'), `Сохранено ${list.length - left} из ${list.length}, пустые отмечены`),
        h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Закрыть', 'aria-label': 'Закрыть запись тренировки', onclick: () => { S.missing = null; leaveLog(c); } })) : null,
      allBtn,
      h('button', { class: 'btn btn--primary', text: 'Сохранить тренировку', onclick: (e) => saveAll(e.currentTarget) })) : null);
}


// Из записи возвращаемся туда, откуда пришли: на главную к списку «Сегодня» или в журнал клиента.
function leaveLog(c) {
  const home = S.logSel[c.id]?.from === 'home';
  delete S.logSel[c.id];
  S.tab[c.id] = 'history';
  if (home) go('#/'); else render();
}
// Крупное подтверждение поверх экрана: само уходит и нажатиям не мешает. win — рекорд или цель, на них смотрят дольше.
function hud(title, note, win = '') {
  document.querySelector('.hud')?.remove();
  const box = h('div', { class: 'hud', role: 'status' });
  document.body.append(box);
  // Текст кладём следующим кадром, чтобы его прочитал экранный диктор.
  requestAnimationFrame(() => box.append(h('div', { class: 'hud__box' }, h('span', { class: 'hud__ic' }, icon('check')), h('b', { text: title }), h('span', { class: 'muted small', text: note }),
    win ? h('span', { class: 'hud__win num' }, icon('trophy'), h('span', { text: win })) : null)));
  const stay = win ? 3000 : 1600;
  setTimeout(() => box.classList.add('is-closing'), stay);
  setTimeout(() => box.remove(), stay + 200);
}

async function swapExercise(r, name) {
  const ex = exByName(name);
  await save('plan_rows', { id: r.id, name, exercise_id: ex?.id || null });
}

// ---------- Вкладка «Программа» ----------
// Паттерны движения из библиотеки, в привычном порядке.
const PATTERNS = ['Колено-доминантное', 'Тазово-доминантное', 'Горизонтальный жим', 'Горизонтальная тяга', 'Вертикальный жим', 'Вертикальная тяга', 'Кор', 'Изоляция', 'Коррекция (плечевой пояс)', 'Кондиция (HIIT)', 'Мобильность'];
const allPatterns = () => [...new Set([...PATTERNS, ...S.data.exercises.map((e) => e.pattern).filter(Boolean)])];

// Типы программ: какие тренировки и с какими паттернами создаются сразу.
const UPPER = ['Горизонтальный жим', 'Горизонтальная тяга', 'Вертикальный жим', 'Вертикальная тяга', 'Изоляция', 'Коррекция (плечевой пояс)'];
const LOWER = ['Колено-доминантное', 'Тазово-доминантное', 'Колено-доминантное', 'Тазово-доминантное', 'Кор', 'Кор'];
const FULL = ['Колено-доминантное', 'Тазово-доминантное', 'Горизонтальный жим', 'Горизонтальная тяга', 'Вертикальный жим', 'Вертикальная тяга', 'Кор'];
const PUSH = ['Горизонтальный жим', 'Вертикальный жим', 'Горизонтальный жим', 'Изоляция', 'Кор'];
const PULL = ['Вертикальная тяга', 'Горизонтальная тяга', 'Горизонтальная тяга', 'Коррекция (плечевой пояс)', 'Изоляция'];
const LEGS = ['Колено-доминантное', 'Тазово-доминантное', 'Колено-доминантное', 'Тазово-доминантное', 'Кор'];
const SPLITS = [
  { id: 'full', name: 'Full body', per: 3, days: [FULL, FULL, FULL, FULL] },
  { id: 'upper_lower', name: 'Верх / низ', per: 4, days: [UPPER, LOWER, UPPER, LOWER] },
  { id: 'ppl', name: 'Жим / тяга / ноги', per: 3, days: [PUSH, PULL, LEGS, PUSH] },
  { id: 'other', name: 'Другое (без шаблона)', per: null, days: [] },
];
const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const parseDayList = (str) => DAYS.filter((d) => String(str || '').toLowerCase().split(/[\/,;\s]+/).some((p) => p.slice(0, 2) === d.toLowerCase()));

// Паттерн строки: выбранный тренером, иначе паттерн упражнения из библиотеки.
const rowPattern = (c, r) => (c.meso || [])[r.meso - 1]?.row_patterns?.[r.id] || exOf(r)?.pattern || '';
// Клиент после последнего сохранения: объект в замыкании мог устареть.
const fresh = (c) => byId(S.data.clients, c.id) || c;
async function saveMesoPatch(c, m, patch) {
  c = fresh(c);
  const meso = [0, 1, 2].map((i) => ({ ...((c.meso || [])[i] || {}) }));
  Object.assign(meso[m - 1], patch);
  await save('clients', { id: c.id, meso });
}
async function setRowPattern(c, r, pattern) {
  c = fresh(c);
  const rp = { ...((c.meso || [])[r.meso - 1]?.row_patterns || {}) };
  if (pattern) rp[r.id] = pattern; else delete rp[r.id];
  await saveMesoPatch(c, r.meso, { row_patterns: rp });
}

// Тип программы: сохраняем и заполняем пустые тренировки строками с готовыми паттернами.
async function applySplit(c, m, id) {
  const sp = SPLITS.find((x) => x.id === id);
  const own = (c.meso || [])[m - 1] || {};
  const per = Number(own.per_week) || sp?.per || 0;
  await saveMesoPatch(c, m, { split: id || null, ...(sp?.per && !own.per_week ? { per_week: sp.per } : {}) });
  if (!sp || !sp.days.length) return render();
  const rows = rowsOf(c);
  const targets = WORKOUTS.slice(0, Math.min(per || sp.per, 4)).filter((w) => !rowsFor(rows, m, w).length);
  if (!targets.length) { toast('Тренировки уже заполнены, шаблон добавлю только в пустые'); return render(); }
  const meta = SCHEME_REPS(c, m);
  const plan = [];
  for (const w of targets) {
    const list = sp.days[WORKOUTS.indexOf(w)] || sp.days[0];
    list.forEach((pattern, i) => plan.push({ w, pattern, row: { client_id: c.id, meso: m, workout: w, block: `${String.fromCharCode(65 + Math.floor(i / 2))}${(i % 2) + 1}`, ord: i, name: PICK_NAME, sets: 3, reps: meta.reps, rest: meta.rest, loads: [null, null, null, null] } }));
  }
  const { rows: out } = await api('saveMany', { table: 'plan_rows', rows: plan.map((x) => x.row) });
  S.data.plan_rows.push(...out);
  const rp = { ...(((fresh(c).meso || [])[m - 1] || {}).row_patterns || {}) };
  out.forEach((r, i) => { rp[r.id] = plan[i].pattern; });
  await saveMesoPatch(c, m, { row_patterns: rp });
  toast(`Добавлено строк: ${out.length}. Паттерны выбраны, осталось выбрать упражнения`);
  render();
}
// В данных повторы и отдых записаны через точку-разделитель, на экране — словами.
const repsRest = (v) => String(v || '').replace(/\s*·\s*/, ', отдых ');
// Повторы и отдых по умолчанию из ориентира мезоцикла, например «12–15 · 60 с».
function SCHEME_REPS(c, m) {
  const rr = String(mesoInfo(c, schemeOf(c), m).reps_rest || '');
  const [reps, rest] = rr.split('·').map((x) => (x || '').trim());
  return { reps: reps || '12', rest: (rest || '').replace(/[^\d–-]/g, '') || null };
}

function tabProgram(c) {
  const scheme = schemeOf(c);
  const wk = weekInfo(c.start_date, today());
  const nowMeso = wk.started && !wk.finished ? wk.meso : 0;
  const m = S.meso[c.id] || nowMeso || 1;
  const info = mesoInfo(c, scheme, m);
  const own = (c.meso || [])[m - 1] || {};
  const rows = rowsOf(c);
  const flags = activeFlags(c);

  const setMeso = async (key, v) => {
    await saveMesoPatch(c, m, { [key]: v === '' ? null : (key === 'per_week' ? Number(v) : v) });
    render();
  };

  const top = h('div', { class: 'prog-top' },
    field('Схема на 12 недель', select([['', 'Без схемы'], ...S.data.schemes.map((s) => [s.id, s.name])], c.scheme_id, async (v) => { await save('clients', { id: c.id, scheme_id: v || null }); render(); })),
    field('Дата старта', input(c.start_date, async (v) => { await save('clients', { id: c.id, start_date: v || null }); render(); }, { type: 'date' })));

  const undo = (c.cycle || 1) > 1 && !logsOf(c).length ? h('div', { class: 'next-step', style: 'margin:0 0 16px' },
    h('p', { text: `Идёт цикл ${c.cycle}, записей в нём пока нет.` }),
    h('button', { class: 'btn btn--small', text: 'Вернуть прошлый цикл', onclick: () => undoCycle(c) })) : null;

  const mesoTabs = h('div', { class: 'row', style: 'margin-bottom:12px' },
    h('div', { class: 'seg seg--meso' }, [1, 2, 3].map((i) => h('button', { class: i === m ? 'is-active' : null, 'data-tip': i === nowMeso ? 'Клиент сейчас в этом мезоцикле' : null, onclick: () => { S.meso[c.id] = i; render(true); } },
      h('span', { class: 'seg__main', text: `МЦ${i}` }), h('span', { class: 'seg__sub', text: `нед. ${i * 4 - 3}–${i * 4}` }), i === nowMeso ? h('span', { class: 'sr-only', text: ' (сейчас)' }) : null))),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn btn--small', text: 'Составить с ИИ', onclick: () => aiProgramSheet(c, m) }),
    m > 1 ? h('button', { class: 'btn btn--small', text: `Скопировать из МЦ${m - 1}`, onclick: (e) => copyMeso(c, m - 1, m, e.currentTarget) }) : null);

  const ph = (k) => (scheme?.meso?.[m - 1]?.[k] ?? '');
  const bySchema = (k) => (ph(k) !== '' ? `${k === 'reps_rest' ? repsRest(ph(k)) : ph(k)} (по схеме)` : '—');
  // Дни недели нажатием. Пусто — берутся дни из схемы, они показаны бледно.
  const ownDays = parseDayList(own.days);
  const shownDays = ownDays.length ? ownDays : parseDayList(ph('days'));
  const toggleDay = async (d) => {
    const set = new Set(shownDays);
    if (set.has(d)) set.delete(d); else set.add(d);
    const list = DAYS.filter((x) => set.has(x));
    // Число тренировок в неделю = число выбранных дней; пусто — снова по схеме.
    await saveMesoPatch(c, m, { days: list.length ? list.join(' / ') : null, per_week: list.length || null });
    render();
  };
  const dayChips = h('div', { class: 'daypick', role: 'group', 'aria-label': 'Дни тренировок' },
    DAYS.map((d) => h('button', { type: 'button', class: `daypick__d${shownDays.includes(d) ? ' is-on' : ''}${!ownDays.length && shownDays.includes(d) ? ' is-scheme' : ''}`, 'aria-pressed': String(shownDays.includes(d)), text: d, onclick: async (e) => {
      const b = e.currentTarget;
      b.setAttribute('aria-pressed', String(b.classList.toggle('is-on')));
      b.classList.remove('is-scheme');
      try { await toggleDay(d); } catch (err) { render(); throw err; }
    } })));
  const perWeek = shownDays.length || Number(info.per_week) || 0;
  const daysLabel = `Дни тренировок${perWeek ? `, ${perWeek} в неделю` : ''}${!ownDays.length && shownDays.length ? ' (по схеме)' : ''}`;
  const mesoBox = h('div', { class: 'meso-box' },
    h('div', { class: 'prog-row' },
      field('Тип программы', pick(SPLITS.map((x) => [x.id, x.name]), own.split, (v) => applySplit(c, m, v), { empty: 'Не выбран', label: 'Тип программы', custom: false })),
      h('div', { class: 'field' }, h('span', { text: daysLabel }), dayChips)),
    h('div', { class: 'prog-params' },
      field('Запас (RIR)', pick(['0–1', '1–2', '2–3', '3–4', '4–5'], own.rir, (v) => setMeso('rir', v), { empty: bySchema('rir'), label: 'Запас (RIR)' })),
      field('Шагов в день', pick(['5000', '6000', '7000', '8000', '9000', '10000', '12000', '15000'], own.steps, (v) => setMeso('steps', v), { empty: bySchema('steps'), label: 'Шагов в день' })),
      field('Повторы и отдых', pick([...new Set(['5–8 · 120 с', '6–10 · 90–120 с', '8–12 · 90 с', '10–12 · 60–90 с', '12–15 · 60 с', '15–20 · 45–60 с', own.reps_rest].filter(Boolean))].map((v) => [v, repsRest(v)]), own.reps_rest, (v) => setMeso('reps_rest', v), { empty: bySchema('reps_rest'), label: 'Повторы и отдых' })),
      h('div', { class: 'prog-params__goal' }, field('Цель мезоцикла', pick(MESO_GOALS, own.goal, (v) => setMeso('goal', v), { empty: bySchema('goal'), label: 'Цель мезоцикла' })))));

  const balance = movementBalance(c, rows.filter((r) => r.meso === m));
  const workouts = WORKOUTS.map((w) => workoutBlock(c, m, w, rowsFor(rows, m, w), flags));

  return h('div', {},
    undo, top, goalBlock(c), macroBlock(c, m), mesoTabs,
    mesoBox,
    balance ? h('p', { class: 'small', style: 'margin:0 0 16px' }, balance) : null,
    workouts,
    weeksBlock(c, m),
    rows.length ? h('div', { class: 'next-step' },
      h('p', { class: 'muted', text: sentTo(c) ? 'Клиент видит программу по своей ссылке, правки появятся у него сразу.' : programOf(c).length ? 'Следующий шаг: отправь клиенту ссылку на программу.' : 'Следующий шаг: выбери упражнения в строках. Пустые строки клиент не увидит.' }),
      sentTo(c) || programOf(c).length ? h('button', { class: `btn${sentTo(c) ? '' : ' btn--primary'}`, text: sentTo(c) ? 'Открыть ссылку клиента' : 'Отправить программу клиенту', onclick: (e) => shareSheet(c, e.currentTarget) }) : null) : null);
}

// ---------- Цель на 12 недель ----------
// Клиент видит её во вкладке «Путь», поэтому правки копятся в черновике и уходят по кнопке.
const goalDrafts = {}; // по id клиента: { kind, name, value, reps }; копия в localStorage переживает перезагрузку
const goalKey = (c) => `trainee:goal:${c.id}`;
const goalDraft = (c) => goalDrafts[c.id] || draftGet(goalKey(c))?.rows;
function keepGoal(c, d) {
  if (d) { goalDrafts[c.id] = d; draftPut(goalKey(c), d, true); }
  else { delete goalDrafts[c.id]; draftDrop(goalKey(c)); }
}
const toNum = (v) => (String(v ?? '').trim() === '' ? null : Number(String(v).replace(',', '.')));

// Куда программа доведёт упражнение: самый большой вес (без веса — повторы) и его неделя. Разгрузки не в счёт.
function goalPlan(c, name) {
  const scheme = schemeOf(c);
  return programOf(c).filter((r) => r.name === name).flatMap((r) => Array.from({ length: MESO_WEEKS }, (_, i) => {
    const week = (r.meso - 1) * MESO_WEEKS + i + 1, p = planFor(r, week, c, scheme);
    const reps = repRange(p.reps) || (String(p.reps).match(/\d+/g) || [0]).map(Number);
    return { week, kg: Number(p.weight) || 0, low: reps[0], top: reps[reps.length - 1], unit: repsUnit(p.reps), unload: p.unload };
  })).filter((p) => !p.unload).sort((a, b) => b.kg - a.kg || b.top - a.top || a.week - b.week)[0] || null;
}
const lastSet = (c, name) => allLogsOf(c).filter((l) => l.name === name && Number(l.reps) > 0).sort((a, b) => b.date.localeCompare(a.date))[0];
const planTotal = (c) => pathWeeks(c, schemeOf(c), programOf(c), [], today()).reduce((n, w) => n + w.plan, 0);

// Что подставить в поля: то, к чему ведёт программа, если это больше нынешнего. Тренировок 80% плана: пропуски бывают у всех.
function goalStart(c, kind, name) {
  if (kind === 'visits') return { kind, value: Math.round(planTotal(c) * 0.8) || '' };
  if (kind !== 'lift') return { kind, value: '' };
  const p = goalPlan(c, name), last = lastSet(c, name);
  if (!p) return { kind, name, value: '', reps: '' };
  return p.kg ? { kind, name, value: p.kg > Number(last?.weight || 0) ? p.kg : '', reps: p.low } : { kind, name, value: '', reps: p.top > Number(last?.reps || 0) ? p.top : '' };
}

function goalBlock(c) {
  // Поля нет в базе, пока не выполнен schema.sql: говорим об этом, а не роняем сохранение.
  if (c.target === undefined && !DEMO) return h('p', { class: 'flow-warn', style: 'margin:0 0 16px', text: 'Чтобы ставить клиенту цель, выполни файл schema.sql в Supabase → SQL Editor ещё раз, потом обнови страницу.' });
  const saved = goalOf(c), d = goalDraft(c) || { kind: '', ...saved };
  const wi = weekInfo(c.start_date, today()), ru = (v) => String(v ?? '').replace('.', ',');
  const names = [...new Set(programOf(c).sort((a, b) => a.meso - b.meso || String(a.workout).localeCompare(b.workout) || a.ord - b.ord).map((r) => r.name))];
  const put = (draft) => { keepGoal(c, draft); render(true); };
  const settle = () => { put(null); $('.prog-goal').focus({ preventScroll: true }); }; // нажатая кнопка исчезает, фокус остаётся у цели
  const pickKind = (kind) => {
    if (kind) return put(kind === saved?.kind ? { ...saved } : goalStart(c, kind, names.find((n) => goalPlan(c, n)?.kg) || names[0]));
    if (saved) dropGoal(c); else put(null);
  };
  const kind = field('Цель на 12 недель', select([['', 'Без цели'], ...GOAL_KINDS], d.kind, pickKind));
  const box = (fields, ...rest) => h('div', { class: 'prog-goal', tabindex: '-1' }, h('div', { class: 'prog-goal__row' }, kind, fields), rest);
  if (!d.kind) return box(null);

  const lift = d.kind === 'lift', body = d.kind === 'weight' || d.kind === 'waist';
  if (lift && !names.length) return box(null, h('p', { class: 'flow-warn', text: 'Сначала добавь упражнения в программу: цель ставят в одном из них.' }));
  if (body && Number(c.age) > 0 && Number(c.age) < 18) return box(null, h('p', { class: 'flow-warn', text: 'До 18 лет цель по весу и талии ставит врач. Выбери результат в упражнении или число тренировок.' }));

  const plan = lift ? goalPlan(c, d.name) : null, last = lift ? lastSet(c, d.name) : null;
  const heavy = plan?.kg > 0 || Number(last?.weight) > 0; // точно с весом; иначе поле можно оставить пустым
  const unit = plan?.unit || saved?.unit || 'Повторы';
  const points = pointsOf(c, d), now = points[points.length - 1];
  const target = () => ({ cycle: c.cycle || 1, kind: d.kind, value: toNum(d.value) || null, ...(lift ? { name: d.name, reps: toNum(d.reps), unit } : {}) });
  const same = () => saved && ['kind', 'name', 'value', 'reps'].every((k) => (saved[k] ?? null) === (target()[k] ?? null));

  // Проверки поля: сначала число, потом здравый смысл.
  const whole = (v, ex) => (Number.isInteger(toNum(v)) && toNum(v) > 0 ? '' : `Впиши целое число, например ${ex}`);
  const amount = (v, ex) => (toNum(v) > 0 ? '' : `Впиши число, например ${ex}`);
  const least = Math.ceil(18.5 * (Number(c.height) / 100) ** 2); // вес при ИМТ 18,5
  const thin = (v) => (d.kind === 'weight' && toNum(v) < least && !(toNum(v) >= now?.value) ? `Для роста ${ru(c.height)} см это ниже нормы. Впиши от ${least} кг` : '');
  const checks = { lift: (v) => (!heavy && [null, 0].includes(toNum(v)) ? '' : amount(v, 60)), weight: (v) => amount(v, 70) || thin(v), waist: (v) => amount(v, 80), visits: (v) => whole(v, 24) };
  const num = (key, label, check, mode = 'decimal') => {
    const el = guard(h('input', { class: 'input num', inputmode: mode, value: ru(d[key]), oninput: (e) => { d[key] = e.target.value; keepGoal(c, same() ? null : d); say(); } }), check);
    return { el, field: field(label, el) };
  };
  const value = num('value', { lift: heavy ? 'Вес, кг' : 'Вес, кг, если есть', weight: 'Вес, кг', waist: 'Талия, см', visits: 'Тренировок' }[d.kind], checks[d.kind], d.kind === 'visits' ? 'numeric' : 'decimal');
  const reps = lift ? num('reps', unit, (v) => whole(v, plan?.low || 8), 'numeric') : null;

  // Под полями: от чего отталкиваться и что видит клиент.
  const facts = h('p', { class: 'muted small num' }), warn = h('p', { class: 'hint hint--warn', role: 'status' });
  const btn = h('button', { type: 'button', class: 'btn', text: saved ? 'Сохранить цель' : 'Поставить цель', onclick: () => send() });
  const acts = h('div', { class: 'prog-goal__do' }, h('button', { type: 'button', class: 'btn btn--ghost', text: 'Сбросить ввод', onclick: settle }), btn);
  const say = () => {
    const st = saved && same() ? goalState(c, saved, logsOf(c), points) : null;
    facts.textContent = [
      lift ? (last ? `Прошлый раз ${fmtDay(last.date)}: ${fmtSet(last, unit)}.` : 'Записей в этом упражнении ещё нет.')
        : body ? (now ? `Сейчас ${fmtGoal(d, now.value)}, ${now.date ? `замер ${fmtDay(now.date)}` : 'из анкеты'}.` : 'Замера ещё нет: впиши его в «Журнале», и клиент увидит, сколько осталось.')
        : `Сделано ${goalState(c, { kind: 'visits', value: 1 }, logsOf(c)).now}, по плану за ${WEEKS} недель ${planTotal(c)}.`,
      plan?.kg && plan.week > (wi.week || 0) ? `По программе к неделе ${plan.week} будет ${fmtWeight(plan.kg)}.` : '',
      st ? (st.reached ? 'Цель достигнута, можно поставить новую.' : st.left === null ? 'Клиент видит цель во вкладке «Путь».' : `До цели ${fmtGoal(saved, st.left)}. Клиент видит её во вкладке «Путь».`)
        : saved ? `Клиент пока видит прежнюю цель: ${lower(goalTitle(saved))}.` : `Цель ещё не поставлена. Клиент увидит её${body ? ' и замеры' : ''} во вкладке «Путь».`,
    ].filter(Boolean).join(' ');
    // Быстрее килограмма в неделю худеть небезопасно.
    const weeks = wi.started && !wi.finished ? WEEKS - wi.week + 1 : WEEKS, off = d.kind === 'weight' && now ? now.value - toNum(d.value) : 0;
    const fast = toNum(d.value) > 0 && off > weeks && !thin(d.value); // ниже нормы: об этом скажет само поле
    warn.textContent = fast ? `Выходит ${ru(Math.round((off / weeks) * 10) / 10)} кг в неделю. Безопасно до 1 кг: за ${weeks} ${plural(weeks, 'неделю', 'недели', 'недель')} до ${ru(Math.round((now.value - weeks) * 10) / 10)} кг.` : '';
    warn.hidden = !fast;
    acts.hidden = !!same(); // сохранять нечего: цель уже такая
  };
  say();

  const send = async () => {
    if (!checkFields([value, reps].filter(Boolean).map((x) => x.el))) return;
    const next = target(), st = goalState(c, next, logsOf(c), pointsOf(c, next));
    if (st.reached) {
      const { el } = lift && !next.value ? reps : value;
      markInvalid(el, `Уже есть ${fmtGoal(next, st.now)}. Впиши ${st.dir > 0 ? 'больше' : 'меньше'}`);
      el.focus({ preventScroll: true });
      return;
    }
    try { await busy(btn, 'Сохраняю…', () => save('clients', { id: c.id, target: next }, true)); } catch { return; } // ошибку показал save(), черновик остался
    settle();
    toast(saved ? 'Цель сохранена' : 'Цель поставлена');
  };
  return box([
    lift ? h('div', { class: 'prog-goal__ex' }, field('Упражнение', select(names.includes(d.name) ? names : [d.name, ...names], d.name, (name) => put(goalStart(c, 'lift', name))))) : null,
    value.field, reps?.field],
  lift && !names.includes(d.name) ? h('p', { class: 'flow-warn', text: 'Этого упражнения больше нет в программе. Выбери другое, иначе цель не сдвинется.' }) : null,
  warn,
  h('div', { class: 'prog-goal__foot' }, facts, acts));
}

async function dropGoal(c) {
  const was = c.target;
  const write = async (target) => { try { await save('clients', { id: c.id, target }, true); keepGoal(c, null); return true; } catch { return false; } finally { render(true); } };
  if (await write({})) toast('Цель убрана', false, { label: 'Отменить', run: () => write(was) });
}

// ---------- Макроцикл ----------
// Общая картина 12 недель: тип периодизации, интенсивность и объём по неделям.
const MACRO_FOLD = 'trainee:macro'; // '1' — тренер свернул блок, помним для всех клиентов
const MACRO_TYPES = { up: 'Линейная периодизация', wave: 'Волновая периодизация', down: 'Обратная линейная периодизация', flat: 'Ровная интенсивность' };
const MESO_SHAPES = { up: 'веса растут', step: '4-я неделя легче', down: 'веса снижаются', wave: 'веса идут волной', daily: 'тяжёлые и лёгкие дни', flat: 'веса ровные', none: 'веса не вписаны' };

// Вывод одной фразой и, если план стоит на месте, подсказка, что проверить.
function macroText(c, p) {
  if (!p.type) return [`Добавь упражнения в ${p.mesos.filter((x) => x.pct === null).map((x) => `МЦ${x.m}`).join(' и ')} или выбери схему на 12 недель.`];
  const vol = p.mesos.filter((x) => x.reps).map((x) => `МЦ${x.m}`);
  const facts = [
    { up: 'интенсивность растёт', down: 'интенсивность снижается', wave: p.shape === 'wave' ? 'интенсивность то растёт, то снижается' : p.daily ? 'тяжёлые и лёгкие дни чередуются внутри недели' : 'веса идут волной внутри мезоциклов' }[p.type],
    p.type === 'wave' && { up: 'средняя интенсивность растёт', down: 'средняя интенсивность снижается' }[p.shape],
    p.volume && `объём${vol.length < 3 ? ` в ${vol.join(' и ')}` : ''} ${{ up: 'растёт', down: 'снижается', wave: 'меняется волной', flat: 'ровный' }[p.volume]}`,
  ].filter(Boolean).join(', ');
  const out = facts ? [`${facts[0].toUpperCase()}${facts.slice(1)}.`] : [];
  if (p.type !== 'flat') return out;
  // Частый случай: мезоцикл скопирован вместе с повторами, и рост из схемы потерялся.
  const plan = periodization(c, schemeOf(c), []);
  if (plan.type && plan.type !== 'flat') out.push(`По схеме интенсивность ${plan.type === 'up' ? 'растёт' : 'меняется'}: ${plan.mesos.map((x) => Math.round(x.pct)).join(' → ')}%. Сверь повторы: при копировании мезоцикла они не меняются.`);
  else if (p.volume !== 'up') out.push('Чтобы план развивался, меняй по мезоциклам повторы, запас (RIR) или число подходов.');
  return out;
}

// Как журнал сходится с планом: по законченным неделям.
function factText(f) {
  if (!f.past.length) return null;
  const list = (a) => (a.length === 1 ? `неделя ${a[0]}` : `недели ${a.slice(0, -1).join(', ')} и ${a[a.length - 1]}`);
  const [from, to] = [f.past[0], f.past[f.past.length - 1]];
  const [plan, real] = f.pct ? [Math.round(f.pct.plan), Math.round(f.pct.fact)] : [];
  return [
    `По журналу за ${from === to ? `неделю ${from}` : `недели ${from}–${to}`}: сделано ${Math.round(f.volume * 100)}% объёма${!f.pct ? '' : Math.abs(real - plan) < 2 ? ', интенсивность по плану' : `, интенсивность в среднем ${real}% при плане ${plan}%`}.`,
    f.less.length ? `Мало объёма: ${list(f.less)}.` : '',
    f.lighter.length ? `Легче плана: ${list(f.lighter)}.` : '',
  ].filter(Boolean).join(' ');
}

function macroBlock(c, m) {
  const p = periodization(c, schemeOf(c), rowsOf(c));
  const f = planFact(c, schemeOf(c), rowsOf(c), logsOf(c), p, today());
  const fact = (w) => f.weeks[w.week - 1];
  const wi = weekInfo(c.start_date, today());
  const now = wi.started && !wi.finished ? wi.week : 0;
  const known = p.weeks.filter((w) => w.pct !== null);
  const box = (...kids) => h('details', { class: 'card macro', open: localStorage.getItem(MACRO_FOLD) !== '1' || null, ontoggle: (e) => { if (e.target.open) localStorage.removeItem(MACRO_FOLD); else localStorage.setItem(MACRO_FOLD, '1'); } },
    h('summary', {}, h('h2', { class: 'h2', text: `Макроцикл${(c.cycle || 1) > 1 ? ` ${c.cycle}` : ''}, ${WEEKS} недель` }), h('span', { class: 'macro__type', text: MACRO_TYPES[p.type] || 'Тип пока не определён' })),
    kids);
  if (!known.length) return box(h('p', { class: 'macro__text', text: 'Выбери схему на 12 недель или добавь упражнения, и здесь появится график нагрузки.' }));

  const pct = (v) => (v === null ? '—' : `≈ ${Math.round(v)}%`);
  const num = (v) => (v === null ? '—' : v.toLocaleString('ru-RU'));
  const done = p.weeks.filter((w) => fact(w)?.pct).map((w) => ({ ...w, pct: fact(w).pct }));
  const vals = [...known, ...done].map((w) => w.pct), maxReps = Math.max(0, ...p.weeks.map((w) => Math.max(w.reps || 0, fact(w)?.reps || 0)));
  const lo = Math.floor((Math.min(...vals) - 3) / 5) * 5, hi = Math.ceil((Math.max(...vals) + 3) / 5) * 5;
  const x = (w) => ((w.week - 0.5) / WEEKS) * 100, y = (w) => 100 - ((w.pct - lo) / (hi - lo)) * 100;
  // Подписи шкалы ставим у того края, где линия от них дальше.
  const rising = known[known.length - 1].pct >= known[0].pct;

  // Линия рвётся там, где данных нет.
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
  const line = (points, cls) => {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', points.map((w, i) => `${i && points[i - 1].week === w.week - 1 ? 'L' : 'M'}${x(w)} ${y(w)}`).join(' '));
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    path.setAttribute('class', cls);
    svg.append(path);
  };
  line(known, 'is-plan'); line(done, 'is-fact');

  // Наведение мышью показывает неделю на время, нажатие, стрелки и палец закрепляют. Выбор живёт до перезагрузки.
  const key = `${c.id}:${c.cycle || 1}`;
  const pinned = () => S.macroWeek[key] || now || (m - 1) * MESO_WEEKS + 1;
  const pin = (week) => { S.macroWeek[key] = week; show(week); };
  const title = h('div', { class: 'macro__week', 'aria-live': 'polite' }), stats = h('div', { class: 'macro__stats' });
  const step = (d) => () => pin(Math.min(WEEKS, Math.max(1, pinned() + d)));
  const prev = iconBtn('Прошлая неделя', 'prev', step(-1)), next = iconBtn('Следующая неделя', 'next', step(1));
  const read = h('div', { class: 'macro__read' }, h('div', { class: 'macro__head' }, title, prev, next), stats);
  const hits = p.weeks.map((w) => h('button', {
    type: 'button', class: 'macro__hit',
    'aria-label': `Неделя ${w.week}${w.week === now ? ', сейчас' : ''}${w.unload ? ', разгрузка' : ''}: интенсивность ${pct(w.pct)}, повторов ${num(w.reps)}, подходов ${num(w.sets)}${fact(w) ? `. Факт: интенсивность ${pct(fact(w).pct)}, повторов ${num(fact(w).reps)}` : ''}`,
    onclick: () => pin(w.week), onfocus: () => pin(w.week),
    onkeydown: (e) => {
      const to = { ArrowLeft: w.week - 1, ArrowRight: w.week + 1, Home: 1, End: WEEKS }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      hits[to - 1]?.focus();
    },
  }));
  const weekAt = (e) => { const r = e.currentTarget.getBoundingClientRect(); return Math.min(WEEKS, Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * WEEKS))); };
  let from = null; // начало касания: вбок листаем недели, вверх и вниз прокручиваем страницу
  const plot = h('div', { class: 'macro__plot' },
    h('div', { class: 'macro__bands', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i === m ? 'is-on' : null }))),
    h('div', { class: 'macro__cap' }, 'Интенсивность, % от 1ПМ'),
    h('div', { class: 'macro__line', 'aria-hidden': 'true' },
      h('span', { class: `macro__tick${rising ? '' : ' is-right'}`, text: `${hi}%` }), h('span', { class: `macro__tick macro__tick--low${rising ? ' is-right' : ''}`, text: `${lo}%` }), svg,
      known.map((w) => h('i', { class: `macro__dot${w.unload ? ' is-unload' : ''}`, 'data-week': w.week, style: `left:${x(w)}%;top:${y(w)}%` })),
      done.map((w) => h('i', { class: 'macro__dot is-fact', 'data-week': w.week, style: `left:${x(w)}%;top:${y(w)}%` }))),
    h('div', { class: 'macro__cap' }, 'Объём, повторов в неделю', maxReps ? h('span', { class: 'macro__max', text: `до ${num(maxReps)}` }) : null),
    maxReps ? h('div', { class: 'macro__bars', 'aria-hidden': 'true' }, p.weeks.map((w) => h('span', {}, h('i', { class: w.unload ? 'is-unload' : null, style: `height:${((w.reps || 0) / maxReps) * 100}%` }), fact(w)?.reps ? h('i', { class: 'is-fact', style: `height:${(fact(w).reps / maxReps) * 100}%` }) : null)))
      : h('p', { class: 'macro__none', text: 'Появится, когда добавишь упражнения.' }),
    h('div', { class: 'macro__nums', 'aria-hidden': 'true' }, p.weeks.map((w) => h('span', { class: w.week === now ? 'is-now' : null, 'data-week': w.week }, h('b', { text: String(w.week) })))),
    h('div', {
      class: 'macro__hits', role: 'group', 'aria-label': 'Недели макроцикла, листай стрелками',
      onpointerdown: (e) => { from = e; },
      onpointermove: (e) => {
        if (e.pointerType === 'mouse') show(weekAt(e));
        else if (from && Math.abs(e.clientX - from.clientX) > Math.max(8, Math.abs(e.clientY - from.clientY))) pin(weekAt(e));
      },
      onpointerleave: () => { from = null; show(pinned()); },
    }, hits));
  function show(week) {
    const w = p.weeks[week - 1];
    hits.forEach((b, i) => { b.tabIndex = i === week - 1 ? 0 : -1; });
    plot.querySelectorAll('[data-week]').forEach((el) => el.classList.toggle('is-on', Number(el.dataset.week) === week));
    const start = c.start_date ? weekStart(c.start_date, week) : null;
    const stat = (v, label, real) => h('div', {}, h('b', { text: v }), h('span', { text: label }), f.any && real ? h('span', { class: 'macro__fact', text: `факт ${real}` }) : null);
    // На краях стрелка гаснет, но фокус с неё не слетает, как было бы с disabled.
    prev.setAttribute('aria-disabled', String(pinned() === 1)); next.setAttribute('aria-disabled', String(pinned() === WEEKS));
    title.replaceChildren(h('b', { text: `Неделя ${week}` }), h('span', { text: [start && `${fmtDay(start)}–${fmtDay(addDays(start, 6))}`, week === now && 'сейчас', w.unload && 'разгрузка'].filter(Boolean).join(', ') || `МЦ${w.meso}` }));
    stats.replaceChildren(
      stat(pct(w.pct), 'от 1ПМ', pct(fact(w)?.pct ?? null)),
      stat(num(w.reps), w.reps === null ? 'повторов' : plural(w.reps, 'повтор', 'повтора', 'повторов'), num(fact(w)?.reps ?? null)),
      stat(num(w.sets), w.sets === null ? 'подходов' : plural(w.sets, 'подход', 'подхода', 'подходов')));
  }
  show(pinned());

  // Фазы: короткое имя цели (до двоеточия), повторы и что происходит с весами.
  const phases = h('ol', { class: 'macro__phases' }, p.mesos.map((q) => h('li', { class: q.m === m ? 'is-on' : null },
    h('b', { text: `МЦ${q.m}` }),
    h('div', {},
      h('span', { text: q.goal.split(':')[0].trim() || 'Цель не выбрана' }),
      h('span', { class: 'muted', text: [
        q.range ? `${q.range[0] === q.range[1] ? q.range[0] : q.range.join('–')} ${plural(q.range[1], 'повтор', 'повтора', 'повторов')}${q.fromRows ? '' : ' по схеме'}` : '',
        q.fromRows ? MESO_SHAPES[q.shape] : q.rows ? 'нет упражнений с повторами' : 'упражнений пока нет',
      ].filter(Boolean).join(', ') })),
    h('b', { text: pct(q.pct) }))));

  const legend = [[h('i', { class: 'macro__key is-plan' }), 'План'], f.any ? [h('i', { class: 'macro__key' }), 'Факт из журнала'] : null, now ? [h('i', { class: 'macro__key is-now' }), 'Сейчас'] : null, p.weeks.some((w) => w.unload) ? [h('i', { class: 'macro__key is-unload' }), 'Разгрузка'] : null].filter(Boolean);
  const more = h('details', { class: 'macro__more', open: S.macroMore || null, ontoggle: (e) => { S.macroMore = e.target.open; } },
    h('summary', { text: 'Как посчитано и таблица' }),
    h('p', { class: 'small', text: 'Процент от 1ПМ — оценка по повторам и запасу (RIR), без запаса берём 2. Внутри мезоцикла считаем 1ПМ неизменным, поэтому процент идёт за весами; пустую неделю берём по соседней. Упражнения на время и расстояние не входят.' }),
    h('p', { class: 'small', text: 'Тип определяем по средней интенсивности мезоциклов и по волнам внутри них. Разгрузка и лёгкая четвёртая неделя волной не считаются.' }),
    h('p', { class: 'small', text: 'Факт сравнивает записанные веса с плановыми, а без веса в плане — повторы и запас. Число подходов журнал не хранит, поэтому берём его из плана. Неделя без записей считается пропущенной.' }),
    h('a', { class: 'macro__link', href: '#/ref/periodizaciya', text: 'Открыть статью о периодизации' }),
    h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, ['Неделя', '% от 1ПМ', 'Повторы', 'Подходы'].map((t) => h('th', { scope: 'col', text: t })))),
      h('tbody', {}, p.weeks.map((w) => h('tr', {}, h('td', { text: `${w.week}${w.unload ? ', разгрузка' : ''}` }), h('td', {}, pct(w.pct), fact(w) ? h('span', { class: 'macro__fact', text: `факт ${pct(fact(w).pct)}` }) : null), h('td', {}, num(w.reps), fact(w) ? h('span', { class: 'macro__fact', text: `факт ${num(fact(w).reps)}` }) : null), h('td', { text: num(w.sets) }))))));

  return box([...macroText(c, p), factText(f)].filter(Boolean).map((text) => h('p', { class: 'macro__text', text })), read, plot,
    h('p', { class: 'macro__legend' }, legend.map((x) => h('span', {}, x))),
    phases, more);
}

// Баланс движений, как внизу листа «Мезоцикл».
function movementBalance(c, rows) {
  const pat = (r) => rowPattern(c, r);
  const count = (re) => rows.filter((r) => re.test(pat(r))).length;
  const push = count(/жим/i), pull = count(/тяга/i), knee = count(/Колено/), hip = count(/Тазово/);
  if (!rows.length) return null;
  const parts = [];
  parts.push(chip(`Жим ${push} / тяга ${pull}`, Math.abs(push - pull) > 1 ? 'warn' : ''));
  parts.push(' ');
  parts.push(chip(`Колено ${knee} / таз ${hip}`, Math.abs(knee - hip) > 1 ? 'warn' : ''));
  return parts;
}

function workoutBlock(c, m, w, list, flags) {
  const place = placeOf(c, m, w);
  const setPlace = async (v) => {
    const places = JSON.parse(JSON.stringify(c.places || {}));
    places[m] = { ...(places[m] || {}), [w]: v };
    await save('clients', { id: c.id, places });
    render();
  };
  // Свёрнутость запоминаем в браузере: переживает перерисовку и перезагрузку.
  const fold = `trainee:fold:${c.id}:${m}:${w}`;
  const add = async (e) => {
    const btn = e.currentTarget;
    if (btn.getAttribute('aria-busy') === 'true') return; // второе нажатие не должно завести дубль
    localStorage.removeItem(fold);
    const last = list[list.length - 1];
    const block = nextBlock(last?.block);
    const meta = SCHEME_REPS(c, m);
    let row;
    try {
      row = await busy(btn, 'Добавляю…', () => save('plan_rows', { client_id: c.id, meso: m, workout: w, block, ord: (last?.ord ?? -1) + 1, name: PICK_NAME, sets: 3, reps: meta.reps, rest: meta.rest, loads: [null, null, null, null] }));
    } catch { return; } // ошибку уже показал save()
    render();
    exercisePicker(c, row, place);
  };
  const closed = localStorage.getItem(fold) === '1';
  const toggle = () => { if (closed) localStorage.removeItem(fold); else localStorage.setItem(fold, '1'); render(); };
  const n = list.length;
  return h('div', { class: `wo${closed ? ' is-closed' : ''}`, 'data-wo': `${m}${w}` },
    h('div', { class: 'wo__head' },
      h('button', { type: 'button', class: 'wo__toggle', 'aria-expanded': String(!closed), 'aria-label': `Тренировка ${w}`, 'data-tip': `${closed ? 'Развернуть' : 'Свернуть'} ${w}`, onclick: toggle },
        icon('next'), h('span', { class: 'wo__title', text: w })),
      closed ? h('span', { class: 'muted small', text: n ? `${n} ${plural(n, 'упражнение', 'упражнения', 'упражнений')}` : 'Пусто' }) : null,
      select(PLACES, place, setPlace, { class: 'wo__place', label: `Где проходит ${w}` }),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--small', text: 'Добавить упражнение', onclick: add })),
    closed ? null : list.length ? [prepBlock(c, m, w, list, 'warmup', flags, place), list.map((r) => programRow(c, r, flags, place, list)), prepBlock(c, m, w, list, 'cooldown', flags, place)] : h('div', { class: 'empty small', text: 'Упражнений нет. Если в этом мезоцикле такой тренировки нет, так и оставь.' }));
}

// Разминка и заминка тренировки: подбираются сами, после первой правки список становится твоим.
async function savePrep(c, m, w, kind, items) {
  const prep = { ...((fresh(c).meso || [])[m - 1]?.prep || {}) };
  prep[w] = { ...(prep[w] || {}) };
  if (items) prep[w][kind] = items; else delete prep[w][kind];
  await saveMesoPatch(c, m, { prep });
  render();
}
function prepBlock(c, m, w, list, kind, flags, place) {
  const title = PREP_KINDS.find(([k]) => k === kind)[1];
  const { own, items } = prepFor(kind, c, m, w, list, flags, exOf);
  const key = `${c.id}:${m}:${w}:${kind}`;
  const about = own ? 'изменена тобой' : 'подобрана под упражнения';
  return h('details', { class: 'wu-box prep', open: S.prepOpen.has(key) || null, ontoggle: (e) => { S.prepOpen[e.target.open ? 'add' : 'delete'](key); } },
    h('summary', {}, h('b', { text: title }), h('span', { class: 'muted small', text: items.length ? `${items.length} упр., ${about}` : 'Убрана, клиент её не видит' })),
    items.map((it, i) => {
      const warn = prepWarn(kind, it.name, c, place, flags);
      return h('button', { type: 'button', class: 'prep__item', 'aria-label': `Изменить: ${it.name}`, onclick: () => prepSheet(c, m, w, kind, items, i) },
        h('span', { class: 'prep__name', text: it.name }), h('span', { class: 'muted small num', text: it.dose || '' }),
        it.note ? h('span', { class: 'prep__note muted small', text: it.note }) : null,
        warn ? h('span', { class: 'prep__note small warn', text: warn }) : null);
    }),
    h('div', { class: 'row prep__foot' },
      h('button', { type: 'button', class: 'btn btn--small', text: 'Добавить упражнение', 'aria-label': `Добавить в список «${title}», ${w}`, onclick: () => prepPicker(c, m, w, kind, items, flags, place) }),
      own ? h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Подобрать заново', onclick: async () => {
        await savePrep(c, m, w, kind, null);
        toast(`${title} подобрана заново`, false, { label: 'Отменить', run: () => savePrep(c, m, w, kind, items) });
      } }) : null));
}
function prepSheet(c, m, w, kind, items, i) {
  const it = { ...items[i] };
  const own = prepFor(kind, c, m, w, rowsFor(rowsOf(c), m, w), activeFlags(c), exOf).own;
  const name = guard(h('input', { class: 'input', value: it.name, oninput: (e) => { it.name = e.target.value; } }), (v) => (v.trim() ? '' : 'Впиши название'));
  sheet('Упражнение', h('div', { class: 'meso-box' },
    field('Название', name),
    field('Сколько', h('input', { class: 'input', value: it.dose || '', placeholder: 'Например: по 10 на сторону', oninput: (e) => { it.dose = e.target.value; } })),
    field('Подсказка, видит клиент', h('input', { class: 'input', value: it.note || '', placeholder: 'Например: без боли, дышать ровно', oninput: (e) => { it.note = e.target.value; } })),
    h('div', { class: 'row' }, i > 0 ? h('button', { type: 'button', class: 'btn btn--small', text: 'Поднять выше', onclick: async (e) => {
      const wrap = e.currentTarget.closest('.sheet');
      const next = [...items];
      [next[i - 1], next[i]] = [{ ...it, name: it.name.trim() || items[i].name }, next[i - 1]];
      try { await savePrep(c, m, w, kind, next); wrap.remove(); } catch (err) { showError(err); }
    } }) : null,
    h('button', { type: 'button', class: 'btn btn--danger btn--small', text: 'Убрать из списка', onclick: async (e) => {
      const wrap = e.currentTarget.closest('.sheet');
      try {
        await savePrep(c, m, w, kind, items.filter((_, k) => k !== i));
        wrap.remove();
        toast(`«${items[i].name}» убрано`, false, { label: 'Отменить', run: () => savePrep(c, m, w, kind, own ? items : null) });
      } catch (err) { showError(err); }
    } }))),
  (wrap) => [
    h('button', { type: 'button', class: 'btn btn--ghost', text: 'Отмена', onclick: () => wrap.remove() }),
    h('button', { type: 'button', class: 'btn btn--primary', text: 'Сохранить', onclick: async () => {
      if (!checkFields([name])) return;
      const next = { ...it, name: it.name.trim(), dose: (it.dose || '').trim(), note: (it.note || '').trim() };
      try { await savePrep(c, m, w, kind, items.map((x, k) => (k === i ? next : x))); wrap.remove(); } catch (err) { showError(err); }
    } })]);
}
function prepPicker(c, m, w, kind, items, flags, place) {
  const list = h('div', { class: 'picklist' });
  const q = h('input', { class: 'input', type: 'search', placeholder: 'Например: растяжка или мостик' });
  let wrap;
  const add = async (it) => {
    const next = insertPrep(kind, items, it);
    try { await savePrep(c, m, w, kind, next); } catch (err) { return showError(err); }
    wrap.remove();
    toast(`Добавлено: ${it.name}`);
    if (!it.dose) prepSheet(c, m, w, kind, next, next.indexOf(it)); // своё: сразу вписать, сколько делать
  };
  const draw = () => {
    const term = q.value.trim();
    const found = prepOptions(kind, items, c, place, flags).filter((x) => norm(`${x.name} ${x.phase}`).includes(norm(term)));
    list.replaceChildren(...[
      found.map(({ warn, ...x }) => h('button', { type: 'button', class: 'pickitem', onclick: () => add(x) },
        h('span', { class: 'pickitem__name', text: x.name }), h('span', { class: 'pickitem__meta', text: `${x.phase}, ${x.dose}` }),
        warn ? h('span', { class: 'small warn', text: warn }) : null)),
      !found.length && !term ? h('p', { class: 'muted', text: 'Все готовые упражнения уже в списке. Впиши своё название.' }) : null,
      term ? h('button', { type: 'button', class: 'btn btn--small', style: 'justify-self:start', text: `Вписать как есть: «${term}»`, onclick: () => add({ phase: 'Своё', name: term, dose: '', note: '' }) }) : null].flat().filter(Boolean));
  };
  q.addEventListener('input', draw);
  draw();
  wrap = sheet(kind === 'warmup' ? 'Добавить в разминку' : 'Добавить в заминку', h('div', { class: 'meso-box' }, field('Найти или вписать своё', q), list),
    (x) => [h('button', { type: 'button', class: 'btn btn--ghost', text: 'Закрыть', onclick: () => x.remove() })]);
}

function nextBlock(b) {
  const mt = /^([A-Z])(\d)$/.exec(b || '');
  if (!mt) return 'A1';
  return mt[2] === '1' ? `${mt[1]}2` : `${String.fromCharCode(mt[1].charCodeAt(0) + 1)}1`;
}

// Выбор упражнения нажатием: поиск, фильтр по паттерну строки и по месту, группы по уровню.
function exercisePicker(c, r, place) {
  const st = { q: '', pattern: rowPattern(c, r), place, level: '', equip: '', muscle: '' };
  const my = levelNum(c.level);
  const patterns = allPatterns();
  const list = h('div', { class: 'picklist' });
  const q = h('input', { class: 'input', type: 'search', placeholder: 'тяга или row' });
  const pat = pick(patterns, st.pattern, (v) => { st.pattern = v; draw(); }, { empty: 'Все паттерны', label: 'Паттерн', custom: false });
  const where = pick(PLACES, st.place, (v) => { st.place = v; draw(); }, { empty: 'Любое место', label: 'Где', custom: false });
  const lvl = pick(LEVEL_OPTIONS, '', (v) => { st.level = v; draw(); }, { empty: 'Любой', label: 'Уровень', custom: false });
  const eq = pick(equipList(S.data.exercises), '', (v) => { st.equip = v; draw(); }, { empty: 'Любой', label: 'Инвентарь', custom: false });
  const mus = pick(MUSCLES, '', (v) => { st.muscle = v; draw(); }, { empty: 'Все группы', label: 'Мышцы', custom: false });
  const filtered = () => st.pattern || st.place || st.level || st.equip || st.muscle;
  const resetAll = () => { Object.assign(st, { pattern: '', place: '', level: '', equip: '', muscle: '' }); [pat, where, lvl, eq, mus].forEach((x) => { x.value = ''; }); draw(); };
  let wrap;
  const choose = async (name) => {
    const ex = exByName(name);
    await swapExercise(r, name);
    // У упражнения из библиотеки паттерн свой; у вписанного вручную оставляем выбранный.
    if (ex?.pattern) await setRowPattern(c, r, null);
    else if (st.pattern) await setRowPattern(c, r, st.pattern);
    wrap.remove(); render();
  };
  const item = (e) => h('button', { type: 'button', class: `pickitem${e.name === r.name ? ' is-on' : ''}`, onclick: () => choose(e.name) },
    h('span', { class: 'pickitem__name', text: e.name }), h('span', { class: 'pickitem__meta', text: [st.pattern ? null : e.pattern, ...equipOf(e)].filter(Boolean).join(', ') }));
  function draw() {
    const term = st.q.trim();
    const found = S.data.exercises.filter((e) => exMatch(e, st) && (!term || nameHas(e, term)))
      .sort((a, b) => patterns.indexOf(a.pattern) - patterns.indexOf(b.pattern) || sortKey(a.name).localeCompare(sortKey(b.name), 'ru'));
    // Сначала уровень клиента, потом остальные; упражнения без уровня — в конце.
    const groups = [...levelOrder(my), 0].map((n) => [n, found.filter((e) => (e.level || 0) === n)]).filter(([, l]) => l.length);
    // Пустые части (null) пропускаем, иначе браузер печатает их словом «null».
    list.replaceChildren(...[
      groups.map(([n, l]) => [
        n || groups.length > 1 ? h('h3', { class: 'picklist__h' }, n ? levelTag(n) : 'Без уровня', n && n === my ? h('span', { class: 'small muted', text: 'уровень клиента' }) : null) : null,
        l.map(item)]),
      found.length ? null : emptyState('Ничего не нашлось', term ? 'Сбрось фильтры или впиши упражнение как есть.' : 'Под эти фильтры упражнений нет.',
        filtered() ? act('Сбросить фильтры', resetAll, true) : null),
      term ? h('button', { type: 'button', class: 'btn btn--small', style: 'justify-self:start', text: `Вписать как есть: «${term}»`, onclick: () => choose(term) }) : null].flat(Infinity).filter(Boolean));
  }
  q.addEventListener('input', () => { st.q = q.value; draw(); });
  draw();
  wrap = sheet('Упражнение', h('div', { class: 'meso-box' }, h('div', { class: 'grid2' }, field('Найти по названию', q), field('Паттерн движения', pat), field('Где', where), hasLevels() ? field('Уровень', lvl) : null, field('Инвентарь', eq), field('Группа мышц', mus)), list), (w) => [h('button', { class: 'btn btn--ghost', text: 'Закрыть', onclick: () => w.remove() })]);
}

const BLOCKS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'D1', 'D2', 'D3', 'E1', 'E2', 'E3'];
const SETS = ['1', '2', '3', '4', '5', '6'];
const REPS = ['5', '6', '8', '10', '12', '15', '20', '5–8', '6–8', '8–10', '8–12', '10–12', '12–15', '15–20', '30 с', '45 с', '60 с', 'Макс'];
const TEMPOS = ['2-0-1-0', '2-0-2-0', '3-0-1-0', '3-1-1-0', '2-1-2-0', '4-0-1-0'];
const RESTS = ['30', '45', '60', '75', '90', '120', '150', '180'].map((v) => [v, `${v} с`]);

// Действия со строкой программы: в самой строке место нужно названию упражнения.
function rowMenu(c, r, flags, place, siblings) {
  const ex = exOf(r);
  let wrap;
  const item = (text, run, extra = '', note = '') => h('button', { type: 'button', class: `btn ${extra}`, onclick: async () => { wrap.remove(); await run(); } }, h('span', {}, text, note ? h('span', { class: 'warn menu__warn', text: note }) : null));
  // Другое упражнение можно поставить сразу, подсказку словами («Меньше вес») показываем текстом.
  const step = (key, word) => {
    const l = linkOf(ex, key);
    if (!l) return null;
    if (!l.to) return h('p', { class: 'menu__hint', text: `Сделать ${word}: ${lowerFirst(l.text)}` });
    return item(`Заменить на ${word}: ${l.text}`, async () => { await swapExercise(r, l.text); render(); }, '', rowWarnings(l.to, flags, place, levelNum(c.level)).join('. '));
  };
  wrap = sheet(r.name, h('div', { class: 'menu' },
    item('Подобрать замену с ИИ', () => aiSwapSheet(c, r, place, flags, siblings)),
    step('regression', 'проще'),
    step('progression', 'сложнее'),
    item('Удалить из программы', () => removeWithUndo('plan_rows', r, `«${r.name}» удалено из программы`), 'btn--danger')),
  (w) => [h('button', { type: 'button', class: 'btn btn--ghost', text: 'Закрыть', onclick: () => w.remove() })]);
}

function programRow(c, r, flags, place, siblings = []) {
  const ex = exOf(r);
  const warns = rowWarnings(ex, flags, place, levelNum(c.level));
  const upd = async (patch) => { await save('plan_rows', { id: r.id, ...patch }); };
  const loads = [...(r.loads || [null, null, null, null])];
  while (loads.length < 4) loads.push(null);
  const small = (label, el) => h('label', {}, h('span', { class: 'prow__lbl', text: label }), el);
  const loadInput = (k) => h('label', { class: 'load' }, h('span', { class: 'prow__lbl', text: `Нед. ${k + 1}, кг` }),
    h('input', { class: 'input num', inputmode: 'decimal', value: loads[k] ?? '', onchange: async (e) => {
      const v = e.target.value.replace(',', '.');
      loads[k] = v === '' ? null : Number(v);
      await upd({ loads: [...loads] });
    } }),
    k < 3 ? h('button', { class: 'fill', 'data-tip': 'Поставить этот вес на следующие недели', 'aria-label': 'Поставить этот вес на следующие недели', onclick: async (e) => {
      e.preventDefault();
      for (let j = k + 1; j < 4; j++) loads[j] = loads[k];
      await upd({ loads: [...loads] });
      render();
    } }, icon('fill')) : null);
  const unpicked = !ex && r.name === PICK_NAME;
  const pattern = rowPattern(c, r);
  return h('div', { class: 'prow' },
    h('div', {},
      h('div', { class: 'prow__top' },
        pick(BLOCKS, r.block, (v) => upd({ block: v ? v.toUpperCase() : null }), { empty: '—', label: 'Блок', cls: 'prow__block' }),
        h('button', { type: 'button', class: `input ex-pick${unpicked ? ' is-empty' : ''}`, 'aria-label': `Упражнение: ${r.name}. Нажми, чтобы выбрать`, onclick: () => exercisePicker(c, r, place) }, h('span', { text: unpicked ? 'Выбери упражнение' : r.name })),
        iconBtn(`Действия: ${r.name}`, 'more', () => rowMenu(c, r, flags, place, siblings), { class: 'icon prow__more', 'data-tip': 'Замена и удаление' }),
        h('div', { class: 'prow__pat' },
          pick(allPatterns(), pattern, async (v) => { await setRowPattern(c, r, v || null); render(); }, { empty: 'Паттерн не выбран', label: 'Паттерн движения', cls: 'prow__patsel', custom: false }),
          !ex && !unpicked ? h('span', { class: 'small muted', text: 'Нет в библиотеке' }) : null,
          warns.length ? h('span', { class: 'small warn', text: warns.join('. ') }) : null))),
    h('div', { class: 'prow__nums' },
      small('Подх.', pick(SETS, r.sets, (v) => upd({ sets: v === '' ? null : Number(v) || null }), { label: 'Подходы' })),
      small('Повторы', pick(REPS, r.reps, (v) => upd({ reps: v }), { label: 'Повторы' })),
      small('Темп', pick(TEMPOS, r.tempo, (v) => upd({ tempo: v }), { label: 'Темп' })),
      small('Отдых', pick(RESTS, r.rest, (v) => upd({ rest: v }), { label: 'Отдых, секунд' }))),
    h('div', { class: 'prow__loads' }, [0, 1, 2, 3].map(loadInput)),
    small('Заметка по технике, видит клиент', h('input', { class: 'input prow__note', value: r.note ?? '', placeholder: 'Например: колени по линии носков', onchange: (e) => upd({ note: e.target.value }) })));
}

// Куда сейчас копируем (клиент и мезоцикл). Пометки на кнопке мало: пока идёт запрос, экран могли перерисовать.
const copying = new Set();
async function copyMeso(c, from, to, btn) {
  const key = `${c.id}:${to}`;
  if (copying.has(key)) return;
  const src = rowsOf(c).filter((r) => r.meso === from);
  if (!src.length) return toast(`В МЦ${from} нет упражнений`, true);
  const has = rowsOf(c).some((r) => r.meso === to);
  if (has && !await confirmDialog({ title: `Добавить упражнения МЦ${from} в МЦ${to}?`, text: `В МЦ${to} уже есть упражнения. Новые добавятся к ним, старые останутся.`, verb: 'Добавить', danger: false })) return;
  // Вес последней недели предыдущего мезоцикла — стартовый для всех недель нового.
  const rows = src.map((r) => {
    const last = [...(r.loads || [])].reverse().find((x) => x !== null && x !== undefined);
    const { id, ...rest } = r;
    return { ...rest, meso: to, loads: [last ?? null, last ?? null, last ?? null, last ?? null] };
  });
  // Замок ставим после окна подтверждения: смахнутое вниз окно не отвечает, и замок остался бы навсегда.
  copying.add(key);
  btn.style.minWidth = `${btn.offsetWidth}px`; // короткая подпись не должна сдвигать соседнюю кнопку
  let added = 0;
  try {
    await busy(btn, 'Копирую…', async () => {
      const { rows: out } = await api('saveMany', { table: 'plan_rows', rows });
      S.data.plan_rows.push(...out);
      added = out.length;
      const cm = fresh(c).meso || [];
      const srcRp = cm[from - 1]?.row_patterns || {};
      const rp = { ...(cm[to - 1]?.row_patterns || {}) };
      out.forEach((r, i) => { if (srcRp[src[i].id]) rp[r.id] = srcRp[src[i].id]; });
      if (Object.keys(srcRp).length) await saveMesoPatch(c, to, { row_patterns: rp, ...(cm[from - 1]?.split ? { split: cm[from - 1].split } : {}) });
      // Свою разминку и заминку переносим только туда, где в новом мезоцикле их ещё не правили.
      const srcPrep = cm[from - 1]?.prep;
      if (srcPrep) await saveMesoPatch(c, to, { prep: { ...srcPrep, ...(cm[to - 1]?.prep || {}) } });
      const places = JSON.parse(JSON.stringify(c.places || {}));
      if (places[from]) { places[to] = { ...places[from] }; await save('clients', { id: c.id, places }, true); }
    });
  } catch (err) {
    showError(err);
    if (added) render(); // сами упражнения уже записаны: показываем их
    return;
  } finally {
    copying.delete(key);
  }
  toast(`Скопировано: ${added}`);
  render();
}

// ---------- ИИ-помощник ----------
// Имя и контакты клиента на сервер ИИ не уходят: только анкета, FMS и цифры.
const AI = { review: {}, chat: {}, busy: {} }; // по id клиента

async function ai(op, payload) {
  if (DEMO) { toast('В демо ИИ недоступен: нужен свой вход и ключ Anthropic', true); throw new Error('demo'); }
  let r;
  try {
    r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-password': S.pw },
      body: JSON.stringify({ op, ...payload }),
    });
  } catch (err) { throw appError('ai', 0, err.message); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { logout(BAD_PW); throw new Error(BAD_PW); }
  if (!r.ok) throw appError('ai', r.status, data.error || `Ошибка ${r.status}`);
  return data;
}

function aiBase(c) {
  const fms = fmsResult(c.fms);
  return {
    client: { sex: c.sex, age: c.age, height: c.height, weight: c.weight, level: levelName(levelNum(c.level)) || c.level, goal: c.goal, goal_12_weeks: goalOf(c) ? goalTitle(goalOf(c)) : undefined, format: formatOf(c).label, equipment: c.equipment, notes: (c.notes || '').slice(0, 300) },
    nutrition: c.nutrition?.kcal ? Object.fromEntries(['goal', ...FOOD_NUMBERS.map(([k]) => k)].map((k) => [k, c.nutrition[k] ?? null])) : null,
    flags: activeFlags(c),
    fms: { total: fms.total, risk: fms.risk, tests: fms.rows.filter((x) => x.score !== null).map((x) => ({ test: x.name.split(' (')[0], score: x.score, asym: x.asym, pain: x.pain })) },
    scheme: schemeOf(c)?.name || null,
  };
}

function aiProgress(c) {
  const logs = logsOf(c);
  const wi = weekInfo(c.start_date, today());
  const progRows = rowsOf(c).map((r) => ({ meso: r.meso, workout: r.workout, name: r.name, sets: r.sets, reps: r.reps }));
  return {
    ...aiBase(c),
    week: wi.week,
    program: progRows,
    trends: exerciseTrends(logs, (w) => isUnload(c, schemeOf(c), w)).map((t) => ({ name: t.name, trend: t.trend, regress: t.regress ? t.why : null, changePct: t.change === null ? null : Math.round(t.change * 100), points: t.pts.slice(-6).map((p) => ({ week: p.week, kg: p.weight, reps: p.reps, rir: p.rir, unload: p.deload || undefined })) })),
    attendance: attendance(c, schemeOf(c), logs).filter((a) => a.week <= wi.week && a.plan).map((a) => ({ week: a.week, done: a.fact, plan: a.plan })),
    pains: allLogsOf(c).filter((l) => Number(l.pain) >= 1).slice(0, 10).map((l) => ({ name: l.name, week: l.week, pain: l.pain, comment: l.comment || '' })),
    measurements: S.data.measurements.filter((x) => x.client_id === c.id).map((x) => ({ date: x.date, weight: x.weight, waist: x.waist, hips: x.hips, chest: x.chest })),
  };
}

const aiBusy = busy;

// --- Программа на мезоцикл ---
function aiProgramSheet(c, m) {
  const info = mesoInfo(c, schemeOf(c), m);
  const wishes = h('textarea', { class: 'textarea', rows: '3', placeholder: 'Например: больше упражнений на спину, без прыжков, тренировки по 45 минут' });
  const form = h('div', { class: 'meso-box' },
    field('Пожелания (необязательно)', wishes),
    h('p', { class: 'muted small', style: 'margin:0', text: 'ИИ соберёт черновик из твоей библиотеки с учётом ограничений, FMS и места тренировки. Перед добавлением его можно просмотреть. Имя и контакты клиента не отправляются.' }));
  const body = h('div', { class: 'meso-box' }, form);
  let result = null;
  const go = h('button', { class: 'btn btn--primary', text: 'Составить программу' });
  sheet(`ИИ: программа МЦ${m}`, body, (wrap) => {
    go.onclick = async () => {
      if (result) return apply(wrap);
      body.replaceChildren(paperFold({ label: 'Составляю программу, это может занять до минуты…', className: 'sk-in' }), skProgram(2, 3));
      fadeIn(body);
      try {
        const perWeek = Math.min(4, Math.max(1, Number(info.per_week) || 3));
        const places = {};
        for (let i = 1; i <= perWeek; i++) places[`T${i}`] = placeOf(c, m, `T${i}`);
        const mine = rowsOf(c);
        const ctx = {
          ...aiBase(c),
          meso: { n: m, goal: info.goal, per_week: perWeek, days: info.days, rir: info.rir, reps_rest: info.reps_rest },
          places, defaultPlace: formatOf(c).place,
          existing: mine.filter((r) => r.meso === m).map((r) => r.name),
          previous: [...new Set(mine.filter((r) => r.meso < m).map((r) => r.name))].slice(0, 40),
        };
        result = await aiBusy(go, 'Составляю…', () => ai('program', { ctx, wishes: wishes.value.trim() }));
      } catch (e) {
        showError(e);
        body.replaceChildren(form);
        fadeIn(body);
        return;
      }
      showPreview();
    };
    return [h('button', { class: 'btn btn--ghost', onclick: () => wrap.remove(), text: 'Отмена' }), go];
  });

  function showPreview() {
    const byW = {};
    for (const r of result.rows) (byW[r.workout] ||= []).push(r);
    const exist = rowsOf(c).filter((r) => r.meso === m).length;
    body.replaceChildren(...[
      result.rationale ? h('p', { class: 'small', style: 'margin:0', text: result.rationale }) : null,
      exist ? h('p', { class: 'warn small', style: 'margin:0', text: `В МЦ${m} уже есть упражнения (${exist}): новые добавятся к ним.` }) : null,
      Object.keys(byW).sort().map((w) => h('div', { class: 'ai-wo' }, h('b', { text: w }),
        byW[w].map((r) => h('div', { class: 'ai-row' }, h('span', { class: 'ai-row__b', text: r.block }), h('span', { text: r.name }), h('span', { class: 'muted num', text: `${r.sets}×${r.reps}` }))))),
      result.dropped.length ? h('p', { class: 'muted small', style: 'margin:0', text: `Отброшено ${result.dropped.length}: ${result.dropped.slice(0, 3).join('; ')}${result.dropped.length > 3 ? '…' : ''}` }) : null,
      !result.rows.length ? h('p', { class: 'warn', text: 'Подходящих упражнений не получилось. Попробуй ещё раз или измени пожелания.' }) : null].flat(Infinity).filter(Boolean));
    fadeIn(body);
    go.textContent = result.rows.length ? `Добавить в программу (${result.rows.length})` : 'Закрыть';
    if (!result.rows.length) { result = null; go.onclick = () => document.querySelector('.sheet')?.remove(); }
  }

  async function apply(wrap) {
    const next = {};
    const rows = result.rows.map((r) => {
      const ex = exByName(r.name);
      const base = (next[r.workout] ??= rowsFor(rowsOf(c), m, r.workout).length);
      next[r.workout] = base + 1;
      return { client_id: c.id, meso: m, workout: r.workout, block: r.block, ord: base, exercise_id: ex?.id || null, name: r.name, sets: r.sets, reps: r.reps, tempo: r.tempo || null, rest: r.rest || null, note: r.note || null, loads: [null, null, null, null] };
    });
    try {
      const { rows: out } = await aiBusy(go, 'Добавляю…', () => api('saveMany', { table: 'plan_rows', rows }));
      S.data.plan_rows.push(...out);
      wrap.remove(); render();
      toast(`Добавлено: ${out.length}. Проверь веса и подходы`);
    } catch (e) { showError(e); }
  }
}

// --- Замена упражнения ---
function aiSwapSheet(c, r, place, flags, siblings) {
  const reason = h('input', { class: 'input', placeholder: 'Например: болит колено, нет штанги' });
  const list = h('div', { class: 'ai-opts' });
  const go = h('button', { class: 'btn btn--primary', text: 'Подобрать замену' });
  sheet('ИИ: замена упражнения', h('div', { class: 'meso-box' },
    h('p', { class: 'small', style: 'margin:0' }, 'Сейчас: ', h('b', { text: r.name })),
    field('Причина (необязательно)', reason), list), (wrap) => {
    go.onclick = async () => {
      list.replaceChildren(paperFold({ label: 'Подбираю замены…', className: 'sk-in' }), h('div', { class: 'sk-in', 'aria-hidden': 'true', style: 'display:grid;gap:8px' }, Array.from({ length: 3 }, () => h('div', { class: 'card sk-card' }, sk('50%', 16), sk('90%')))));
      try {
        const ctx = { client: aiBase(c).client, flags, place, reason: reason.value.trim(), row: { name: r.name, pattern: rowPattern(c, r), workout: r.workout, sets: r.sets, reps: r.reps }, used: siblings.map((x) => x.name) };
        const { options } = await aiBusy(go, 'Подбираю…', () => ai('swap', { ctx })).catch((e) => { list.replaceChildren(); throw e; });
        list.replaceChildren();
        if (!options.length) list.append(h('p', { class: 'muted small', text: 'Подходящих замен не нашлось.' }));
        for (const o of options) {
          list.append(h('button', { class: 'ai-opt', onclick: async () => { await swapExercise(r, o.name); wrap.remove(); render(); toast(`Заменено на «${o.name}»`); } },
            h('b', { text: o.name }), h('span', { class: 'muted small', text: o.why })));
        }
      } catch (e) { showError(e); }
    };
    return [h('button', { class: 'btn btn--ghost', onclick: () => wrap.remove(), text: 'Отмена' }), go];
  });
}

// --- Разбор прогресса (карточка во вкладке «Журнал») ---
function aiReviewCard(c) {
  const st = AI.review[c.id];
  const out = h('div', { class: 'ai-text', text: st?.text || '' });
  const btn = h('button', { class: 'btn btn--small', text: st ? 'Обновить разбор' : 'Разобрать прогресс' });
  btn.onclick = async () => {
    try {
      const prev = out.hidden; const wait = [paperFold({ label: 'Анализирую записи…', className: 'sk-in' }), skLines(4)]; out.hidden = true; out.after(...wait);
      const { text } = await aiBusy(btn, 'Анализирую…', () => ai('review', { ctx: aiProgress(c) })).finally(() => { wait.forEach((x) => x.remove()); out.hidden = prev; });
      AI.review[c.id] = { text }; out.textContent = text; btn.textContent = 'Обновить разбор'; out.hidden = false;
    } catch (e) { showError(e); }
  };
  out.hidden = !st;
  return h('div', { class: 'card ai-card' },
    h('div', { class: 'row' }, h('b', { text: 'Разбор от ИИ' }), h('span', { class: 'spacer' }), btn),
    h('p', { class: 'muted small', style: 'margin:8px 0 0', text: 'Короткая сводка по записям тренировок: что растёт, где проблемы, что менять. Это ориентир, решение за тобой.' }),
    out);
}

// --- Вкладка «Помощник»: чат по клиенту ---
function tabChat(c) {
  const msgs = (AI.chat[c.id] ||= []);
  const list = h('div', { class: 'ai-chat' });
  const draw = () => {
    list.replaceChildren(...msgs.map((m) => h('div', { class: `ai-msg ai-msg--${m.role}`, text: m.content })));
    list.scrollTop = list.scrollHeight;
  };
  const box = h('textarea', { class: 'textarea', rows: '2', placeholder: 'Например: почему не растёт присед?' });
  const send = h('button', { class: 'btn btn--primary', text: 'Задать вопрос' });
  const quickRow = h('div', { class: 'row ai-quick', style: 'margin:8px 0' });
  const ask = async (text) => {
    text = (text ?? box.value).trim();
    if (!text) return;
    box.value = ''; quickRow.remove();
    msgs.push({ role: 'user', content: text }); draw();
    try {
      const typing = paperFold({ label: 'Думаю над ответом…', className: 'ai-msg ai-msg--assistant sk-in' });
      list.append(typing); list.scrollTop = list.scrollHeight;
      const { text: answer } = await aiBusy(send, 'Думаю…', () => ai('chat', { ctx: aiProgress(c), messages: msgs })).finally(() => typing.remove());
      msgs.push({ role: 'assistant', content: answer });
    } catch (e) { msgs.pop(); box.value = text; showError(e); }
    draw();
  };
  send.onclick = () => ask();
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ask(); } });
  const quick = ['Что поменять в следующем мезоцикле?', 'Почему может не расти прогресс?', 'Какие упражнения проще при его ограничениях?'];
  draw();
  return h('div', {},
    h('p', { class: 'muted small', style: 'margin:0 0 8px', text: 'ИИ видит анкету, FMS, программу и записи этого клиента без имени и контактов. Это ориентир, не диагноз.' }),
    list,
    msgs.length ? null : (quickRow.append(...quick.map((q) => h('button', { class: 'btn btn--small', text: q, onclick: () => ask(q) }))), quickRow),
    h('div', { style: 'display:grid;gap:8px;margin-top:8px' }, field('Вопрос помощнику', box), h('div', { class: 'row' }, h('span', { class: 'muted small', text: /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ Enter: отправить' : 'Ctrl+Enter: отправить' }), h('span', { class: 'spacer' }), msgs.length ? h('button', { class: 'btn btn--ghost btn--small', text: 'Очистить', onclick: () => { msgs.length = 0; render(); } }) : null, send)));
}

function spark(values, down) {
  const W = 240, H = 48, pad = 3;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', `spark${down ? ' is-down' : ''}`);
  svg.setAttribute('aria-hidden', 'true');
  if (values.length < 2) return svg;
  const min = Math.min(...values), max = Math.max(...values);
  const k = max === min ? 0 : (H - pad * 2) / (max - min);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(pad + (i * (W - pad * 2)) / (values.length - 1)).toFixed(1)},${(H - pad - (v - min) * k).toFixed(1)}`).join(' ');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const last = d.split(' ').pop().slice(1).split(',');
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('cx', last[0]); dot.setAttribute('cy', last[1]); dot.setAttribute('r', '3');
  svg.append(path, dot);
  return svg;
}

function measurementsBlock(c) {
  const list = S.data.measurements.filter((m) => m.client_id === c.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const d = { date: isoDate(today()), weight: '', waist: '', hips: '', chest: '' };
  const n = (v) => (v === '' ? null : Number(String(v).replace(',', '.')));
  const mWeight = input('', (v) => { d.weight = v; }, { inputmode: 'decimal' });
  return h('div', {},
    h('div', { class: 'section' }, h('h2', { class: 'h2', text: 'Замеры' })),
    list.length ? h('table', { class: 'table num' },
      h('tr', {}, ['Дата', 'Вес', 'Талия', 'Бёдра', 'Грудь', ''].map((t) => h('th', { text: t }))),
      list.map((m) => h('tr', {}, h('td', { text: fmtDay(m.date) }), [m.weight, m.waist, m.hips, m.chest].map((v) => h('td', { text: v ?? '—' })),
        h('td', {}, iconBtn(`Удалить замер от ${fmtDay(m.date)}`, 'x', async () => { await removeWithUndo('measurements', m, 'Замер удалён'); }))))) : null,
    h('div', { class: 'grid4', style: 'margin-top:8px' },
      field('Дата', input(d.date, (v) => { d.date = v; }, { type: 'date' })),
      field('Вес, кг', mWeight),
      field('Талия, см', input('', (v) => { d.waist = v; }, { inputmode: 'decimal' })),
      field('Бёдра, см', input('', (v) => { d.hips = v; }, { inputmode: 'decimal' }))),
    h('div', { class: 'row', style: 'margin-top:16px' },
      h('div', { style: 'flex:1;max-width:240px' }, field('Грудь, см', input('', (v) => { d.chest = v; }, { inputmode: 'decimal' }))),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--primary btn--small', text: 'Добавить замер', onclick: async (e) => {
        const btn = e.currentTarget;
        if (btn.getAttribute('aria-busy') === 'true') return; // второе нажатие не должно завести дубль
        const fields = [...btn.closest('.row').parentElement.querySelectorAll('input[inputmode]')];
        if (!checkFields(fields)) return;
        if (![d.weight, d.waist, d.hips, d.chest].some((v) => v !== '')) { markInvalid(mWeight, 'Впиши хотя бы один замер, например вес'); mWeight.focus(); return; }
        try {
          await busy(btn, 'Добавляю…', () => save('measurements', { client_id: c.id, date: d.date, weight: n(d.weight), waist: n(d.waist), hips: n(d.hips), chest: n(d.chest) }));
        } catch { return; } // ошибку уже показал save(), введённое остаётся в полях
        render();
      } })));
}

// ---------- Вкладка «Недели» ----------
// Недели выбранного мезоцикла: тип (обычная/разгрузка) и комментарий клиенту.
function weeksBlock(c, m) {
  const scheme = schemeOf(c);
  const wi = weekInfo(c.start_date, today());
  const setWeek = async (i, patch) => {
    const weeks = Array.from({ length: WEEKS }, (_, k) => ({ ...((c.weeks || [])[k] || {}) }));
    Object.assign(weeks[i], patch);
    await save('clients', { id: c.id, weeks });
  };
  return h('section', { class: 'weeks-block', 'aria-labelledby': 'weeks-h' },
    h('div', { class: 'section' }, h('h2', { class: 'h2', id: 'weeks-h', text: `Недели мезоцикла ${m}` })),
    h('p', { class: 'muted small', style: 'margin:0 0 12px', text: 'Комментарий к неделе клиент видит у себя на странице. На разгрузочной неделе вес умножается на коэффициент, а подходов становится меньше.' }),
    h('div', { class: 'grid2', style: 'margin-bottom:16px' },
      field('Разгрузка: коэффициент веса', input(c.unload_factor, (v) => save('clients', { id: c.id, unload_factor: Number(String(v).replace(',', '.')) || 0.9 }), { inputmode: 'decimal' })),
      field('Разгрузка: минус подходов', input(c.unload_minus_sets, (v) => save('clients', { id: c.id, unload_minus_sets: Number(v) || 0 }), { inputmode: 'numeric' }))),
    Array.from({ length: MESO_WEEKS }, (_, k) => {
      const i = (m - 1) * MESO_WEEKS + k;
      const w = i + 1;
      const meta = weekMeta(c, scheme, w);
      return h('div', { class: 'card', style: `margin-bottom:8px${w === wi.week ? ';box-shadow:inset 0 0 0 2px var(--ink)' : ''}` },
        h('div', { class: 'row', style: 'margin-bottom:8px' },
          h('b', { text: `Неделя ${w}` }),
          h('span', { class: 'muted small', text: `МЦ${mesoOf(w)}${c.start_date ? `, с ${fmtDay(weekStart(c.start_date, w))}` : ''}` }),
          h('span', { class: 'spacer' }),
          select(['Обычная', 'Разгрузка'], meta.type, (v) => setWeek(i, { type: v }), { class: 'wo__place', label: `Тип недели ${w}` })),
        h('label', { class: 'field' }, h('span', { text: 'Комментарий клиенту на неделю' }), h('input', { class: 'input', value: meta.comment, placeholder: 'Например: неделя отпуска, тренируемся дома', onchange: (e) => setWeek(i, { comment: e.target.value }) })));
    }));
}

// ---------- Вкладка «Питание» ----------
// Числа вписывают подряд, быстрее, чем отвечает сервер. Правки уходят по очереди и всегда все вместе,
// иначе поздний ответ вернул бы старое значение соседнего поля. Не дошедшее остаётся здесь до следующей отправки.
const foodDraft = {}; // по id клиента
let foodQueue = Promise.resolve();
const foodOf = (c) => foodDraft[c.id] || fresh(c).nutrition || {};
function saveFood(c, patch) {
  const nutrition = foodDraft[c.id] = { ...foodOf(c), ...patch };
  const sent = foodQueue.then(() => save('clients', { id: c.id, nutrition })).then(() => { if (foodDraft[c.id] === nutrition) delete foodDraft[c.id]; });
  foodQueue = sent.catch(() => {});
  return sent;
}

// Сверху расчёт по анкете, ниже то, что увидит клиент. Сохраняется сразу, как в анкете.
function tabFood(c) {
  // Поля нет в базе, пока не выполнен schema.sql: говорим об этом, а не роняем сохранение.
  if (c.nutrition === undefined && !DEMO) return h('p', { class: 'flow-warn', text: 'Чтобы записывать питание, выполни файл schema.sql в Supabase → SQL Editor ещё раз, потом обнови страницу.' });
  const cur = foodOf(c);
  const scheme = schemeOf(c);
  const week = Math.min(WEEKS, Math.max(1, weekInfo(c.start_date, today()).week || 1));
  const { goal, activity } = foodDefaults({ ...c, nutrition: cur }, scheme, mesoOf(week));
  const last = S.data.measurements.filter((m) => m.client_id === c.id && m.weight).sort((a, b) => b.date.localeCompare(a.date))[0];
  const weight = last?.weight ?? c.weight;
  const calc = foodCalc({ ...c, weight }, goal, activity);
  const ru = (v) => String(v ?? '').replace('.', ',');
  const num = (v) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
  const g = (name, v, unit) => `${name}\u00a0${ru(v)}\u00a0${unit}`; // число не отрывается от подписи при переносе

  const fill = () => {
    const pickNums = (from) => Object.fromEntries(FOOD_NUMBERS.map(([k]) => [k, from[k] ?? null]));
    const was = pickNums(foodOf(c));
    saveFood(c, { goal, activity, ...pickNums(calc) });
    render();
    toast('Норма на день заполнена', false, { label: 'Отменить', run: () => { saveFood(c, was); render(); } });
  };

  const gap = h('p', { class: 'hint hint--warn', role: 'status', style: 'margin:12px 0 0' });
  const checkGap = () => { const sum = foodGap(foodOf(c)); gap.textContent = sum ? `По БЖУ выходит ${sum} ккал. Поправь калории или БЖУ.` : ''; gap.hidden = !sum; };
  checkGap();

  const text = h('textarea', { class: 'textarea', rows: 8, 'aria-label': 'Рекомендации клиенту', placeholder: 'Например: как распределить еду по дню, чем заменить сладкое', onchange: (e) => saveFood(c, { text: e.target.value }) }, cur.text || '');
  const addTips = () => {
    const add = foodTips(goal).filter((t) => !text.value.includes(t)); // после смены цели общие советы не повторяем
    if (!add.length) return toast('Эти советы уже добавлены');
    text.value = [text.value.trimEnd(), ...add].filter(Boolean).join('\n');
    saveFood(c, { text: text.value });
  };

  return h('div', { class: 'form' },
    fsec('Расчёт', [
      scheme?.nutrition && !/^по цели/i.test(scheme.nutrition) ? h('p', { class: 'muted small', text: `Схема «${scheme.name}»: ${lowerFirst(scheme.nutrition)}.` }) : null,
      h('p', { class: 'muted small', text: 'Ориентир по формуле Миффлина — Сан Жеора. При болезнях и беременности питание подбирает врач.' })],
    h('div', { class: 'meso-box', style: 'margin:0' },
      h('div', { class: 'grid2 grid2--stack' },
        field('Цель по питанию', select(FOOD_GOALS.map((x) => [x.id, x.label]), goal, (v) => { saveFood(c, { goal: v }); render(); })),
        field('Активность в неделю', select(FOOD_ACTIVITY, activity, (v) => { saveFood(c, { activity: v }); render(); }))),
      calc.error ? [h('p', { class: 'flow-warn', text: calc.error }),
        calc.miss ? h('div', {}, h('button', { class: 'btn', text: 'Открыть анкету', onclick: () => { S.tab[c.id] = 'profile'; render(); } })) : null]
        : [h('div', { class: 'num' },
          h('p', { style: 'margin:0', text: `${g('Калории', calc.kcal, 'ккал')}, ${g('белки', calc.protein, 'г')}, ${g('жиры', calc.fat, 'г')}, ${g('углеводы', calc.carbs, 'г')}, ${g('вода', calc.water, 'л')}` }),
          h('p', { class: 'muted small', style: 'margin:4px 0 0', text: `Вес ${fmtWeight(weight)} ${last ? `из замера ${fmtDay(last.date)}` : 'из анкеты'}.${calc.base ? ` ИМТ выше 30, поэтому белок и вода посчитаны от ${calc.base} кг.` : ''}` })),
        h('div', {}, h('button', { class: 'btn btn--primary', text: 'Подставить расчёт', onclick: fill }))])),
    fsec('Норма на день', h('p', { class: 'muted small', text: 'Клиент видит её по своей ссылке. Числа можно поправить.' }),
      h('div', { class: 'food' }, FOOD_NUMBERS.map(([k, name, unit]) => h('div', { class: `food__${k}` },
        field(`${name}, ${unit}`, input(ru(cur[k]), (v) => { saveFood(c, { [k]: num(v) }); checkGap(); }, { inputmode: k === 'water' ? 'decimal' : 'numeric' }))))),
      gap),
    fsec('Рекомендации клиенту', h('button', { class: 'btn btn--small', text: 'Добавить советы по цели', onclick: addTips }), text));
}

// ---------- Вкладка «Анкета» ----------
// Раздел анкеты: слева название и состояние, справа поля.
const fsec = (title, aside, ...body) => h('section', { class: 'fsec' },
  h('div', { class: 'fsec__side' }, h('h2', { class: 'h2', text: title }), aside),
  h('div', { class: 'fsec__body' }, body));

function tabProfile(c) {
  const up = (patch) => save('clients', { id: c.id, ...patch });
  const num = (v) => (v === '' ? null : Number(String(v).replace(',', '.')));
  const parq = Array.from({ length: 7 }, (_, i) => (c.parq || [])[i] ?? null);
  const ps = parqStatus(parq, c.med_clearance);
  const hasYes = parq.includes('Да');
  const fms = fmsResult(c.fms);
  const auto = fms.flags;

  const setFms = async (n, patch) => {
    const all = JSON.parse(JSON.stringify(c.fms || {}));
    all[n] = { ...(all[n] || {}), ...patch };
    // Сразу в объект клиента: следующее поле (правая сторона) соберётся уже с левой, даже если сохранение ещё идёт.
    c.fms = all;
    await up({ fms: all });
    render();
  };

  return h('div', { class: 'form' },
    fsec('О клиенте', h('p', { class: 'muted small', text: selfLogs(c)
        ? `Клиент сам отмечает результаты по своей ссылке. Новые тренировки по умолчанию идут как «${formatOf(c).place}».`
        : 'В зале результаты записываешь ты: вкладка «Журнал», кнопка «Записать».' }),
     h('div', { class: 'meso-box' },
      h('div', { class: 'grid2 grid2--stack' },
        field('Имя и фамилия', input(c.name, (v) => v.trim() && up({ name: v.trim() }))),
        phoneField(c.contact, (v) => up({ contact: v || null }))),
      h('div', { class: 'grid4' },
        field('Пол', select([['', '—'], ['Ж', 'Ж'], ['М', 'М']], c.sex, (v) => up({ sex: v || null }))),
        field('Возраст', input(c.age, (v) => up({ age: num(v) }), { inputmode: 'numeric' })),
        field('Рост, см', input(c.height, (v) => up({ height: num(v) }), { inputmode: 'decimal' })),
        field('Вес, кг', input(c.weight, (v) => up({ weight: num(v) }), { inputmode: 'decimal' }))),
      h('div', { class: 'grid2' },
        field('Уровень', select([['', '—'], ...LEVELS], levelName(levelNum(c.level)), (v) => up({ level: v || null }))),
        field('Цель', input(c.goal, (v) => up({ goal: v })))),
      h('div', { class: 'grid2' },
        field('Где тренируется', select(CLIENT_FORMATS.map((f) => [f.id, f.label]), formatOf(c).id, async (v) => { await up({ format: v }); render(); })),
        field(c.format === 'outdoor' ? 'Свой инвентарь' : 'Инвентарь дома', input(c.equipment, (v) => up({ equipment: v }), { placeholder: 'Гантели 2×8 кг, резинки, турник' }))),
     )),
    fsec('Скрининг PAR-Q', chip(ps.text, ps.tone),
    PARQ.map((q, i) => h('div', { class: 'q' }, h('span', { text: `${i + 1}. ${q}` }),
      h('div', { class: 'yn' }, ['Да', 'Нет'].map((v) => h('button', { class: parq[i] === v ? (v === 'Да' ? 'is-yes' : 'is-no') : '', text: v, onclick: async (e) => {
        parq[i] = parq[i] === v ? null : v;
        for (const b of e.currentTarget.parentElement.children) b.className = parq[i] === b.textContent ? (b.textContent === 'Да' ? 'is-yes' : 'is-no') : '';
        try { await up({ parq: [...parq] }); } finally { render(); }
      } }))))),
    h('div', { class: 'grid2', style: 'margin-top:16px' },
      field('Согласие клиента получено (дата)', input(c.consent_date, (v) => up({ consent_date: v || null }), { type: 'date' })),
      // Поля нет в базе, пока не выполнен schema.sql: говорим об этом, а не роняем сохранение.
      !hasYes ? null : c.med_clearance === undefined && !DEMO ? h('p', { class: 'flow-warn', style: 'margin:0', text: 'Чтобы отметить допуск врача, выполни файл schema.sql в Supabase → SQL Editor ещё раз.' })
        : field('Допуск врача (дата)', input(c.med_clearance, async (v) => { await up({ med_clearance: v || null }); render(); }, { type: 'date' })))),

    fsec('FMS', [fms.total !== null ? chip(`${fms.total} из 21${fms.risk ? ', повышенный риск' : ''}`, fms.risk ? 'warn' : 'good') : chip('Не заполнен', 'muted'),
      h('p', { class: 'muted small', text: 'Ориентир для тренера, не диагноз. Боль в тесте обнуляет балл и включает ограничение.' })],
    h('div', { class: 'fms small muted' }, h('span', { text: 'Тест' }), h('span', { text: 'Левая' }), h('span', { text: 'Правая' }), h('span', { text: 'Итог' }), h('span', { text: 'Боль' })),
    fms.rows.map((t) => h('div', { class: 'fms' },
      h('span', { class: 'small', text: `${t.n}. ${t.name}` }),
      // У теста без сторон (присед, отжимание) один балл: общая ячейка на обе колонки, хранится в l.
      h('input', { class: `input num${t.sides ? '' : ' fms__one'}`, inputmode: 'numeric', value: t.l ?? '', 'aria-label': `${t.name}: ${t.sides ? 'левая' : 'балл'}`, onchange: (e) => setFms(t.n, { l: e.target.value === '' ? null : Number(e.target.value) }) }),
      t.sides ? h('input', { class: 'input num', inputmode: 'numeric', value: t.r ?? '', 'aria-label': `${t.name}: правая`, onchange: (e) => setFms(t.n, { r: e.target.value === '' ? null : Number(e.target.value) }) }) : null,
      h('b', { class: 'num', style: 'text-align:center', text: t.score ?? '—' }),
      t.pain !== undefined && FMS_TESTS.find((x) => x.n === t.n).pain
        ? h('label', { class: 'hit44' }, h('input', { type: 'checkbox', checked: t.pain, 'aria-label': `Боль: ${FMS_TESTS.find((x) => x.n === t.n).pain}`, style: 'accent-color:var(--bad);width:22px;height:22px;margin:0', onchange: (e) => setFms(t.n, { pain: e.target.checked }) }))
        : h('span'),
      t.advice || t.asym ? h('div', { class: 'fms__adv', text: [t.asym ? `Слабее ${t.asym}` : '', t.advice].filter(Boolean).join('. ') }) : null))),

    fsec('Ограничения', h('p', { class: 'muted small', text: 'Упражнения с таким флагом в Библиотеке получат пометку в программе.' }),
    h('div', { class: 'row' }, FLAGS.map((f) => {
      const isAuto = auto.includes(f);
      const isManual = (c.manual_flags || []).includes(f);
      return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: isAuto || isManual, disabled: isAuto, onchange: async (e) => {
        const set = new Set(c.manual_flags || []);
        if (e.target.checked) set.add(f); else set.delete(f);
        await up({ manual_flags: [...set] });
        render();
      } }), f, isAuto ? h('span', { class: 'muted small', text: '(из FMS)' }) : null);
    }))),
    fsec('Заметки тренера', h('p', { class: 'muted small', id: 'notes-hint', text: 'Клиент их не видит' }),
    h('textarea', { class: 'textarea', 'aria-label': 'Заметки тренера', 'aria-describedby': 'notes-hint', placeholder: 'Например: травмы, предпочтения, договорённости', onchange: (e) => up({ notes: e.target.value }) }, c.notes || '')),
    h('div', { class: 'next-step' },
      h('p', { class: 'muted', text: rowsOf(c).length ? 'Анкета готова? Проверь, учитывает ли программа ограничения.' : 'Следующий шаг: программа. ИИ учтёт анкету, FMS и ограничения.' }),
      h('button', { class: 'btn btn--primary', text: rowsOf(c).length ? 'Открыть программу' : 'Составить программу', onclick: () => { S.tab[c.id] = 'program'; render(); } })));
}

// Удаление клиента навсегда: в базе вместе с ним каскадом удаляются программа, тренировки и замеры.
async function deleteClient(c) {
  if (!await confirmDialog({ title: `Удалить клиента «${c.name}»?`, text: 'Удалятся анкета, программа, все тренировки и замеры. Это нельзя отменить. Если работа просто закончена, лучше отправь клиента в архив.', verb: 'Удалить клиента' })) return;
  try { await remove('clients', c.id); } catch (e) { showError(e); return; }
  for (const t of ['plan_rows', 'logs', 'measurements']) if (S.data[t]) S.data[t] = S.data[t].filter((x) => x.client_id !== c.id);
  delete S.tab[c.id];
  go('#/');
  toast(`Клиент «${c.name}» удалён`);
}

// ---------- Библиотека ----------
async function copyText(text, done) { // → получилось ли
  try { await navigator.clipboard.writeText(text); toast(done); return true; }
  catch {
    const t = h('textarea', { value: text, readonly: true, style: 'position:fixed;opacity:0' });
    document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove();
    toast(ok ? done : 'Не получилось скопировать', !ok);
    return ok;
  }
}
function viewLibrary() {
  const patterns = [...new Set(S.data.exercises.map((e) => e.pattern).filter(Boolean))];
  const q = S.libQ.trim();
  const levels = hasLevels();
  const lf = { pattern: S.libPattern, place: S.libPlace, level: S.libLevel, equip: S.libEquip, muscle: S.libMuscle };
  const list = S.data.exercises.filter((e) => exMatch(e, lf) && (!q || nameHas(e, q)))
    .sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'ru'));
  const LIB_PER = 50;
  const libPage = Math.min(S.libPage || 1, Math.max(1, Math.ceil(list.length / LIB_PER)));
  return [
    topBar(dock(1)),
    h('div', { class: 'section' }, h('h1', { class: 'h1', text: 'Упражнения' }), h('button', { class: 'btn btn--primary btn--small', text: 'Добавить упражнение', onclick: () => exerciseSheet({ gym: true }) })),
    levels ? null : h('p', { class: 'flow-warn', style: 'margin-bottom:12px', text: 'Чтобы появились уровни и новые упражнения, выполни файл schema.sql в Supabase → SQL Editor ещё раз и обнови страницу.' }),
    h('div', { class: 'grid2', style: 'margin-bottom:16px' },
      field(`Найти среди ${S.data.exercises.length}`, h('input', { class: 'input', id: 'libq', type: 'search', placeholder: 'тяга или row', value: S.libQ, oninput: (e) => { S.libQ = e.target.value; S.libPage = 1; const pos = e.target.selectionStart; render(true); const el = $('#libq'); el.focus(); el.setSelectionRange(pos, pos); } })),
      field('Паттерн движения', select([['', 'Все паттерны'], ...patterns], S.libPattern, (v) => { S.libPattern = v; S.libPage = 1; render(); }))),
    h('div', { class: levels ? 'grid4' : 'grid3', style: 'margin-bottom:16px' },
      field('Где', select([['', 'Любое место'], ...PLACES], S.libPlace, (v) => { S.libPlace = v; S.libPage = 1; render(); })),
      levels ? field('Уровень', select([['', 'Любой'], ...LEVEL_OPTIONS], S.libLevel, (v) => { S.libLevel = v; S.libPage = 1; render(); })) : null,
      field('Инвентарь', select([['', 'Любой'], ...equipList(S.data.exercises)], S.libEquip, (v) => { S.libEquip = v; S.libPage = 1; render(); })),
      field('Группа мышц', select([['', 'Все группы'], ...MUSCLES], S.libMuscle, (v) => { S.libMuscle = v; S.libPage = 1; render(); }))),
    dataTable('dt--lib', ['Название ↑', 'Паттерн', 'Уровень', 'Где можно', 'Ограничения', ''], list.slice((libPage - 1) * LIB_PER, libPage * LIB_PER).map((e) => dtRow(() => exerciseSheet(e), [
      h('div', { class: 'dt__main' }, h('button', { class: 'dt__link', text: e.name })),
      h('div', { 'data-label': 'Паттерн' }, chip(e.pattern || '—', 'muted')),
      h('div', { class: e.level ? '' : 'is-blank', 'data-label': 'Уровень' }, e.level ? levelTag(e.level) : chip('—', 'muted')),
      h('div', { 'data-label': 'Где' }, chip([e.home && 'Дом', e.outdoor && 'Площадка', e.gym && 'Зал'].filter(Boolean).join(', ') || '—', 'muted')),
      h('div', { class: e.flag ? '' : 'is-blank', 'data-label': 'Ограничения' }, e.flag ? chip(e.flag, 'warn') : chip('—', 'muted')),
      iconBtn('Скопировать название', 'copy', () => copyText(e.name, 'Название скопировано'), { 'aria-label': `Скопировать название: ${e.name}` })])),
    emptyState('Упражнений не нашлось', `Нет упражнений${q ? ` по запросу «${S.libQ.trim()}»` : ' под эти фильтры'}. Сбрось фильтры или добавь своё.`,
      act('Сбросить фильтры', () => { Object.assign(S, { libQ: '', libPattern: '', libPlace: '', libLevel: '', libEquip: '', libMuscle: '', libPage: 1 }); render(); }, true), act('Добавить упражнение', () => exerciseSheet({ gym: true, name: S.libQ.trim() })))),
    pager(list.length, libPage, LIB_PER, (p) => smooth(() => { S.libPage = p; render(true); scrollTo(0, 0); })),
  ];
}

function exerciseSheet(e) {
  const d = { ...e };
  const patterns = [...new Set(S.data.exercises.map((x) => x.pattern).filter(Boolean))];
  const enText = h('span', { class: 'en-name__text' });
  const exName = input(d.name, (v) => { d.name = v; showEn(); }, { required: true, requiredMsg: 'Впиши название, например Приседания с гантелей (Goblet Squat)' });
  const enCopy = iconBtn('Скопировать английское название', 'copy', () => copyText(nameEn(d.name), 'Английское название скопировано'));
  const ytLink = (text, label) => h('a', { class: 'btn btn--small en-name__yt', target: '_blank', rel: 'noopener', text, 'aria-label': label });
  const enYt = ytLink('YouTube EN', 'Найти на YouTube по-английски');
  const ruYt = ytLink('YouTube RU', 'Найти на YouTube по-русски');
  const showEn = () => {
    const en = nameEn(d.name);
    const ru = nameRu(d.name);
    enYt.href = youtubeSearch(en); enYt.hidden = !en;
    ruYt.href = youtubeSearch(ru); ruYt.hidden = !ru;
    enText.textContent = en || 'Нет. Допиши его в скобках к названию, например (Air Squat)';
    enText.classList.toggle('is-empty', !en);
    enCopy.hidden = !en;
  };
  showEn();
  const enField = h('div', { class: 'field en-field' }, h('div', { class: 'en-name' }, enText, enCopy), h('div', { class: 'yt-row' }, enYt, ruYt));
  sheet(e.id ? 'Упражнение' : 'Новое упражнение', h('div', { class: 'meso-box' },
    field('Название', exName),
    enField,
    h('div', { class: 'grid2' },
      field('Паттерн', select([['', '—'], ...patterns], d.pattern, (v) => { d.pattern = v; })),
      field('Инвентарь', input(d.equipment, (v) => { d.equipment = v; })),
      hasLevels() ? field('Уровень', select([['', '—'], ...LEVEL_OPTIONS], d.level, (v) => { d.level = Number(v) || null; })) : null,
      field('Ограничение', select([['', 'Нет'], ...FLAGS], d.flag, (v) => { d.flag = v || null; }))),
    h('div', { class: 'row' }, [['home', 'Дом'], ['outdoor', 'Площадка'], ['gym', 'Зал']].map(([k, t]) =>
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d[k], onchange: (ev) => { d[k] = ev.target.checked; } }), t))),
    field('Регрессия (проще)', input(d.regression, (v) => { d.regression = v; }, { list: 'exlist2' })),
    field('Прогрессия (сложнее)', input(d.progression, (v) => { d.progression = v; }, { list: 'exlist2' })),
    field('Заметки тренера', input(d.notes, (v) => { d.notes = v; })),
    h('datalist', { id: 'exlist2' }, S.data.exercises.map((x) => h('option', { value: x.name })))),
  (wrap) => [
    e.id ? h('button', { class: 'btn btn--ghost btn--danger', text: 'Удалить упражнение', onclick: (ev) => inlineConfirm(ev.currentTarget.parentElement, {
      text: `Удалить «${e.name}» из библиотеки?`, verb: 'Удалить упражнение',
      onConfirm: async () => { wrap.remove(); await removeWithUndo('exercises', e, `«${e.name}» удалено из библиотеки`); } }) }) : null,
    h('button', { class: 'btn btn--ghost', onclick: () => wrap.remove(), text: 'Отмена' }),
    h('button', { class: 'btn btn--primary', text: e.id ? 'Сохранить изменения' : 'Добавить в библиотеку', onclick: async () => {
      if (!checkFields([exName])) return;
      await save('exercises', { ...d, name: d.name.trim(), ord: d.ord ?? S.data.exercises.length });
      wrap.remove(); render();
    } }),
  ]);
}

// ---------- Справочник ----------
// Конспекты курса лежат в /reference/*.md: «# Раздел», «## Статья {#id}», затем строки
// «Ключевые слова: …» и «Источник: …», дальше текст. Грузятся один раз при первом заходе.
const REF_FILES = ['01-clients', '02-anatomy', '03-biomech', '04-energy', '05-training', '06-period', '07-fms', '08-nutrition', '09-firstaid', '10-abc'];
const REF = { sections: null, articles: [], loading: null, error: '', q: '', sec: '' };

function parseRef(md, file) {
  const sec = { file, title: file, articles: [] };
  let a = null;
  for (const line of md.split('\n')) {
    let m;
    if ((m = line.match(/^# (.+)/))) sec.title = m[1].trim();
    else if ((m = line.match(/^## (.+?)\s*\{#([\w-]+)\}\s*$/))) {
      a = { id: m[2], title: m[1].trim(), sec, keys: '', src: '', lines: [] };
      sec.articles.push(a);
    } else if (a && !a.lines.length && (m = line.match(/^Ключевые слова:\s*(.*)/))) a.keys = m[1];
    else if (a && !a.lines.length && (m = line.match(/^Источник:\s*(.*)/))) a.src = m[1];
    else if (a) a.lines.push(line);
  }
  for (const x of sec.articles) {
    x.body = x.lines.join('\n').trim();
    x.plain = x.body.replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '').replace(/[*|#>]/g, ' ').replace(/-{3,}/g, ' ').replace(/\s+/g, ' ').trim();
    x.n = { title: norm(x.title), keys: norm(x.keys), body: norm(x.plain) };
  }
  return sec;
}

function loadRef() {
  if (REF.sections || REF.loading) return;
  REF.loading = Promise.all(REF_FILES.map((f) => fetch(`/reference/${f}.md`).then((r) => {
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return r.text();
  }).then((t) => parseRef(t, f))))
    .then((secs) => { REF.sections = secs; REF.articles = secs.flatMap((s) => s.articles); })
    .catch((e) => { REF.error = e.message; })
    .finally(() => { REF.loading = null; if (location.hash.startsWith('#/ref')) render(); });
}

// **жирный** и *курсив* внутри строки — без innerHTML.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).filter(Boolean).map((p) =>
    p.startsWith('**') ? h('b', { text: p.slice(2, -2) }) : p.startsWith('*') && p.length > 2 ? h('i', { text: p.slice(1, -1) }) : p);
}

function mdBlocks(body) {
  const out = [];
  const lines = body.split('\n');
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('### ')) { out.push(h('h3', {}, inline(line.slice(4)))); i++; continue; }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        if (!/^\|[\s:|-]+\|?\s*$/.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim()));
        i++;
      }
      const [head, ...rest] = rows;
      out.push(h('div', { class: 'ref-table' }, h('table', {},
        h('thead', {}, h('tr', {}, head.map((c) => h('th', {}, inline(c))))),
        h('tbody', {}, rest.map((r) => h('tr', {}, r.map((c) => h('td', {}, inline(c)))))))));
      continue;
    }
    if (line.startsWith('> ')) { out.push(h('p', { class: 'ref-note' }, inline(line.slice(2)))); i++; continue; }
    const li = /^(\s*)(?:[-*]|(\d+)\.)\s+(.*)/;
    if (li.test(line)) {
      const ordered = !!line.match(li)[2];
      const list = h(ordered ? 'ol' : 'ul', {});
      let last = null, sub = null;
      while (i < lines.length && li.test(lines[i])) {
        const [, ind, , text] = lines[i].match(li);
        if (ind.length >= 2 && last) {
          if (!sub) { sub = h('ul', {}); last.append(sub); }
          sub.append(h('li', {}, inline(text)));
        } else { last = h('li', {}, inline(text)); sub = null; list.append(last); }
        i++;
      }
      out.push(list);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(### |\||> |\s*(?:[-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++]);
    out.push(h('p', {}, inline(para.join(' '))));
  }
  return out;
}

// Грубая основа слова: «колени» и «колено» → «колен», чтобы поиск не зависел от окончаний.
const stems = (q) => norm(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).map((w) => (w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w));
function searchRef(q) {
  const words = stems(q);
  if (!words.length) return [];
  return REF.articles.map((a) => {
    let score = 0;
    for (const w of words) {
      const t = a.n.title.includes(w) ? 10 : 0, k = a.n.keys.includes(w) ? 5 : 0, b = a.n.body.includes(w) ? 1 : 0;
      if (!t && !k && !b) return null;
      score += t + k + b;
    }
    return { a, score };
  }).filter(Boolean).sort((x, y) => y.score - x.score).map((x) => x.a);
}

function snippet(a, q) {
  const w = stems(q).find((x) => a.n.body.includes(x));
  if (!w) return a.plain.slice(0, 140) + (a.plain.length > 140 ? '…' : '');
  const at = a.n.body.indexOf(w);
  let from = Math.max(0, at - 50);
  if (from) { const sp = a.plain.indexOf(' ', from); from = sp > -1 && sp < at ? sp + 1 : from; }
  return `${from ? '…' : ''}${a.plain.slice(from, at + 110).trim()}…`;
}

function refCard(a, q) {
  return h('a', { class: 'card card--link ref-card', href: `#/ref/${a.id}` },
    h('div', { class: 'ref-card__title', text: a.title }),
    q ? h('div', { class: 'ref-card__sec', text: a.sec.title }) : null,
    h('div', { class: 'ref-card__text', text: q ? snippet(a, q) : a.keys }));
}

function refList() {
  const q = REF.q.trim();
  if (q) {
    const found = searchRef(q).filter((a) => !REF.sec || a.sec.file === REF.sec);
    return found.length
      ? h('div', { class: 'cards' }, found.slice(0, 40).map((a) => refCard(a, q)))
      : emptyState('Ничего не нашлось', `По запросу «${q}»${REF.sec ? ' в этом разделе' : ''} статей нет. Попробуй другое слово: «присед», «белок», «пульс».`,
        act('Сбросить поиск', () => { REF.q = ''; REF.sec = ''; render(); }, true));
  }
  return REF.sections.filter((s) => !REF.sec || s.file === REF.sec).map((s) => [
    h('div', { class: 'section' }, h('h2', { class: 'h2', text: s.title }), chip(String(s.articles.length), 'muted')),
    h('div', { class: 'cards' }, s.articles.map((a) => refCard(a, ''))),
  ]);
}

const dock = (on, cls = '') => h('nav', { class: `dock${cls}`, 'aria-label': 'Разделы' }, [['users', 'Клиенты', '#/'], ['dumbbell', 'Упражнения', '#/lib'], ['book', 'Справочник', '#/ref']]
  .map(([ic, label, to], i) => h('button', { type: 'button', class: i === on ? 'is-on' : null, 'aria-current': i === on ? (cls ? 'true' : 'page') : null, 'data-tip': cls && matchMedia('(max-width: 767.98px)').matches ? label : null, onclick: () => { if ((location.hash || '#/') === to) return window.scrollTo({ top: 0 }); calm = true; go(to); } }, icon(ic), h('span', { text: label }))));

function viewRef(id) {
  loadRef();
  const top = topBar(dock(2));
  if (!REF.sections) return [top, REF.error
    ? emptyState('Справочник не загрузился', 'Скорее всего, пропала связь. Проверь интернет и повтори.', act('Повторить', () => { REF.error = ''; render(); }, true))
    : [skStatus('Загружаю справочник…'), h('div', { class: 'sk-in', 'aria-hidden': 'true' }, sk('160px', 26, 'margin:8px 0 16px'), sk('100%', 44, 'margin-bottom:16px;border-radius:10px')), skCards(6)]];
  if (id) {
    const a = REF.articles.find((x) => x.id === id);
    if (!a) return [top, emptyState('Такой статьи нет', 'Ссылка могла устареть. Все темы собраны в справочнике.', act('Открыть справочник', () => go('#/ref'), true))];
    const sibs = a.sec.articles.filter((x) => x !== a);
    return [top,
      h('a', { class: 'back', href: '#/ref' }, icon('back'), 'Справочник'),
      h('article', { class: 'ref' },
        h('div', { class: 'ref__sec', text: a.sec.title }),
        h('h1', { class: 'h1', text: a.title }),
        h('div', { class: 'ref__body' }, mdBlocks(a.body)),
        a.src ? h('p', { class: 'ref__src', text: `Источник: ${a.src}` }) : null),
      sibs.length ? [h('div', { class: 'section' }, h('h2', { class: 'h2', text: `Ещё в разделе «${a.sec.title}»` })),
        h('div', { class: 'cards' }, sibs.map((x) => refCard(x, '')))] : null];
  }
  const onq = (e) => { REF.q = e.target.value; $('#reflist').replaceChildren(...[refList()].flat(Infinity).filter(Boolean)); };
  return [top,
    h('div', { class: 'section' }, h('h1', { class: 'h1', text: 'Справочник' }), h('span', { class: 'muted small', text: `${REF.articles.length} ${plural(REF.articles.length, "статья", "статьи", "статей")}` })),
    h('label', { class: 'field', style: 'margin-bottom:8px' }, h('span', { text: 'Найти в справочнике' }), h('input', { class: 'input', id: 'refq', type: 'search', placeholder: 'Например: колени внутрь, белок, СЛР', value: REF.q, oninput: onq })),
    h('div', { class: 'seg ref-seg' }, [['', 'Все'], ...REF.sections.map((s) => [s.file, s.title])].map(([f, t]) =>
      h('button', { class: REF.sec === f ? 'is-active' : '', text: t, onclick: () => { REF.sec = f; render(true); } }))),
    h('div', { id: 'reflist' }, refList()),
  ];
}

// ---------- Старт ----------
if (DEMO) boot(true).catch((e) => showLock(`Демо не открылось. Обнови страницу.`));
else if (S.pw) boot(true).catch((e) => showLock(e.message));
else showLock();
