// «Уровни» и «Вызов недели»: очки, уровень, значки и общая неделя мини-группы.
// Расчёты общие у тренера, у клиента и на сервере. Очки нигде не хранятся: каждый раз считаем их из записей.
import { WEEKS, isoDate, addDays, weekday, weekInfo, mesoOf, inCycle, plural } from './logic.js';
import { pathWeeks, weeklyPlan, recordList, cycleRecords } from './path.js';
import { spectrum } from './arc.js';
import { ICONS } from './icons.js';

const NB = '\u00a0';
const total = (list, f) => list.reduce((n, x) => n + f(x), 0);

// ---------- Очки и уровень ----------
// Очки не сгорают и не отнимаются. Тренировка сверх недельного плана очков не даёт: отдых тоже часть программы.
// В счёт идёт один рекорд в день, чтобы не гнаться за весом в каждом упражнении. Подход с болью 4+ рекордом не бывает.
export const POINTS = [['paid', 'Тренировка', 10], ['weeks', 'Засчитанная неделя', 20], ['days', 'Рекорд, один в день', 15]];

// Что сделано: paid, weeks и days идут в очки, workouts, weeks и recs — в значки.
const tally = (weeks, records) => ({
  workouts: total(weeks, (w) => w.fact), paid: total(weeks, (w) => Math.min(w.fact, w.plan || w.fact)),
  weeks: weeks.filter((w) => w.ok).length, recs: records.length, days: new Set(records.map((r) => r.date)).size,
});
const plus = (a, b) => (b ? Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n + (b[k] || 0)])) : a);

// С какого числа очков начинается уровень: 0, 50, 120, 220, 350, 510, 700… Первые приходят быстро, дальше реже.
const starts = (level) => (level < 2 ? 0 : 5 * level * (3 * level - 1));
export function levelOf(points) {
  let level = 1;
  while (points >= starts(level + 1)) level += 1;
  const from = starts(level), to = starts(level + 1);
  return { points, level, left: to - points, share: (points - from) / (to - from) };
}

// Значок: название, рисунок или число на нём, что считаем и сколько нужно.
const BADGES = [
  ['Первая тренировка', 'dumbbell', 'workouts', 1], ['Первый рекорд', 'trendUp', 'recs', 1], ['10 тренировок', '10', 'workouts', 10],
  ['Месяц тренировок', 'cal', 'weeks', 4], ['10 рекордов', 'trophy', 'recs', 10], ['25 тренировок', '25', 'workouts', 25],
  ['Три месяца тренировок', 'flag', 'weeks', 12], ['50 тренировок', '50', 'workouts', 50], ['100 тренировок', '100', 'workouts', 100],
];

// ctx — как в «Пути», плюс base: что сделано в прошлых циклах (из pastTally).
export function gameOf(ctx, today = new Date(), logs = ctx.logs) {
  const { client, scheme, rows, old = [], base = null } = ctx;
  const sum = plus(tally(pathWeeks(client, scheme, rows, logs, today), cycleRecords({ client, logs, old })), base);
  return {
    ...levelOf(total(POINTS, ([key, , price]) => sum[key] * price)),
    badges: BADGES.map(([title, pic, key, need]) => ({ title, pic, key, need, have: Math.min(sum[key], need), on: sum[key] >= need })),
  };
}

// Что добавил день: сравниваем всё как есть с тем, что было бы без него.
export function gameDay(ctx, day, today = new Date()) {
  const now = gameOf(ctx, today), was = gameOf(ctx, today, ctx.logs.filter((l) => l.date !== day));
  return { now, got: Math.max(0, now.points - was.points), up: now.level > was.level, badges: now.badges.filter((b, i) => b.on && !was.badges[i].on) };
}

// Прошлые циклы: в новом уровень и значки не обнуляются. cycles — [{ n, start_date, scheme_id, meso }] из снимков.
// Снимка нет: недельный план берём по числу разных тренировок в записях.
export function pastTally({ client, schemes, logs, cycles = [] }) {
  const mine = inCycle(client), old = logs.filter((l) => !mine(l));
  if (!old.length) return null;
  const records = recordList(old), nOf = (l) => l.cycle || 1;
  return [...new Set(old.map(nOf))].reduce((sum, n) => {
    const own = old.filter((l) => nOf(l) === n), snap = cycles.find((x) => x.n === n) || {};
    const start = snap.start_date || own.reduce((m, l) => (l.date < m ? l.date : m), own[0].date);
    const weeks = pathWeeks({ cycle: n, start_date: start, meso: snap.meso }, schemes.find((s) => s.id === snap.scheme_id),
      own.map((l) => ({ meso: mesoOf(l.week), workout: l.workout })), own, addDays(start, WEEKS * 7));
    return plus(tally(weeks, records.filter((r) => nOf(r.log) === n)), sum);
  }, null);
}

// ---------- Вызов недели ----------
// Мини-группа закрывает календарную неделю вместе. Сравниваем долю своего плана, а не килограммы.
export const TEAM_MIN = 2, TEAM_MAX = 3;
export const mondayOf = (d) => addDays(d, 1 - weekday(d));

