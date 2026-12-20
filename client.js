// Страница клиента: неделя и тренировка на сегодня. Только чтение.
import {
  WEEKS, isoDate, fmtDay, toDate, weekInfo, mesoOf, wimOf, mesoInfo, weekMeta, planFor, fmtWeight,
  weekSchedule, rowsFor, workoutsWithRows, dayName, weekday, weekStart,
} from './logic.js';

const root = document.getElementById('cl');
const token = (location.pathname.match(/^\/c\/([A-Za-z0-9_-]+)/) || [])[1] || new URLSearchParams(location.search).get('k') || '';
const S = { tab: 'today', pick: null, weekView: null, data: null };

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const chip = (text, tone = '') => h('span', { class: `chip${tone ? ` chip--${tone}` : ''}`, text });
const placeOf = (c, meso, w) => (c.places?.[meso] || c.places?.[String(meso)] || {})[w] || 'Зал';

async function load() {
  if (!token) return fail('Ссылка неполная. Попросите тренера прислать её ещё раз.');
  try {
    const r = await fetch(`/api/share?k=${encodeURIComponent(token)}`, { cache: 'no-store' });
    const data = await r.json();
    if (!r.ok) return fail(data.error || 'Не получилось открыть программу');
    S.data = data;
    render();
  } catch {
    fail('Нет связи. Проверьте интернет и обновите страницу.');
  }
}

function fail(msg) {
  root.replaceChildren(h('div', { class: 'mark' }, 'ТРЕНЕР', h('i')), h('p', { class: 'cl__hello', text: 'Программа не открылась' }), h('p', { class: 'muted', text: msg }));
}

// Какая тренировка сегодня: по дням из схемы. Если сегодня отдых — ближайшая следующая.
function todayPlan(c, scheme, rows, now) {
  const wi = weekInfo(c.start_date, now);
  if (!wi.started || wi.finished) return { wi, item: null };
  const sched = weekSchedule(c, scheme, rows, wi.week);
  const t = isoDate(now);
  const exact = sched.find((s) => isoDate(s.date) === t);
  if (exact) return { wi, week: wi.week, item: exact, isToday: true };
  const next = sched.find((s) => isoDate(s.date) > t);
  if (next) return { wi, week: wi.week, item: next, isToday: false };
  if (wi.week < WEEKS) {
    const nsched = weekSchedule(c, scheme, rows, wi.week + 1);
    if (nsched[0]) return { wi, week: wi.week + 1, item: nsched[0], isToday: false };
  }
  return { wi, week: wi.week, item: null };
}

function render() {
  const { client: c, scheme, rows, warmups } = S.data;
  const now = new Date();
  const wi = weekInfo(c.start_date, now);
  const tabs = h('nav', { class: 'tabs', role: 'tablist' },
    [['today', 'Сегодня'], ['week', 'Неделя']].map(([id, t]) => h('button', { class: `tab${S.tab === id ? ' is-active' : ''}`, role: 'tab', text: t, onclick: () => { S.tab = id; render(); } })));

  let body;
  if (!c.start_date || !rows.length) body = h('div', { class: 'empty', text: 'Тренер ещё готовит программу. Загляните чуть позже.' });
  else if (!wi.started) body = h('div', { class: 'empty', text: `Программа начнётся ${fmtDay(c.start_date)}.` });
  else if (wi.finished) body = h('div', { class: 'empty', text: '12 недель программы позади. Тренер скоро пришлёт следующий план.' });
  else body = S.tab === 'today' ? viewToday(c, scheme, rows, warmups, now) : viewWeek(c, scheme, rows, now);

  root.replaceChildren(
    h('div', { class: 'top' }, h('div', { class: 'mark' }, 'ТРЕНЕР', h('i')),
      wi.started && !wi.finished ? chip(`Неделя ${wi.week} из ${WEEKS}`) : null),
    h('h1', { class: 'cl__hello', text: `Привет, ${c.first_name}` }),
    tabs, body);
}

