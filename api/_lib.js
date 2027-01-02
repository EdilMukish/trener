// Общие помощники для серверных функций (файлы с "_" Vercel не делает адресами).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { libraryRow, libraryPatch } from '../library.js';

export const VERSION = 'v77'; // менять вместе с APP_VERSION в app.js

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const body = JSON.stringify(data);
  // Ответ функции на Vercel ограничен 4,5 МБ, а журнал растёт: перед этим потолком ответ сжимаем.
  if (Buffer.byteLength(body) > 3_000_000 && /\bgzip\b/.test(res.req?.headers['accept-encoding'] || '')) {
    res.setHeader('Content-Encoding', 'gzip');
    return res.end(gzipSync(body));
  }
  res.end(body);
}

export function env(name) {
  return (process.env[name] || process.env[name.toLowerCase()] || '').trim();
}
export function need(name) {
  const v = env(name);
  if (!v) throw new HttpError(500, `В Vercel не задан ${name}. Добавь его в Environment Variables и сделай Redeploy.`);
  return v;
}

export class HttpError extends Error {
  constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
}

// Вход тренера: пароль APP_PASSWORD из настроек Vercel.
export function checkPassword(req) {
  const expected = Buffer.from(need('APP_PASSWORD'));
  const got = Buffer.from(String(req.headers['x-app-password'] || '').trim());
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) throw new HttpError(401, 'Пароль не подошёл. Проверь раскладку и введи ещё раз.');
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new HttpError(400, 'Неверный запрос'); }
}

export function token() {
  return randomBytes(18).toString('base64url');
}

// ---------- Supabase REST без SDK ----------
function sbUrl() {
  const raw = need('SUPABASE_URL');
  try {
    return new URL(raw.startsWith('http') ? raw : `https://${raw}`).origin;
  } catch {
    throw new HttpError(500, 'SUPABASE_URL должен выглядеть так: https://xxxx.supabase.co');
  }
}

export async function sb(path, init = {}) {
  const key = need('SUPABASE_SECRET_KEY');
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation', ...init.headers };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // старые ключи service_role
  const url = `${sbUrl()}/rest/v1/${path}`;
  const r = await fetch(url, { ...init, headers });
  const text = await r.text();
  if (!r.ok) {
    const u = new URL(url);
    let msg = text, code = '';
    try { const j = JSON.parse(text); msg = j.message || text; code = j.code || ''; if (j.code === 'PGRST204' || j.code === '42703') msg = 'В базе нет нового поля. Выполни файл schema.sql в Supabase → SQL Editor ещё раз.'; if (j.code === '42P01' || j.code === 'PGRST205') msg = 'В Supabase нет таблиц. Выполни schema.sql в SQL Editor.'; if (j.code === 'PGRST202') msg = 'В базе нет новой функции. Выполни файл schema.sql в Supabase → SQL Editor ещё раз.'; if (j.code === 'P0001') throw new HttpError(409, j.message); } catch (e) { if (e instanceof HttpError) throw e; /* иначе текст как есть */ }
    throw new HttpError(502, `Supabase ${r.status} (${u.pathname}): ${msg}`, code);
  }
  return text ? JSON.parse(text) : null;
}

// Supabase отдаёт за один запрос не больше Max rows (по умолчанию 1000), поэтому растущие таблицы читаем частями.
// Читаем до пустой части: так не важно, какой предел стоит в настройках. Сортировка в path должна быть однозначной.
export async function sbAll(path) {
  const out = [];
  for (;;) {
    const part = await sb(`${path}&limit=1000&offset=${out.length}`);
    if (!part.length) return out;
    out.push(...part);
  }
}

// ---------- Первичное заполнение из «Мастер-шаблона» ----------
function seedFile(name) {
  return JSON.parse(readFileSync(join(process.cwd(), 'seed', name), 'utf8'));
}

