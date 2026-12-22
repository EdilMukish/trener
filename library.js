// Библиотека упражнений: как читать seed/library.json и как обновлять уже заполненную базу.
// Строка файла: [название, паттерн, инвентарь, дом, площадка, зал, проще, сложнее, ограничение, уровень 1–3, номер обновления].
// Номер обновления стоит только у упражнений, которых не было в первой версии библиотеки.
export const libraryRow = ([name, pattern, equipment, home, outdoor, gym, regression, progression, flag, level], ord) => ({
  name, pattern, equipment, home: !!home, outdoor: !!outdoor, gym: !!gym,
  regression: regression || null, progression: progression || null, flag: flag || null, level: level || null, ord,
});

const same = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const FIELDS = ['name', 'home', 'outdoor', 'gym', 'regression', 'progression', 'flag', 'level'];

// Что поменять в базе тренера. fixes: [название, поле, было, стало].
//   add    — новые упражнения, которых в базе нет. Удалённые тренером старые не возвращаем.
//   change — уровень там, где он пуст, и правки там, где в базе осталось прежнее значение: своё тренер мог уже исправить.
export function libraryPatch(db, seed, fixes) {
  const names = new Set(db.map((e) => same(e.name)));
  const add = seed.flatMap((r, i) => (r[10] && !names.has(same(r[0])) ? [libraryRow(r, i)] : []));
  const levels = new Map(seed.map((r) => [same(r[0]), r[9]]));
  const todo = new Map();
  for (const f of fixes) todo.set(f[0], [...(todo.get(f[0]) || []), f]);

  const change = [];
  for (const e of db) {
    const next = { ...e };
    for (const [, field, was, now] of todo.get(e.name) || []) {
      const flag = typeof e[field] === 'boolean';
      if (flag ? e[field] !== !!was : (e[field] || '') !== was) continue;
      if (field === 'name' && names.has(same(now))) continue; // такое название уже занято
      next[field] = flag ? !!now : now || null;
    }
    next.level ??= levels.get(same(next.name)) ?? null;
    if (FIELDS.some((f) => next[f] !== e[f])) change.push(Object.fromEntries(['id', ...FIELDS].map((f) => [f, next[f] ?? null])));
  }
  return { add, change };
}
