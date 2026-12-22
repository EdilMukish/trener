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
  format        text not null default 'gym',  -- gym (в зале) | home (дома) | remote (удалённо)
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
notify pgrst, 'reload schema'; -- чтобы новые поля стали видны сразу

-- Доступ только с сервера приложения (секретный ключ). Из браузера напрямую нельзя.
alter table public.exercises    enable row level security;
alter table public.schemes      enable row level security;
alter table public.warmups      enable row level security;
alter table public.clients      enable row level security;
alter table public.plan_rows    enable row level security;
alter table public.logs         enable row level security;
alter table public.measurements enable row level security;

grant usage on schema public to service_role;
grant all on table public.exercises, public.schemes, public.warmups, public.clients,
  public.plan_rows, public.logs, public.measurements to service_role;
