// «Путь»: личные рекорды, серия недель и цель на 12 недель.
// Расчёты общие у тренера, у клиента и на сервере, чтобы цифры на двух экранах не расходились.
import {
  WEEKS, FLAT, toDate, isoDate, addDays, weekInfo, weekStart, mesoOf, mesoInfo, parseDays, workoutsWithRows, inCycle,
  planFor, repRange, repsUnit, setScore, known, delta, shortName, plural,
} from './logic.js';
import { spectrum } from './arc.js';
import { ICONS } from './icons.js';

const kg = (l) => Number(l.weight) || 0;
const count = (l) => Number(l.reps) || 0;
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));

// ---------- Слова ----------
const NB = '\u00a0'; // число не отрывается от единицы при переносе
const ru = (v) => String(v).replace('.', ',');
function amount(n, unit) {
  const word = { Секунды: 'с', Метры: 'м', Минуты: 'мин', Шаги: plural(n, 'шаг', 'шага', 'шагов') }[unit] || plural(n, 'раз', 'раза', 'раз');
  return `${ru(n)}${NB}${word}`;
}
// Подход словами: «52,5 кг × 8», «12 раз», «45 с».
export function fmtSet(l, unit = 'Повторы') {
  if (!kg(l)) return amount(count(l), unit);
  return `${ru(kg(l))}${NB}кг${unit === 'Повторы' ? `${NB}×${NB}${ru(count(l))}` : `, ${amount(count(l), unit)}`}`;
}
// То же в заголовке цели и в сообщении: «52,5 кг на 8 раз».
const saySet = (l, unit) => (kg(l) ? `${ru(kg(l))}${NB}кг на ${amount(count(l), unit)}` : amount(count(l), unit));
// Название внутри фразы с маленькой буквы, сокращения вроде «TRX» не трогаем.
export const lower = (s) => (/^[А-ЯЁA-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
// В чём меряют упражнение, знает строка программы: в записи только число.
export const unitOf = (rows, l) => repsUnit((rows.find((r) => r.id === l.plan_row_id) || rows.find((r) => r.name === l.name))?.reps);

// ---------- Рекорды ----------
// Подход с болью 4 и выше рекордом не бывает и к цели не приближает: терпеть ради цифры нельзя.
export const hurts = (l) => Number(l.pain) >= 4;
const fair = (l) => setScore(l) !== null && !hurts(l);
const covers = (a, b) => kg(a) >= kg(b) && count(a) >= count(b);

// По каждому упражнению: лучший подход и все, которые ничем не перекрыты. С весом и без веса это разные шкалы.
function memory() {
  const by = new Map(), key = (l) => `${l.name}|${kg(l) > 0}`;
  return {
    key,
    get: (l) => by.get(key(l)),
    add(l) {
      const was = by.get(key(l)) || { best: l, sets: [] };
      const best = covers(l, was.best) || delta(was.best, l) > 0 ? l : was.best;
      const sets = was.sets.some((p) => covers(p, l)) ? was.sets : [...was.sets.filter((p) => !covers(l, p)), l];
      by.set(key(l), { best, sets });
    },
    all: () => [...by.values()].flatMap(({ best, sets }) => [...new Set([best, ...sets])]),
  };
}
// Рекорд: такого подхода ещё не было, и он сильнее лучшего. Силу считаем как в журнале, по Эпли с запасом,
// но больше веса при тех же повторах (или наоборот) это рекорд при любом запасе.
const beats = (was, l) => !was.sets.some((p) => covers(p, l)) && (covers(l, was.best) || delta(was.best, l) > FLAT);

// old — что было раньше, в том числе в прошлых циклах: с ним сравниваем, но рекорды ищем только в logs.
// Первый результат в упражнении рекордом не считается: сравнивать ещё не с чем.
export function recordList(logs, old = []) {
  const own = new Set(logs), past = memory(), days = new Map(), out = [];
  for (const l of [...old, ...logs]) if (fair(l)) days.set(l.date, [...(days.get(l.date) || []), l]);
  for (const date of [...days.keys()].sort()) {
    const top = new Map(); // за день у упражнения один рекорд, самый сильный
    for (const l of days.get(date)) {
      const was = past.get(l), now = top.get(past.key(l));
      if (was && own.has(l) && beats(was, l) && (!now || delta(now, l) > 0)) top.set(past.key(l), l);
    }
    for (const log of top.values()) out.push({ log, name: log.name, date, was: past.get(log).best });
    days.get(date).forEach(past.add);
  }
  return out;
}

// Рекорды нынешнего цикла: прошлые циклы только для сравнения.
export function cycleRecords({ client, logs, old = [] }) {
  const mine = inCycle(client);
  return recordList(logs.filter(mine), [...old, ...logs.filter((l) => !mine(l))]);
}

// Старые записи для страницы клиента: пересылать их все незачем, хватит тех, с которыми есть смысл сравнивать.
export function bestSets(logs) {
  const past = memory();
  logs.filter(fair).sort(byDate).forEach(past.add);
  return past.all().sort(byDate);
}

// Какой подход сегодня станет рекордом. Вес и повторы уже назначил тренер, поэтому подсказываем в пределах плана
// и только когда план выше прошлого раза. logs — всё, что было до этого дня.
export function recordChance(row, week, client, scheme, logs) {
  const plan = planFor(row, week, client, scheme), range = repRange(plan.reps);
  const mine = logs.filter((l) => l.name === row.name && setScore(l) !== null).sort(byDate);
  const last = mine[mine.length - 1];
  // Разгрузка, боль или подход до отказа в прошлый раз: сегодня не до рекордов.
  if (!last || !range || plan.unload || hurts(last) || (known(last.rir) && Number(last.rir) === 0)) return null;
  const weight = Number(plan.weight) || 0, was = kg(last);
  if (weight < was || (weight > 0) !== (was > 0)) return null;
  const past = memory();
  mine.filter(fair).forEach(past.add);
  const before = past.get({ name: row.name, weight });
  if (!before) return null;
  // Вес прежний: прибавляем повторы, но хотя бы один должен остаться в запасе.
  const top = weight > was ? range[1] : Math.min(range[1], count(last) + (known(last.rir) ? Number(last.rir) - 1 : 1));
  const rir = known(before.best.rir) ? 0 : null;
  for (let reps = range[0]; reps <= top; reps++) if (beats(before, { weight, reps, rir })) return { weight, reps };
  return null;
}

// Строка у упражнения: взятый рекорд или подход, который им станет. saved — запись за этот день, before — всё до неё.
export function recordNote(row, week, client, scheme, saved, before) {
  const set = saved ? recordList([saved], before)[0]?.log : recordChance(row, week, client, scheme, before);
  return set ? { done: !!saved, label: saved ? 'Новый рекорд:' : 'Можно взять рекорд:', set: fmtSet(set, repsUnit(row.reps)) } : null;
}

// ---------- Недели и серия ----------
// Сколько тренировок в неделе по программе: число из схемы, дни или то, что собрано. built — собрано ли что-нибудь.
export function weeklyPlan(client, scheme, rows, week) {
  const info = mesoInfo(client, scheme, mesoOf(week)), built = workoutsWithRows(rows, mesoOf(week)).length;
  return { plan: Number(info.per_week) || parseDays(info.days).length || built, built: built > 0 };
}

// Неделя засчитана, когда сделана хотя бы половина плана, например две тренировки из трёх: правило 50–80% из справочника.
// Лишние тренировки серию не ускоряют, разгрузочная неделя идёт наравне с обычной.
export function pathWeeks(client, scheme, rows, logs, today = new Date()) {
  const wi = weekInfo(client.start_date, today), done = new Map();
  for (const l of logs.filter(inCycle(client))) done.set(l.week, (done.get(l.week) || new Set()).add(`${l.date}|${l.workout}`));
  const first = Math.min(WEEKS + 1, ...done.keys());
  return Array.from({ length: WEEKS }, (_, i) => {
    const week = i + 1, { plan, built } = weeklyPlan(client, scheme, rows, week), need = Math.max(1, Math.ceil(plan / 2));
    const now = wi.started && !wi.finished && week === wi.week, past = wi.started && (wi.finished || week < wi.week);
    const fact = done.get(week)?.size || 0, ok = (now || past) && fact >= need;
    // Пока записей нет совсем или на блок не было программы, пустая неделя не пропуск.
    const state = now ? 'now' : !past ? 'next' : ok ? 'done' : fact ? 'part' : built && week > first ? 'miss' : 'blank';
    return { week, plan, need, fact, ok, state };
  });
}

// Серия не сгорает: n — сколько недель засчитано. paused — прошлая неделя выпала, и на этой тренировок ещё не было.
export function streakOf(weeks) {
  const i = weeks.findIndex((w) => w.state === 'now'), now = weeks[i];
  const past = weeks.slice(0, i < 0 ? WEEKS : i).filter((w) => w.state !== 'next');
  let missed = 0;
  while (past[past.length - 1 - missed]?.state === 'miss') missed += 1;
  const had = past.some((w) => w.ok), gap = !!now && had && missed > 0;
  const first = past.findIndex((w) => w.ok);
  return {
    n: weeks.filter((w) => w.ok).length, missed,
    paused: gap && !now.fact, back: gap && now.fact > 0,
    solid: first < 0 || past.slice(first).every((w) => w.ok), // «подряд» говорим, только когда это правда
  };
}
export const streakText = (s) => `${plural(s.n, 'неделя', 'недели', 'недель')} ${s.solid && s.n > 1 ? 'подряд' : 'в серии'}`;
const FROM = ['нуля', 'одной', 'двух', 'трёх', 'четырёх', 'пяти', 'шести', 'семи', 'восьми', 'девяти', 'десяти', 'одиннадцати', 'двенадцати'];
export const pauseText = (s) => `Одна тренировка, и отсчёт продолжится с${NB}${FROM[s.n]}.`;

// ---------- Цель ----------
export const GOAL_KINDS = [['lift', 'Результат в упражнении'], ['weight', 'Вес тела'], ['waist', 'Талия'], ['visits', 'Число тренировок']];
const loaded = (g) => g.kind === 'lift' && Number(g.value) > 0; // упражнение с весом
export const goalValue = (g) => Number(g.kind === 'lift' && !loaded(g) ? g.reps : g.value);

// Цель живёт один цикл: в новом ставят новую. Незаполненной цели всё равно что нет.
export function goalOf(client) {
  const g = client?.target;
  if (!g?.kind || (g.cycle || 1) !== (client.cycle || 1)) return null;
  return goalValue(g) > 0 && (g.kind !== 'lift' || (g.name && Number(g.reps) > 0)) ? g : null;
}
export function goalTitle(g) {
  if (g.kind === 'lift') return `${shortName(g.name)} ${saySet({ weight: g.value, reps: g.reps }, g.unit)}`;
  return g.kind === 'visits' ? workouts(g.value) : `${g.kind === 'waist' ? 'Талия' : 'Вес'} ${fmtGoal(g, g.value)}`;
}
const workouts = (n) => `${n}${NB}${plural(n, 'тренировка', 'тренировки', 'тренировок')}`;
// Число в единицах цели. На карте места мало, поэтому тренировки там «30 раз».
export function fmtGoal(g, v, short = false) {
  if (g.kind === 'visits') return short ? amount(v) : workouts(v);
  return loaded(g) || g.kind === 'weight' ? `${ru(v)}${NB}кг` : g.kind === 'waist' ? `${ru(v)}${NB}см` : amount(v, g.unit);
}

// Замеры для цели по весу или талии. Нет ни одного: вес берём из анкеты.
export function goalPoints(g, measurements, weight = null) {
  if (g?.kind !== 'weight' && g?.kind !== 'waist') return [];
  const out = measurements.filter((m) => Number(m[g.kind]) > 0).map((m) => ({ date: m.date, value: Number(m[g.kind]) })).sort(byDate);
  return !out.length && g.kind === 'weight' && Number(weight) > 0 ? [{ date: '', value: Number(weight) }] : out;
}

// Где клиент на пути к цели. from — с чего начали, now — сейчас, at(w) — сколько было к концу недели w.
export function goalState(client, g, logs, points = []) {
  const to = goalValue(g), own = logs.filter(inCycle(client));
  let from = null, at;
  if (g.kind === 'visits') {
    from = 0;
    at = (w) => new Set(own.filter((l) => l.week <= w).map((l) => `${l.date}|${l.workout}`)).size;
  } else if (g.kind === 'lift') {
    // Подход засчитываем, только если повторов не меньше, чем в цели: 60 кг на 3 раза это ещё не 60 на 8.
    const sets = own.filter((l) => l.name === g.name && fair(l) && (!loaded(g) || (kg(l) > 0 && count(l) >= g.reps))).sort(byDate);
    const top = (list) => (list.length ? Math.max(...list.map(loaded(g) ? kg : count)) : null);
    from = top(sets.filter((l) => l.date === sets[0].date));
    at = (w) => top(sets.filter((l) => l.week <= w));
  } else {
    const last = (day) => points.filter((p) => p.date <= day).pop(), start = client.start_date;
    from = (last(start || '') || points[0])?.value ?? null;
    at = (w) => {
      if (w > WEEKS || !start) return last('9999')?.value ?? null;
      // К концу блока говорим только то, что в этом блоке и намерили.
      const p = last(isoDate(addDays(weekStart(start, w), 6)));
      return p && p.date >= isoDate(weekStart(start, w - 3)) ? p.value : null;
    };
  }
  const now = at(Infinity);
  const dir = g.kind === 'lift' || g.kind === 'visits' ? 1 : Math.sign(to - (from ?? to)) || Math.sign(to - (now ?? to)) || 1;
  const reached = now !== null && (dir > 0 ? now >= to : now <= to);
  return { from, now, to, at, dir, reached, left: now === null ? null : reached ? 0 : Math.round(Math.abs(to - now) * 100) / 100 };
}

// Подписи под неделями: старт, конец каждого блока, сейчас и цель. Впереди ровный шаг от нынешнего результата к цели.
export function goalMarks(g, st, week) {
  const marks = {}, put = (w, v) => { if (v !== null) marks[w] = fmtGoal(g, v, true); };
  if (g.kind !== 'visits') put(1, st.from);
  const step = loaded(g) && st.to >= 20 ? 2.5 : g.kind === 'weight' || g.kind === 'waist' ? 0.5 : 1;
  for (const w of [4, 8]) {
    if (w < week) put(w, st.at(w));
    else if (st.now !== null && !st.reached) {
      const v = Math.round((st.now + ((st.to - st.now) * (w - week)) / (WEEKS - week)) / step) * step;
      if ((v - st.now) * st.dir > 0 && (st.to - v) * st.dir > 0) put(w, v);
    }
  }
  if (week >= 1 && week < WEEKS) put(week, st.now);
  put(WEEKS, st.to);
  return marks;
}

// ---------- Что дала тренировка ----------
// kind — главное за день: цель, рекорд, возвращение после паузы, засчитанная неделя или просто запись.
// Была боль 4 и выше: это просто запись, праздновать нечего.
// records — рекорды цикла, если уже посчитаны: рекорд дня зависит только от того, что было раньше.
export function dayResult({ client, scheme, rows, logs, old = [], points = [], day, records = null }) {
  const own = logs.filter(inCycle(client)), today = own.filter((l) => l.date === day);
  if (!today.length) return null;
  const upto = own.filter((l) => l.date <= day), before = own.filter((l) => l.date < day);
  const weeks = pathWeeks(client, scheme, rows, upto, toDate(day)), streak = streakOf(weeks);
  const i = weeks.findIndex((w) => w.state === 'now'), was = pathWeeks(client, scheme, rows, before, toDate(day))[i];
  const goal = goalOf(client), state = goal && goalState(client, goal, upto, points);
  // Первым идёт рекорд в упражнении цели, дальше по порядку программы: главные движения стоят в ней раньше.
  const place = (r) => rows.find((x) => x.id === r.log.plan_row_id)?.ord ?? 99;
  const recs = (records || cycleRecords({ client, logs, old })).filter((r) => r.date === day)
    .sort((a, b) => (b.name === goal?.name) - (a.name === goal?.name) || place(a) - place(b));
  const reached = !!state?.reached && !goalState(client, goal, before, points).reached;
  const closed = !!was && weeks[i].ok && !was.ok, back = !!was && streak.back && !was.fact;
  const pain = today.some(hurts);
  return { day, week: weeks[i] || null, streak, goal, state, recs, reached, closed, back, pain,
    kind: pain ? 'done' : reached ? 'goal' : recs.length ? 'record' : back ? 'back' : closed ? 'week' : 'done' };
}

// За что похвалить клиента: цель, рекорд или возвращение за последние дни.
// Была боль 4 и выше: сначала разбираемся с ней, поздравление подождёт.
export function praiseOf(ctx, today = new Date()) {
  const { client, logs, points = [] } = ctx, goal = goalOf(client), since = isoDate(addDays(today, -3));
  const measured = points[points.length - 1];
  if (goal && measured?.date >= since) {
    const state = goalState(client, goal, logs, points);
    if (state.reached && !goalState(client, goal, logs, points.slice(0, -1)).reached) return { kind: 'goal', day: measured.date, goal, state, recs: [] };
  }
  const days = [...new Set(logs.filter(inCycle(client)).map((l) => l.date))].filter((d) => d >= since && d <= isoDate(today)).sort().reverse();
  if (!days.length) return null;
  const records = cycleRecords(ctx), found = days.map((day) => dayResult({ ...ctx, day, records }));
  return ['goal', 'record', 'back'].map((kind) => found.find((r) => r.kind === kind)).find(Boolean) || null;
}

// Готовое сообщение клиенту: на «вы» и без рода, тренер может поправить.
export function praiseText(name, r, rows) {
  const first = String(name || '').trim().split(/\s+/)[0];
  const left = r.state && !r.state.reached && r.state.left !== null ? ` До цели осталось ${fmtGoal(r.goal, r.state.left)}.` : '';
  // Темп хвалим, только если путь к цели пройден не меньше, чем прошло недель.
  const pace = left && r.week && r.state.to !== r.state.from ? (r.state.now - r.state.from) / (r.state.to - r.state.from) >= r.week.week / WEEKS : false;
  const cheer = pace ? 'Отличный темп!' : 'Так держать!';
  if (r.kind === 'goal') return `${first}, цель достигнута: ${lower(goalTitle(r.goal))}. Поздравляю!`;
  if (r.kind === 'record') {
    // «Было» называем только то, что изменилось: «52,5 кг на 8 раз, было 50 кг».
    const { log, was } = r.recs[0], unit = unitOf(rows, log);
    const before = kg(log) && count(was) === count(log) ? `${ru(kg(was))}${NB}кг` : kg(was) === kg(log) ? amount(count(was), unit) : saySet(was, unit);
    return `${first}, новый рекорд: ${lower(shortName(log.name))} ${saySet(log, unit)}, было ${before}.${left} ${cheer}`;
  }
  return `${first}, с возвращением! Серия продолжается, в ней уже ${r.streak.n}${NB}${plural(r.streak.n, 'неделя', 'недели', 'недель')}.${left} Так держать!`;
}

// ---------- Карта недель ----------
// Три блока по четыре недели змейкой снизу вверх. weeks — из pathWeeks, marks — подписи под неделями.
export function pathSvg(weeks, marks, label) {
  const X = [38, 104, 170, 236], Y = [160, 94, 28], R = 33;
  const at = (w) => { const b = Math.floor((w - 1) / 4), k = (w - 1) % 4; return [b % 2 ? X[3 - k] : X[k], Y[b]]; };
  const el = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };
  const svg = el('svg', { viewBox: '0 1 274 200', class: 'way', role: 'img', 'aria-label': label });
  const color = (w) => spectrum((w - 1) / (WEEKS - 1));
  const glyph = (name, x, y, size) => el('path', { d: ICONS[name], class: 'way__ico', transform: `translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})` });
  const was = (w) => ['done', 'part', 'now'].includes(w.state);
  svg.append(el('path', { d: `M${X[0]} ${Y[0]}H${X[3]}A${R} ${R} 0 0 0 ${X[3]} ${Y[1]}H${X[0]}A${R} ${R} 0 0 1 ${X[0]} ${Y[2]}H${X[3]}`, class: 'way__line' }));
  // Пройденное красим по отрезкам: к пропущенной неделе дорожка остаётся серой.
  weeks.slice(1).forEach((w, i) => {
    if (!was(w) || !was(weeks[i])) return;
    const [x, y] = at(i + 1), [x2, y2] = at(w.week);
    svg.append(el('path', { d: y === y2 ? `M${x} ${y}H${x2}` : `M${x} ${y}A${R} ${R} 0 0 ${x === X[3] ? 0 : 1} ${x2} ${y2}`, class: 'way__line', style: `stroke:${color(i + 1)}` }));
  });
  for (const w of weeks) {
    const n = w.week, [x, y] = at(n), big = n % 4 === 0, now = w.state === 'now', last = n === WEEKS;
    const r = last ? 20 : now ? 16 : big ? 18 : 14;
    if (now) svg.append(el('circle', { cx: x, cy: y, r: r + 6, class: 'way__halo' }));
    if (last || w.state === 'done') {
      svg.append(el('circle', { cx: x, cy: y, r, fill: color(n) }), last ? glyph('flag', x + 1.5, y, 19) : glyph('check', x, y, big ? 18 : 16));
    } else {
      svg.append(el('circle', { cx: x, cy: y, r: now ? r : r - 1, class: `way__dot is-${w.state}`, ...(w.state === 'part' ? { style: `stroke:${color(n)}` } : {}) }),
        el('text', { x, y: y + 5, class: `way__n${now ? ' is-now' : ''}` }, n));
    }
    if (marks[n]) svg.append(el('text', { x, y: y + (now || last ? 35 : big ? 33 : 30), class: `way__mark${now || last ? ' is-on' : ''}` }, marks[n]));
  }
  return svg;
}
// То же словами, для скринридера.
export function pathLabel(weeks, marks, streak) {
  const now = weeks.find((w) => w.state === 'now');
  const said = Object.entries(marks).map(([w, t]) => `неделя ${w}: ${t}`).join(', ');
  return `Карта на ${WEEKS} недель. Засчитано недель: ${streak.n}.${now ? ` Сейчас неделя ${now.week}.` : ''}${said ? ` ${said.charAt(0).toUpperCase()}${said.slice(1)}.` : ''}`;
}