// Неделя участника. План берём по его программе на четверг, чтобы посреди недели он не менялся.
// Программа ещё не началась, закончилась или не собрана: plan = 0, и в общий счёт он не входит.
export function mateWeek({ client, scheme, rows, logs }, monday) {
  const wi = weekInfo(client.start_date, addDays(monday, 3)), from = isoDate(monday), to = isoDate(addDays(monday, 6));
  const { plan, built } = wi.started && !wi.finished ? weeklyPlan(client, scheme, rows, wi.week) : {};
  if (!built) return { done: 0, plan: 0 };
  return { done: Math.min(plan, new Set(logs.filter((l) => l.date >= from && l.date <= to).map((l) => `${l.date}|${l.workout}`)).size), plan };
}

// Общий счёт и места. Место есть, когда участников с планом двое и больше и у человека есть хоть одна тренировка:
// в понедельник последних нет. При равной доле место общее.
export function standing(mates) {
  const on = mates.filter((m) => m.plan), share = (m) => (m.plan ? m.done / m.plan : -1);
  const done = total(on, (m) => m.done), plan = total(on, (m) => m.plan);
  return {
    done, plan, closed: plan > 0 && done === plan,
    list: mates.map((m) => ({ ...m, place: on.length > 1 && m.done ? 1 + on.filter((x) => share(x) > share(m)).length : null })).sort((a, b) => share(b) - share(a)),
  };
}

// members — [{ client, scheme, rows, logs }], все с согласием. last — итог прошлой недели, если группа тогда уже была.
export function challenge(members, today = new Date()) {
  const monday = mondayOf(today), from = isoDate(monday);
  const { done, plan } = standing(members.map((m) => mateWeek(m, addDays(monday, -7))));
  return { from, mates: members.map((m) => mateWeek(m, monday)), last: plan && members.every((m) => m.client.team_ok < from) ? { done, plan } : null };
}

const workouts = (n) => `${n}${NB}${plural(n, 'тренировка', 'тренировки', 'тренировок')}`;
// «Вместе 5 тренировок из 8, осталось 3 дня».
export function teamText({ done, plan, closed }, today = new Date()) {
  if (!plan) return 'Вызов ждёт начала программы'; // на этой неделе её нет ни у кого
  if (closed) return `Неделя закрыта вместе: ${done} из${NB}${plan}`;
  const days = 7 - weekday(today);
  return `Вместе ${workouts(done)} из${NB}${plan}${days ? `, ${days === 1 ? 'остался' : 'осталось'} ${days}${NB}${plural(days, 'день', 'дня', 'дней')}` : ', сегодня последний день'}`;
}
export const lastText = ({ done, plan }) => (done === plan ? `Прошлую неделю закрыли вместе: ${done} из${NB}${plan}.` : `На прошлой неделе вместе ${done} из${NB}${plan}.`);

// Другим участникам видно только имя. У тёзок добавляем первую букву фамилии.
export function mateNames(names) {
  const parts = names.map((n) => String(n || '').trim().split(/\s+/));
  return parts.map(([first, last]) => (last && parts.filter(([x]) => x === first).length > 1 ? `${first} ${last[0]}.` : first));
}

// ---------- Слова и рисунок ----------
const NEXT = ['второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого'];
export const points = (n) => `${n}${NB}${plural(n, 'очко', 'очка', 'очков')}`;
// «До пятого ещё 40» — сколько осталось до следующего уровня. word: слово «уровня», когда рядом его нет.
export const leftText = ({ level, left }, word = '') => `до ${NEXT[level - 1] || `${level + 1}-го`} ${word}ещё${NB}${left}`;
// Ближайший значок: тот, к которому пройдена большая часть пути. «10 тренировок, осталось 3».
export function nextBadge(badges) {
  const b = badges.filter((x) => !x.on).sort((x, y) => y.have / y.need - x.have / x.need || x.need - y.need)[0];
  if (!b) return null;
  const n = b.need - b.have;
  return { ...b, left: b.key === 'weeks' ? `${n}${NB}${plural(n, 'неделя', 'недели', 'недель')}` : String(n) };
}

// Значок: шестиугольник с рисунком или числом. Полученный залит цветом, остальные ждут пунктиром.
export function badgeSvg({ pic, on }, t) {
  const el = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
  const svg = el('svg', { viewBox: '0 0 60 57', class: `badge__pic${on ? ' is-on' : ''}`, 'aria-hidden': 'true' });
  svg.append(el('path', { class: 'badge__hex', d: 'M26 3.5a8 8 0 0 1 8 0l15.5 9a8 8 0 0 1 4 6.9v18.2a8 8 0 0 1-4 6.9L34 53.5a8 8 0 0 1-8 0l-15.5-9a8 8 0 0 1-4-6.9V19.4a8 8 0 0 1 4-6.9Z', ...(on ? { style: `fill:${spectrum(t, .74)}` } : {}) }),
    ICONS[pic] ? el('path', { class: 'badge__ico', d: ICONS[pic], transform: 'translate(17 15.5) scale(1.083)' }) : el('text', { class: 'badge__n', x: 30, y: 36 }, pic));
  return svg;
}
