-- Layover Logbook: one free roster read for free users, and the airline news cache.
-- Run once in Supabase > SQL editor (safe to run again).

-- ---------- One free roster read ----------
-- A row here means this account has used its free read. Pro users never use it up.
create table if not exists public.roster_free_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  used_at timestamptz not null default now()
);
alter table public.roster_free_reads enable row level security;  -- no policies: only the functions below touch it

-- How many free reads the caller has left (1 or 0).
create or replace function public.roster_free_left()
returns int language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 0
              when exists (select 1 from roster_free_reads where user_id = auth.uid()) then 0
              else 1 end;
$$;

-- Marks the caller's free read as used. Returns true the first time, false after.
create or replace function public.roster_free_use()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  insert into roster_free_reads(user_id) values (auth.uid()) on conflict do nothing;
  return found;
end $$;

revoke all on function public.roster_free_left() from public, anon;
revoke all on function public.roster_free_use() from public, anon;
grant execute on function public.roster_free_left() to authenticated;
grant execute on function public.roster_free_use() to authenticated;

-- ---------- Airline news ----------
-- Headlines only (title, source, date, link). Filled by the airline-news Edge Function.
create table if not exists public.airline_news (
  id text primary key,               -- hash of the article link
  title text not null check (length(title) <= 300),
  link text not null check (link ~ '^https://'),
  source text not null,
  published_at timestamptz not null,
  airlines text[] not null default '{}',   -- IATA codes mentioned in the headline, e.g. {QR,EK}
  fetched_at timestamptz not null default now()
);
create index if not exists airline_news_pub on public.airline_news (published_at desc);
create index if not exists airline_news_airlines on public.airline_news using gin (airlines);
alter table public.airline_news enable row level security;  -- read through airline_news_list only

create table if not exists public.airline_news_state (
  id int primary key default 1 check (id = 1),
  refreshed_at timestamptz not null default 'epoch'
);
insert into public.airline_news_state(id) values (1) on conflict do nothing;
alter table public.airline_news_state enable row level security;

-- Latest headlines, optionally for one airline (IATA code). 30 per page, older pages with p_before.
create or replace function public.airline_news_list(p_airline text default null, p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'refreshed_at', (select refreshed_at from airline_news_state where id = 1),
    'items', coalesce(jsonb_agg(jsonb_build_object('id', n.id, 't', n.title, 'u', n.link, 's', n.source,
                                                   'at', n.published_at, 'a', n.airlines) order by n.published_at desc), '[]'::jsonb))
  from (
    select * from airline_news
    where (p_airline is null or p_airline = '' or upper(p_airline) = any(airlines))
      and (p_before is null or published_at < p_before)
      and published_at > now() - interval '30 days'
    order by published_at desc limit 30
  ) n;
$$;
revoke all on function public.airline_news_list(text, timestamptz) from public;
grant execute on function public.airline_news_list(text, timestamptz) to anon, authenticated;

-- Old headlines are removed after 60 days by the refresh function.

-- ---------- Crew talk about airline news ----------
-- Crew can post with the category "News". They show in the News screen (mode 'news'), from every city.
alter table public.crew_posts drop constraint if exists crew_posts_category_check;
alter table public.crew_posts add constraint crew_posts_category_check
  check (category = any (array['Food','Sights','Shopping','Transport','Safety','Other','Deal','News']));
create index if not exists crew_posts_news_idx on public.crew_posts (id desc) where category = 'News' and not hidden;

create or replace function public._crew_post_add(p_dest text, p_name text, p_cat text, p_body text, p_place text, p_rating integer, p_photo text)
 returns bigint language plpgsql security definer set search_path to '' as $function$
declare
  uid uuid := (select auth.uid());
  txt text := btrim(regexp_replace(coalesce(p_body, ''), '[ \t]+', ' ', 'g'));
  plc text := nullif(btrim(coalesce(p_place, '')), '');
  new_id bigint;
