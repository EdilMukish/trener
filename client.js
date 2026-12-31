// Страница клиента: неделя и тренировка на сегодня. Только чтение.
import {
  WEEKS, isoDate, fmtDay, toDate, weekInfo, mesoOf, wimOf, mesoInfo, weekMeta, planFor, fmtWeight,
  weekPlan, trainingDays, nextWorkout, addDays, rowsFor, workoutsWithRows, dayName, weekday, placeOf, targetReps, weightHint, isPlaceholder, inCycle, repsUnit, FOOD_NUMBERS, hasFood,
} from './logic.js';
import { demoShare } from './demo.js';
import { runTour } from './tour.js';
import { smooth } from './motion.js';
import { nameEn, nameRu, youtubeSearch } from './names-en.js';
// iOS Safari включает :active только если на странице есть touchstart
document.addEventListener('touchstart', () => {}, { passive: true });

const root = document.getElementById('cl');
const token = (location.pathname.match(/^\/c\/([A-Za-z0-9_-]+)/) || [])[1] || new URLSearchParams(location.search).get('k') || '';
// date — за какой день клиент отмечает тренировку; null значит сегодня.
const S = { tab: 'today', pick: null, date: null, data: null, drafts: {}, planWeight: {}, saving: false };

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
const chip = (text, tone = '') => (!tone || tone === 'muted' || tone === 'strong'
  // Обычная подпись — серый текст; пилюля только у статусов, где цвет что-то значит.
  ? h('span', { class: `meta${tone === 'strong' ? ' meta--strong' : ''}`, text })
  : h('span', { class: `chip chip--${tone}`, text }));

async function load() {
  if (!token) return fail('Ссылка неполная. Попросите тренера прислать её ещё раз.');
  if (token === 'demo') {
    S.data = await demoShare();
    root.before(h('div', { class: 'demo-bar' }, h('span', { text: 'Демо: так клиент видит свою программу. Ничего не сохраняется.' })));
    return render();
  }
  try {
    const r = await fetch(`/api/share?k=${encodeURIComponent(token)}`, { cache: 'no-store' });
    const data = await r.json();
    if (!r.ok) return fail(r.status >= 500 ? 'Сервер сейчас не отвечает. Обновите страницу через минуту.' : (data.error || 'Обновите страницу через минуту.'));
    S.data = data;
    render();
  } catch {
    fail('Нет связи. Проверьте интернет и обновите страницу.');
  }
}

