// POST /api/ai — ИИ-помощник тренера (Claude). Вход по тому же паролю, что и /api/data.
// Нужны переменные Vercel: ANTHROPIC_API_KEY (обязательно), AI_MODEL (по умолчанию claude-sonnet-5-5;
// другая модель должна поддерживать structured outputs и effort).
import { send, fail, checkPassword, readBody, sb, need, HttpError } from './_lib.js';
import { placeOk, levelNum, levelName } from '../logic.js';

const SYSTEM = `Ты помощник фитнес-тренера. Пиши по-русски, коротко и по делу, без воды.
Ты не врач и не ставишь диагнозы: всё, что ты предлагаешь, это ориентир для тренера, решение принимает он.
При боли в движении предлагай исключить это движение, а если боль не проходит, направлять клиента к врачу.
Данные клиента обезличены. Не придумывай данные, которых нет в контексте.`;

// schema — ответ строго JSON по этой схеме (structured outputs): принудительный tool_choice модели 5.5 не принимают.
// Thinking у них включён и входит в max_tokens; effort low, чтобы уложиться в 60 секунд функции Vercel.
async function claude({ system = SYSTEM, messages, schema, max_tokens }) {
  const output_config = { effort: 'low' };
  if (schema) output_config.format = { type: 'json_schema', schema };
  const body = { model: process.env.AI_MODEL || 'claude-sonnet-5-5', max_tokens, system, messages, output_config };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': need('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = data?.error?.message || `Ошибка ${r.status}`;
    // Кончились деньги на счёте ключа: повтор не поможет, поэтому говорим, что сделать (402 кабинет показывает как есть).
    if (data?.error?.type === 'billing_error' || /credit balance/i.test(msg)) throw new HttpError(402, 'На счёте Anthropic закончились деньги. Пополни баланс на platform.claude.com и повтори.');
    throw new HttpError(r.status === 401 ? 500 : 502, r.status === 401 ? 'Ключ ANTHROPIC_API_KEY не подошёл. Проверь его в Vercel.' : `ИИ: ${msg}`);
  }
  if (data.stop_reason === 'refusal') throw new HttpError(502, 'ИИ: модель отказалась отвечать (refusal)');
  // Перед ответом могут идти блоки thinking, поэтому берём только текст.
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  try {
    if (schema) return JSON.parse(text);
    if (text) return text;
  } catch { /* обрезанный JSON */ }
  throw new HttpError(502, `ИИ: пустой или обрезанный ответ (${data.stop_reason})`);
}

const trim = (v, n = 4000) => (typeof v === 'string' ? v.slice(0, n) : v);
const json = (o) => JSON.stringify(o);

const library = () => sb('exercises?select=*&order=ord.asc,name.asc');
const libLine = (e) => [e.name, e.pattern || '', e.equipment || '', levelName(e.level)].join(' | ');
// Что вообще можно предлагать: место, ограничения и уровень. Уровень клиента не указан — берём до среднего.
const clientLevel = (ctx) => levelNum(ctx.client?.level) || 2;
const suits = (e, places, flags, level) => places.some((p) => placeOk(e, p)) && !(e.flag && flags.includes(e.flag)) && (e.level || 1) <= level;

// ---------- Программа на мезоцикл ----------
const PROGRAM_SCHEMA = {
  type: 'object',
  properties: {
    rationale: { type: 'string', description: 'Коротко, 2–4 предложения: логика программы и на что обратить внимание' },
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          workout: { type: 'string', description: 'T1, T2, T3 или T4' },
          block: { type: 'string', description: 'A1, A2, B1, B2, C1, C2 (пары чередующихся сетов)' },
          name: { type: 'string', description: 'Название упражнения ТОЧНО как в библиотеке' },
          sets: { type: 'integer' },
          reps: { type: 'string', description: 'например 10–12, 8, 30 с' },
          tempo: { type: 'string' },
          rest: { type: 'string' },
          note: { type: 'string', description: 'Короткая подсказка по технике или пусто' },
        },
        required: ['workout', 'block', 'name', 'sets', 'reps'],
        additionalProperties: false,
      },
    },
  },
  required: ['rows', 'rationale'],
  additionalProperties: false,
};

