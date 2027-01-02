// Расчёты из «Мастер-шаблона» тренировок. Общие для кабинета тренера, страницы клиента и тестов.

export const WEEKS = 12;
export const MESO_WEEKS = 4;
export const WORKOUTS = ['T1', 'T2', 'T3', 'T4'];
export const PLACES = ['Зал', 'Дом', 'Площадка'];
export const FLAGS = ['Плечо', 'Поясница-экстензия', 'Поясница-флексия', 'Колено', 'Другое'];
export const FORMAT = 'Чередующиеся сеты (A1–A2; B1–B2; C1–C2)';
// Пустая строка из шаблона («Тип программы»): упражнение ещё не выбрано, это не программа.
export const PICK_NAME = 'Выбери упражнение';
export const isPlaceholder = (row) => row.name === PICK_NAME;
// Формат работы с клиентом: где он тренируется и кто отмечает результаты.
export const CLIENT_FORMATS = [
  { id: 'gym', label: 'В зале', place: 'Зал', self: false },
  { id: 'home', label: 'Дома', place: 'Дом', self: true },
  { id: 'outdoor', label: 'На площадке', place: 'Площадка', self: true },
];
// Формата «Удалённо» больше нет (он повторял «Дома»): старые записи с 'remote' считаются домашними.
export function formatOf(client) {
  const id = client?.format === 'remote' ? 'home' : client?.format;
  return CLIENT_FORMATS.find((f) => f.id === id) || CLIENT_FORMATS[0];
}
// Место тренировки: своё у тренировки или по формату клиента.
export function placeOf(client, meso, workout) {
  return ((client?.places || {})[meso] || (client?.places || {})[String(meso)] || {})[workout] || formatOf(client).place;
}
// Сам ли клиент отмечает результаты (дома и на площадке — да).
export function selfLogs(client) { return formatOf(client).self; }
const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

