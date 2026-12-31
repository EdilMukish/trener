// Демо-режим: выдуманные клиенты в памяти браузера, без пароля и без базы.
// Тренер: /?demo   Клиент: /c/demo
// Ничего не сохраняется: после перезагрузки всё как было.
import { isoDate, weekSchedule, rowsFor, mesoOf, activeFlags } from './logic.js';
import { challenge, mateNames } from './game.js';
import { allPrep } from './prep.js';
import { libraryRow } from './library.js';
import { goalPoints } from './path.js';

let demoSeq = 0;
const demoId = (p) => `${p}-${(++demoSeq).toString(36)}-demo`;
const plusDays = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return x; };
const demoMonday = (k) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - k * 7); return d; };

async function demoSeeds() {
  const get = (f) => fetch(`/seed/${f}`).then((r) => r.json());
  const [lib, sch, wu] = await Promise.all([get('library.json'), get('schemes.json'), get('warmups.json')]);
  const exercises = lib.map((r, i) => ({ id: `ex-${i}`, ...libraryRow(r, i), video: null }));
  const schemes = sch.map(([name, fits, nutrition, unload_text, unload_weeks, meso], i) => ({
    id: `sc-${i}`, name, fits, nutrition, unload_text, unload_weeks, ord: i,
    meso: meso.map(([goal, per_week, days, steps, rir, reps_rest]) => ({ goal, per_week, days, steps, rir, reps_rest })),
  }));
  const warmups = wu.map(([kind, phase, name, dose, note], i) => ({ id: `wu-${i}`, kind, phase, name, dose, note, ord: i }));
  return { exercises, schemes, warmups };
}

// Программа из трёх тренировок: по 4 упражнения из библиотеки, подходящие к месту.
const DEMO_PLAN = {
  gym: [
    [['Приседания со штангой на спине', 'Приседания со штангой'], 3, '8–10', [40, 42.5, 45, 40]],
    [['Жим штанги лежа', 'Жим гантелей лежа'], 3, '8–10', [35, 37.5, 40, 35]],
    [['Тяга горизонтального блока', 'Тяга гантели'], 3, '10–12', [30, 32.5, 35, 30]],
    [['Планка классическая', 'Планка'], 3, '30 с', [null, null, null, null]],
  ],
  home: [
    [['Гоблет', 'Присед'], 3, '12–15', [12, 12, 14, 12]],
    [['Отжимания', 'Отжим'], 3, '10–12', [null, null, null, null]],
    [['Ягодичный мост', 'Мост'], 3, '12–15', [null, null, null, null]],
    [['Тяга гантели', 'Тяга резин', 'Тяга'], 3, '12', [10, 10, 12, 10]],
  ],
};

function demoPick(exercises, words, place) {
  const ok = (e) => (place === 'Зал' ? e.gym : e.home);
  for (const w of words) {
    const e = exercises.find((x) => ok(x) && x.name.toLowerCase().includes(w.toLowerCase()));
    if (e) return e;
  }
  return exercises.find(ok) || exercises[0];
}

function demoProgram(client, exercises, kind, place) {
  const rows = [];
  ['T1', 'T2', 'T3'].forEach((workout, wi) => {
    DEMO_PLAN[kind].forEach(([words, sets, reps, loads], k) => {
      const ex = demoPick(exercises, words, place);
      for (const meso of [1, 2]) {
        rows.push({
          id: demoId('r'), client_id: client.id, meso, workout, block: `${String.fromCharCode(65 + Math.floor(k / 2))}${(k % 2) + 1}`, ord: k,
          exercise_id: ex.id, name: ex.name, sets, reps, tempo: '3-1-1', rest: '90 с',
          loads: loads.map((x) => (x === null ? null : x + (meso - 1) * (kind === 'gym' ? 10 : 5))), note: null,
        });
      }
    });
  });
  return rows;
}

// Записи тренировок до сегодняшнего дня. trend: +1 растёт, -1 падает, 0 ровно.
function demoHistory(c, scheme, rows, weeksDone, opts = {}) {
  const logs = [];
  const now = new Date();
  for (let w = 1; w <= weeksDone; w++) {
    for (const s of weekSchedule(c, scheme, rows, w)) {
      if (s.date > now) continue;
      if (opts.skipAfter && s.date > opts.skipAfter) continue;
      for (const r of rowsFor(rows, mesoOf(w), s.workout)) {
        const base = r.loads[0];
        const fall = opts.regress && r.name === opts.regress && w >= weeksDone - 1;
        const weight = base === null ? null : w > 4 ? r.loads[(w - 1) % 4] : base + (fall ? 0 : Math.min(w - 1, 3) * 2.5);
        const reps = fall ? 6 - (w - (weeksDone - 2)) : r.reps.endsWith('с') ? 28 + w * 2 : 10 + (w % 2); // планка в секундах
        logs.push({
          id: demoId('l'), created_at: s.date.toISOString(), client_id: c.id, plan_row_id: r.id, name: r.name, week: w, workout: s.workout,
          date: isoDate(s.date), weight, reps, rir: fall ? 0 : base === null ? 3 : 2, pain: opts.pain && r.name === opts.pain && w === weeksDone ? 5 : 0,
          comment: fall && w === weeksDone ? 'Тяжело пошло, не выспался' : null, by_client: c.format !== 'gym',
        });
      }
    }
  }
  return logs;
}

