// /api/share?k=… — страница клиента по его личной ссылке.
// GET: программа, недели и недавние результаты (без анкеты и данных о здоровье).
// POST: клиент, который тренируется не в зале, сам отмечает результаты своей тренировки.
import { send, fail, sb, sbAll, readBody, HttpError } from './_lib.js';
import { activeFlags, selfLogs, isPlaceholder, isoDate, addDays, FOOD_NUMBERS } from '../logic.js';
import { allPrep } from '../prep.js';
import { goalOf, goalPoints, bestSets } from '../path.js';
import { pastTally, challenge, mondayOf, mateNames, TEAM_MIN } from '../game.js';

const UUID = /^[0-9a-f-]{36}$/i;
// Что из карточки нужно странице клиента: анкета и здоровье наружу не уходят.
// Питание тренер пишет для клиента: уходят норма и советы, без цели и активности из расчёта.
const CLIENT_FIELDS = ['id', 'name', 'format', 'equipment', 'start_date', 'scheme_id', 'meso', 'weeks', 'places', 'unload_factor', 'unload_minus_sets', 'cycle', 'nutrition', 'target'];
const LOG_FIELDS = ['plan_row_id', 'name', 'date', 'week', 'workout', 'weight', 'reps', 'rir', 'pain', 'comment', 'cycle'];
const PAST_FIELDS = ['name', 'date', 'weight', 'reps', 'rir'];
const FOOD_FIELDS = [...FOOD_NUMBERS.map(([k]) => k), 'text'];
const only = (fields) => (row) => Object.fromEntries(fields.filter((k) => k in row).map((k) => [k, row[k]]));

async function clientByToken(k) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) throw new HttpError(404, 'Ссылка не найдена или больше не работает. Попросите у тренера новую.');
  const found = await sb(`clients?share_token=eq.${k}&archived=is.false&select=*`);
  if (!found[0]) throw new HttpError(404, 'Ссылка не найдена или больше не работает. Попросите у тренера новую.');
  // Нужны только здесь и в ответ клиенту не попадают: flags для разминки, вес из анкеты для цели по весу, номер группы.
  const c = found[0];
  return { ...only(CLIENT_FIELDS)(c), flags: activeFlags(c), anketaWeight: c.weight, team: c.team_ok ? c.team : null };
}

// Вызов недели: у каждого участника только имя, сколько тренировок сделано и сколько в плане.
// Номера, ссылки, фамилии, веса, упражнения и здоровье других наружу не уходят.
async function teamWeek(c, today) {
  if (!c.team) return null;
  const found = await sb(`clients?team=eq.${c.team}&team_ok=not.is.null&archived=is.false&select=id,name,start_date,scheme_id,meso,team_ok&order=name.asc,id.asc`);
  if (found.length < TEAM_MIN) return null;
  const who = `client_id=in.(${found.map((x) => x.id).join(',')})`;
  const [schemes, rows, logs] = await Promise.all([
    sb('schemes?select=id,meso'),
    sb(`plan_rows?${who}&select=client_id,meso,workout,name`),
    sb(`logs?${who}&date=gte.${isoDate(addDays(mondayOf(today), -7))}&select=client_id,date,workout`),
  ]);
  const own = (list, id) => list.filter((x) => x.client_id === id);
  const t = challenge(found.map((x) => ({ client: x, scheme: schemes.find((s) => s.id === x.scheme_id), rows: own(rows, x.id).filter((r) => !isPlaceholder(r)), logs: own(logs, x.id) })), today);
  const names = mateNames(found.map((x) => x.name));
  return { from: t.from, last: t.last, mates: t.mates.map((m, i) => ({ name: names[i], me: found[i].id === c.id, done: m.done, plan: m.plan })) };
}

function isoDaysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

function num(v, min, max) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, 'Похоже на опечатку в числах. Проверьте вес, повторы, запас и боль.');
  return n;
}