function fail(msg) {
  root.replaceChildren(h('div', { class: 'mark' }, h('span', { class: 'mark__lanes', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), 'trainee'), h('p', { class: 'cl__hello', text: 'Программа не открылась' }), h('p', { class: 'muted', text: msg }));
}

// Какая тренировка сегодня: по дням из схемы. Если сегодня отдых — ближайшая следующая.
function todayPlan(c, scheme, rows, now) {
  const wi = weekInfo(c.start_date, now);
  if (!wi.started || wi.finished) return { wi, item: null };
  const logs = curLogs();
  const t = isoDate(now);
  const plan = weekPlan(c, scheme, rows, wi.week, logs, now);
  const here = (x) => x.date && isoDate(x.date) === t;
  // Уже отмечали сегодня — это та же тренировка; иначе следующая по очереди.
  if (plan.some((x) => x.done && here(x))) return { wi, week: wi.week, item: { date: now, workout: nextWorkout(rows, logs, mesoOf(wi.week), t) }, isToday: true };
  const next = plan.find((x) => !x.done && x.date);
  if (next) return { wi, week: wi.week, item: next, isToday: here(next) };
  if (wi.week < WEEKS) {
    const [date] = trainingDays(c, scheme, wi.week + 1);
    if (date) return { wi, week: wi.week + 1, item: { date, workout: nextWorkout(rows, logs, mesoOf(wi.week + 1)) }, isToday: false };
  }
  return { wi, week: wi.week, item: null };
}

// Черновики записей: введённое не теряется при смене вкладки, перерисовке и перезагрузке.
// Хранятся 3 дня, стираются после сохранения или по «Сбросить».
const DRAFT_TTL = 3 * 864e5;
function draftGet(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key) || 'null');
    if (!d || Date.now() - d.at > DRAFT_TTL) { localStorage.removeItem(key); return null; }
    return d;
  } catch { return null; }
}
function draftPut(key, rows) {
  const has = Object.values(rows).some((d) => d.weight !== '' || d.reps !== '' || d.rir !== '' || d.pain !== '' || d.comment);
  try { has ? localStorage.setItem(key, JSON.stringify({ at: Date.now(), rows })) : localStorage.removeItem(key); } catch {}
}
function draftDrop(key) { try { localStorage.removeItem(key); } catch {} }
function draftAgo(at) {
  const m = Math.round((Date.now() - at) / 6e4);
  return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : 'вчера или раньше';
}
// Назад можно выбрать неделю: сервер принимает столько же. Забытая открытой вкладка возвращается к сегодня.
const logDay = () => (S.date && S.date >= isoDate(addDays(new Date(), -6)) ? S.date : isoDate(new Date()));
// У каждого дня свой черновик: при смене даты поля заполняются заново.
function setDay(value) {
  S.date = value;
  S.pick = null;
  S.drafts = {};
  S.restored = null;
}
function dateField(c, now) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, -i)).filter((d) => { const w = weekInfo(c.start_date, d); return w.started && !w.finished; });
  if (days.length < 2) return null;
  const today = isoDate(now);
  return h('label', { class: 'field', style: 'margin-bottom:12px' }, h('span', { text: 'Когда тренировались' }),
    h('select', { class: 'select', onchange: (e) => { setDay(e.target.value === today ? null : e.target.value); render(); } },
      days.map((d) => {
        const iso = isoDate(d);
        const name = `${dayName(weekday(d))} ${fmtDay(d)}`;
        return h('option', { value: iso, selected: iso === logDay() }, iso === today ? `Сегодня, ${name}` : name);
      })));
}
// Неделя и очередь тренировок считаются по текущему циклу, «Прошлый раз» видит и прошлый.
const curLogs = () => (S.data.logs || []).filter(inCycle(S.data.client));
const cKey = () => `trainee.cdraft.${token}.${logDay()}`;
const cKeep = () => draftPut(cKey(), S.drafts);
// На выбранной вручную тренировке что-то вписано и не отправлено: тогда её не меняем под рукой.
const unsent = () => (S.data.rows || []).some((r) => {
  const d = r.workout === S.pick && S.drafts[r.id];
  if (!d) return false;
  const was = (S.data.logs || []).find((l) => l.plan_row_id === r.id && l.date === logDay());
  return ['weight', 'reps', 'rir', 'pain', 'comment'].some((k) => String(d[k] ?? '') !== String(was?.[k] ?? ''));
});

// ---------- Клавиатура ----------
// После перерисовки фокус остаётся на «той же» кнопке, а не улетает в начало страницы.
const sigOf = (x) => [x.tagName, x.id, x.getAttribute('aria-label') || '', x.getAttribute('role') || '', (x.textContent || '').trim().slice(0, 60), String(x.className).replace(/\bis-\S+/g, '').trim()].join('|');
function focusKey(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return null;
  const same = [...root.querySelectorAll(el.tagName)].filter((x) => sigOf(x) === sigOf(el));
  return { tag: el.tagName, sig: sigOf(el), i: same.indexOf(el) };
}
function restoreFocus(root, k) {
  if (!k || (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement))) return;
  const same = [...root.querySelectorAll(k.tag)].filter((x) => sigOf(x) === k.sig);
  (same[k.i] || same[0])?.focus({ preventScroll: true });
}
// Вкладки: стрелки влево/вправо, Home/End; в порядке Tab только выбранная.
function tabKeys(nav) {
  const tabs = [...nav.querySelectorAll('[role=tab]')];
  tabs.forEach((t) => { const on = t.classList.contains('is-active'); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
  nav.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const t = tabs[(j + tabs.length) % tabs.length];
    t.focus(); t.click();
  });
  return nav;
}

