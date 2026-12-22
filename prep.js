// Разминка и заминка тренировки. Пока тренер их не менял, подбираются под упражнения,
// место и ограничения клиента. Правки тренера лежат в clients.meso[м].prep[тренировка][kind].
// Порядок разминки по RAMP: мягкие ткани и подвижность, активация, подготовка к движению, подводящие подходы.
import { placeOf, rowsFor } from './logic.js';

export const PREP_KINDS = [['warmup', 'Разминка'], ['cooldown', 'Заминка']];

const REGION = {
  'Колено-доминантное': 'knee', 'Тазово-доминантное': 'hip',
  'Горизонтальный жим': 'push', 'Вертикальный жим': 'push',
  'Горизонтальная тяга': 'pull', 'Вертикальная тяга': 'pull', 'Коррекция (плечевой пояс)': 'pull',
  'Кор': 'core',
};
const ALL = ['knee', 'hip', 'push', 'pull', 'core'];
export const LEAD_NAME = 'Подводящие подходы к первому упражнению';

// for — к каким движениям готовит, flags — при каких ограничениях не предлагать, gear — что нужно из инвентаря.
const item = (phase, name, dose, note, regions, extra = {}) => ({ phase, name, dose, note, for: regions, flags: [], ...extra });
export const PREP = {
  warmup: [
    item('Мягкие ткани', 'Прокатка массажным роликом: бёдра и ягодицы', '60 сек на зону', 'Медленно, на болезненных точках задержаться', ['knee', 'hip'], { gear: 'roll' }),
    item('Мягкие ткани', 'Прокатка массажным роликом: верх спины', '60 сек', 'Медленно, без захода на поясницу', ['push', 'pull'], { gear: 'roll' }),
    item('Подвижность', 'Мобильность голеностопа у стены', 'по 10 на ногу', 'Колено идёт к стене, пятка не отрывается', ['knee']),
    item('Подвижность', 'Мобильность бёдер 90/90', 'по 8 на сторону', 'Сидя на полу, переводить колени из стороны в сторону', ['hip', 'knee'], { flags: ['Колено'] }),
    item('Подвижность', 'Растяжка сгибателей бедра в выпаде', '30 сек на ногу', 'Таз подкручен, поясница не прогибается', ['hip', 'knee']),
    item('Подвижность', 'Повороты грудного отдела на четвереньках', 'по 8 на сторону', 'Взгляд провожает руку', ['push', 'pull']),
    item('Подвижность', 'Круги руками', 'по 10 в каждую сторону', 'Амплитуду увеличивать постепенно, без боли', ['push', 'pull']),
    item('Подвижность', 'Кошка-корова', '10 повторений', 'Плавно округлять и прогибать спину', ['core', 'hip']),
    item('Активация', 'Ягодичный мостик', '15 повторений', 'Вверх за счёт ягодиц, а не поясницы', ['hip', 'knee']),
    item('Активация', 'Разведение резины перед грудью', '15 повторений', 'Плечи вниз, лопатки сводятся', ['pull', 'push'], { gear: 'band' }),
    item('Активация', 'Отжимания лопатками', '10 повторений', 'В упоре лёжа руки прямые, двигаются только лопатки', ['push', 'pull']),
    item('Активация', 'Подъёмы рук лёжа на животе: Y, T, W', 'по 6 в каждом положении', 'Шея расслаблена, взгляд в пол', ['pull'], { flags: ['Поясница-экстензия'] }),
    item('Активация', 'Птица-собака', 'по 8 на сторону', 'Корпус неподвижен, поясница не прогибается', ['core', 'hip']),
    item('Подготовка', 'Приседания без веса', '10 повторений', 'Медленно вниз, колени по линии носков', ['knee'], { flags: ['Колено'] }),
    item('Подготовка', 'Наклоны с прямой спиной без веса', '10 повторений', 'Таз уходит назад, спина прямая', ['hip', 'knee']),
    item('Подготовка', 'Скольжение руками по стене', '10 повторений', 'Спина и предплечья прижаты к стене', ['push', 'pull']),
    item('Подготовка', 'Отжимания от высокой опоры', '8 повторений', 'Корпус прямой, локти под углом к корпусу', ['push'], { flags: ['Плечо'] }),
    item('Подготовка', 'Приставные шаги с резинкой', 'по 12 шагов', 'Корпус слегка наклонён вперёд', ['hip', 'knee'], { gear: 'band' }),
    item('Подготовка', 'Ходьба на месте с подъёмом колен', '1 минута', 'Темп нарастает постепенно', ['core']),
    item('Подводящие', LEAD_NAME, '2 подхода', 'Сначала с половиной рабочего веса, потом с тремя четвертями', []),
  ],
  cooldown: [
    item('Успокоиться', 'Спокойная ходьба', '3 минуты', 'Пока дыхание не выровняется', ALL),
    item('Растяжка', 'Растяжка передней поверхности бедра стоя', '40 сек на ногу', 'Колени вместе, таз подкручен. Можно держаться за опору', ['knee'], { flags: ['Колено'] }),
    item('Растяжка', 'Растяжка ягодичных лёжа на спине', '40 сек на ногу', 'Лодыжка на колене другой ноги, бедро тянуть к себе', ['hip', 'knee']),
    item('Растяжка', 'Растяжка задней поверхности бедра лёжа', '40 сек на ногу', 'Нога вверх, держать её руками или полотенцем', ['hip', 'knee']),
    item('Растяжка', 'Растяжка груди у дверного проёма', '40 сек на сторону', 'Локоть на уровне плеча, без боли', ['push'], { flags: ['Плечо'] }),
    item('Растяжка', 'Поза ребёнка с вытянутыми руками', '40 сек', 'Таз к пяткам, руки тянутся вперёд', ['pull', 'core'], { flags: ['Колено', 'Поясница-флексия'] }),
    item('Растяжка', 'Раскрытие груди лёжа на боку', '40 сек на сторону', 'Верхняя рука уходит назад, колени остаются на полу', ['push', 'pull', 'core']),
    item('Дыхание', 'Спокойное дыхание лёжа', '3 минуты', 'Вдох носом 4 секунды, выдох ртом 8 секунд', ALL),
  ],
};
const PHASES = Object.fromEntries(Object.entries(PREP).map(([k, list]) => [k, [...new Set(list.map((x) => x.phase))]]));
// Сколько упражнений берём из каждой части.
const TAKE = { warmup: { 'Мягкие ткани': 1, 'Подвижность': 2, 'Активация': 1, 'Подготовка': 1 }, cooldown: { 'Успокоиться': 1, 'Растяжка': 3, 'Дыхание': 1 } };