export async function ensureSeed() {
  const [ex, sc, wu, lib] = await Promise.all([
    sb('exercises?select=id&limit=1'),
    sb('schemes?select=id&limit=1'),
    sb('warmups?select=id&limit=1'),
    libraryDone ? LIBRARY : libraryVersion(),
  ]);
  const jobs = [];
  if (!ex.length) {
    const rows = seedFile('library.json').map((r, i) => {
      const { level, ...row } = libraryRow(r, i);
      return lib === null ? row : { ...row, level };
    });
    jobs.push(sb('exercises', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } }));
  }
  if (!sc.length) {
    const rows = seedFile('schemes.json').map(([name, fits, nutrition, unload_text, unload_weeks, meso], i) => ({
      name, fits, nutrition, unload_text, unload_weeks, ord: i,
      meso: meso.map(([goal, per_week, days, steps, rir, reps_rest]) => ({ goal, per_week, days, steps, rir, reps_rest })),
    }));
    jobs.push(sb('schemes', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } }));
  }
  if (!wu.length) {
    const rows = seedFile('warmups.json').map(([kind, phase, name, dose, note], i) => ({ kind, phase, name, dose, note, ord: i }));
    jobs.push(sb('warmups', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } }));
  }
  await Promise.all(jobs);
  if (ex.length) await fixPatterns();
  // Кабинет открывается, даже если библиотека не обновилась: попробуем при следующем входе.
  if (lib >= LIBRARY) libraryDone = true;
  else if (lib !== null) await updateLibrary().catch((e) => console.error('Библиотека не обновилась:', e.message));
  return jobs.length > 0;
}

// ---------- Обновление библиотеки в уже заполненной базе ----------
// Один раз на номер LIBRARY, отметка хранится в settings.library. Что и как меняется — в library.js.
const LIBRARY = 2;
let libraryDone = false;
// null — полей для уровней в базе ещё нет: schema.sql не выполняли после обновления.
function libraryVersion() {
  return sb('settings?select=library&id=eq.1').then((r) => r[0]?.library || 0, (e) => {
    if (['PGRST205', '42P01', '42703', 'PGRST204'].includes(e.code)) return null;
    throw e;
  });
}
async function updateLibrary() {
  const { add, change } = libraryPatch(await sb('exercises?select=*'), seedFile('library.json'), seedFile('library-fixes.json'));
  const upsert = (key, how, rows) => sb(`exercises?on_conflict=${key}`, { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: `return=minimal,resolution=${how}` } });
  if (change.length) await upsert('id', 'merge-duplicates', change);
  if (add.length) await upsert('name', 'ignore-duplicates', add);
  await sb('settings?on_conflict=id', { method: 'POST', body: JSON.stringify({ id: 1, library: LIBRARY }), headers: { Prefer: 'return=minimal,resolution=merge-duplicates' } });
  libraryDone = true;
}

// Исправления паттернов в уже заполненной библиотеке: [название, был, стал].
// Меняем только строки со старым паттерном, ручные правки тренера не трогаем. Раз на запуск функции.
let patternsFixed = false;
async function fixPatterns() {
  if (patternsFixed) return;
  const fixes = seedFile('pattern-fixes.json');
  const from = [...new Set(fixes.map(([, was]) => was))];
  const rows = await sb(`exercises?select=id,name,pattern&pattern=in.(${encodeURIComponent(from.map((x) => `"${x}"`).join(','))})`);
  const todo = rows.flatMap((r) => {
    const f = fixes.find(([name, was]) => name === r.name && was === r.pattern);
    return f ? [[r.id, f[2]]] : [];
  });
  await Promise.all(todo.map(([id, pattern]) => sb(`exercises?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ pattern }), headers: { Prefer: 'return=minimal' } })));
  patternsFixed = true;
}

export function fail(res, e) {
  const status = e instanceof HttpError ? e.status : 500;
  send(res, status, { error: e.message || 'Ошибка сервера' });
}