// Первый визит: подсветка трёх мест на странице. Показываем один раз и только тем, у кого ещё нет записей.
const INTRO_KEY = `trainee.intro.${token}`;
const introSeen = () => { try { return !!localStorage.getItem(INTRO_KEY); } catch { return false; } };
let touring = false;
function startIntro() {
  if (touring) return;
  touring = true;
  if (S.tab !== 'today') { S.tab = 'today'; render(true); }
  const end = () => { touring = false; try { localStorage.setItem(INTRO_KEY, '1'); } catch {} window.scrollTo(0, 0); };
  const q = (s) => () => root.querySelector(s);
  runTour([
    { next: true, text: 'Здесь тренировка на сегодня, а рядом план на всю неделю.', find: q('.tabs') },
    ...(root.querySelector('.lrow__inputs') ? [
      { next: true, text: 'После упражнения впишите лучший подход. «Запас» — сколько повторов вы ещё смогли бы сделать.', find: q('.lrow__inputs') },
      { next: true, text: 'В конце сохраните тренировку, и тренер увидит результат.', find: q('.sticky-save .btn') },
    ] : [
      { next: true, text: 'В карточке упражнения подходы, повторы и вес. Результаты запишет тренер.', find: q('.ex-card') },
    ]),
  ], { onDone: end, onExit: end, exitText: 'Пропустить' });
}

// now: без перехода и сразу: по нажатию на вкладку или когда следом нужен новый экран.
function render(now = false) {
  if (now) paint(); else smooth(paint);
}
function paint() {
  const { client: c, scheme } = S.data;
  const rows = S.data.rows.filter((r) => !isPlaceholder(r)); // пустые строки шаблона клиенту не программа
  const now = new Date();
  const wi = weekInfo(c.start_date, now);
  const tabs = tabKeys(h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Программа' },
    [['today', 'Сегодня'], ['week', 'Неделя'], ...(hasFood(c.nutrition) ? [['food', 'Питание']] : [])].map(([id, t]) => h('button', { class: `tab${S.tab === id ? ' is-active' : ''}`, role: 'tab', text: t, onclick: () => { S.tab = id; if (id === 'today' && !unsent()) S.pick = null; render(true); } }))));
  const fk = focusKey(root);

  let body;
  if (S.tab === 'food' && hasFood(c.nutrition)) body = viewFood(c.nutrition); // питание видно и до старта программы
  else if (!c.start_date || !rows.length) body = h('div', { class: 'empty', text: 'Тренер ещё готовит вашу программу. Загляните позже.' });
  else if (!wi.started) body = h('div', { class: 'empty', text: `Программа начнётся ${fmtDay(c.start_date)}.` });
  else if (wi.finished) body = h('div', { class: 'empty', text: 'Вы прошли все 12 недель. Следующий план пришлёт тренер.' });
  else body = S.tab === 'today' ? viewToday(c, scheme, rows, now) : viewWeek(c, scheme, rows, now);

  const ready = !!c.start_date && rows.length > 0 && wi.started && !wi.finished;
  root.replaceChildren(...[
    h('div', { class: 'top' }, h('div', { class: 'mark' }, h('span', { class: 'mark__lanes', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), 'trainee')),
    h('h1', { class: 'cl__hello', text: `Привет, ${c.first_name}` }),
    // До старта и после двенадцатой недели об этом говорит сам экран ниже.
    c.start_date && wi.started && !wi.finished ? h('p', { class: 'cl__week', text: `Неделя ${wi.week} из ${WEEKS}` }) : null,
    tabs, body,
    ready ? h('button', { class: 'btn btn--ghost btn--small tour-again', text: 'Как пользоваться', onclick: startIntro }) : null].filter(Boolean));
  restoreFocus(root, fk);
  if (ready && !touring && !introSeen() && !(S.data.logs || []).length && root.querySelector('.ex-card')) startIntro();
}

// Названия тренировок без кодов «T1»: клиент их не знает.
const woName = (w) => `Тренировка\u00a0${String(w).replace(/^T/, '')}`; // неразрывный: номер не остаётся один на строке

