// GET /api/report — данные для разбора клиентов вне кабинета. Только чтение.
// Вход по отдельному ключу: переменная Vercel REPORT_KEY, заголовок «Authorization: Bearer <ключ>».
// Пока ключ не задан, адрес выключен. Фамилии, контакты, ссылки и номера из базы наружу не уходят.
import { timingSafeEqual } from 'node:crypto';
import { send, fail, sb, sbAll, env, HttpError } from './_lib.js';
import {
  isoDate, toDate, addDays, weekInfo, mesoOf, inCycle, isPlaceholder, isUnload, formatOf, shortName, known,
  exerciseTrends, attendance, clientStatus, nextStep, fmsResult, activeFlags, levelName, levelNum, FOOD_NUMBERS,
} from '../logic.js';
import { goalOf, goalTitle, goalPoints, goalState } from '../path.js';

// Счётчика попыток нет, поэтому короткий ключ, который можно подобрать, не принимаем.
const MIN_KEY = 20;

function checkKey(req) {
  const want = Buffer.from(env('REPORT_KEY'));
  if (!want.length) throw new HttpError(404, 'Отчёт выключен: задай REPORT_KEY в Vercel и сделай Redeploy.');
  if (want.length < MIN_KEY) throw new HttpError(500, `REPORT_KEY короче ${MIN_KEY} знаков. Задай длиннее в Vercel и сделай Redeploy.`);
  const got = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim());
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(401, 'Ключ не подошёл.');
}

// Клиент подписан инициалами. Номер у совпавших идёт по порядку заведения, вместе с архивом, чтобы подпись не менялась.
function labels(clients) {
  const seen = new Map();
  return new Map(clients.map((c) => {
    const key = String(c.name || '').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';
    seen.set(key, (seen.get(key) || 0) + 1);
    return [c.id, seen.get(key) > 1 ? `${key} ${seen.get(key)}` : key];
  }));
}

// Цели, заметки и комментарии пишут свободным текстом: вырезаем имена клиентов, телефоны, почту, ники и ссылки.
function scrubber(clients) {
  const words = clients.flatMap((c) => String(c.name || '').split(/[^\p{L}]+/u));
  const stems = [...new Set(words.filter((w) => w.length >= 3).map((w) => (w.length > 3 ? w.replace(/[аяьй]$/iu, '') : w)))];
  // «Ли», «Ан» ищем только с большой буквы, иначе пропадут обычные слова.
  const short = [...new Set(words.filter((w) => w.length === 2).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()))];
  const surnames = short.length ? new RegExp(`(?<!\\p{L})(?:${short.join('|')})(?!\\p{L})`, 'gu') : null;
  // Имя в другом падеже отличается только окончанием.
  const names = stems.length ? new RegExp(`(?<!\\p{L})(?:${stems.join('|')})(?:а|я|ы|и|у|ю|е|ой|ей|ом|ем)?(?!\\p{L})`, 'giu') : null;
  return (text, n = 300) => {
    let s = String(text ?? '').replace(/\s+/g, ' ').trim()
      .replace(/(?:https?:\/\/|www\.)\S+|(?<![\p{L}\d@.])[a-z\d-]+\.(?:com|ru|kz|me|net|org)\/\S*/giu, '[ссылка]')
      .replace(/[\p{L}\d._+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu, '[почта]')
      .replace(/@[\w.]{3,}/g, '[ник]')
      // С «+» — в любой записи, без него — цифры подряд или группами 3-3-2-2: ряд весов «80 82 84 86» не телефон.
      .replace(/\+\d(?:[\s().-]*\d){8,}|(?<![\d.,])(?:[78][\s(-]{0,3})?\d{3}[\s)-]{0,3}\d{3}[\s-]{0,2}\d{2}[\s-]{0,2}\d{2}(?!\d)|\d{10,}/g, '[телефон]');
    if (names) s = s.replace(names, '[имя]');
    if (surnames) s = s.replace(surnames, '[имя]');
    return s.slice(0, n) || undefined;
  };
}

const set = (p) => `нед ${p.week}${p.deload ? ' (разгрузка)' : ''}: ${p.weight ? `${p.weight}×` : ''}${p.reps}${known(p.rir) ? `, запас ${p.rir}` : ''}`;