function exerciseCard(r, week, c, scheme) {
  const p = planFor(r, week, c, scheme);
  return h('div', { class: 'ex-card' },
    r.block ? h('div', { class: 'ex-card__block', text: r.block }) : null,
    h('div', { class: 'ex-card__name', text: r.name }),
    h('div', { class: 'ex-card__plan' },
      p.sets ? chip(`${p.sets} × ${p.reps || '—'}`) : (p.reps ? chip(p.reps) : null),
      p.weight !== null ? chip(fmtWeight(p.weight), 'good') : null,
      p.tempo ? chip(`темп ${p.tempo}`, 'muted') : null,
      p.rest ? chip(`отдых ${/\D/.test(p.rest) ? p.rest : `${p.rest} с`}`, 'muted') : null),
    r.note ? h('div', { class: 'ex-card__note', text: r.note }) : null,
    r.video && /^https?:\/\//.test(r.video) ? h('div', { style: 'margin-top:8px' }, h('a', { href: r.video, target: '_blank', rel: 'noopener noreferrer', text: 'Видео техники' })) : null);
}

function wuList(items) {
  return items.map((w) => h('div', { class: 'wu' }, h('span', {}, h('b', { text: w.name })), h('span', { class: 'muted num', text: w.dose || '' }),
    w.note ? h('span', { class: 'wu__note', text: [w.phase, w.note].filter(Boolean).join(' · ') }) : null));
}

function viewToday(c, scheme, rows, warmups, now) {
  const tp = todayPlan(c, scheme, rows, now);
  let week = tp.week || tp.wi.week;
  const meso = mesoOf(week);
  const wos = workoutsWithRows(rows, meso);
  let workout = S.pick || tp.item?.workout || wos[0];
  if (!wos.includes(workout)) workout = wos[0];
  const meta = weekMeta(c, scheme, week);
  const info = mesoInfo(c, scheme, meso);
  const list = rowsFor(rows, meso, workout);

  let head;
  if (S.pick && S.pick !== tp.item?.workout) head = `Тренировка ${workout}`;
  else if (tp.item && tp.isToday) head = `Сегодня · ${workout}`;
  else if (tp.item) head = `Сегодня отдых. Следующая: ${dayName(weekday(tp.item.date))} ${fmtDay(tp.item.date)} · ${workout}`;
  else head = `Тренировка ${workout}`;

  return h('div', {},
    h('div', { class: 'row', style: 'margin-bottom:10px' },
      h('div', { class: 'seg' }, wos.map((w) => h('button', { class: w === workout ? 'is-active' : '', text: w, onclick: () => { S.pick = w; render(); } })))),
    h('h2', { class: 'h2', style: 'margin:6px 0 6px;text-transform:none', text: head }),
    h('div', { class: 'row', style: 'margin-bottom:6px' },
      chip(placeOf(c, meso, workout)),
      info.rir ? chip(`Запас ${info.rir} повт.`, 'muted') : null,
      meta.type === 'Разгрузка' ? chip('Разгрузочная неделя: вес легче', 'info') : null),
    meta.comment ? h('div', { class: 'note-box' }, h('div', { class: 'small muted', text: 'Комментарий тренера' }), meta.comment) : null,
    h('p', { class: 'muted small', text: `Заканчивайте подход, когда в запасе остаётся ${info.rir || '2–3'} повт. Сеты чередуйте: A1–A2, затем B1–B2, затем C1–C2. Боль — стоп и напишите тренеру.` }),
    warmups.some((w) => w.kind === 'warmup') ? h('div', {}, h('h3', { class: 'h2', style: 'margin:18px 0 4px', text: 'Разминка' }), wuList(warmups.filter((w) => w.kind === 'warmup'))) : null,
    h('h3', { class: 'h2', style: 'margin:22px 0 10px', text: 'Основная часть' }),
    list.map((r) => exerciseCard(r, week, c, scheme)),
    warmups.some((w) => w.kind === 'cooldown') ? h('div', {}, h('h3', { class: 'h2', style: 'margin:22px 0 4px', text: 'Заминка' }), wuList(warmups.filter((w) => w.kind === 'cooldown'))) : null);
}

function viewWeek(c, scheme, rows, now) {
  const wi = weekInfo(c.start_date, now);
  const week = S.weekView || wi.week;
  const meso = mesoOf(week);
  const sched = weekSchedule(c, scheme, rows, week);
  const meta = weekMeta(c, scheme, week);
  const info = mesoInfo(c, scheme, meso);
  const t = isoDate(now);
  const days = sched.length ? sched : workoutsWithRows(rows, meso).map((w) => ({ workout: w, date: null }));
  return h('div', {},
    h('div', { class: 'row', style: 'margin-bottom:10px' },
      h('button', { class: 'btn btn--small', text: '←', 'aria-label': 'Прошлая неделя', disabled: week <= 1, onclick: () => { S.weekView = week - 1; render(); } }),
      h('b', { style: 'flex:1;text-align:center', text: `Неделя ${week} · с ${fmtDay(weekStart(c.start_date, week))}` }),
      h('button', { class: 'btn btn--small', text: '→', 'aria-label': 'Следующая неделя', disabled: week >= WEEKS, onclick: () => { S.weekView = week + 1; render(); } })),
    h('div', { class: 'row', style: 'margin-bottom:10px' },
      info.days ? chip(info.days) : null,
      info.steps ? chip(`${info.steps} шагов в день`, 'muted') : null,
      meta.type === 'Разгрузка' ? chip('Разгрузочная неделя', 'info') : null),
    info.goal ? h('p', { class: 'muted small', text: info.goal }) : null,
    meta.comment ? h('div', { class: 'note-box' }, h('div', { class: 'small muted', text: 'Комментарий тренера' }), meta.comment) : null,
    days.map((d) => {
      const list = rowsFor(rows, meso, d.workout);
      const isToday = d.date && isoDate(d.date) === t;
      return h('details', { class: `day${isToday ? ' is-today' : ''}`, open: isToday || null },
        h('summary', { class: 'day__head' },
          h('span', { class: 'day__title', text: `${d.date ? `${dayName(weekday(d.date))} ${fmtDay(d.date)} · ` : ''}${d.workout}` }),
          h('span', { class: 'muted small', text: `${placeOf(c, meso, d.workout)} · ${list.length} упр.` })),
        h('div', { style: 'margin-top:10px' }, list.map((r) => {
          const p = planFor(r, week, c, scheme);
          return h('div', { class: 'wu' }, h('span', {}, r.block ? h('b', { text: `${r.block} ` }) : null, r.name),
            h('span', { class: 'num muted', text: `${p.sets ? `${p.sets}×${p.reps}` : p.reps}${p.weight !== null ? ` · ${fmtWeight(p.weight)}` : ''}` }));
        })),
        h('button', { class: 'btn btn--small', style: 'margin-top:10px', text: 'Открыть тренировку', onclick: () => { S.pick = d.workout; S.tab = 'today'; render(); window.scrollTo(0, 0); } }));
    }));
}

load();