// Ссылка тренеру с готовым текстом: Telegram по @имени, иначе WhatsApp.
function trainerLink(text) {
  const contact = String(S.data.trainer || '').trim();
  const msg = encodeURIComponent(text);
  const tg = contact.startsWith('@');
  const href = tg ? `https://t.me/${encodeURIComponent(contact.slice(1))}?text=${msg}` : `https://wa.me/${contact.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7')}?text=${msg}`;
  return h('a', { class: 'btn btn--small ask', href, target: '_blank', rel: 'noopener', text: 'Написать тренеру', 'aria-label': `Написать тренеру в ${tg ? 'Telegram' : 'WhatsApp'}` });
}

// Поля для своей записи результатов (дома и на площадке).
function logFields(r, p, logWeek, c, scheme) {
  const day = logDay();
  const saved = (S.data.logs || []).find((l) => l.plan_row_id === r.id && l.date === day);
  const prev = (S.data.logs || []).filter((l) => l.name === r.name && l.date < day).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!S.restored) { S.restored = draftGet(cKey()); Object.assign(S.drafts, S.restored?.rows || {}); S.restored ||= { rows: {} }; }
  const d = S.drafts[r.id] ||= { weight: saved?.weight ?? '', reps: saved?.reps ?? '', rir: saved?.rir ?? '', pain: saved?.pain ?? '', comment: saved?.comment ?? '' };
  S.planWeight[r.id] = p.weight; // тот вес, что клиент видит серым
  const hintEl = h('div', { class: 'hint' });
  const askEl = h('div', {});
  const upd = () => {
    const unload = weekMeta(c, scheme, logWeek).type === 'Разгрузка';
    const hint = weightHint({ planWeight: p.weight, factWeight: d.weight === '' ? null : d.weight, reps: d.reps, target: targetReps(p.reps), rir: d.rir, pain: d.pain, unload });
    hintEl.className = `hint${hint ? ` hint--${hint.tone}` : ''}`;
    hintEl.textContent = hint?.tone === 'bad' ? 'Боль: остановитесь и напишите тренеру' : (hint?.text || '');
    askEl.replaceChildren(...(hint?.tone === 'bad' ? [trainerLink(`Здравствуйте! Болит на упражнении «${r.name}», боль ${d.pain} из 10.`)] : []));
  };
  const missing = S.missing?.day === day && S.missing.ids.has(r.id) ? h('div', { class: 'hint hint--warn', text: 'Не записано' }) : null;
  const box = (key, label, ph) => {
    const isWhole = key === 'rir' || key === 'pain';
    return h('label', {}, h('span', { class: 'prow__lbl', text: label }),
      h('input', { class: 'input num', inputmode: isWhole ? 'numeric' : 'decimal', value: d[key], placeholder: ph ?? '', 'data-whole': isWhole, 'data-one': !isWhole, onblur: (e) => (isWhole ? checkWhole : checkOne)(e.target), oninput: (e) => { clearInvalid(e.target); missing?.remove(); d[key] = e.target.value.replace(',', '.'); upd(); cKeep(); } }));
  };
  upd();
  return h('div', { style: 'margin-top:12px;display:grid;gap:8px' },
    prev ? h('div', { class: 'small muted num', text: `Прошлый раз ${fmtDay(prev.date)}: ${fmtWeight(prev.weight)} × ${prev.reps ?? '—'}, запас ${prev.rir ?? '—'}` }) : null,
    missing,
    h('div', { class: 'small muted', text: 'Лучший подход' }),
    h('div', { class: 'lrow__inputs' }, box('weight', 'Вес, кг', p.weight ?? ''), box('reps', repsUnit(p.reps), targetReps(p.reps) ?? ''), box('rir', 'Запас'), box('pain', 'Боль 0–10')),
    h('label', {}, h('span', { class: 'prow__lbl', text: 'Как прошло, по желанию' }), h('input', { class: 'input', value: d.comment, placeholder: 'Например: легко, колено не болело', oninput: (e) => { d.comment = e.target.value; cKeep(); } })),
    hintEl, askEl);
}