// Один клиент так, как его видит кабинет: расчёты те же, что на главной и в журнале.
function digest(c, { scheme, rows, logs, measured, today, scrub }) {
  const mine = rows.filter((r) => !isPlaceholder(r)), cycle = logs.filter(inCycle(c)), wi = weekInfo(c.start_date, today);
  const st = clientStatus(c, scheme, logs, today, mine);
  const step = nextStep(c, st, { hasProgram: mine.length > 0, sent: !!c.share_token || logs.some((l) => l.by_client) });
  const fms = fmsResult(c.fms), goal = goalOf(c);
  const reach = goal && goalState(c, goal, logs, goalPoints(goal, measured, c.weight));
  return {
    rank: step.rank,
    data: {
      sex: c.sex || undefined, age: c.age || undefined, height: c.height || undefined, weight: c.weight || undefined,
      level: levelName(levelNum(c.level)) || undefined, format: formatOf(c).label, equipment: scrub(c.equipment),
      goal: scrub(c.goal, 200), notes: scrub(c.notes),
      goal_12_weeks: goal ? { what: goalTitle(goal), from: reach.from, now: reach.now, to: reach.to, reached: reach.reached } : undefined,
      week: !c.start_date ? 'нет даты старта' : !wi.started ? `старт ${c.start_date}` : wi.finished ? '12 недель закончились' : `неделя ${wi.week} из 12, мезоцикл ${wi.meso}`,
      // Комментарии идут отдельно и целиком: в строке на главной они обрезаны, и кусок номера не вырезать.
      to_do: step.text, alerts: st.alerts.filter((a) => a.tone !== 'muted' && a.kind !== 'note').map((a) => a.text),
      flags: activeFlags(c),
      // Сумму даём только за все тесты: часть из них выглядела бы как провал.
      fms: fms.total === null ? undefined : {
        total: fms.complete ? fms.total : undefined, done: `${fms.rows.filter((x) => x.score !== null).length} из ${fms.rows.length}`,
        weak: fms.rows.filter((x) => x.pain || x.asym || (x.score !== null && x.score <= 1)).map((x) => `${x.name.split(' (')[0]}: ${x.score}${x.asym ? `, слабее ${x.asym}` : ''}${x.pain ? ', боль' : ''}`),
      },
      last_training: st.lastDate || undefined, days_since: st.daysSince ?? undefined,
      // Сделано и запланировано тренировок по неделям программы, начиная с первой.
      attendance: attendance(c, scheme, logs).filter((a) => a.week <= wi.week && a.plan).map((a) => `${a.fact}/${a.plan}`).join(' ') || undefined,
      exercises: exerciseTrends(cycle, (w) => isUnload(c, scheme, w)).map((t) => ({
        name: shortName(t.name), change_pct: t.change === null ? undefined : Math.round(t.change * 100), trend: t.trend || undefined,
        regress: t.regress ? t.why : undefined, last: t.pts.slice(-4).map(set),
      })),
      pains: logs.filter((l) => Number(l.pain) >= 1).slice(0, 8).map((l) => ({ date: l.date, exercise: shortName(l.name), pain: Number(l.pain), comment: scrub(l.comment) })),
      client_comments: cycle.filter((l) => l.by_client && l.comment).slice(0, 5).map((l) => ({ date: l.date, exercise: shortName(l.name), text: scrub(l.comment) })),
      measurements: measured.slice(-6).map(({ date, weight, waist, hips, chest }) => ({ date, weight, waist, hips, chest })),
      nutrition: c.nutrition?.kcal ? Object.fromEntries(FOOD_NUMBERS.map(([k]) => [k, c.nutrition[k] ?? undefined])) : undefined,
      program: mine.filter((r) => r.meso === mesoOf(Math.max(1, wi.week))).map((r) => `${r.workout} ${r.block || ''} ${shortName(r.name)} ${r.sets || ''}×${r.reps || ''}`.replace(/\s+/g, ' ')),
    },
  };
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') return send(res, 405, { error: 'Только GET' });
    checkKey(req);
    // День тренера: сервер живёт по UTC и в понедельник ночью показал бы прошлую неделю.
    const asked = new URL(req.url, 'http://x').searchParams.get('d') || '';
    const ago = (n) => isoDate(addDays(new Date(), -n));
    const today = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= ago(1) && asked <= ago(-1) ? toDate(asked) : new Date();
    const [clients, schemes, rows, logs, measurements] = await Promise.all([
      sbAll('clients?select=*&order=created_at.asc,id.asc'),
      sb('schemes?select=*&order=ord.asc'),
      sbAll('plan_rows?select=*&order=ord.asc,id.asc'),
      sbAll('logs?select=*&order=date.desc,id.asc'),
      sbAll('measurements?select=*&order=date.asc,id.asc'),
    ]);
    const who = labels(clients), scrub = scrubber(clients);
    const of = (list, id) => list.filter((x) => x.client_id === id);
    // Сначала те, кем заняться в первую очередь, как на главной.
    const out = clients.filter((c) => !c.archived).map((c) => {
      const { rank, data } = digest(c, {
        scheme: schemes.find((s) => s.id === c.scheme_id) || null, rows: of(rows, c.id), logs: of(logs, c.id), measured: of(measurements, c.id), today, scrub,
      });
      return { rank, data: { who: who.get(c.id), ...data } };
    }).sort((a, b) => a.rank - b.rank || a.data.who.localeCompare(b.data.who, 'ru'));
    return send(res, 200, { day: isoDate(today), clients: out.map((x) => x.data) });
  } catch (e) { fail(res, e); }
}
