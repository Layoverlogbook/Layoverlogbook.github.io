-- Layover Logbook: scheduled times of flight numbers (shared cache, filled by the flight-lookup Edge Function).
-- Used when a roster shows only flight numbers: the guessed report/release times are replaced by the real schedule.
-- Times are local at each airport, "HH:MM". arr_day = 1 when the flight lands the next calendar day (local).
create table if not exists public.flight_times (
  flight text primary key,
  dep text not null check (dep ~ '^[0-2][0-9]:[0-5][0-9]$'),
  arr text not null check (arr ~ '^[0-2][0-9]:[0-5][0-9]$'),
  arr_day smallint not null default 0 check (arr_day between -1 and 2),
  dep_off numeric not null check (dep_off between -12 and 14),
  arr_off numeric not null check (arr_off between -12 and 14),
  block_minutes integer not null check (block_minutes between 10 and 1200),
  updated_at timestamptz not null default now()
);
alter table public.flight_times enable row level security;
-- No policies: only the Edge Functions (service role) read and write it.

insert into public.flight_times (flight, dep, arr, arr_day, dep_off, arr_off, block_minutes) values
  ('QR1109', '22:20', '23:15', 0, 3, 3, 55),
  ('QR620',  '20:00', '01:30', 1, 3, 5, 210)
on conflict (flight) do nothing;