// ---------- Даты ----------
export function toDate(s) {
  if (!s) return null;
  if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return y ? new Date(y, m - 1, d) : null;
}
export function isoDate(d) {
  const x = toDate(d);
  if (!x) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
export function addDays(d, n) {
  const x = toDate(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function daysBetween(a, b) {
  return Math.round((toDate(b) - toDate(a)) / 86400000);
}
export function fmtDay(d) {
  const x = toDate(d);
  if (!x) return '';
  return `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}`;
}
export function weekday(d) {
  const x = toDate(d);
  return ((x.getDay() + 6) % 7) + 1; // Пн=1 … Вс=7
}
export function dayName(n) { return DAY_NAMES[(n - 1 + 7) % 7]; }

// «Пн / Ср / Пт» → [1, 3, 5]
export function parseDays(str) {
  const out = [];
  for (const part of String(str || '').split(/[\/,;\s]+/)) {
    const i = DAY_NAMES.findIndex((n) => n.toLowerCase() === part.trim().toLowerCase().slice(0, 2));
    if (i >= 0 && !out.includes(i + 1)) out.push(i + 1);
  }
  return out.sort((a, b) => a - b);
}

// Неделя программы по дате старта: 0 — ещё не началась, 13 — закончилась.
// Записи текущего цикла. Старые остаются в журнале, но неделю, очередь и прогресс не считают.
export const inCycle = (client) => (l) => (l.cycle || 1) === (client?.cycle || 1);

export function weekInfo(startDate, today = new Date()) {
  const start = toDate(startDate);
  if (!start) return { week: 0, meso: 0, wim: 0, started: false, finished: false };
  const days = daysBetween(start, today);
  if (days < 0) return { week: 0, meso: 0, wim: 0, started: false, finished: false };
  const week = Math.floor(days / 7) + 1;
  if (week > WEEKS) return { week: WEEKS + 1, meso: 3, wim: 4, started: true, finished: true };
  return { week, meso: Math.ceil(week / MESO_WEEKS), wim: ((week - 1) % MESO_WEEKS) + 1, started: true, finished: false };
}
export function mesoOf(week) { return Math.min(3, Math.max(1, Math.ceil(week / MESO_WEEKS))); }
export function wimOf(week) { return ((week - 1) % MESO_WEEKS) + 1; }
export function weekStart(startDate, week) { return addDays(startDate, 7 * (week - 1)); }

// ---------- Схема и недели ----------
export function mesoInfo(client, scheme, m) {
  const base = (scheme?.meso || [])[m - 1] || {};
  const own = (client?.meso || [])[m - 1] || {};
  const merged = { format: FORMAT, ...base };
  for (const [k, v] of Object.entries(own)) if (v !== null && v !== undefined && v !== '') merged[k] = v;
  return merged;
}
export function weekMeta(client, scheme, week) {
  const w = (client?.weeks || [])[week - 1] || {};
  const type = w.type || ((scheme?.unload_weeks || []).includes(week) ? 'Разгрузка' : 'Обычная');
  return { type, comment: w.comment || '' };
}
export function isUnload(client, scheme, week) { return weekMeta(client, scheme, week).type === 'Разгрузка'; }

// Сколько повторов надо сделать: «12» → 12, «10–12» → 12, «30 м» → null.
export function targetReps(reps) {
  const s = String(reps ?? '').trim();
  if (!/^\d+(\s*[–-]\s*\d+)?(\s*на сторону)?$/.test(s)) return null;
  const nums = s.match(/\d+/g).map(Number);
  return Math.max(...nums);
}

// Что писать во второе поле: планку меряют секундами, прогулку метрами.
export function repsUnit(reps) {
  const s = String(reps ?? '').toLowerCase();
  const only = (u) => new RegExp(`^\\s*\\d+(\\s*[–-]\\s*\\d+)?\\s*${u}(\\s*на сторону)?\\s*$`).test(s);
  if (/мин/.test(s)) return 'Минуты';
  if (/сек/.test(s) || only('с')) return 'Секунды';
  if (/метр/.test(s) || only('м')) return 'Метры';
  if (/шаг/.test(s)) return 'Шаги';
  return 'Повторы';
}

// Контакт тренера: телефон или @имя в Telegram. '' — не задан, null — не похоже ни на то, ни на другое.
export function trainerContact(raw) {
  const s = String(raw ?? '').trim().replace(/^(https?:\/\/)?t\.me\//i, '@');
  if (!s) return '';
  if (/^@[A-Za-z0-9_]{4,32}$/.test(s)) return s;
  return /^\+?[\d\s()-]+$/.test(s) && /^\d{10,15}$/.test(s.replace(/\D/g, '')) ? s : null;
}

// Чат с готовым текстом: Telegram по @имени, иначе WhatsApp. Без номера WhatsApp сам предложит выбрать чат.
export function chatLink(contact, text) {
  const s = trainerContact(contact) || '', msg = encodeURIComponent(text);
  return s.startsWith('@') ? { app: 'Telegram', href: `https://t.me/${encodeURIComponent(s.slice(1))}?text=${msg}` }
    : { app: 'WhatsApp', href: `https://wa.me/${s.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7')}?text=${msg}` };
}

export function roundHalf(x) { return Math.round(x * 2) / 2; }

// План на неделю: вес на эту неделю мезоцикла и поправка на разгрузку.
export function planFor(row, week, client, scheme) {
  const loads = row.loads || [];
  const raw = loads[wimOf(week) - 1];
  const w = raw === null || raw === undefined || raw === '' ? null : Number(raw);
  const unload = isUnload(client, scheme, week);
  let sets = row.sets ?? null;
  let weight = w;
  if (unload) {
    if (weight) weight = roundHalf(weight * Number(client?.unload_factor ?? 0.9));
    if (sets) sets = Math.max(1, sets - Number(client?.unload_minus_sets ?? 1));
  }
  return { sets, reps: row.reps || '', weight, unload, tempo: row.tempo || '', rest: row.rest || '' };
}

// Вес, который вписываем в поле записи: из плана на неделю. Если тренер его не задал, берём последний рабочий
// в этом упражнении (не из разгрузки и без сильной боли), в разгрузку с той же поправкой, что и план.
export function fillWeight(row, week, client, scheme, logs, date) {
  const plan = planFor(row, week, client, scheme);
  if (plan.weight !== null) return plan.weight;
  const last = logs.filter((l) => l.name === row.name && l.date < date && l.weight !== null && l.weight !== undefined && l.weight !== ''
    && !(Number(l.pain) >= 4) && !isUnload(client, scheme, l.week)).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (!last) return null;
  const w = Number(last.weight);
  return plan.unload && w ? roundHalf(w * Number(client?.unload_factor ?? 0.9)) : w;
}

export function fmtWeight(w) {
  if (w === null || w === undefined || w === '') return '—';
  return Number(w) === 0 ? 'свой вес' : `${String(w).replace('.', ',')} кг`;
}
export function fmtPlan(p) {
  const parts = [];
  if (p.sets) parts.push(`${p.sets} × ${p.reps || '—'}`);
  else if (p.reps) parts.push(p.reps);
  parts.push(fmtWeight(p.weight));
  return parts.join(', ');
}

// Подсказка по весу — как колонка «Подсказка» в «Дневнике».
export function weightHint({ planWeight, factWeight, reps, target, rir, pain, unload }) {
  const has = (v) => v !== null && v !== undefined && v !== '';
  if (has(pain) && Number(pain) >= 4) return { tone: 'bad', text: 'Боль: заменить или упростить упражнение' };
  if (!has(reps)) return null;
  if (!has(rir)) return { tone: 'muted', text: 'Укажите запас повторов' };
  if (unload) return { tone: 'muted', text: 'Разгрузочная неделя: вес не повышаем' };
  const plan = has(planWeight) ? Number(planWeight) : 0;
  const fact = has(factWeight) ? Number(factWeight) : plan;
  if (target !== null && target !== undefined && Number(reps) >= target && Number(rir) >= 2 && fact >= plan) {
    return { tone: 'good', text: '↑ Можно повышать вес' };
  }
  if (Number(rir) === 0) return { tone: 'warn', text: '↓ Тяжело: оставить или снизить вес' };
  if (fact < plan) return { tone: 'muted', text: '= Вес ниже плана: сначала выполните план' };
  return { tone: 'muted', text: '= Оставить вес' };
}

// ---------- FMS и ограничения ----------
export const FMS_TESTS = [
  { n: 1, name: 'Deep Squat (глубокий присед)', sides: false },
  { n: 2, name: 'Hurdle Step (перешагивание)', sides: true },
  { n: 3, name: 'Inline Lunge (выпад на одной линии)', sides: true },
  { n: 4, name: 'Shoulder Mobility (подвижность плеч)', sides: true, pain: 'импинджмент', flag: 'Плечо' },
  { n: 5, name: 'Active Straight Leg Raise (подъём прямой ноги)', sides: true },
  { n: 6, name: 'Trunk Stability Push-Up (отжимание)', sides: false, pain: 'экстензия', flag: 'Поясница-экстензия' },
  { n: 7, name: 'Rotary Stability (ротационная стабильность)', sides: true, pain: 'флексия', flag: 'Поясница-флексия' },
];

export function fmsResult(fms = {}) {
  const rows = FMS_TESTS.map((t) => {
    const v = fms[t.n] || fms[String(t.n)] || {};
    const l = v.l === '' || v.l === undefined || v.l === null ? null : Number(v.l);
    const r = !t.sides || v.r === '' || v.r === undefined || v.r === null ? null : Number(v.r);
    const pain = !!(t.pain && v.pain);
    let score = null;
    if (l !== null || r !== null) score = Math.min(...[l, r].filter((x) => x !== null));
    if (pain && score !== null) score = 0;
    if (pain && score === null) score = 0;
    let asym = null;
    if (t.sides && l !== null && r !== null && l !== r) asym = l < r ? 'левая' : 'правая';
    let advice = '';
    if (pain) advice = 'Боль: исключить это движение. Если боль не проходит, нужен врач';
    else if (asym) advice = 'Унилатеральные упражнения на слабую сторону';
    else if (score !== null && score <= 1) advice = 'Регрессии и корректирующие упражнения';
    return { ...t, l, r, pain, score, asym, advice };
  });
  const filled = rows.filter((x) => x.score !== null);
  const total = filled.length ? filled.reduce((s, x) => s + x.score, 0) : null;
  const flags = rows.filter((x) => x.pain && x.flag).map((x) => x.flag);
  return { rows, total, complete: filled.length === FMS_TESTS.length, risk: total !== null && total <= 14, flags };
}

export function activeFlags(client) {
  const set = new Set(fmsResult(client?.fms).flags);
  for (const f of client?.manual_flags || []) set.add(f);
  return [...set];
}

export function placeOk(ex, place) {
  if (!ex || !place) return true;
  if (place === 'Дом') return !!ex.home;
  if (place === 'Площадка') return !!ex.outdoor;
  return !!ex.gym;
}

// ---------- Уровни ----------
// Один список для клиента и упражнения. У упражнения это число 1–3: с какого уровня его можно давать.
export const LEVELS = ['Новичок', 'Средний', 'Продвинутый'];
export const levelName = (n) => LEVELS[n - 1] || '';
// Уровень клиента хранится словом; в старых анкетах новичок записан как «Начинающий».
export function levelNum(text) {
  const t = String(text || '').trim().toLowerCase();
  return /^(нович|нач)/.test(t) ? 1 : t.startsWith('сред') ? 2 : t.startsWith('прод') ? 3 : 0;
}
// В каком порядке предлагать: сначала уровень клиента, потом проще, потом сложнее.
export const levelOrder = (my) => [1, 2, 3].sort((a, b) => (a > my) - (b > my) || Math.abs(a - my) - Math.abs(b - my));

// Предупреждения по строке программы: ограничение, место тренировки и уровень.
// Разницу в один уровень не отмечаем: взять упражнение посложнее может быть осознанным шагом.
export function rowWarnings(ex, flags, place, level = 0) {
  const out = [];
  if (ex?.flag && flags.includes(ex.flag)) out.push(`Ограничение: ${ex.flag}`);
  if (ex && place && !placeOk(ex, place)) out.push(`Не для: ${place}`);
  if (level === 1 && ex?.level === 3) out.push('Сложно для новичка');
  return out;
}

export function parqStatus(parq = [], clearance = null) {
  const answers = Array.from({ length: 7 }, (_, i) => parq?.[i] ?? null);
  if (answers.some((a) => a === 'Да')) {
    if (!clearance) return { tone: 'bad', text: 'Есть ответ «Да»: нужен допуск врача' };
    return { tone: 'good', text: `Допуск от ${fmtDay(clearance)}.${toDate(clearance).getFullYear()}` };
  }
  if (answers.every((a) => a === 'Нет')) return { tone: 'good', text: 'Можно тренироваться' };
  return { tone: 'muted', text: 'Отметь все 7 ответов' };
}

// ---------- Прогресс и регресс ----------
// Сила подхода: оценка разового максимума по Эпли с учётом запаса (RIR). Без веса — повторы + запас.
export function setScore(log) {
  const w = Number(log.weight) || 0;
  const reps = Number(log.reps) || 0;
  const rir = Number(log.rir) || 0;
  if (!reps) return null;
  if (w <= 0) return reps + rir;
  return w * (1 + (reps + rir) / 30);
}

export const known = (v) => v !== null && v !== undefined && v !== '';
// Запас учитываем, только если он записан у всех сравниваемых подходов: пустой значит «неизвестно», а не ноль.
function scores(points) {
  const withRir = points.every((p) => known(p.rir));
  return points.map((p) => setScore({ weight: p.weight, reps: p.reps, rir: withRir ? p.rir : 0 }));
}
export const delta = (a, b) => { const [x, y] = scores([a, b]); return (y - x) / x; };
const bestFirst = (a, b) => ((b.weight > 0) - (a.weight > 0)) || delta(a, b) || (known(b.rir) - known(a.rir));

// Разница меньше полутора процентов — это «без изменений».
export const FLAT = 0.015;

// По каждому упражнению: точки по неделям, тренд и регресс.
// Разгрузку с рабочими неделями не сравниваем, подходы с весом и без веса тоже: это разные шкалы.
export function exerciseTrends(logs, isDeload = () => false) {
  const by = new Map();
  for (const l of logs) {
    const s = setScore(l);
    if (s === null) continue;
    const key = l.name;
    if (!by.has(key)) by.set(key, new Map());
    const m = by.get(key);
    const point = { week: l.week, weight: Number(l.weight) || 0, reps: Number(l.reps) || 0, rir: l.rir, date: l.date, deload: isDeload(l.week) };
    const prev = m.get(l.week);
    if (!prev || bestFirst(prev, point) > 0) m.set(l.week, point);
  }
  const out = [];
  for (const [name, m] of by) {
    const pts = [...m.values()].sort((a, b) => a.week - b.week);
    const work = pts.filter((p) => !p.deload);
    const weighted = work.length ? work[work.length - 1].weight > 0 : false;
    const same = work.filter((p) => (p.weight > 0) === weighted);
    let trend = null;
    let regress = false;
    let why = '';
    if (same.length >= 2) {
      const d = delta(same[same.length - 2], same[same.length - 1]);
      trend = d > FLAT ? 'up' : d < -FLAT ? 'down' : 'flat';
    }
    if (same.length >= 3) {
      const [x, y, z] = same.slice(-3);
      if (delta(x, y) < 0 && delta(y, z) < 0) { regress = true; why = 'результат падает две рабочие недели подряд'; }
    }
    if (!regress && same.length >= 2) {
      const [p, q] = same.slice(-2);
      if (p.weight === q.weight && q.reps <= p.reps && known(p.rir) && known(q.rir) && Number(p.rir) - Number(q.rir) >= 2) {
        regress = true; why = 'запас повторов упал при том же весе';
      }
    }
    const change = same.length >= 2 ? delta(same[0], same[same.length - 1]) : null;
    // line — только сравнимые точки, по ним рисуется график.
    out.push({ name, pts, line: scores(same), trend, regress, why, change });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

// Посещаемость: план из схемы, факт — сколько разных тренировок отмечено за неделю.
export function attendance(client, scheme, logs, upToWeek = WEEKS) {
  const out = [];
  const own = logs.filter(inCycle(client));
  for (let w = 1; w <= Math.min(WEEKS, upToWeek); w++) {
    const plan = Number(mesoInfo(client, scheme, mesoOf(w)).per_week) || 0;
    const fact = new Set(own.filter((l) => l.week === w).map((l) => l.workout)).size;
    out.push({ week: w, plan, fact });
  }
  return out;
}

// Сводка по клиенту для главной: где он, когда был, что требует внимания.
export function clientStatus(client, scheme, logs, today = new Date(), rows = null) {
  const wi = weekInfo(client.start_date, today);
  // Мезоциклы, где выбрано хотя бы одно упражнение. Без rows программу не проверяем.
  const built = rows && new Set(rows.filter((r) => r.client_id === client.id && !isPlaceholder(r)).map((r) => r.meso));
  const mine = logs.filter((l) => l.client_id === client.id);
  const lastDate = mine.reduce((m, l) => (!m || l.date > m ? l.date : m), null);
  const daysSince = lastDate ? daysBetween(lastDate, today) : null;
  const recentPain = mine.filter((l) => Number(l.pain) >= 4 && daysBetween(l.date, today) <= 14);
  const trends = exerciseTrends(mine.filter(inCycle(client)), (w) => isUnload(client, scheme, w));
  const regress = trends.filter((t) => t.regress);
  const up = trends.filter((t) => t.trend === 'up').length;
  const down = trends.filter((t) => t.trend === 'down').length;
  const alerts = [];
  if (!client.start_date) alerts.push({ tone: 'muted', text: 'Нет даты старта программы' });
  if (!wi.finished && parqStatus(client.parq, client.med_clearance).tone === 'bad') alerts.push({ tone: 'bad', kind: 'parq', text: 'PAR-Q: нужен допуск врача' });
  // Программа есть, но не на текущий мезоцикл: клиенту нечего выполнять, пока блока нет.
  if (built?.size && wi.started && !wi.finished && !built.has(wi.meso)) alerts.push({ tone: 'bad', kind: 'meso', meso: wi.meso, text: `Нет программы на мезоцикл ${wi.meso}` });
  if (wi.started && !wi.finished && (daysSince === null ? daysBetween(client.start_date, today) >= 5 : Math.min(daysSince, daysBetween(client.start_date, today)) >= 5)) {
    const self = selfLogs(client);
    alerts.push({ tone: 'warn', kind: 'idle', days: daysSince, self, text: daysSince === null ? (self ? 'Пока нет отметок о тренировках' : 'Тренировок ещё не было') : (self ? `Нет отметок о тренировках ${daysSince} дн.` : `Нет тренировок ${daysSince} дн.`) });
  }
  if (recentPain.length) alerts.push({ tone: 'bad', kind: 'pain', n: recentPain.length, text: `Боль 4+ (${recentPain.length}) за 2 недели` });
  if (regress.length) {
    const names = regress.map((r) => shortName(r.name)).join(', ');
    alerts.push({ tone: 'bad', kind: 'regress', names, text: `Регресс: ${names}` });
  }
  // Комментарии клиента за неделю: иначе тренер увидит их, только если сам откроет нужную тренировку.
  const notes = mine.filter((l) => l.by_client && l.comment && daysBetween(l.date, today) <= 7).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (notes.length) {
    const said = String(notes[0].comment).replace(/\s+/g, ' ').trim();
    const short = said.length > 60 ? `${said.slice(0, 59).trimEnd()}…` : said;
    alerts.push({ tone: 'info', kind: 'note', said: short, more: notes.length - 1, text: `Комментарий: «${short}»${notes.length > 1 ? `, и ещё ${notes.length - 1}` : ''}` });
  }
  if (wi.started && !wi.finished && wi.wim === 4 && wi.meso < 3 && !built?.has(wi.meso + 1)) alerts.push({ tone: 'info', kind: 'prep', meso: wi.meso + 1, text: `Пора готовить мезоцикл ${wi.meso + 1}` });
  if (wi.finished) alerts.push({ tone: 'info', kind: 'finished', text: 'Программа на 12 недель закончилась' });
  return { ...wi, lastDate, daysSince, up, down, trend: up > down ? 'up' : down > up ? 'down' : (up || down ? 'flat' : null), alerts, regress, pain: recentPain };
}

export function shortName(name) {
  return String(name || '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}
// 1 упражнение, 2 упражнения, 5 упражнений.
export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

// ---------- Для клиента: неделя и сегодня ----------
export function workoutsWithRows(rows, meso) {
  return WORKOUTS.filter((w) => rows.some((r) => r.meso === meso && r.workout === w));
}

// Дни тренировок недели программы, по порядку дат.
export function trainingDays(client, scheme, week) {
  const days = parseDays(mesoInfo(client, scheme, mesoOf(week)).days);
  if (!days.length) return [];
  const ws = weekStart(client.start_date, week);
  const w0 = weekday(ws);
  return days.map((d) => addDays(ws, (d - w0 + 7) % 7)).sort((a, b) => a - b);
}

// Расписание «по плану»: тренировки идут по очереди через весь мезоцикл, а не начинаются каждую неделю с T1.
export function weekSchedule(client, scheme, rows, week) {
  const wos = workoutsWithRows(rows, mesoOf(week));
  if (!wos.length) return [];
  const days = trainingDays(client, scheme, week);
  return days.map((date, i) => ({ day: weekday(date), date, workout: wos[((wimOf(week) - 1) * days.length + i) % wos.length] }));
}

// Следующая тренировка: по кругу после последней отмеченной в этом мезоцикле, день недели не важен.
// Если за date уже есть записи, это та же тренировка. Одна очередь и у тренера, и у клиента.
export function nextWorkout(rows, logs, meso, date = null) {
  const wos = workoutsWithRows(rows, meso);
  const mine = logs.filter((l) => mesoOf(l.week) === meso && wos.includes(l.workout) && (!date || l.date <= date));
  if (!mine.length) return wos[0] || null;
  const day = mine.reduce((m, l) => (l.date > m ? l.date : m), '');
  const done = new Set(mine.filter((l) => l.date === day).map((l) => l.workout));
  let last = wos.findIndex((w, i) => done.has(w) && !done.has(wos[(i + 1) % wos.length]));
  if (last < 0) last = wos.length - 1;
  return day === date ? wos[last] : wos[(last + 1) % wos.length];
}

// Неделя клиента: что уже сделано, что и когда дальше, остальные тренировки блока без даты.
export function weekPlan(client, scheme, rows, week, logs = [], today = new Date()) {
  const meso = mesoOf(week);
  const wos = workoutsWithRows(rows, meso);
  if (!wos.length) return [];
  const done = [];
  for (const l of logs.filter((x) => x.week === week && wos.includes(x.workout)).sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    if (!done.some((d) => isoDate(d.date) === l.date && d.workout === l.workout)) done.push({ workout: l.workout, date: toDate(l.date), done: true });
  }
  let next = [];
  if (weekInfo(client.start_date, today).week === week) {
    const days = trainingDays(client, scheme, week);
    const from = isoDate(today);
    const free = days.filter((d) => isoDate(d) >= from && !done.some((x) => isoDate(x.date) === isoDate(d))).slice(0, Math.max(0, days.length - done.length));
    const first = wos.indexOf(nextWorkout(rows, logs, meso));
    next = free.map((date, i) => ({ workout: wos[(first + i) % wos.length], date, done: false }));
  }
  const listed = new Set([...done, ...next].map((x) => x.workout));
  return [...done, ...next, ...wos.filter((w) => !listed.has(w)).map((workout) => ({ workout, date: null, done: false }))];
}

export function rowsFor(rows, meso, workout) {
  return rows.filter((r) => r.meso === meso && r.workout === workout).sort((a, b) => (a.ord - b.ord) || String(a.block).localeCompare(String(b.block)));
}

// ---------- Фильтры библиотеки: инвентарь и группы мышц ----------
// Инвентарь в базе пишется по-разному («Гантель / гиря», «Вес тела / гантели»): режем по «/» и приводим к одному виду.
const EQUIP_ALIAS = { 'гантель': 'Гантели', 'гантели': 'Гантели', 'вес тела': 'Вес тела', 'гиря': 'Гиря', 'тренажёр': 'Тренажёр', 'тренажер': 'Тренажёр', 'резина': 'Резина', 'штанга': 'Штанга' };
export function equipOf(ex) {
  return String(ex?.equipment || '').split('/').map((s) => s.trim()).filter(Boolean)
    .map((s) => EQUIP_ALIAS[s.toLowerCase()] || s[0].toUpperCase() + s.slice(1));
}
export function equipList(exercises) {
  const n = new Map();
  for (const e of exercises) for (const q of equipOf(e)) n.set(q, (n.get(q) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([q]) => q);
}

export const MUSCLES = ['Грудь', 'Спина', 'Плечи', 'Бицепс', 'Трицепс', 'Предплечья', 'Квадрицепс', 'Ягодицы', 'Бицепс бедра', 'Приводящие', 'Икры', 'Пресс и кор', 'Всё тело'];
// Сначала частные случаи по названию, потом по паттерну.
const BY_NAME = [
  [/носк|икр/i, ['Икры']],
  [/растяжка задней|складка стоя|продольный шпагат/i, ['Бицепс бедра']],
  [/растяжка (квадрицепса|сгибателей)|reverse nordic/i, ['Квадрицепс']],
  [/растяжка грудных/i, ['Грудь']],
  [/растяжка широчайших|разгибание спины/i, ['Спина']],
  [/гимнастический мост/i, ['Спина', 'Плечи']],
  [/округлением спины/i, ['Спина', 'Бицепс бедра']],
  [/поза голубя|бёдер 90/i, ['Ягодицы']],
  [/запясти/i, ['Предплечья']],
  [/разгибание голени/i, ['Квадрицепс']],
  [/сгибани[ея] (голени|ног)|nordic/i, ['Бицепс бедра']],
  [/шаги пятками/i, ['Бицепс бедра', 'Ягодицы']],
  [/копенгаген/i, ['Приводящие', 'Пресс и кор']],
  [/приведение|сведение ног|приводящие|«бабочка»|поперечный шпагат/i, ['Приводящие']],
  [/отведение (бедра|ноги|колена)|отведения ноги|разведение ног|разгибание бедра|махи ногой|мини-банд/i, ['Ягодицы']],
  [/разгибание (одной )?рук|французский|кикбэк/i, ['Трицепс']],
  [/сгибание рук/i, ['Бицепс']],
  [/сведение рук|разведения гантелей/i, ['Грудь']],
  [/пуловер|шраги|ли хейни/i, ['Спина']],
  [/разведени|махи гантелей|подъем гантелей перед|махи в стороны|к подбородку/i, ['Плечи']],
  [/в упоре на брусьях/i, ['Пресс и кор']],
  [/брусьях|отжимания (в гравитроне|сидя|на прямой перекладине|в упоре на кольцах)/i, ['Грудь', 'Трицепс']],
  [/от скамьи сзади/i, ['Трицепс']],
  [/planche|frog stand/i, ['Плечи', 'Грудь', 'Трицепс']],
  [/(взятие|рывок|толчок) (штанги|гири)|толчок двух гирь|взятие и жим|высокая тяга/i, ['Всё тело']],
  [/ягодичн|мостик|мост /i, ['Ягодицы']],
  [/махи гир/i, ['Ягодицы', 'Бицепс бедра']],
  [/гиперэкстензи|гуд морнинг/i, ['Ягодицы', 'Бицепс бедра']],
  [/румынск|на одной ноге с гантелью/i, ['Бицепс бедра', 'Ягодицы']],
  [/фермерск|прогулка/i, ['Пресс и кор']],
];
const BY_PATTERN = {
  'Колено-доминантное': ['Квадрицепс', 'Ягодицы'],
  'Тазово-доминантное': ['Ягодицы', 'Бицепс бедра'],
  'Горизонтальный жим': ['Грудь', 'Трицепс'],
  'Вертикальный жим': ['Плечи', 'Трицепс'],
  'Горизонтальная тяга': ['Спина', 'Бицепс'],
  'Вертикальная тяга': ['Спина', 'Бицепс'],
  'Кор': ['Пресс и кор'],
  'Коррекция (плечевой пояс)': ['Плечи', 'Спина'],
  'Кондиция (HIIT)': ['Всё тело'],
};
export function musclesOf(ex) {
  const hit = BY_NAME.find(([re]) => re.test(ex?.name || ''));
  return hit ? hit[1] : BY_PATTERN[ex?.pattern] || [];
}

// Общий фильтр для поиска упражнений: пустое значение не фильтрует.
export function exMatch(ex, { pattern = '', place = '', level = '', equip = '', muscle = '' } = {}) {
  return (!pattern || ex.pattern === pattern) && (!place || placeOk(ex, place)) && (!level || ex.level === Number(level))
    && (!equip || equipOf(ex).includes(equip)) && (!muscle || musclesOf(ex).includes(muscle));
}

// ---------- Новый цикл ----------
// Вес, с которым клиент реально закончил: последняя запись не в разгрузку, иначе последний вес из плана.
function workingWeight(row, client, scheme, logs) {
  const has = (v) => v !== null && v !== undefined && v !== '';
  const done = logs.filter((l) => l.plan_row_id === row.id && has(l.weight) && !isUnload(client, scheme, l.week))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (done) return Number(done.weight);
  const loads = row.loads || [];
  const planned = [3, 2, 1, 0].filter((i) => has(loads[i]));
  const normal = planned.find((i) => !isUnload(client, scheme, (row.meso - 1) * MESO_WEEKS + i + 1));
  const i = normal ?? planned[0];
  return i === undefined ? null : Number(loads[i]);
}

// Что перейдёт в новый цикл: последний составленный мезоцикл становится первым.
export function nextCycle(client, scheme, rows, logs) {
  const from = [3, 2, 1].find((m) => rows.some((r) => r.meso === m && !isPlaceholder(r)));
  if (!from) return null;
  const info = mesoInfo(client, scheme, from);
  const own = logs.filter(inCycle(client));
  // Дни недели и число тренировок остаются клиентскими, цели и запас берутся из схемы для МЦ1.
  // Разминка и заминка, которые правил тренер, переходят вместе с упражнениями.
  const prep = (client.meso || [])[from - 1]?.prep;
  const meso = [{ ...(info.days ? { days: info.days } : {}), ...(info.per_week ? { per_week: info.per_week } : {}), ...(prep ? { prep } : {}) }];
  return {
    from,
    meso,
    places: { 1: (client.places || {})[from] || {} },
    rows: rows.filter((r) => r.meso === from && !isPlaceholder(r))
      .sort((a, b) => String(a.workout).localeCompare(String(b.workout)) || (a.ord - b.ord))
      .map((r) => {
        const w = workingWeight(r, client, scheme, own);
        const { workout, block, ord, exercise_id, name, sets, reps, tempo, rest, note } = r;
        return { workout, block, ord, exercise_id, name, sets, reps, tempo, rest, note, loads: [w, w, w, w] };
      }),
  };
}

// ---------- Периодизация: картина на 12 недель ----------
// Границы повторов: «12–15» → [12, 15], «8» → [8, 8]. Секунды, метры, шаги и «до отказа» — null.
export function repRange(reps) {
  const s = String(reps ?? '').replace(/^\s*\d+\s*[xх×*]\s*/i, ''); // «3х10» — это 10 повторов
  const n = repsUnit(s) === 'Повторы' && s.match(/(\d+)(?:\s*[–—-]\s*(\d+))?/);
  return n ? [Number(n[1]), Number(n[2] || n[1])] : null;
}
const mid = (r) => (r ? (r[0] + r[1]) / 2 : null);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
// Запас из текста: «2–3» → 2,5; «RPE 8» — это запас 2. Не указан — считаем 2.
function rirOf(v) {
  const n = mid(repRange(String(v ?? '').replace(/rpe/i, '')));
  return n === null ? 2 : /rpe/i.test(v) ? Math.max(0, 10 - n) : n;
}
// Примерный процент от 1ПМ по формуле Эпли: повторы плюс запас до отказа.
export const estPct = (reps, rir) => 100 / (1 + (reps + rir) / 30);

// Форма ряда: flat, up, down или wave. Сдвиги меньше eps — шум.
// step — рост, а последняя неделя легче (3+1). С tail = false такой спад считается волной.
export function loadShape(values, eps, tail = false) {
  if (values.length < 2) return null;
  const turns = [];
  let last = values[0], at = 0;
  values.forEach((x, i) => {
    if (Math.abs(x - last) < eps) return;
    const dir = x > last ? 'up' : 'down';
    if (turns[turns.length - 1] !== dir) { turns.push(dir); at = i; }
    last = x;
  });
  if (!turns.length) return 'flat';
  if (turns.length === 1) return turns[0];
  return tail && turns.length === 2 && turns[0] === 'up' && at === values.length - 1 ? 'step' : 'wave';
}

// Веса строки на 4 недели. Пустую неделю закрывает соседний вписанный вес: пропуск — это не волна.
function weekLoads(row) {
  const loads = Array.from({ length: MESO_WEEKS }, (_, k) => Number((row.loads || [])[k]) || 0);
  let last = loads.find(Boolean) || 0;
  return loads.map((x) => (last = x || last));
}
// Волна по дням: тренировки недели заметно разные по тяжести
// или одно и то же упражнение в один день тяжёлое, в другой лёгкое.
function isDaily(lifts, wos) {
  const far = (a) => a.length > 1 && Math.max(...a) - Math.min(...a) >= 5;
  if (far(wos.map((w) => mean(lifts.filter((x) => x.r.workout === w).map((x) => x.pct))).filter((x) => x !== null))) return true;
  const by = new Map();
  for (const x of lifts) if (!isPlaceholder(x.r)) { const k = x.r.exercise_id || x.r.name; by.set(k, [...(by.get(k) || []), x]); }
  const repeated = [...by.values()].filter((a) => new Set(a.map((x) => x.r.workout)).size > 1);
  const wavy = repeated.filter((a) => far(a.map((x) => x.pct)));
  return wavy.length > 0 && wavy.length * 2 >= repeated.length;
}

// Недели с интенсивностью и объёмом, форма каждого мезоцикла и тип всего макроцикла.
// Разгрузка на графике видна, но в определение типа не входит: она есть и в линейном плане.
export function periodization(client, scheme, rows) {
  const mesos = [1, 2, 3].map((m) => {
    const info = mesoInfo(client, scheme, m);
    const rir = rirOf(info.rir);
    const mine = rows.filter((r) => r.meso === m);
    const wos = workoutsWithRows(mine, m);
    const lifts = mine.map((r) => ({ r, range: repRange(r.reps), sets: Number(r.sets) || 0 })).filter((x) => x.range && x.sets)
      .map((x) => ({ ...x, reps: mid(x.range), pct: estPct(mid(x.range), rir), loads: weekLoads(x.r) }));
    const planned = repRange(String(info.reps_rest || '').split('·')[0]);
    const nums = Array.from({ length: MESO_WEEKS }, (_, k) => (m - 1) * MESO_WEEKS + k + 1);
    const workWeeks = nums.filter((w) => !isUnload(client, scheme, w));
    const base = workWeeks.length ? workWeeks : nums;
    // Тоннаж недели к среднему по рабочим неделям. Тоннаж, а не вес по отдельности:
    // иначе гантели 2 → 4 кг весили бы в графике столько же, сколько присед.
    const tonnage = (w) => lifts.reduce((s, x) => s + x.sets * x.reps * x.loads[wimOf(w) - 1], 0);
    const usual = mean(base.map(tonnage));
    const perWeek = parseDays(info.days).length || Number(info.per_week) || wos.length;
    const weeks = nums.map((week) => {
      const unload = isUnload(client, scheme, week);
      const factor = unload ? Number(client?.unload_factor ?? 0.9) : 1;
      if (!lifts.length) return { week, meso: m, unload, pct: planned ? estPct(mid(planned), rir) * factor : null, reps: null, sets: null };
      const ratio = usual ? tonnage(week) / usual : 1;
      let sum = 0, sets = 0, reps = 0;
      for (const x of lifts) {
        const n = planFor(x.r, week, client, scheme).sets;
        sum += Math.min(100, x.pct * (x.loads[0] ? ratio : 1) * factor) * n; sets += n; reps += n * x.reps;
      }
      // Тренировки чередуются, поэтому берём среднюю тренировку на число занятий в неделю.
      const k = perWeek / wos.length;
      return { week, meso: m, unload, pct: sum / sets, reps: Math.round(reps * k), sets: Math.round(sets * k) };
    });
    const work = weeks.filter((w) => base.includes(w.week));
    const noLoads = lifts.every((x) => !(x.r.loads || []).some((v) => v !== null && v !== undefined && v !== ''));
    return {
      m, goal: info.goal || '', weeks, rows: mine.length, fromRows: lifts.length > 0,
      range: lifts.length ? [Math.min(...lifts.map((x) => x.range[0])), Math.max(...lifts.map((x) => x.range[1]))] : planned,
      pct: work[0].pct === null ? null : mean(work.map((w) => w.pct)),
      reps: work[0].reps,
      shape: !lifts.length ? null : isDaily(lifts, wos) ? 'daily' : noLoads ? 'none' : loadShape(work.map((w) => w.pct), 2, !weeks[MESO_WEEKS - 1].unload),
    };
  });
  const shape = mesos.every((x) => x.pct !== null) ? loadShape(mesos.map((x) => x.pct), 3) : null;
  const inner = mesos.map((x) => x.shape).filter((x) => x === 'wave' || x === 'daily');
  const vol = mesos.map((x) => x.reps).filter(Boolean);
  return {
    weeks: mesos.flatMap((x) => x.weeks), mesos, shape,
    type: shape && inner.length > 1 ? 'wave' : shape,
    daily: inner.filter((x) => x === 'daily').length > 1,
    volume: loadShape(vol.map((v) => (v / Math.max(...vol)) * 100), 10),
  };
}

// Факт из журнала той же меркой, что и план: по неделям { reps, pct }, null — недели ещё не было.
// Интенсивность недели — плановая, умноженная на «сделано к плану» по записанным упражнениям:
// так пропущенное упражнение уменьшает объём, но не искажает интенсивность.
// Число подходов журнал не хранит, поэтому берём его из плана.
export function planFact(client, scheme, rows, logs, plan, today = new Date()) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const own = logs.filter(inCycle(client));
  const now = weekInfo(client.start_date, today).week;
  const has = (v) => v !== null && v !== undefined && v !== '';
  const weeks = plan.weeks.map((w) => {
    const mine = own.filter((l) => l.week === w.week);
    // Неделя прошла без записей — это ноль, а не «нет данных», если журнал вообще ведут.
    if (!mine.length) return own.length && w.week < now && w.reps ? { reps: 0, pct: null } : null;
    const rir = rirOf(mesoInfo(client, scheme, w.meso).rir);
    let reps = 0, counted = 0, planTon = 0, factTon = 0, loaded = 0, free = 0, freeSets = 0;
    for (const l of mine) {
      const r = byId.get(l.plan_row_id) || rows.find((x) => x.meso === w.meso && x.workout === l.workout && x.name === l.name);
      const range = r && repRange(r.reps), p = r && planFor(r, w.week, client, scheme);
      if (!range || !p.sets) continue;
      const done = has(l.reps) ? Number(l.reps) : mid(range);
      counted += 1;
      reps += p.sets * done;
      if (r.name !== l.name) continue; // упражнение заменили: вес сравнивать не с чем
      const load = weekLoads(r)[wimOf(w.week) - 1];
      const goal = p.weight || (load && p.unload ? roundHalf(load * Number(client?.unload_factor ?? 0.9)) : load);
      if (goal) {
        if (!has(l.weight)) continue;
        const n = p.sets * mid(range);
        planTon += n * goal; factTon += n * Number(l.weight); loaded += p.sets;
      } else if (has(l.reps)) {
        // Веса в плане нет: сравниваем, насколько тяжёлым был подход, по повторам и запасу.
        free += p.sets * (estPct(done, has(l.rir) ? Number(l.rir) : rir) / estPct(mid(range), rir)); freeSets += p.sets;
      }
    }
    if (!counted) return null;
    const k = loaded + freeSets ? ((planTon ? (factTon / planTon) * loaded : 0) + free) / (loaded + freeSets) : null;
    return { reps: Math.round(reps), pct: k === null || w.pct === null ? null : Math.min(100, w.pct * k) };
  });
  // Итог только по законченным неделям: текущая ещё идёт.
  const past = plan.weeks.map((w, i) => ({ ...w, fact: weeks[i] })).filter((w) => w.week < now && w.fact && w.reps);
  const heavy = past.filter((w) => w.fact.pct !== null);
  return {
    weeks, any: weeks.some(Boolean), past: past.map((w) => w.week),
    volume: past.length ? past.reduce((s, w) => s + w.fact.reps, 0) / past.reduce((s, w) => s + w.reps, 0) : null,
    pct: heavy.length ? { plan: mean(heavy.map((w) => w.pct)), fact: mean(heavy.map((w) => w.fact.pct)) } : null,
    shift: heavy.length ? mean(heavy.map((w) => w.fact.pct / w.pct - 1)) : null,
    less: past.filter((w) => w.fact.reps < w.reps * 0.8).map((w) => w.week),
    lighter: heavy.filter((w) => w.fact.pct < w.pct * 0.95).map((w) => w.week),
  };
}

// ---------- Сводки для главной и «Журнала» ----------

// Сила с начала цикла: по убыванию изменения, со счётом растущих и падающих.
export function strengthSince(trends) {
  const rows = trends.filter((t) => t.change !== null).sort((a, b) => b.change - a.change);
  return { rows, up: rows.filter((t) => t.change > FLAT).length, down: rows.filter((t) => t.change < -FLAT).length };
}

// Посещаемость по неделям программы: сделано из плана и сколько уже пора было сделать.
export function planProgress(client, scheme, logs, today = new Date()) {
  const wi = weekInfo(client.start_date, today);
  const used = logs.some(inCycle(client));
  let done = 0, due = 0;
  const weeks = attendance(client, scheme, logs).map(({ week, plan, fact }) => {
    const now = wi.started && !wi.finished && week === wi.week;
    const past = wi.started && (wi.finished || week < wi.week);
    const ratio = plan ? Math.min(1, fact / plan) : fact ? 1 : 0;
    let state = now ? 'now' : 'next';
    // Пока журнал пуст совсем, это не «пропуски», а отсутствие данных.
    if (past) state = ratio >= 1 ? 'full' : ratio > 0 ? 'part' : plan && used ? 'miss' : 'blank';
    if (past || now) {
      const got = plan ? Math.min(fact, plan) : fact;
      let should = plan;
      // В текущей неделе пора было сделать только то, что стояло до сегодняшнего дня.
      if (now) should = Math.max(got, Math.min(plan, trainingDays(client, scheme, week).filter((d) => daysBetween(d, today) > 0).length));
      done += got; due += should;
    }
    return { week, plan, fact, ratio, state, unload: isUnload(client, scheme, week) };
  });
  return { ...wi, weeks, done, due };
}

// Календарная неделя по дням: кто отметился, у кого нет записи и кто впереди.
// entries: [{ client, scheme, rows, logs }], logs — записи текущего цикла.
export function weekBoard(entries, today = new Date()) {
  const monday = addDays(today, 1 - weekday(today));
  const now = isoDate(today);
  const days = Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), iso: isoDate(addDays(monday, i)), items: [] }));
  for (const { client, scheme, rows, logs } of entries) {
    const at = (date) => weekInfo(client.start_date, date);
    // Неделя программы начинается в день старта, поэтому календарная может задевать две.
    const weeks = new Set(days.map((d) => at(d.date)).filter((w) => w.started && !w.finished).map((w) => w.week));
    const open = new Set(); // плановые дни без записи
    for (const w of weeks) {
      const from = isoDate(weekStart(client.start_date, w)), to = isoDate(addDays(weekStart(client.start_date, w), 6));
      const planned = trainingDays(client, scheme, w).map(isoDate);
      const done = [...new Set(logs.filter((l) => l.date >= from && l.date <= to).map((l) => l.date))].sort();
      const left = planned.filter((d) => !done.includes(d));
      // Тренировка не в плановый день закрывает ближайший пустой плановый: это не пропуск.
      for (const extra of done.filter((d) => !planned.includes(d))) {
        if (!left.length) break;
        const gap = (d) => Math.abs(daysBetween(d, extra));
        left.splice(left.indexOf(left.reduce((a, b) => (gap(b) < gap(a) ? b : a))), 1);
      }
      left.forEach((d) => open.add(d));
    }
    let ahead = 0; // какая по очереди тренировка ждёт в этот день
    for (const day of days) {
      const mine = logs.filter((l) => l.date === day.iso);
      if (mine.length) {
        day.items.push({ client, status: 'done', week: mine[0].week, workout: [...new Set(mine.map((l) => l.workout).filter(Boolean))].join(', ') });
        continue;
      }
      if (!open.has(day.iso)) continue;
      const week = at(day.date).week;
      const wos = workoutsWithRows(rows, mesoOf(week));
      if (!wos.length) continue; // программы на этот блок нет — нечего и ждать
      if (day.iso < now) { day.items.push({ client, status: 'missed', week, workout: null }); continue; }
      const first = wos.indexOf(nextWorkout(rows, logs, mesoOf(week)));
      day.items.push({ client, status: day.iso === now ? 'today' : 'planned', week, workout: wos[(first + ahead++) % wos.length] });
    }
  }
  return days;
}

// Что тренеру сделать с клиентом в первую очередь. st — из clientStatus; чем меньше rank, тем срочнее.
export function nextStep(client, st, { hasProgram, sent }) {
  const find = (re) => st.alerts.find((a) => re.test(a.text));
  const setup = !hasProgram ? { tone: 'info', kind: 'program', text: 'Программа не составлена' }
    : !sent ? { tone: 'info', kind: 'send', text: 'Программа не отправлена клиенту' } : null;
  const parq = st.alerts.find((a) => a.kind === 'parq');
  const note = st.alerts.find((a) => a.kind === 'note');
  const idle = st.alerts.find((a) => a.tone === 'warn');
  const pain = find(/^Боль/), regress = find(/^Регресс/), noMeso = find(/^Нет программы на мезоцикл/), prep = find(/^Пора готовить/);
  // covers: строка под действием повторила бы его же словами.
  const step = (kind, text, tone, rank, from = null, covers = false) => ({ kind, text, tone, rank, from, covers });
  const main = parq ? step('parq', 'Получить допуск врача', 'bad', 0, parq, true)
    : pain ? step('pain', 'Разобрать боль', 'bad', 0, pain)
      : noMeso ? step('meso', `Составить мезоцикл ${st.meso}`, 'bad', 0, noMeso, true)
        : regress ? step('regress', 'Разобрать регресс', 'bad', 0, regress)
          : !hasProgram ? step('program', 'Составить программу', 'info', 2, setup, true)
            : !client.start_date ? step('date', 'Указать дату старта', 'info', 2, { text: 'Программа не начата' }, true)
              // Кто отмечает сам и не получил ссылку, молчит именно поэтому.
              : idle && selfLogs(client) && !sent ? step('send', 'Отправить программу', 'warn', 1, setup, true)
                : idle ? step('write', 'Написать клиенту', 'warn', 1, idle)
                  : note ? step('note', 'Прочитать комментарий', 'info', 1.5, note)
                    : !sent ? step('send', 'Отправить программу', 'info', 2, setup, true)
                      : prep ? step('prep', `Подготовить мезоцикл ${st.meso + 1}`, 'info', 2, prep, true)
                        : st.finished ? step('restart', 'Начать новый цикл', 'info', 2, find(/закончилась/), true)
                          : st.started ? step('ok', 'Всё по плану', 'good', 3) : step('wait', 'Ждём старта', 'good', 3);
  const all = [...(setup ? [setup] : []), ...st.alerts.filter((a) => a.tone !== 'muted')];
  const urgent = all.filter((a) => a.tone !== 'info' || a.kind === 'note');
  const lines = (urgent.length ? urgent : all).filter((a) => !(main.covers && a === main.from));
  return { ...main, lines };
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const DAYS_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
export const dayFull = (d) => DAYS_FULL[weekday(d) - 1];
export function fmtLong(d) { const x = toDate(d); return `${x.getDate()} ${MONTHS[x.getMonth()]}`; }
export function fmtRange(from, to) {
  const a = toDate(from), b = toDate(to);
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${fmtLong(b)}` : `${fmtLong(a)} – ${fmtLong(b)}`;
}

// ---------- Питание ----------
// Нормы из конспекта reference/08-nutrition.md и советов в схемах, расход по формуле Миффлина — Сан Жеора.
export const FOOD_GOALS = [
  { id: 'loss', label: 'Снижение веса', kcal: 0.85, protein: 1.8 },
  { id: 'keep', label: 'Поддержание', kcal: 1, protein: 1.6 },
  { id: 'gain', label: 'Набор массы', kcal: 1.1, protein: 1.8 },
];
export const FOOD_ACTIVITY = [['1.375', 'Низкая: 1–3 тренировки'], ['1.55', 'Средняя: 4–5 тренировок'], ['1.725', 'Высокая: 6–7 тренировок']];
export const FOOD_NUMBERS = [['kcal', 'Калории', 'ккал'], ['water', 'Вода', 'л'], ['protein', 'Белки', 'г'], ['fat', 'Жиры', 'г'], ['carbs', 'Углеводы', 'г']];

// Пока тренер не выбрал сам: цель по схеме и словам клиента, активность по числу тренировок в неделю.
export function foodDefaults(client, scheme, meso) {
  const n = client?.nutrition || {};
  const words = `${scheme?.name || ''} ${client?.goal || ''}`.toLowerCase();
  const guess = /похуд|сброс|сниж\S* вес|минус \d/.test(words) ? 'loss' : /набор|набрать|нараст/.test(words) ? 'gain' : 'keep';
  const per = Number(mesoInfo(client, scheme, meso).per_week) || 3;
  return { goal: n.goal || guess, activity: n.activity || (per > 5 ? '1.725' : per > 3 ? '1.55' : '1.375') };
}

// Норма на день или { error }: чего не хватает в анкете либо почему считать нельзя.
export function foodCalc({ sex, age, height, weight }, goalId, activity) {
  const miss = [!sex && 'пол', !age && 'возраст', !height && 'рост', !weight && 'вес'].filter(Boolean);
  if (miss.length) return { miss: true, error: `Для расчёта впиши в анкету: ${miss.join(', ')}.` };
  if (Number(age) < 18) return { error: 'Расчёт только для взрослых. До 18 лет норму подбирает врач.' };
  const m2 = (Number(height) / 100) ** 2;
  const w = Number(weight);
  if (goalId === 'loss' && w / m2 < 18.5) return { error: 'Вес уже ниже нормы. Снижать его можно только вместе с врачом.' };
  const goal = FOOD_GOALS.find((g) => g.id === goalId) || FOOD_GOALS[1];
  const rest = 10 * w + 6.25 * Number(height) - 5 * Number(age) + (sex === 'М' ? 5 : -161);
  const kcal = Math.round((rest * Number(activity) * goal.kcal) / 10) * 10;
  // Меньше 1200 ккал женщинам и 1500 мужчинам на снижении веса без врача не назначают.
  if (goalId === 'loss' && kcal < (sex === 'М' ? 1500 : 1200)) return { error: `Для снижения веса выходит ${kcal} ккал, это слишком мало. Выбери «Поддержание» или посоветуй клиенту врача.` };
  // При большом лишнем весе белок и вода от полного веса выходят завышенными: берём вес при ИМТ 30.
  const base = Math.min(w, 30 * m2);
  const protein = Math.round(base * goal.protein);
  const fat = Math.round((kcal * 0.3) / 9);
  return { kcal, water: Math.round(base * 0.3) / 10, protein, fat, carbs: Math.round((kcal - protein * 4 - fat * 9) / 4), base: base < w ? Math.round(base) : null };
}

// Калории и БЖУ правят по отдельности. Разошлись больше чем на 5% — вернёт, сколько ккал выходит по БЖУ.
export function foodGap(n) {
  if (![n.kcal, n.protein, n.fat, n.carbs].every((v) => Number(v) > 0)) return null;
  const sum = Math.round(n.protein * 4 + n.fat * 9 + n.carbs * 4);
  return Math.abs(sum - n.kcal) > n.kcal * 0.05 ? sum : null;
}

// Готовые советы читает клиент, поэтому на «вы», как вся его страница.
export function foodTips(goalId) {
  return ['Половина тарелки: овощи и зелень.', 'Белок в каждом приёме пищи.', ...({
    loss: ['Учитывайте перекусы и напитки.', 'Ешьте регулярно и следите за порциями.', 'Сладкое заменяйте фруктами и ягодами.'],
    keep: ['Учитывайте перекусы.', 'Ешьте регулярно и следите за порциями.'],
    gain: ['Сложные углеводы в каждом приёме пищи.', 'Перекусывайте белком с углеводами.', 'Добавьте полезные жиры: орехи, рыбу, растительное масло.'],
  }[goalId] || [])];
}

export const hasFood = (n) => !!n && (FOOD_NUMBERS.some(([k]) => n[k]) || !!String(n.text || '').trim());