// «Запас» и «Боль» в базе целые числа: про дробь говорим у поля, а не после отправки.
let errSeq = 0;
function clearInvalid(el) {
  el.removeAttribute('aria-invalid');
  el.removeAttribute('aria-describedby');
  el.parentElement.querySelector('.field__err')?.remove();
}
function checkWhole(el) {
  clearInvalid(el);
  const t = el.value.trim().replace(',', '.');
  if (!t || (Number.isInteger(Number(t)) && Number(t) >= 0 && Number(t) <= 10)) return true;
  const id = `ferr${++errSeq}`;
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', id);
  el.parentElement.append(h('span', { class: 'field__err', id, role: 'alert', text: 'Целое от 0 до 10' }));
  return false;
}

// В поле один подход: «10/10/8» поправляем на месте, а не после отправки.
function checkOne(el) {
  clearInvalid(el);
  const t = el.value.trim().replace(',', '.');
  if (!t || (Number.isFinite(Number(t)) && Number(t) >= 0 && Number(t) <= 500)) return true;
  const id = `ferr${++errSeq}`;
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', id);
  el.parentElement.append(h('span', { class: 'field__err', id, role: 'alert', text: 'Одно число' }));
  return false;
}

// Что-то вписано: повторы, вес, боль или комментарий. Пустую строку не отправляем: она стёрла бы сохранённое.
const filled = (d) => [d.reps, d.weight, d.pain, d.comment].some((v) => v !== undefined && v !== null && v !== '');

// Форму строим заново из сохранённого: поля показывают то, что записано, повторное нажатие это не меняет.
function redraw(message) {
  smooth(() => {
    render(true);
    const btn = root.querySelector('.sticky-save .btn');
    if (!btn) return;
    flash(btn, message, true);
    if (S.missing) btn.parentElement.querySelector('.flash').className = 'flash hint hint--warn';
    btn.focus({ preventScroll: true });
  });
}

async function saveLogs(list, logWeek, btn) {
  const many = [...root.querySelectorAll('input[data-one]')].filter((el) => !checkOne(el));
  if (many.length) {
    many[0].scrollIntoView({ block: 'center' });
    many[0].focus({ preventScroll: true });
    return flash(btn, 'Впишите одно число: лучший подход');
  }
  const bad = [...root.querySelectorAll('input[data-whole]')].filter((el) => !checkWhole(el));
  if (bad.length) {
    bad[0].scrollIntoView({ block: 'center' });
    bad[0].focus({ preventScroll: true });
    return flash(btn, 'Впишите в «Запас» и «Боль» целые числа, например 2');
  }
  const rows = list.filter((r) => S.drafts[r.id]).map((r) => {
    const d = { plan_row_id: r.id, ...S.drafts[r.id] };
    // Повторы есть, а вес не тронут: клиент сделал вес из плана. Записываем его, как в форме тренера.
    if (d.weight === '' && d.reps !== '') d.weight = S.planWeight[r.id] ?? '';
    return d;
  }).filter(filled);
  if (!rows.length) return flash(btn, 'Впишите повторы хотя бы в одном упражнении');
  const day = logDay();
  if (token === 'demo') {
    for (const d of rows) {
      const row = list.find((r) => r.id === d.plan_row_id);
      S.data.logs = S.data.logs.filter((x) => !(x.plan_row_id === d.plan_row_id && x.date === day));
      S.data.logs.unshift({ ...d, name: row.name, workout: row.workout, date: day, week: logWeek, cycle: S.data.client.cycle });
      delete S.drafts[d.plan_row_id];
    }
    cKeep();
    return redraw(`${savedNote(list, day)} В демо результаты не уходят тренеру.`);
  }
  const label = btn.textContent;
  btn.setAttribute('aria-busy', 'true');
  // меньше 100 мс — без кружка, чтобы не мигало
  const t = setTimeout(() => { btn.disabled = true; btn.classList.add('is-loading'); btn.textContent = 'Сохраняю…'; }, 100);
  let done = false;
  try {
    let r;
    try {
      r = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: token, date: day, week: logWeek, rows }) });
    } catch { throw new Error('Нет связи, результаты пока не отправлены. Они сохранены на телефоне: нажмите ещё раз, когда появится интернет.'); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status >= 500 || !data.error ? 'Результаты не отправились. Они сохранены на телефоне: попробуйте ещё раз через минуту.' : data.error);
    for (const l of data.logs) {
      S.data.logs = (S.data.logs || []).filter((x) => !(x.plan_row_id === l.plan_row_id && x.date === l.date));
      S.data.logs.unshift(l);
    }
    for (const d of rows) delete S.drafts[d.plan_row_id];
    cKeep();
    done = true;
  } catch (e) {
    flash(btn, e.message);
  } finally {
    clearTimeout(t);
    btn.removeAttribute('aria-busy'); btn.disabled = false; btn.classList.remove('is-loading');
    btn.textContent = label;
  }
  if (done) redraw(`${savedNote(list, day)} Тренер увидит результаты.`);
}