begin
  if uid is null then raise exception 'Sign in to post.'; end if;
  if not exists (select 1 from public.crew_profiles where user_id = uid) then
    raise exception 'Choose your crew name first.'; end if;
  if p_photo is not null and p_photo !~ ('^' || uid::text || '/[0-9a-f-]{36}\.(jpg|mp4|mov)$') then
    raise exception 'That photo or video could not be attached. Try again.'; end if;
  if char_length(txt) < 3 and p_photo is null then raise exception 'Write a few words or add a photo or video.'; end if;
  if char_length(txt) > 500 then raise exception 'Keep the post under 500 characters.'; end if;
  if plc is not null and char_length(plc) > 60 then raise exception 'Keep the place name under 60 characters.'; end if;
  if p_rating is not null and p_rating not between 1 and 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  if p_cat is null or p_cat not in ('Food','Sights','Shopping','Transport','Safety','Other','Deal','News') then
    raise exception 'Choose a category.'; end if;
  if p_dest is null or char_length(p_dest) not between 2 and 80 then
    raise exception 'Choose a destination first.'; end if;
  if (select count(*) from public.crew_posts where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You''ve posted 10 times today. Come back tomorrow to share more.'; end if;
  insert into public.crew_posts (user_id, dest_key, dest_name, category, body, place, rating, photo_path)
  values (uid, p_dest, left(coalesce(nullif(btrim(p_name), ''), p_dest), 80), p_cat, txt, plc, p_rating, p_photo)
  returning id into new_id;
  return new_id;
end $function$;

create or replace function public._crew_feed2(p_mode text, p_dest text, p_before bigint, p_author uuid default null::uuid)
 returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare
  uid uuid := (select auth.uid());
  full_access boolean := public._full_access(uid);
  open_mode boolean := p_mode in ('deals','author','news');
  lim int; total int; posts jsonb;
begin
  lim := case when full_access or open_mode then 20 when p_before is null then 10 else 0 end;
  select count(*) into total from public.crew_posts p
   where not p.hidden
     and case p_mode
           when 'city' then p.dest_key = p_dest
           when 'following' then exists (select 1 from public.crew_follows f where f.follower = uid and f.followee = p.user_id)
           when 'deals' then p.category = 'Deal' and (p.deal_until is null or p.deal_until >= current_date) and (p_dest is null or p.dest_key = p_dest)
           when 'news' then p.category = 'News'
           when 'author' then p.user_id = p_author
           else true end;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]'::jsonb) into posts
  from (
    select p.id, coalesce(pr.name, 'Crew member') as name, pr.avatar as av, p.dest_key, p.dest_name, p.category as c, p.body as t,
           p.place, p.rating, p.photo_path as photo, p.likes, p.comments, p.created_at as at,
           p.deal, p.deal_until as until,
           p.user_id = uid as mine,
           exists (select 1 from public.crew_post_likes l where l.post_id = p.id and l.user_id = uid) as liked
    from public.crew_posts p
    left join public.crew_profiles pr on pr.user_id = p.user_id
    where not p.hidden
      and case p_mode
            when 'city' then p.dest_key = p_dest
            when 'following' then exists (select 1 from public.crew_follows f where f.follower = uid and f.followee = p.user_id)
            when 'deals' then p.category = 'Deal' and (p.deal_until is null or p.deal_until >= current_date) and (p_dest is null or p.dest_key = p_dest)
            when 'news' then p.category = 'News'
            when 'author' then p.user_id = p_author
            else true end
      and (p_before is null or ((full_access or open_mode) and p.id < p_before))
    order by p.id desc
    limit lim
  ) r;
  return jsonb_build_object('full', full_access or open_mode, 'total', total, 'posts', posts,
    'me', (select name from public.crew_profiles where user_id = uid),
    'me_av', (select avatar from public.crew_profiles where user_id = uid));
end $function$;

create or replace function public.crew_feed_view(p_mode text, p_dest text default null::text, p_before bigint default null::bigint)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
begin
  perform public._crew_only();
  if p_mode not in ('following','deals','news') then raise exception 'Unknown view.'; end if;
  return public._crew_feed2(p_mode, p_dest, p_before) || jsonb_build_object('member', true);
end $function$;

-- ---------- Update: roster check, Off together and the fatigue dashboard are free ----------
-- roster_friends no longer checks for Pro. Roster reading is free with a limit of 10 reads a day per user.
create table if not exists public.roster_reads (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists roster_reads_user_at on public.roster_reads (user_id, at desc);
alter table public.roster_reads enable row level security;
create or replace function public.roster_read_take()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if (select count(*) from roster_reads where user_id = auth.uid() and at > now() - interval '24 hours') >= 10 then return false; end if;
  insert into roster_reads(user_id) values (auth.uid());
  delete from roster_reads where at < now() - interval '7 days';
  return true;
end $$;
revoke all on function public.roster_read_take() from public, anon;
grant execute on function public.roster_read_take() to authenticated;

-- Gives back the caller's latest roster read when reading failed, so failures don't use up the daily 10.
create or replace function public.roster_read_refund()
returns void language sql security definer set search_path = public as $$
  delete from roster_reads where id = (select id from roster_reads where user_id = auth.uid() and at > now() - interval '10 minutes' order by at desc limit 1);
$$;
revoke all on function public.roster_read_refund() from public, anon;
grant execute on function public.roster_read_refund() to authenticated;

-- ---------- Flight number -> airports, learned from crew (see roster-read.ts fillRoutes) ----------
create table if not exists public.flight_routes (
  flight text primary key check (flight ~ '^[A-Z0-9]{2}[0-9]{1,4}$'),
  route text not null check (route ~ '^[A-Z]{3}(-[A-Z]{3}){1,3}$'),
  source text not null default 'crew' check (source in ('crew','api')),
  confirms int not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.flight_routes enable row level security;
-- functions flight_routes_get(text[]), flight_route_set(text,text), flight_route_cache(text,text): see migration "flight_routes"
