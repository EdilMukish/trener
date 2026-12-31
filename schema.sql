-- Тренер: база для кабинета тренера.
-- Вставь целиком в Supabase → SQL Editor → Run. Повторный запуск ничего не ломает.
-- Упражнения, схемы и разминка заполнятся сами при первом входе в приложение.

create table if not exists public.exercises (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  pattern     text,
  equipment   text,
  home        boolean not null default false,
  outdoor     boolean not null default false,
  gym         boolean not null default true,
  regression  text,
  progression text,
  flag        text,           -- Плечо | Поясница-экстензия | Поясница-флексия | Колено | Другое
  level       int check (level between 1 and 3), -- с какого уровня давать: 1 новичок, 2 средний, 3 продвинутый
  video       text,
  notes       text,
  ord         int not null default 0
);

create table if not exists public.schemes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  fits        text,
  nutrition   text,
  unload_text text,
  unload_weeks int[] not null default '{}',
  meso        jsonb not null default '[]',   -- 3 мезоцикла: goal, per_week, days, format, steps, rir, reps_rest
  ord         int not null default 0
);

create table if not exists public.warmups (
  id    uuid primary key default gen_random_uuid(),
  kind  text not null default 'warmup',      -- warmup | cooldown
  phase text,
  name  text not null,
  dose  text,
  note  text,
  ord   int not null default 0
);

create table if not exists public.clients (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  name          text not null,
  sex           text,
  age           int,
  height        numeric,
  weight        numeric,
  level         text,
  goal          text,
  contact       text,
  notes         text,
  format        text not null default 'gym',  -- gym (в зале) | home (дома) | outdoor (на площадке); старое remote считается home
  equipment     text,                         -- инвентарь дома
  archived      boolean not null default false,
  share_token   text unique,                 -- ссылка для клиента: только его неделя, без анкеты
  parq          jsonb not null default '[]', -- 7 ответов: "Да" | "Нет" | null
  consent_date  date,
  med_clearance date,                        -- допуск врача, если в PAR-Q есть «Да»
  fms           jsonb not null default '{}', -- {"1":{"l":2,"r":3,"pain":false}, ...}
  manual_flags  text[] not null default '{}',
  -- Программа (одна активная на клиента)
  scheme_id     uuid references public.schemes(id) on delete set null,
  start_date    date,
  meso          jsonb not null default '[]', -- правки целей мезоциклов поверх схемы
  weeks         jsonb not null default '[]', -- 12 недель: {"type":"Обычная|Разгрузка","comment":"..."}
  places        jsonb not null default '{}', -- {"1":{"T1":"Зал"}}
  unload_factor numeric not null default 0.9,
  unload_minus_sets int not null default 1
);

create table if not exists public.plan_rows (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  meso        int not null,                  -- 1..3
  workout     text not null,                 -- T1..T4
  block       text,                          -- A1, A2, B1...
  ord         int not null default 0,
  exercise_id uuid references public.exercises(id) on delete set null,
  name        text not null,
  sets        int,
  reps        text,
  tempo       text,
  rest        text,
  loads       numeric[] not null default '{null,null,null,null}', -- вес на недели 1–4 мезоцикла
  note        text
);
create index if not exists plan_rows_client_idx on public.plan_rows (client_id, meso, workout, ord);

create table if not exists public.logs (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  plan_row_id uuid references public.plan_rows(id) on delete set null,
  name        text not null,                 -- название упражнения на момент записи
  week        int not null,                  -- 1..12
  workout     text,
  date        date not null default current_date,
  weight      numeric,
  reps        numeric,
  rir         int,
  pain        int,
  comment     text,
  by_client   boolean not null default false, -- отметил сам клиент по своей ссылке
  unique (plan_row_id, date)
);
create index if not exists logs_client_idx on public.logs (client_id, date desc);

create table if not exists public.measurements (
  id        uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  date      date not null default current_date,
  weight    numeric,
  waist     numeric,
  hips      numeric,
  chest     numeric
);

-- Для базы, созданной первой версией файла: новые поля.
alter table public.clients add column if not exists format text not null default 'gym';
alter table public.clients add column if not exists equipment text;
alter table public.logs add column if not exists by_client boolean not null default false;
alter table public.clients add column if not exists med_clearance date;
alter table public.exercises add column if not exists level int check (level between 1 and 3);
-- Рекомендации по питанию: калории, БЖУ, вода и текст. Клиент видит их по своей ссылке.
alter table public.clients add column if not exists nutrition jsonb not null default '{}';
-- Цель на 12 недель: клиент видит её во вкладке «Путь». Помнит номер цикла, поэтому в новом цикле ставится новая.
alter table public.clients add column if not exists target jsonb not null default '{}';
-- Вызов недели: у двух-трёх клиентов одна группа. team_ok — когда клиент согласился, что остальные увидят
-- его имя и число тренировок. Без этой даты его неделю никто не видит.
alter table public.clients add column if not exists team uuid;
alter table public.clients add column if not exists team_ok date;
-- Настройки тренера, одна строка: контакт для кнопки «Написать тренеру» у клиента.
create table if not exists public.settings (
  id      int primary key default 1 check (id = 1),
  contact text,
  library int                    -- номер последнего обновления библиотеки, его ставит приложение
);
alter table public.settings add column if not exists library int;

-- Тренировочные циклы: после 12 недель программа уходит в архив, начинается новая.
alter table public.clients add column if not exists cycle int not null default 1;
alter table public.logs add column if not exists cycle int not null default 1;
create table if not exists public.cycles (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id  uuid not null references public.clients(id) on delete cascade,
  n          int not null,          -- номер завершённого цикла
  snapshot   jsonb not null,        -- программа того цикла целиком
  unique (client_id, n)
);