// «Сохранено 1 из 4»: неполная запись не должна выглядеть полной.
function savedNote(list, day) {
  const ids = new Set(list.filter((r) => !(S.data.logs || []).some((l) => l.plan_row_id === r.id && l.date === day)).map((r) => r.id));
  S.missing = ids.size ? { day, ids } : null;
  return ids.size ? `Сохранено ${list.length - ids.size} из ${list.length}.` : 'Тренировка записана целиком.';
}

function flash(btn, text, ok = false) {
  const el = btn.parentElement.querySelector('.flash');
  el.textContent = text;
  el.className = `flash hint hint--${ok ? 'good' : 'bad'}`;
}

// Кнопки поиска техники на YouTube: по-английски видео больше, по-русски понятнее.
function techButtons(name) {
  const en = nameEn(name), ru = nameRu(name);
  if (!en && !ru) return null;
  const link = (q, text, label) => h('a', { class: 'btn btn--small en-name__yt', href: youtubeSearch(q), target: '_blank', rel: 'noopener', text, 'aria-label': label });
  return h('div', { class: 'yt-row' }, en ? link(en, 'YouTube EN', 'Техника на YouTube по-английски') : null, ru ? link(ru, 'YouTube RU', 'Техника на YouTube по-русски') : null);
}

function exerciseCard(r, week, c, scheme, logWeek) {
  const p = planFor(r, week, c, scheme);
  return h('div', { class: 'ex-card' },
    r.block ? h('div', { class: 'ex-card__block', text: r.block }) : null,
    h('div', { class: 'ex-card__name', text: r.name }),
    h('div', { class: 'ex-card__plan' },
      p.sets ? chip(`${p.sets} × ${p.reps || '—'}`, 'strong') : (p.reps ? chip(p.reps, 'strong') : null),
      p.weight !== null ? chip(fmtWeight(p.weight), 'good') : null,
      p.tempo ? chip(`темп ${p.tempo}`, 'muted') : null,
      p.rest ? chip(`отдых ${/\D/.test(p.rest) ? p.rest : `${p.rest} с`}`, 'muted') : null),
    r.note ? h('div', { class: 'ex-card__note', text: r.note }) : null,
    r.video && /^https?:\/\//.test(r.video) ? h('div', { style: 'margin-top:8px' }, h('a', { href: r.video, target: '_blank', rel: 'noopener noreferrer', text: 'Смотреть видео техники' })) : null,
    techButtons(r.name),
    logWeek ? logFields(r, p, logWeek, c, scheme) : null);
}

function wuList(items) {
  return items.map((w) => h('div', { class: 'wu' }, h('span', {}, h('b', { text: w.name })), h('span', { class: 'muted num', text: w.dose || '' }),
    w.note ? h('span', { class: 'wu__note', text: w.note }) : null));
}

// Программа на этот мезоцикл ещё не составлена.
const preparing = () => h('div', { class: 'empty', text: 'Тренер готовит следующий блок. Загляните позже.' });

// Для того, кто отмечает сам: записать не ту тренировку, что по очереди. Остальным хватает вкладки «Неделя».
const otherWorkout = (wos, current) => h('details', { class: 'other-wo' },
  h('summary', { text: 'Другая тренировка' }),
  h('div', { class: 'row' }, wos.filter((w) => w !== current).map((w) => h('button', { type: 'button', class: 'btn btn--small', text: woName(w), onclick: (e) => {
    S.pick = w; render(true);
    if (!e.detail) root.querySelector('.other-wo > summary')?.focus(); // с клавиатуры фокус не теряется
  } }))));