async function opProgram(ctx, wishes) {
  const lib = await library();
  const flags = ctx.flags || [];
  const places = ctx.places || {};
  const allowed = new Map(lib.map((e) => [e.name, e]));
  const perWeek = Math.min(4, Math.max(1, Number(ctx.meso?.per_week) || 3));
  const placeAt = (w) => places[w] || ctx.defaultPlace || 'Зал';
  const where = [...new Set(Array.from({ length: perWeek }, (_, i) => placeAt(`T${i + 1}`)))];
  const level = clientLevel(ctx);
  const fit = lib.filter((e) => suits(e, where, flags, level));
  // Места в строке нужны, только если тренировки проходят в разных.
  const line = (e) => (where.length > 1 ? `${libLine(e)} | ${where.filter((p) => placeOk(e, p)).join(', ')}` : libLine(e));
  const user = `Составь программу одного мезоцикла (4 недели).

Клиент: ${json(ctx.client)}
Активные ограничения: ${flags.join(', ') || 'нет'}
FMS: ${json(ctx.fms)}
Мезоцикл: ${json(ctx.meso)}
Тренировок в неделю: ${perWeek} (T1…T${perWeek}). Место тренировок: ${json(places)}
Уже есть в этом мезоцикле: ${(ctx.existing || []).join('; ') || 'ничего'}
Предыдущие мезоциклы (для преемственности): ${(ctx.previous || []).join('; ') || 'нет'}
Пожелания тренера: ${trim(wishes, 800) || 'нет'}

Правила:
- Названия упражнений бери ТОЛЬКО из библиотеки ниже, символ в символ.
- В библиотеке уже оставлено только то, что подходит клиенту по уровню, ограничениям и месту. При низком балле FMS бери варианты попроще.
- Дома и на площадке опирайся на инвентарь клиента (equipment). Если он не указан, бери упражнения с весом тела, на площадке ещё турник, брусья и скамью.
- Формат: чередующиеся пары A1–A2, B1–B2, C1–C2; в тренировке 4–6 упражнений. Закрой основные паттерны за неделю: присед, тазовое, жим, тяга, кор.
- Подходы 2–4, повторы и отдых по цели мезоцикла, темп в виде 3-1-1-0 или пусто.

Библиотека (название | паттерн | оборудование | уровень${where.length > 1 ? ' | где' : ''}):
${fit.map(line).join('\n')}`;
  const out = await claude({ messages: [{ role: 'user', content: user }], schema: PROGRAM_SCHEMA, max_tokens: 8000 });
  const dropped = [];
  const ok = new Set(Array.from({ length: perWeek }, (_, i) => `T${i + 1}`));
  const rows = [];
  for (const r of out.rows || []) {
    const ex = allowed.get(r.name);
    if (!ex) { dropped.push(`${r.name}: нет в библиотеке`); continue; }
    if (!ok.has(r.workout)) { dropped.push(`${r.name}: лишняя тренировка ${r.workout}`); continue; }
    if (ex.flag && flags.includes(ex.flag)) { dropped.push(`${r.name}: ограничение ${ex.flag}`); continue; }
    const place = placeAt(r.workout);
    if (!placeOk(ex, place)) { dropped.push(`${r.name}: не подходит для места «${place}»`); continue; }
    if ((ex.level || 1) > level) { dropped.push(`${r.name}: выше уровня клиента`); continue; }
    rows.push({ workout: r.workout, block: String(r.block || '').toUpperCase().slice(0, 2), name: r.name, sets: Number(r.sets) || 3, reps: String(r.reps ?? ''), tempo: r.tempo || '', rest: r.rest || '', note: r.note || '' });
  }
  return { rows, dropped, rationale: out.rationale || '' };
}

