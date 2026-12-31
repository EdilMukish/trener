// /api/share?k=… — страница клиента по его личной ссылке.
// GET: программа, недели и недавние результаты (без анкеты и данных о здоровье).
// POST: клиент, который тренируется не в зале, сам отмечает результаты своей тренировки.
import { send, fail, sb, sbAll, readBody, HttpError } from './_lib.js';
import { activeFlags, selfLogs, FOOD_NUMBERS } from '../logic.js';
import { allPrep } from '../prep.js';
import { goalOf, goalPoints, bestSets } from '../path.js';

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
  // Нужны только здесь и в ответ клиенту не попадают: flags для разминки, вес из анкеты для цели по весу.
  return { ...only(CLIENT_FIELDS)(found[0]), flags: activeFlags(found[0]), anketaWeight: found[0].weight };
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
    // Серия и карта недель считаются с начала программы, а она может идти дольше двух месяцев.
    const from = [isoDaysAgo(60), c.start_date || ''].filter(Boolean).sort()[0];
    const [schemes, rows, logs, older, measured] = await Promise.all([
      c.scheme_id ? sb(`schemes?id=eq.${c.scheme_id}&select=meso,unload_weeks`) : [],
      sb(`plan_rows?client_id=eq.${c.id}&select=id,meso,workout,block,ord,exercise_id,name,sets,reps,tempo,rest,loads,note&order=ord.asc`),
      sb(`logs?client_id=eq.${c.id}&date=gte.${from}&select=*&order=date.desc`),
      // Рекорд сравниваем со всей историей, но клиенту уходят только лучшие прежние подходы.
      sbAll(`logs?client_id=eq.${c.id}&date=lt.${from}&select=name,date,weight,reps,rir,pain&order=date.asc,id.asc`),
      // Замеры клиент видит, только когда по ним поставлена цель, и только эту цифру.
      ['weight', 'waist'].includes(goal?.kind) ? sb(`measurements?client_id=eq.${c.id}&select=date,${goal.kind}&order=date.asc`) : [],
    ]);
    const contact = await sb('settings?select=contact').then((r) => r[0]?.contact, () => null); // не задан или таблицы ещё нет
    const exIds = [...new Set(rows.map((r) => r.exercise_id).filter(Boolean))];
    const ex = exIds.length ? await sb(`exercises?id=in.(${exIds.join(',')})&select=id,video,pattern,equipment`) : [];
    const video = Object.fromEntries(ex.filter((e) => e.video).map((e) => [e.id, e.video]));
    const exById = Object.fromEntries(ex.map((e) => [e.id, e]));
    const { id, scheme_id, name, flags, anketaWeight, ...client } = c;
    send(res, 200, {
      client: { ...client, target: goal, nutrition: only(FOOD_FIELDS)(client.nutrition || {}), first_name: String(name || '').split(/\s+/)[0], self_log: selfLogs(c) },
      scheme: schemes[0] || null,
      rows: rows.map(({ exercise_id, ...r }) => ({ ...r, video: video[exercise_id] || null })),
      prep: allPrep(c, rows, flags, (r) => exById[r.exercise_id]),
      // Телефон или @имя тренера для кнопки «Написать тренеру». Не задано — клиент сам выберет чат.
      trainer: String(contact || process.env.TRAINER_CONTACT || '').trim(),
      logs: logs.map(only(LOG_FIELDS)),
      past: bestSets(older).map(only(PAST_FIELDS)),
      points: goalPoints(goal, measured, anketaWeight),
    });
  } catch (e) {
    fail(res, e);
  }
}
