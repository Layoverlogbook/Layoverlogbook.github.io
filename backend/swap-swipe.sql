-- Swipe swaps: crew offer trips from their roster; others swipe right (request) or left (skip);
-- the owner accepts or declines a request; an accepted request is a match with a private chat for the two.
-- Crew only get trips of their own airline and rank: run crew-rank.sql first.
create table if not exists public.swap_offers (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  airline text not null, base text not null,
  trip_key text not null, code text, city text not null, when_txt text not null, kind text, nights int,
  lines jsonb not null default '[]', note text, ends timestamptz not null,
  active boolean not null default true, created_at timestamptz not null default now(),
  unique (user_id, trip_key)
);
create index if not exists swap_offers_deck on public.swap_offers (airline, ends) where active;
create table if not exists public.swap_requests (
  id bigint generated always as identity primary key,
  offer_id bigint not null references public.swap_offers(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  give_offer bigint references public.swap_offers(id) on delete set null,
  liked boolean not null,                       -- right swipe = true (a request), left = false (skip)
  status text not null default 'pending' check (status in ('pending','accepted','declined','skipped')),
  created_at timestamptz not null default now(), decided_at timestamptz,
  unique (offer_id, from_user)
);
create index if not exists swap_requests_from on public.swap_requests (from_user);
create table if not exists public.swap_messages (
  id bigint generated always as identity primary key,
  request_id bigint not null references public.swap_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists swap_messages_req on public.swap_messages (request_id, id);
alter table public.swap_offers enable row level security;
alter table public.swap_requests enable row level security;
alter table public.swap_messages enable row level security;
-- no direct table access: everything goes through the functions below

create or replace function public._swap_offer_json(o public.swap_offers) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'city', o.city, 'when', o.when_txt, 'kind', o.kind, 'nights', o.nights,
    'lines', o.lines, 'note', o.note, 'ends', o.ends, 'base', o.base,
    'name', coalesce((select name from public.crew_profiles where user_id = o.user_id), 'Crew member'),
    'av', (select avatar from public.crew_profiles where user_id = o.user_id))
$$;

-- offer trips (adds them, or updates ones already offered)
create or replace function public.swap_offer_add(p_airline text, p_base text, p_trips jsonb, p_note text default null)
returns int language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); t jsonb; n int := 0;
begin
  perform public._crew_only();
  if public.crew_my_rank() is null then raise exception 'Choose your rank on SwapSwipe first, then offer your trips.'; end if;
  if jsonb_typeof(p_trips) <> 'array' or jsonb_array_length(p_trips) = 0 then raise exception 'Pick at least one trip.'; end if;
  if jsonb_array_length(p_trips) > 40 then raise exception 'Too many trips at once.'; end if;
  if p_note is not null and p_note ~* '(https?://|www\.)' then raise exception 'Leave links out of swap notes.'; end if;
  for t in select * from jsonb_array_elements(p_trips) loop
    insert into public.swap_offers (user_id, airline, base, trip_key, code, city, when_txt, kind, nights, lines, note, ends)
    values (uid, upper(left(p_airline, 4)), upper(left(p_base, 4)), left(t->>'key', 160), left(t->>'code', 30), left(coalesce(t->>'city','Trip'), 80),
            left(coalesce(t->>'when',''), 80), left(t->>'kind', 40), nullif(t->>'nights','')::int,
            coalesce((select jsonb_agg(left(x, 120)) from (select x from jsonb_array_elements_text(t->'lines') x limit 12) y), '[]'),
            nullif(left(btrim(coalesce(p_note,'')), 400), ''), to_timestamp((t->>'ends')::double precision / 1000))
    on conflict (user_id, trip_key) do update set active = true, note = excluded.note, lines = excluded.lines,
      kind = excluded.kind, nights = excluded.nights, ends = excluded.ends, airline = excluded.airline, base = excluded.base;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.swap_offer_remove(p_id bigint) returns void