// «Запас» и «Боль» в базе целые числа: «1,5» база не примет.
function whole(v) {
  const n = num(v, 0, 10);
  if (n !== null && !Number.isInteger(n)) throw new HttpError(400, 'Запас и боль записываются целыми числами от 0 до 10, например 2');
  return n;
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');

    if (req.method === 'POST') {
      const body = await readBody(req);
      const c = await clientByToken(String(body.k || ''));
      if (!selfLogs(c)) throw new HttpError(403, 'Результаты записывает тренер на тренировке. Если тренируетесь сами, напишите ему.');
      const items = (Array.isArray(body.rows) ? body.rows.slice(0, 20) : [])
        // Пустую строку не пишем: она стёрла бы уже сохранённый результат за этот день.
        .filter((it) => ['weight', 'reps', 'rir', 'pain', 'comment'].some((k) => it?.[k] !== undefined && it[k] !== null && it[k] !== ''));
      if (!items.length) throw new HttpError(400, 'Нечего сохранять: впишите повторы хотя бы в одном упражнении');
      const date = String(body.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < isoDaysAgo(8) || date > isoDaysAgo(-2)) throw new HttpError(400, 'Дату можно выбрать только за последнюю неделю');
      const week = num(body.week, 1, 12);
      if (!week) throw new HttpError(400, 'Тренер обновил программу. Обновите страницу, введённое сохранится.');
      const ids = items.map((r) => r.plan_row_id).filter((id) => UUID.test(String(id)));
      if (ids.length !== items.length) throw new HttpError(400, 'Тренер обновил программу. Обновите страницу, введённое сохранится.');
      const own = await sb(`plan_rows?client_id=eq.${c.id}&id=in.(${ids.join(',')})&select=id,name,workout`);
      const byId = Object.fromEntries(own.map((r) => [r.id, r]));
      // Сначала проверяем все строки, потом пишем: ошибка в третьей не должна оставить записанными первые две.
      const records = items.map((it) => {
        const row = byId[it.plan_row_id];
        if (!row) throw new HttpError(400, 'Тренер обновил программу. Обновите страницу, введённое сохранится.');
        return {
          client_id: c.id, plan_row_id: row.id, name: row.name, workout: row.workout, week, date,
          weight: num(it.weight, 0, 500), reps: num(it.reps, 0, 500), rir: whole(it.rir), pain: whole(it.pain),
          comment: it.comment ? String(it.comment).slice(0, 500) : null, by_client: true,
        };
      });
      const out = [];
      for (const data of records) {
        const saved = await sb('logs?on_conflict=plan_row_id,date', { method: 'POST', body: JSON.stringify(data), headers: { Prefer: 'return=representation,resolution=merge-duplicates' } });
        out.push(saved[0]);
      }
      return send(res, 200, { saved: out.length, logs: out.map(only(LOG_FIELDS)) });
    }

    const c = await clientByToken(String(url.searchParams.get('k') || ''));
    const goal = goalOf(c);
    // Серия, карта недель и очки считаются по всему нынешнему циклу, даже если дату старта потом передвинули.
    // Поля cycle нет, пока не выполнен новый schema.sql: тогда берём записи только по дате.
    const from = [isoDaysAgo(60), c.start_date || ''].filter(Boolean).sort()[0], n = c.cycle;
    // Сегодня по часам клиента: сервер живёт по UTC и в понедельник ночью показал бы прошлую неделю.
    const day = String(url.searchParams.get('d') || ''), near = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= isoDaysAgo(1) && day <= isoDaysAgo(-1);
    const [schemes, rows, logs, older, measured, cycles, team] = await Promise.all([
      n > 1 ? sb('schemes?select=id,meso,unload_weeks') : c.scheme_id ? sb(`schemes?id=eq.${c.scheme_id}&select=id,meso,unload_weeks`) : [],
      sb(`plan_rows?client_id=eq.${c.id}&select=id,meso,workout,block,ord,exercise_id,name,sets,reps,tempo,rest,loads,note&order=ord.asc`),
      sb(`logs?client_id=eq.${c.id}&${n ? `or=(date.gte.${from},cycle.eq.${n})` : `date=gte.${from}`}&select=*&order=date.desc`),
      // Рекорд сравниваем со всей историей, но клиенту уходят только лучшие прежние подходы.
      n === 1 ? [] : sbAll(`logs?client_id=eq.${c.id}&date=lt.${from}${n ? `&cycle=neq.${n}` : ''}&select=name,date,weight,reps,rir,pain${n ? ',week,workout,cycle' : ''}&order=date.asc,id.asc`),
      // Замеры клиент видит, только когда по ним поставлена цель, и только эту цифру.
      ['weight', 'waist'].includes(goal?.kind) ? sb(`measurements?client_id=eq.${c.id}&select=date,${goal.kind}&order=date.asc`) : [],
      n > 1 ? sb(`cycles?client_id=eq.${c.id}&select=n,start_date:snapshot->>start_date,scheme_id:snapshot->>scheme_id,meso:snapshot->meso`).catch(() => []) : [],
      // Группа не загрузилась: своя программа важнее, страница открывается без вызова.
      teamWeek(c, near ? day : isoDaysAgo(0)).catch((e) => { console.error('Вызов недели не загрузился:', e.message); return null; }),
    ]);
    const scheme = schemes.find((s) => s.id === c.scheme_id);
    const contact = await sb('settings?select=contact').then((r) => r[0]?.contact, () => null); // не задан или таблицы ещё нет
    const exIds = [...new Set(rows.map((r) => r.exercise_id).filter(Boolean))];
    const ex = exIds.length ? await sb(`exercises?id=in.(${exIds.join(',')})&select=id,video,pattern,equipment`) : [];
    const video = Object.fromEntries(ex.filter((e) => e.video).map((e) => [e.id, e.video]));
    const exById = Object.fromEntries(ex.map((e) => [e.id, e]));
    const { id, scheme_id, name, flags, anketaWeight, team: _team, ...client } = c;
    send(res, 200, {
      client: { ...client, target: goal, nutrition: only(FOOD_FIELDS)(client.nutrition || {}), first_name: String(name || '').split(/\s+/)[0], self_log: selfLogs(c) },
      scheme: scheme ? { meso: scheme.meso, unload_weeks: scheme.unload_weeks } : null,
      rows: rows.map(({ exercise_id, ...r }) => ({ ...r, video: video[exercise_id] || null })),
      prep: allPrep(c, rows, flags, (r) => exById[r.exercise_id]),
      // Телефон или @имя тренера для кнопки «Написать тренеру». Не задано — клиент сам выберет чат.
      trainer: String(contact || process.env.TRAINER_CONTACT || '').trim(),
      logs: logs.map(only(LOG_FIELDS)),
      past: bestSets(older).map(only(PAST_FIELDS)),
      points: goalPoints(goal, measured, anketaWeight),
      base: pastTally({ client: c, schemes, logs: [...older, ...logs], cycles }), // очки и значки прошлых циклов, только числа
      team,
    });
  } catch (e) {
    fail(res, e);
  }
}