export async function demoData() {
  const { exercises, schemes, warmups } = await demoSeeds();
  const scheme = schemes[0];
  const base = { cycle: 1, nutrition: {}, target: {}, team: null, team_ok: null, sex: null, age: null, height: null, weight: null, level: 'Новичок', contact: null, notes: null, archived: false, parq: [], consent_date: null, med_clearance: null, fms: {}, manual_flags: [], meso: [], weeks: [], places: {}, unload_factor: 0.9, unload_minus_sets: 1, equipment: null, share_token: null };
  const clients = [
    { ...base, id: demoId('c'), name: 'Айгерим Сапарова', age: 29, sex: 'Ж', level: 'Средний', goal: 'Сила и осанка', format: 'gym', scheme_id: scheme.id, start_date: isoDate(demoMonday(4)), share_token: 'demo' },
    { ...base, id: demoId('c'), name: 'Данияр Ахметов', age: 34, sex: 'М', goal: 'Минус 6 кг к лету', format: 'home', height: 178, weight: 89, nutrition: { goal: 'loss', activity: '1.375', kcal: 2150, protein: 161, fat: 72, carbs: 215, water: 2.7, text: 'Половина тарелки: овощи и зелень.\nБелок в каждом приёме пищи.\nУчитывайте перекусы и напитки.' }, equipment: 'Гантели 2×12 кг, резинки', scheme_id: scheme.id, start_date: isoDate(demoMonday(3)), fms: { 4: { l: 1, r: 2, pain: true } } },
    { ...base, id: demoId('c'), name: 'Мария Ким', age: 41, sex: 'Ж', goal: 'Спина без боли', format: 'home', equipment: 'Коврик, резинки', scheme_id: scheme.id, start_date: isoDate(demoMonday(2)) },
    { ...base, id: demoId('c'), name: 'Тимур Абенов', age: 25, sex: 'М', goal: 'Набор массы', format: 'gym', scheme_id: schemes[1]?.id || scheme.id, start_date: isoDate(plusDays(demoMonday(0), 7)) },
  ];
  const [a, d, m] = clients;
  const rowsA = demoProgram(a, exercises, 'gym', 'Зал');
  const rowsD = demoProgram(d, exercises, 'home', 'Дом');
  const rowsM = demoProgram(m, exercises, 'home', 'Дом');
  a.target = { cycle: 1, kind: 'lift', name: rowsA[0].name, value: 60, reps: 8, unit: 'Повторы' };
  d.target = { cycle: 1, kind: 'weight', value: 86 };
  // Вызов недели: группа собрана две недели назад, все согласились.
  for (const c of [a, d, m]) Object.assign(c, { team: 'demo-team', team_ok: isoDate(demoMonday(2)) });
  const logsA = demoHistory(a, scheme, rowsA, 5);
  logsA.filter((l) => l.name === a.target.name).pop().weight += 2.5; // на последней тренировке взят рекорд
  const logs = [
    ...logsA,
    ...demoHistory(d, scheme, rowsD, 4, { regress: rowsD[0].name, pain: rowsD[6].name }),
    ...demoHistory(m, scheme, rowsM, 3, { skipAfter: plusDays(new Date(), -12) }),
  ];
  const measurements = [0, 10, 20].map((k, i) => ({ id: demoId('m'), client_id: d.id, date: isoDate(plusDays(demoMonday(3), k)), weight: 92 - i * 1.4, waist: 101 - i * 1.5, hips: null, chest: null }));
  logs.sort((x, y) => y.date.localeCompare(x.date));
  return { clients, schemes, exercises, warmups, plan_rows: [...rowsA, ...rowsD, ...rowsM], logs, measurements, cycles: [], settings: { contact: '' } };
}