function viewToday(c, scheme, rows, now) {
  const tp = todayPlan(c, scheme, rows, now);
  // За прошлый день показываем план той недели и ту тренировку, что стояла тогда в очереди.
  const day = c.self_log ? logDay() : isoDate(now);
  const past = day !== isoDate(now);
  const week = past ? weekInfo(c.start_date, day).week : (tp.week || tp.wi.week);
  const logWeek = past ? week : tp.wi.week;
  const meso = mesoOf(week);
  const wos = workoutsWithRows(rows, meso);
  // Нового блока ещё нет, а за прошлые дни прошлой недели отметить всё равно можно.
  if (!wos.length) return h('div', {}, c.self_log ? dateField(c, now) : null, preparing());
  const queued = past ? nextWorkout(rows, curLogs(), meso, day) : tp.item?.workout;
  let workout = S.pick || queued || nextWorkout(rows, curLogs(), meso);
  if (!wos.includes(workout)) workout = wos[0];
  const meta = weekMeta(c, scheme, week);
  const info = mesoInfo(c, scheme, meso);
  const list = rowsFor(rows, meso, workout);
  const prep = S.data.prep?.[meso]?.[workout] || {};

  let head;
  if (past) head = `${dayName(weekday(day))}\u00a0${fmtDay(day)}, ${woName(workout).toLowerCase()}`;
  else if (S.pick && S.pick !== tp.item?.workout) head = woName(workout);
  else if (tp.item && tp.isToday) head = `Сегодня, ${woName(workout).toLowerCase()}`;
  else if (tp.item) head = `Сегодня отдых. Следующая: ${dayName(weekday(tp.item.date))}\u00a0${fmtDay(tp.item.date)}, ${woName(workout).toLowerCase()}`;
  else head = woName(workout);

  return h('div', {},
    h('h2', { class: 'h2', style: 'margin:8px 0 8px;text-transform:none', text: head }),
    c.self_log && wos.length > 1 ? otherWorkout(wos, workout) : null,
    h('div', { class: 'row', style: 'margin-bottom:8px' },
      chip(placeOf(c, meso, workout)),
      info.rir ? chip(`Запас ${info.rir} повт.`, 'muted') : null,
      meta.type === 'Разгрузка' ? chip('Разгрузочная неделя: вес легче', 'info') : null),
    meta.comment ? h('div', { class: 'note-box' }, h('div', { class: 'small muted', text: 'Комментарий тренера' }), meta.comment) : null,
    h('p', { class: 'muted small', text: `Заканчивайте подход, когда в запасе остаётся ${info.rir || '2–3'} повт. Сеты чередуйте: A1–A2, затем B1–B2, затем C1–C2. Если появилась боль, остановитесь и напишите тренеру.` }),
    trainerLink('Здравствуйте! Во время тренировки появилась боль.'),
    prep.warmup?.length ? h('details', { class: 'wu-box', open: S.wuOpen || null, ontoggle: (e) => { S.wuOpen = e.target.open; } },
      h('summary', {}, h('span', { class: 'h2', text: 'Разминка' }), h('span', { class: 'muted small', text: `${prep.warmup.length} упр.` })),
      wuList(prep.warmup)) : null,
    h('h3', { class: 'h2', style: 'margin:24px 0 8px', text: 'Основная часть' }),
    c.self_log ? h('p', { class: 'muted small', text: 'После каждого упражнения впишите лучший подход: вес, повторы и запас (сколько ещё повторов смогли бы сделать). Внизу нажмите «Сохранить тренировку».' }) : null,
    c.self_log ? dateField(c, now) : null,
    list.map((r) => exerciseCard(r, week, c, scheme, c.self_log ? logWeek : null)),
    c.self_log && list.length ? h('div', { class: 'sticky-save', style: 'flex-direction:column;align-items:stretch;gap:8px' },
      h('div', { class: 'flash' }),
      h('button', { class: 'btn btn--primary', text: past ? `Сохранить за ${fmtDay(day)}` : 'Сохранить тренировку', onclick: (e) => saveLogs(list, logWeek, e.currentTarget) })) : null,
    prep.cooldown?.length ? h('div', {}, h('h3', { class: 'h2', style: 'margin:24px 0 4px', text: 'Заминка' }), wuList(prep.cooldown)) : null);
}