language sql security definer set search_path to '' as $$
  update public.swap_offers set active = false where id = p_id and user_id = (select auth.uid());
$$;

create or replace function public.swap_my_offers() returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  perform public._crew_only();
  return coalesce((select jsonb_agg(public._swap_offer_json(o) order by o.ends) from public.swap_offers o
                   where o.user_id = (select auth.uid()) and o.active and o.ends > now()), '[]');
end $$;

-- cards to swipe: same airline and rank, someone else's, still to come, not swiped yet
create or replace function public.swap_deck(p_airline text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); my_rank text := public.crew_my_rank();   -- none chosen yet: no trips
begin
  perform public._crew_only();
  return coalesce((select jsonb_agg(public._swap_offer_json(o) order by o.ends) from (
      select * from public.swap_offers o
      where o.active and o.ends > now() and o.airline = upper(left(p_airline, 4)) and o.user_id <> uid
        and (select rank from public.crew_profiles where user_id = o.user_id) = my_rank
        and not exists (select 1 from public.swap_requests r where r.offer_id = o.id and r.from_user = uid)
      order by o.ends limit 40) o), '[]');
end $$;

-- swipe: right = ask for this trip (optionally giving one of mine), left = skip it
create or replace function public.swap_swipe(p_offer bigint, p_right boolean, p_give bigint default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); o public.swap_offers; rid bigint;
begin
  perform public._crew_only();
  select * into o from public.swap_offers where id = p_offer and active;
  if o.id is null then raise exception 'This trip is no longer offered.'; end if;
  if o.user_id = uid then raise exception 'That is your own trip.'; end if;
  if p_right and coalesce((select rank from public.crew_profiles where user_id = o.user_id) <> public.crew_my_rank(), true) then
    raise exception 'You can only swap with crew of your rank.'; end if;
  if p_give is not null and not exists (select 1 from public.swap_offers where id = p_give and user_id = uid and active) then p_give := null; end if;
  insert into public.swap_requests (offer_id, from_user, give_offer, liked, status)
  values (p_offer, uid, case when p_right then p_give end, p_right, case when p_right then 'pending' else 'skipped' end)
  on conflict (offer_id, from_user) do update set liked = excluded.liked, give_offer = excluded.give_offer, status = excluded.status, created_at = now()
  returning id into rid;
  return jsonb_build_object('id', rid);
end $$;

-- requests to me, what I asked for, and matches
create or replace function public.swap_inbox() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid());
begin
  perform public._crew_only();
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'mine', public._swap_offer_json(o),
        'give', case when g.id is not null then public._swap_offer_json(g) end,
        'name', coalesce((select name from public.crew_profiles where user_id = r.from_user), 'Crew member'),
        'av', (select avatar from public.crew_profiles where user_id = r.from_user)) order by r.created_at desc)
      from public.swap_requests r join public.swap_offers o on o.id = r.offer_id left join public.swap_offers g on g.id = r.give_offer
      where o.user_id = uid and r.status = 'pending' and o.ends > now()), '[]'),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'trip', public._swap_offer_json(o)) order by r.created_at desc)
      from public.swap_requests r join public.swap_offers o on o.id = r.offer_id
      where r.from_user = uid and r.liked and r.status in ('pending','declined') and o.ends > now()), '[]'),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.decided_at,
        'trip', public._swap_offer_json(o), 'give', case when g.id is not null then public._swap_offer_json(g) end,
        'i_own', o.user_id = uid,
        'name', coalesce((select name from public.crew_profiles where user_id = case when o.user_id = uid then r.from_user else o.user_id end), 'Crew member'),
        'av', (select avatar from public.crew_profiles where user_id = case when o.user_id = uid then r.from_user else o.user_id end),
        'last', (select jsonb_build_object('t', m.body, 'at', m.created_at, 'me', m.user_id = uid) from public.swap_messages m where m.request_id = r.id order by m.id desc limit 1))
        order by coalesce((select max(m.created_at) from public.swap_messages m where m.request_id = r.id), r.decided_at) desc)
      from public.swap_requests r join public.swap_offers o on o.id = r.offer_id left join public.swap_offers g on g.id = r.give_offer
      where r.status = 'accepted' and (o.user_id = uid or r.from_user = uid)), '[]'));