// Те же ответы, что даёт /api/data, только в памяти.
export function demoApi(getData) {
  return async (op, p) => {
    const data = getData();
    const merge = (table, row) => {
      const list = data[table] || [];
      const old = row.id ? list.find((x) => x.id === row.id) : null;
      return { ...(old || {}), ...row, id: row.id || demoId(table[0]) };
    };
    if (op === 'load') return demoData();
    if (op === 'save') return { row: merge(p.table, p.row) };
    if (op === 'saveMany') return { rows: p.rows.map((r) => merge(p.table, r)) };
    if (op === 'cycleStart') {
      const c = data.clients.find((x) => x.id === p.client_id);
      const old = data.plan_rows.filter((r) => r.client_id === c.id);
      const links = data.logs.filter((l) => l.client_id === c.id && l.plan_row_id).map((l) => [l.id, l.plan_row_id]);
      data.cycles.push({ client_id: c.id, n: c.cycle, start_date: c.start_date, scheme_id: c.scheme_id, meso: c.meso, client: { ...c }, rows: old, links });
      for (const l of data.logs) if (l.client_id === c.id) { l.cycle ||= c.cycle; l.plan_row_id = null; }
      data.plan_rows = [...data.plan_rows.filter((r) => r.client_id !== c.id), ...p.rows.map((r) => ({ ...r, id: demoId('p'), client_id: c.id, meso: 1 }))];
      Object.assign(c, { cycle: c.cycle + 1, start_date: p.start, meso: p.meso, places: p.places, weeks: [] });
      return { ok: true };
    }
    if (op === 'cycleUndo') {
      const c = data.clients.find((x) => x.id === p.client_id);
      const i = data.cycles.findIndex((x) => x.client_id === c.id && x.n === c.cycle - 1);
      const [was] = data.cycles.splice(i, 1);
      data.plan_rows = [...data.plan_rows.filter((r) => r.client_id !== c.id), ...was.rows];
      for (const [id, row] of was.links) { const l = data.logs.find((x) => x.id === id); if (l) l.plan_row_id = row; }
      Object.assign(c, was.client);
      return { ok: true };
    }
    if (op === 'log') {
      const old = data.logs.find((l) => l.plan_row_id === p.row.plan_row_id && l.date === p.row.date);
      const cycle = old?.cycle || data.clients.find((c) => c.id === p.row.client_id)?.cycle || 1;
      return { row: { ...(old || {}), ...p.row, cycle, id: old?.id || demoId('l') } };
    }
    if (op === 'delete') return { ok: true };
    if (op === 'team') {
      const team = p.ids.length ? p.team || demoId('t') : null;
      const rows = data.clients.filter((c) => p.ids.includes(c.id) ? c.team !== team || !c.team_ok : p.team && c.team === p.team)
        .map((c) => ({ ...c, ...(p.ids.includes(c.id) ? { team, team_ok: p.day } : { team: null, team_ok: null }) }));
      return { team, rows };
    }
    if (op === 'settings') return { settings: { contact: p.contact } };
    if (op === 'share') return { row: { ...data.clients.find((c) => c.id === p.client_id), share_token: 'demo' } };
    throw new Error('Неизвестная операция');
  };
}

// Страница клиента в демо: Данияр, тренируется дома и отмечает сам. Сегодняшней записи нет: её можно сделать самому.
export async function demoShare() {
  const all = await demoData();
  const c = all.clients[1];
  const scheme = all.schemes.find((s) => s.id === c.scheme_id);
  const { id: _id, scheme_id: _s, team, team_ok: _ok, name, ...client } = c;
  const today = isoDate(new Date()), mates = all.clients.filter((x) => x.team === team), names = mateNames(mates.map((x) => x.name));
  const week = challenge(mates.map((x) => ({ client: x, scheme: all.schemes.find((s) => s.id === x.scheme_id), rows: all.plan_rows.filter((r) => r.client_id === x.id),
    logs: all.logs.filter((l) => l.client_id === x.id && (x !== c || l.date < today)) })));
  return {
    client: { ...client, first_name: name.split(' ')[0], self_log: true },
    scheme: { meso: scheme.meso, unload_weeks: scheme.unload_weeks },
    rows: all.plan_rows.filter((r) => r.client_id === c.id).map(({ exercise_id, ...r }) => ({ ...r, video: null })),
    prep: allPrep(c, all.plan_rows.filter((r) => r.client_id === c.id), activeFlags(c), (r) => all.exercises.find((e) => e.id === r.exercise_id)),
    logs: all.logs.filter((l) => l.client_id === c.id && l.date < today),
    past: [],
    points: goalPoints(c.target, all.measurements.filter((m) => m.client_id === c.id), c.weight),
    base: null,
    team: { from: week.from, last: week.last, mates: week.mates.map((x, i) => ({ name: names[i], me: mates[i] === c, ...x })) },
  };
}