// Норма и советы, которые вписал тренер. Вкладка есть, только когда он что-то вписал.
function viewFood(n) {
  const nums = FOOD_NUMBERS.filter(([k]) => n[k]);
  const text = String(n.text || '').trim();
  return h('div', {},
    nums.length ? h('section', { class: 'card' }, h('h2', { class: 'h2', style: 'margin-bottom:12px', text: 'Норма на день' }),
      h('dl', { class: 'food num' }, nums.map(([k, name, unit]) => h('div', { class: `food__${k}` }, h('dt', { text: name }), h('dd', { text: `${String(n[k]).replace('.', ',')}\u00a0${unit}` }))))) : null,
    text ? h('section', { class: 'card', style: nums.length ? 'margin-top:12px' : null }, h('h2', { class: 'h2', text: 'Рекомендации тренера' }), h('p', { class: 'food__text', text })) : null);
}

function viewWeek(c, scheme, rows, now) {
  const wi = weekInfo(c.start_date, now);
  const week = wi.week; // листать недели незачем: упражнения внутри блока те же
  const meso = mesoOf(week);
  const meta = weekMeta(c, scheme, week);
  const info = mesoInfo(c, scheme, meso);
  const t = isoDate(now);
  const days = weekPlan(c, scheme, rows, week, curLogs(), now);
  // «Открыть тренировку» ведёт на вкладку «Сегодня»: пока на текущий мезоцикл программы нет, открывать там нечего.
  const canOpen = workoutsWithRows(rows, mesoOf(wi.week)).length > 0;
  // О переменах на следующей неделе говорит одна строка под списком.
  const ahead = week >= WEEKS ? null
    : mesoOf(week + 1) !== meso ? 'Со следующей недели новый блок программы.'
    : weekMeta(c, scheme, week + 1).type === 'Разгрузка' ? 'Следующая неделя разгрузочная: вес будет легче.' : null;
  return h('div', {},
    h('div', { class: 'row', style: 'margin-bottom:8px' },
      info.days ? chip(info.days) : null,
      info.steps ? chip(`${info.steps} шагов в день`, 'muted') : null,
      meta.type === 'Разгрузка' ? chip('Разгрузочная неделя', 'info') : null),
    info.goal ? h('p', { class: 'muted small', text: info.goal }) : null,
    meta.comment ? h('div', { class: 'note-box' }, h('div', { class: 'small muted', text: 'Комментарий тренера' }), meta.comment) : null,
    days.length ? null : preparing(),
    days.map((d) => {
      const list = rowsFor(rows, meso, d.workout);
      const isToday = d.date && isoDate(d.date) === t;
      return h('details', { class: `day${isToday ? ' is-today' : ''}`, open: isToday || null },
        h('summary', { class: 'day__head' },
          h('span', { class: 'day__title', text: `${d.date ? `${dayName(weekday(d.date))} ${fmtDay(d.date)}, ${woName(d.workout).toLowerCase()}` : woName(d.workout)}` }),
          d.done ? chip('Выполнена', 'good') : h('span', { class: 'muted small', text: `${placeOf(c, meso, d.workout)}, ${list.length} упр.` })),
        h('div', { style: 'margin-top:8px' }, list.map((r) => {
          const p = planFor(r, week, c, scheme);
          return h('div', { class: 'wu' }, h('span', {}, r.block ? h('b', { text: `${r.block} ` }) : null, r.name),
            h('span', { class: 'num muted', text: `${p.sets ? `${p.sets}×${p.reps}` : p.reps}${p.weight !== null ? `, ${fmtWeight(p.weight)}` : ''}` }));
        })),
        canOpen ? h('button', { class: 'btn btn--small', style: 'margin-top:8px', text: 'Открыть тренировку', onclick: () => smooth(() => { if (S.date) setDay(null); S.pick = d.workout; S.tab = 'today'; render(true); window.scrollTo(0, 0); }) }) : null);
    }),
    ahead ? h('p', { class: 'muted small', style: 'margin-top:16px', text: ahead }) : null);
}

load();