// ---------- Замена упражнения ----------
const SWAP_SCHEMA = {
  type: 'object',
  properties: {
    options: { type: 'array', items: { type: 'object', properties: { name: { type: 'string', description: 'Название ТОЧНО как в списке кандидатов' }, why: { type: 'string', description: 'Одно короткое предложение' } }, required: ['name', 'why'], additionalProperties: false } },
  },
  required: ['options'],
  additionalProperties: false,
};

async function opSwap(ctx) {
  const lib = await library();
  const cur = lib.find((e) => e.name === ctx.row?.name);
  const flags = ctx.flags || [];
  const used = new Set(ctx.used || []);
  let cands = lib.filter((e) => e.name !== ctx.row?.name && !used.has(e.name) && suits(e, [ctx.place], flags, clientLevel(ctx)));
  // У вписанного вручную упражнения паттерн берём из строки программы.
  const pattern = cur?.pattern || ctx.row?.pattern;
  const same = cands.filter((e) => e.pattern === pattern);
  if (same.length >= 3) cands = same;
  if (!cands.length) return { options: [] };
  const user = `Подбери до 3 замен для упражнения «${ctx.row?.name}»${cur?.level ? ` (уровень: ${levelName(cur.level)})` : ''}, ${ctx.row?.sets}×${ctx.row?.reps}, тренировка ${ctx.row?.workout}.
Причина замены: ${trim(ctx.reason, 400) || 'не указана'}
Клиент: ${json(ctx.client)}. Ограничения: ${flags.join(', ') || 'нет'}. Место: ${ctx.place}.
Что уже есть в тренировке (не дублируй): ${(ctx.used || []).join('; ')}
Дома и на площадке учитывай инвентарь клиента (equipment).
Кандидаты (название | паттерн | оборудование | уровень):
${cands.map(libLine).join('\n')}`;
  const out = await claude({ messages: [{ role: 'user', content: user }], schema: SWAP_SCHEMA, max_tokens: 2000 });
  const names = new Set(cands.map((e) => e.name));
  return { options: (out.options || []).filter((o) => names.has(o.name)).slice(0, 3) };
}

// ---------- Разбор прогресса и чат ----------
async function opReview(ctx) {
  const user = `Разбери прогресс клиента для тренера. Данные:
${json(ctx)}

Формат ответа: обычный текст без markdown-разметки (без **, #, таблиц). Три короткие секции с заголовками строкой: «Что растёт», «На что обратить внимание», «Что изменить в следующем мезоцикле». В каждой 2–4 пункта через «— ». Опирайся только на данные; если данных мало, так и скажи.`;
  return { text: await claude({ messages: [{ role: 'user', content: user }], max_tokens: 3000 }) };
}

async function opChat(ctx, messages) {
  const msgs = (messages || []).slice(-12).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: trim(m.content, 3000) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new HttpError(400, 'Нет вопроса');
  const system = `${SYSTEM}\nНиже контекст по клиенту. Отвечай на вопросы тренера по нему; если ответа в данных нет, скажи об этом.\nКонтекст: ${json(ctx)}\nОтвет: обычный текст без markdown-разметки, до 150 слов, если не просили подробнее.`;
  return { text: await claude({ system, messages: msgs, max_tokens: 2000 }) };
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Только POST' });
    checkPassword(req);
    const body = await readBody(req);
    const ctx = body.ctx || {};
    if (json(ctx).length > 60000) throw new HttpError(413, 'Слишком много данных для ИИ');
    if (body.op === 'program') return send(res, 200, await opProgram(ctx, body.wishes));
    if (body.op === 'swap') return send(res, 200, await opSwap(ctx));
    if (body.op === 'review') return send(res, 200, await opReview(ctx));
    if (body.op === 'chat') return send(res, 200, await opChat(ctx, body.messages));
    throw new HttpError(400, 'Неизвестная операция');
  } catch (e) { fail(res, e); }
}