end $$;

create or replace function public.swap_decide(p_request bigint, p_accept boolean) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform public._crew_only();
  update public.swap_requests r set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now()
  from public.swap_offers o
  where r.id = p_request and o.id = r.offer_id and o.user_id = (select auth.uid()) and r.status = 'pending';
  if not found then raise exception 'This request is no longer open.'; end if;
end $$;

-- private chat for the two crew of a match
create or replace function public._swap_party(p_request bigint) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.swap_requests r join public.swap_offers o on o.id = r.offer_id
                 where r.id = p_request and r.status = 'accepted' and (select auth.uid()) in (o.user_id, r.from_user))
$$;
create or replace function public.swap_chat(p_request bigint, p_after bigint default 0) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if not public._swap_party(p_request) then raise exception 'Only the two crew of this match can see this chat.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 't', m.body, 'at', m.created_at, 'me', m.user_id = (select auth.uid())) order by m.id)
                   from (select * from public.swap_messages where request_id = p_request and id > coalesce(p_after,0) order by id limit 200) m), '[]');
end $$;
create or replace function public.swap_say(p_request bigint, p_body text) returns bigint
language plpgsql security definer set search_path to '' as $$
declare b text := btrim(coalesce(p_body,'')); nid bigint;
begin
  if not public._swap_party(p_request) then raise exception 'Only the two crew of this match can write here.'; end if;
  if b = '' then raise exception 'Write a message.'; end if;
  if (select count(*) from public.swap_messages where user_id = (select auth.uid()) and created_at > now() - interval '1 minute') >= 20 then raise exception 'Slow down a little.'; end if;
  insert into public.swap_messages (request_id, user_id, body) values (p_request, (select auth.uid()), left(b, 1000)) returning id into nid;
  return nid;
end $$;

-- how many swap things wait for me (requests to answer, plus matches with a new message from the other crew)
create or replace function public.swap_badge(p_seen timestamptz default null) returns int
language sql stable security definer set search_path to '' as $$
  select (select count(*) from public.swap_requests r join public.swap_offers o on o.id = r.offer_id
          where o.user_id = (select auth.uid()) and r.status = 'pending' and o.ends > now())::int
       + (select count(*) from public.swap_messages m join public.swap_requests r on r.id = m.request_id join public.swap_offers o on o.id = r.offer_id
          where r.status = 'accepted' and (select auth.uid()) in (o.user_id, r.from_user) and m.user_id <> (select auth.uid())
            and m.created_at > coalesce(p_seen, now() - interval '7 days'))::int
$$;

revoke all on function public._swap_offer_json(public.swap_offers), public._swap_party(bigint) from public, anon, authenticated;
revoke all on function public.swap_offer_add(text,text,jsonb,text), public.swap_offer_remove(bigint), public.swap_my_offers(), public.swap_deck(text),
  public.swap_swipe(bigint,boolean,bigint), public.swap_inbox(), public.swap_decide(bigint,boolean), public.swap_chat(bigint,bigint),
  public.swap_say(bigint,text), public.swap_badge(timestamptz) from public, anon;
grant execute on function public.swap_offer_add(text,text,jsonb,text), public.swap_offer_remove(bigint), public.swap_my_offers(), public.swap_deck(text),
  public.swap_swipe(bigint,boolean,bigint), public.swap_inbox(), public.swap_decide(bigint,boolean), public.swap_chat(bigint,bigint),
  public.swap_say(bigint,text), public.swap_badge(timestamptz) to authenticated;

-- swap_history(): every request you sent or received, with its result (Settings > Swap history).
-- See the migration "swap_history" for the function body.