const plainItem = ({ phase, name, dose, note }) => ({ phase, name, dose, note });
const known = (kind, name) => PREP[kind].find((x) => x.name === name);

// Ролик и резина есть в зале; в других местах только если вписаны в инвентарь клиента.
function hasGear(gear, client, place) {
  if (!gear || place === 'Зал') return true;
  return (gear === 'roll' ? /ролл|ролик/i : /резин|эспандер/i).test(client?.equipment || '');
}

// Какие движения есть в тренировке: чаще встречается — раньше в списке, при равенстве по порядку.
function regionsOf(client, rows, exOf) {
  const count = new Map();
  for (const r of rows) {
    const g = REGION[(client?.meso || [])[r.meso - 1]?.row_patterns?.[r.id] || exOf(r)?.pattern];
    if (g) count.set(g, (count.get(g) || 0) + 1);
  }
  const list = [...count.keys()].sort((a, b) => count.get(b) - count.get(a));
  return list.length ? list : ['core', 'hip'];
}

const weighted = (row, ex) => (row.loads || []).some((x) => Number(x) > 0) || /штанг|гантел|гир|тренаж|блок/i.test(ex?.equipment || '');

export function autoPrep(kind, client, rows, place, flags, exOf) {
  const regions = regionsOf(client, rows, exOf);
  const fits = (x) => !x.flags.some((f) => flags.includes(f)) && hasGear(x.gear, client, place);
  const out = [];
  PHASES[kind].forEach((phase) => {
    // Подготовку начинаем со второго движения: к первому готовят подводящие подходы.
    const shift = phase === 'Подготовка' ? 1 : 0;
    for (let i = 0; i < (TAKE[kind][phase] || 0); i++) {
      const order = regions.map((_, k) => regions[(i + shift + k) % regions.length]);
      const free = PREP[kind].filter((x) => x.phase === phase && fits(x) && !out.includes(x));
      const region = order.find((g) => free.some((x) => x.for.includes(g)));
      if (region) out.push(free.find((x) => x.for.includes(region)));
    }
  });
  if (kind === 'warmup' && rows[0] && weighted(rows[0], exOf(rows[0]))) out.push(known('warmup', LEAD_NAME));
  return out.map(plainItem);
}

// Что показать: правки тренера, а если их нет, подбор. own — список менял тренер.
export function prepFor(kind, client, meso, workout, rows, flags, exOf) {
  const own = (client?.meso || [])[meso - 1]?.prep?.[workout]?.[kind];
  if (Array.isArray(own)) return { own: true, items: own };
  return { own: false, items: rows.length ? autoPrep(kind, client, rows, placeOf(client, meso, workout), flags, exOf) : [] };
}

// Обе части для всех тренировок клиента: {1: {T1: {warmup, cooldown}}}. Собирается на сервере,
// потому что ограничения из анкеты на страницу клиента не уходят.
export function allPrep(client, rows, flags, exOf) {
  const out = {};
  for (const r of rows) {
    if (out[r.meso]?.[r.workout]) continue;
    const list = rowsFor(rows, r.meso, r.workout);
    (out[r.meso] ||= {})[r.workout] = Object.fromEntries(PREP_KINDS.map(([k]) => [k, prepFor(k, client, r.meso, r.workout, list, flags, exOf).items]));
  }
  return out;
}

// Готовые упражнения, которых ещё нет в списке, с причиной, почему могут не подойти.
export function prepOptions(kind, items, client, place, flags) {
  return PREP[kind].filter((x) => !items.some((i) => i.name === x.name)).map((x) => ({ ...plainItem(x), warn: prepWarn(kind, x.name, client, place, flags) }));
}
export function prepWarn(kind, name, client, place, flags) {
  const x = known(kind, name);
  const f = x?.flags.filter((v) => flags.includes(v)) || [];
  if (f.length) return `Ограничение: ${f.join(', ')}`;
  return x && !hasGear(x.gear, client, place) ? `Нужен инвентарь: ${x.gear === 'roll' ? 'массажный ролик' : 'резина'}` : '';
}

// Новое упражнение встаёт к своей части, вписанное вручную — в конец, но до подводящих подходов.
export function insertPrep(kind, items, it) {
  const rank = (x) => PHASES[kind].indexOf(x.phase);
  const at = items.findIndex((x) => (rank(it) < 0 ? x.name === LEAD_NAME : rank(x) > rank(it)));
  return at < 0 ? [...items, it] : [...items.slice(0, at), it, ...items.slice(at)];
}