-- Запись результата сама получает номер текущего цикла клиента.
create or replace function public.log_cycle() returns trigger language plpgsql as $$
begin
  new.cycle := coalesce((select cycle from public.clients where id = new.client_id), 1);
  return new;
end $$;
drop trigger if exists logs_cycle on public.logs;
create trigger logs_cycle before insert on public.logs for each row execute function public.log_cycle();

-- Новый цикл одной операцией: при любой ошибке не меняется ничего.
create or replace function public.start_cycle(p_client uuid, p_from int, p_start date, p_meso jsonb, p_places jsonb, p_rows jsonb)
returns void language plpgsql as $$
declare c public.clients;
begin
  select * into c from public.clients where id = p_client for update;
  if not found then raise exception 'Клиент не найден'; end if;
  if c.cycle <> p_from then raise exception 'Новый цикл уже начат. Обнови страницу.'; end if;
  insert into public.cycles (client_id, n, snapshot) values (c.id, c.cycle, jsonb_build_object(
    'scheme_id', c.scheme_id, 'start_date', c.start_date, 'meso', c.meso, 'weeks', c.weeks, 'places', c.places,
    'unload_factor', c.unload_factor, 'unload_minus_sets', c.unload_minus_sets,
    'rows', coalesce((select jsonb_agg(to_jsonb(r)) from public.plan_rows r where r.client_id = c.id), '[]'::jsonb),
    'links', coalesce((select jsonb_agg(jsonb_build_array(l.id, l.plan_row_id)) from public.logs l where l.client_id = c.id and l.plan_row_id is not null), '[]'::jsonb)));
  delete from public.plan_rows where client_id = c.id;
  insert into public.plan_rows (client_id, meso, workout, block, ord, exercise_id, name, sets, reps, tempo, rest, loads, note)
    select c.id, 1, x.workout, x.block, coalesce(x.ord, 0), (select e.id from public.exercises e where e.id = x.exercise_id),
           x.name, x.sets, x.reps, x.tempo, x.rest, x.loads, x.note
    from jsonb_populate_recordset(null::public.plan_rows, p_rows) x;
  update public.clients set cycle = c.cycle + 1, start_date = p_start, meso = p_meso, places = p_places, weeks = '[]'::jsonb where id = c.id;
end $$;

-- Вернуть прошлый цикл можно, пока в новом нет ни одной записи.
create or replace function public.undo_cycle(p_client uuid, p_cycle int)
returns void language plpgsql as $$
declare c public.clients; s jsonb;
begin
  select * into c from public.clients where id = p_client for update;
  if not found then raise exception 'Клиент не найден'; end if;
  if c.cycle <> p_cycle then raise exception 'Цикл уже изменился. Обнови страницу.'; end if;
  if c.cycle < 2 then raise exception 'Прошлый цикл не найден'; end if;
  if exists (select 1 from public.logs where client_id = c.id and cycle = c.cycle) then
    raise exception 'В новом цикле уже есть записи, прошлый вернуть нельзя.';
  end if;
  select snapshot into s from public.cycles where client_id = c.id and n = c.cycle - 1;
  if not found then raise exception 'Прошлый цикл не найден'; end if;
  delete from public.plan_rows where client_id = c.id;
  insert into public.plan_rows (id, client_id, meso, workout, block, ord, exercise_id, name, sets, reps, tempo, rest, loads, note)
    select x.id, c.id, x.meso, x.workout, x.block, x.ord, (select e.id from public.exercises e where e.id = x.exercise_id),
           x.name, x.sets, x.reps, x.tempo, x.rest, x.loads, x.note
    from jsonb_populate_recordset(null::public.plan_rows, s->'rows') x;
  update public.logs l set plan_row_id = (k.v->>1)::uuid
    from jsonb_array_elements(s->'links') as k(v) where l.id = (k.v->>0)::uuid;
  update public.clients set cycle = c.cycle - 1,
    scheme_id = (select id from public.schemes where id = (s->>'scheme_id')::uuid),
    start_date = (s->>'start_date')::date, meso = s->'meso', weeks = s->'weeks', places = s->'places',
    unload_factor = (s->>'unload_factor')::numeric, unload_minus_sets = (s->>'unload_minus_sets')::int
    where id = c.id;
  delete from public.cycles where client_id = c.id and n = c.cycle - 1;
end $$;

revoke execute on function public.start_cycle(uuid, int, date, jsonb, jsonb, jsonb), public.undo_cycle(uuid, int) from public, anon, authenticated;
grant execute on function public.start_cycle(uuid, int, date, jsonb, jsonb, jsonb), public.undo_cycle(uuid, int) to service_role;

notify pgrst, 'reload schema'; -- чтобы новые поля стали видны сразу

-- Доступ только с сервера приложения (секретный ключ). Из браузера напрямую нельзя.
alter table public.exercises    enable row level security;
alter table public.schemes      enable row level security;
alter table public.warmups      enable row level security;
alter table public.clients      enable row level security;
alter table public.plan_rows    enable row level security;
alter table public.logs         enable row level security;
alter table public.measurements enable row level security;
alter table public.cycles       enable row level security;
alter table public.settings     enable row level security;

grant usage on schema public to service_role;
grant all on table public.exercises, public.schemes, public.warmups, public.clients,
  public.plan_rows, public.logs, public.measurements, public.cycles, public.settings to service_role;
