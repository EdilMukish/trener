// POST /api/data — всё, что делает тренер. Вход по паролю (заголовок x-app-password).
import { send, fail, checkPassword, readBody, sb, sbAll, ensureSeed, token, HttpError } from './_lib.js';
import { trainerContact } from '../logic.js';

// Какие поля можно менять в каждой таблице.
const TABLES = {
  clients: ['name', 'sex', 'age', 'height', 'weight', 'level', 'goal', 'contact', 'notes', 'format', 'equipment', 'archived', 'parq', 'consent_date', 'med_clearance', 'fms', 'manual_flags', 'scheme_id', 'start_date', 'meso', 'weeks', 'places', 'unload_factor', 'unload_minus_sets', 'nutrition', 'target'],
  plan_rows: ['client_id', 'meso', 'workout', 'block', 'ord', 'exercise_id', 'name', 'sets', 'reps', 'tempo', 'rest', 'loads', 'note'],
  logs: ['client_id', 'plan_row_id', 'name', 'week', 'workout', 'date', 'weight', 'reps', 'rir', 'pain', 'comment'],
  measurements: ['client_id', 'date', 'weight', 'waist', 'hips', 'chest'],
  exercises: ['name', 'pattern', 'equipment', 'home', 'outdoor', 'gym', 'regression', 'progression', 'flag', 'level', 'video', 'notes', 'ord'],
  schemes: ['name', 'fits', 'nutrition', 'unload_text', 'unload_weeks', 'meso', 'ord'],
  warmups: ['kind', 'phase', 'name', 'dose', 'note', 'ord'],
};

const UUID = /^[0-9a-f-]{36}$/i;

function pick(table, row) {
  const cols = TABLES[table];
  if (!cols) throw new HttpError(400, 'Неизвестная таблица');
  const out = {};
  for (const c of cols) if (c in row) out[c] = row[c] === '' ? null : row[c];
  return out;
}
function idOf(id) {
  if (!UUID.test(String(id || ''))) throw new HttpError(400, 'Неверный id');
  return id;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Только POST' });
    checkPassword(req);
    const body = await readBody(req);
    const { op } = body;

    if (op === 'load') {
      await ensureSeed();
      const [clients, schemes, exercises, warmups, plan_rows, logs, measurements] = await Promise.all([
        sbAll('clients?select=*&order=name.asc,id.asc'),
        sb('schemes?select=*&order=ord.asc'),
        sb('exercises?select=*&order=ord.asc,name.asc'),
        sb('warmups?select=*&order=ord.asc'),
        sbAll('plan_rows?select=*&order=ord.asc,id.asc'),
        sbAll('logs?select=*&order=date.desc,id.asc'),
        sbAll('measurements?select=*&order=date.asc,id.asc'),
      ]);
      // Таблицы настроек нет, пока не выполнен новый schema.sql: кабинет должен открываться и так.
      const settings = await sb('settings?select=contact').then((r) => ({ contact: r[0]?.contact || '' }), (e) => { if (/нет таблиц/.test(e.message)) return null; throw e; });
      return send(res, 200, { clients, schemes, exercises, warmups, plan_rows, logs, measurements, settings });
    }

    if (op === 'save') {
      const { table, row } = body;
      const data = pick(table, row || {});
      if (row?.id) {
        const out = await sb(`${table}?id=eq.${idOf(row.id)}`, { method: 'PATCH', body: JSON.stringify(data) });
        if (!out?.length) throw new HttpError(404, 'Запись не найдена');
        return send(res, 200, { row: out[0] });
      }
      const out = await sb(table, { method: 'POST', body: JSON.stringify(data) });
      return send(res, 200, { row: out[0] });
    }

    if (op === 'saveMany') {
      const { table, rows } = body;
      if (!Array.isArray(rows) || !rows.length) return send(res, 200, { rows: [] });
      const out = [];
      for (const r of rows) {
        const data = pick(table, r);
        if (r.id) out.push(...await sb(`${table}?id=eq.${idOf(r.id)}`, { method: 'PATCH', body: JSON.stringify(data) }));
        else out.push(...await sb(table, { method: 'POST', body: JSON.stringify(data) }));
      }
      return send(res, 200, { rows: out });
    }

    // Запись результата: одна строка на упражнение и день, повторная запись обновляет её.
    if (op === 'log') {
      const data = pick('logs', body.row || {});
      if (!data.client_id || !data.week || !data.name) throw new HttpError(400, 'Не хватает данных записи');
      const q = data.plan_row_id ? 'logs?on_conflict=plan_row_id,date' : 'logs';
      const out = await sb(q, { method: 'POST', body: JSON.stringify(data), headers: { Prefer: 'return=representation,resolution=merge-duplicates' } });
      return send(res, 200, { row: out[0] });
    }

    if (op === 'delete') {
      const { table, id } = body;
      if (!TABLES[table]) throw new HttpError(400, 'Неизвестная таблица');
      await sb(`${table}?id=eq.${idOf(id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return send(res, 200, { ok: true });
    }

    // Новый цикл и возврат прошлого: всё делает функция в базе, одной операцией.
    if (op === 'cycleStart') {
      const { start, from, meso, places, rows } = body;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(start || ''))) throw new HttpError(400, 'Укажи дату старта');
      if (!Number.isInteger(from) || !Array.isArray(rows) || !rows.length || rows.length > 200 || !Array.isArray(meso)) throw new HttpError(400, 'Не хватает данных для нового цикла');
      await sb('rpc/start_cycle', { method: 'POST', body: JSON.stringify({ p_client: idOf(body.client_id), p_from: from, p_start: start, p_meso: meso, p_places: places || {}, p_rows: rows.map((r) => pick('plan_rows', r)) }) });
      return send(res, 200, { ok: true });
    }
    if (op === 'cycleUndo') {
      if (!Number.isInteger(body.cycle)) throw new HttpError(400, 'Не хватает данных');
      await sb('rpc/undo_cycle', { method: 'POST', body: JSON.stringify({ p_client: idOf(body.client_id), p_cycle: body.cycle }) });
      return send(res, 200, { ok: true });
    }

    if (op === 'settings') {
      const contact = trainerContact(body.contact);
      if (contact === null) throw new HttpError(400, 'Впиши телефон или @имя в Telegram');
      await sb('settings?on_conflict=id', { method: 'POST', body: JSON.stringify({ id: 1, contact: contact || null }), headers: { Prefer: 'return=representation,resolution=merge-duplicates' } });
      return send(res, 200, { settings: { contact } });
    }

    // Ссылка для клиента: создать или выпустить новую (старая перестанет работать).
    if (op === 'share') {
      const out = await sb(`clients?id=eq.${idOf(body.client_id)}`, { method: 'PATCH', body: JSON.stringify({ share_token: token() }) });
      return send(res, 200, { row: out[0] });
    }

    return send(res, 400, { error: 'Неизвестная операция' });
  } catch (e) {
    fail(res, e);
  }
}
