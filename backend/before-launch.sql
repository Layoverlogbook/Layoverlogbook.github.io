-- Before launch: what the test agents found (January 2027). Safe to run again.
-- 1) Swaps: an answered request can't be overwritten, closed requests can't be accepted, two crossing requests make one match,
--    the crew member who asked hears about the match, and asking is one step (no flight left on SwapSwipe without a request).
-- 2) Private accounts: comments, likes and reports follow the same rule as the feed.
-- 3) Blocking is kept in the account and works everywhere, also after a change of name.
-- 4) Sending something again because the answer got lost doesn't post it twice. Deleting an account corrects the counts.
-- 5) Airports corrected by one crew member count for the others once a second one says the same.

-- ---------- blocking ----------
create table if not exists public.crew_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
create index if not exists crew_blocks_blocked on public.crew_blocks (blocked);
alter table public.crew_blocks enable row level security;
revoke all on public.crew_blocks from anon, authenticated;

-- one of the two blocked the other
create or replace function public._blocked(a uuid, b uuid) returns boolean
 language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.crew_blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;
revoke execute on function public._blocked(uuid, uuid) from public, anon, authenticated;

create or replace function public.crew_blocked() returns jsonb
 language sql stable security definer set search_path to '' as $$
  select coalesce((select jsonb_agg(p.name order by lower(p.name)) from public.crew_blocks b
                   join public.crew_profiles p on p.user_id = b.blocked where b.blocker = (select auth.uid())), '[]')
$$;
revoke execute on function public.crew_blocked() from public, anon;
grant execute on function public.crew_blocked() to authenticated;

-- block or unblock someone by crew name; without a name, p_on = false unblocks everyone. Gives my list back.
create or replace function public.crew_block(p_name text, p_on boolean default true) returns jsonb
 language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); tgt uuid;
begin
  perform public._crew_only();
  if p_name is null and not p_on then
    delete from public.crew_blocks where blocker = uid;
    return public.crew_blocked();
  end if;
  select user_id into tgt from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if tgt is null then raise exception 'That crew member isn''t here any more.'; end if;
  if tgt = uid then raise exception 'That''s you.'; end if;
  if p_on then
    insert into public.crew_blocks (blocker, blocked) values (uid, tgt) on conflict do nothing;
    delete from public.crew_follows where (follower = uid and followee = tgt) or (follower = tgt and followee = uid);
    delete from public.crew_follow_requests where (requester = uid and target = tgt) or (requester = tgt and target = uid);
  else
    delete from public.crew_blocks where blocker = uid and blocked = tgt;
  end if;
  return public.crew_blocked();
end $$;
revoke execute on function public.crew_block(text, boolean) from public, anon;
grant execute on function public.crew_block(text, boolean) to authenticated;

create or replace function public._can_see(p_author uuid, p_viewer uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_author = p_viewer
      or (not public._blocked(p_author, p_viewer)
          and (not coalesce((select is_private from public.crew_profiles where user_id = p_author), false)
               or exists (select 1 from public.crew_follows f where f.follower = p_viewer and f.followee = p_author)))
$function$;

create or replace function public.crew_profile(p_name text, p_before bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); them public.crew_profiles%rowtype; see boolean;
begin
  perform public._crew_only();
  select * into them from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if not found or exists (select 1 from public.crew_blocks where blocker = them.user_id and blocked = uid) then
    raise exception 'That crew member isn''t here any more.'; end if;
  see := public._can_see(them.user_id, uid);
  return jsonb_build_object(
    'name', them.name, 'av', them.avatar, 'is_me', them.user_id = uid,
    'is_private', them.is_private, 'locked', not see,
    'i_follow', exists (select 1 from public.crew_follows where follower = uid and followee = them.user_id),
    'requested', exists (select 1 from public.crew_follow_requests where requester = uid and target = them.user_id),
    'follows_me', exists (select 1 from public.crew_follows where follower = them.user_id and followee = uid),
    'followers', (select count(*) from public.crew_follows where followee = them.user_id),
    'following', (select count(*) from public.crew_follows where follower = them.user_id),
    'post_count', (select count(*) from public.crew_posts where user_id = them.user_id and not hidden),
    'since', them.created_at
  ) || case when see then public._crew_feed2('author', null, p_before, them.user_id)
            else jsonb_build_object('full', true, 'total', 0, 'posts', '[]'::jsonb) end;
end $function$;

create or replace function public.crew_follow(p_name text, p_on boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); tgt uuid; priv boolean; requested boolean := false;
begin
  perform public._crew_only();
  if not exists (select 1 from public.crew_profiles where user_id = uid) then raise exception 'Choose your crew name first.'; end if;
  select user_id, is_private into tgt, priv from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if tgt is null or public._blocked(uid, tgt) then raise exception 'That crew member isn''t here any more.'; end if;
  if tgt = uid then raise exception 'That''s you.'; end if;
  if p_on then
    if (select count(*) from public.crew_follows where follower = uid and created_at > now() - interval '24 hours') >= 200 then
      raise exception 'You''ve followed a lot of crew today. Try again tomorrow.'; end if;
    if (select count(*) from public.crew_follows where follower = uid) >= 2000 then
      raise exception 'You can follow up to 2,000 crew.'; end if;
    if priv and not exists (select 1 from public.crew_follows where follower = uid and followee = tgt) then
      insert into public.crew_follow_requests (requester, target) values (uid, tgt) on conflict do nothing;
      requested := true;
    else
      insert into public.crew_follows (follower, followee) values (uid, tgt) on conflict do nothing;
    end if;
  else
    delete from public.crew_follows where follower = uid and followee = tgt;
    delete from public.crew_follow_requests where requester = uid and target = tgt;
  end if;
  return jsonb_build_object('i_follow', p_on and not requested, 'requested', requested,
    'followers', (select count(*) from public.crew_follows where followee = tgt));
end $function$;

create or replace function public.crew_chat_list(p_room text, p_after bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  perform public._crew_only();
  return jsonb_build_object(
    'me', (select name from public.crew_profiles where user_id = uid),
    'messages', coalesce((select jsonb_agg(x order by x.id) from (
      select m.id, coalesce(p.name, 'Crew') as name, m.body, m.photo_path as photo, m.created_at as at, m.user_id = uid as mine
      from public.crew_messages m left join public.crew_profiles p on p.user_id = m.user_id
      where m.room = p_room and not m.hidden and (p_after is null or m.id > p_after) and not public._blocked(m.user_id, uid)
      order by m.id desc limit case when p_after is null then 60 else 200 end) x), '[]'::jsonb));
end $function$;


-- ---------- private accounts: who can see a post can read its comments, comment, like and report it ----------
create or replace function public._crew_comments_for(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when (select auth.uid()) is null then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(pr.name, 'Crew member'), 'av', pr.avatar, 't', c.body,
                                                  'at', c.created_at, 'mine', c.user_id = (select auth.uid())) order by c.id)
              from (select * from public.crew_comments where post_id = p_id order by id desc limit 100) c
              left join public.crew_profiles pr on pr.user_id = c.user_id
              where exists (select 1 from public.crew_posts p where p.id = p_id and not p.hidden and public._can_see(p.user_id, (select auth.uid())))
                and not public._blocked(c.user_id, (select auth.uid()))), '[]'::jsonb) end;
$function$;

create or replace function public._crew_comment_add(p_id bigint, p_body text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
  txt text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  new_id bigint;
begin
  if uid is null then raise exception 'Sign in to comment.'; end if;
  if not exists (select 1 from public.crew_profiles where user_id = uid) then
    raise exception 'Choose your crew name first.'; end if;
  if char_length(txt) < 1 then raise exception 'Write a comment first.'; end if;
  if char_length(txt) > 300 then raise exception 'Keep the comment under 300 characters.'; end if;
  if not exists (select 1 from public.crew_posts where id = p_id and not hidden and public._can_see(user_id, uid)) then
    raise exception 'That post is no longer available.'; end if;
  -- sent again because the answer got lost: it is already there
  select id into new_id from public.crew_comments where post_id = p_id and user_id = uid and body = txt and created_at > now() - interval '1 minute' limit 1;
  if new_id is not null then return new_id; end if;
  if (select count(*) from public.crew_comments where user_id = uid and created_at > now() - interval '24 hours') >= 60 then
    raise exception 'You''ve commented a lot today. Come back tomorrow.'; end if;
  insert into public.crew_comments (post_id, user_id, body) values (p_id, uid, txt) returning id into new_id;
  update public.crew_posts p set comments = (select count(*) from public.crew_comments c where c.post_id = p_id) where p.id = p_id;
  return new_id;
end $function$;

create or replace function public._crew_like(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
  now_liked boolean;
  n integer;
begin
  if uid is null then raise exception 'Sign in to like posts.'; end if;
  if not exists (select 1 from public.crew_posts where id = p_id and not hidden and public._can_see(user_id, uid)) then
    raise exception 'That post is no longer available.'; end if;
  if exists (select 1 from public.crew_post_likes where post_id = p_id and user_id = uid) then
    delete from public.crew_post_likes where post_id = p_id and user_id = uid; now_liked := false;
  else
    insert into public.crew_post_likes (post_id, user_id) values (p_id, uid); now_liked := true;
  end if;
  update public.crew_posts p set likes = (select count(*) from public.crew_post_likes l where l.post_id = p_id)
   where p.id = p_id returning p.likes into n;
  return jsonb_build_object('likes', n, 'liked', now_liked);
end $function$;

create or replace function public._crew_report(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sign in to report a post.'; end if;
  if not exists (select 1 from public.crew_posts where id = p_id and public._can_see(user_id, uid)) then return; end if;
  insert into public.crew_post_reports (post_id, user_id) values (p_id, uid) on conflict do nothing;
  if (select count(*) from public.crew_post_reports where post_id = p_id) >= 3 then
    update public.crew_posts set hidden = true where id = p_id;
  end if;
end $function$;

create or replace function public.crew_notif_count()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) uid,
                     coalesce((select notif_seen from public.crew_profiles where user_id = (select auth.uid())), now() - interval '30 days') seen)
  select (select count(*) from public.crew_follow_requests, me where target = me.uid)::int
       + (select count(*) from public.crew_follows f, me where f.followee = me.uid and f.created_at > me.seen)::int
       + (select count(*) from public.crew_post_likes l join public.crew_posts p on p.id = l.post_id, me
            where p.user_id = me.uid and not p.hidden and l.user_id <> me.uid and l.created_at > me.seen and not public._blocked(l.user_id, me.uid))::int
       + (select count(*) from public.crew_comments c join public.crew_posts p on p.id = c.post_id, me
            where p.user_id = me.uid and not p.hidden and c.user_id <> me.uid and c.created_at > me.seen and not public._blocked(c.user_id, me.uid))::int
$function$;

create or replace function public.crew_notifications()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); seen timestamptz;
begin
  perform public._crew_only();
  select notif_seen into seen from public.crew_profiles where user_id = uid;
  return jsonb_build_object(
    'is_private', coalesce((select is_private from public.crew_profiles where user_id = uid), false),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('name', pr.name, 'av', pr.avatar, 'at', r.created_at) order by r.created_at desc)
       from public.crew_follow_requests r join public.crew_profiles pr on pr.user_id = r.requester where r.target = uid), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('name', pr.name, 'av', pr.avatar, 'at', f.created_at,
         'new', seen is null or f.created_at > seen,
         'i_follow', exists (select 1 from public.crew_follows x where x.follower = uid and x.followee = f.follower),
         'i_requested', exists (select 1 from public.crew_follow_requests x where x.requester = uid and x.target = f.follower)) order by f.created_at desc)
       from (select * from public.crew_follows where followee = uid and created_at > now() - interval '30 days' order by created_at desc limit 40) f
       join public.crew_profiles pr on pr.user_id = f.follower), '[]'),
    'activity', coalesce((select jsonb_agg(a order by a->>'at' desc) from (
       select jsonb_build_object('kind', x.kind, 'name', pr.name, 'av', pr.avatar, 'at', x.at, 'post', x.post_id,
              'post_text', left(coalesce(p.body, p.place, ''), 60), 'photo', p.photo_path, 'text', left(x.body, 120),
              'new', seen is null or x.at > seen) a
       from (select 'like' kind, l.post_id, l.user_id, l.created_at at, null::text body from public.crew_post_likes l
             union all
             select 'comment', c.post_id, c.user_id, c.created_at, c.body from public.crew_comments c) x
       join public.crew_posts p on p.id = x.post_id and p.user_id = uid and not p.hidden
       join public.crew_profiles pr on pr.user_id = x.user_id
       where x.user_id <> uid and x.at > now() - interval '30 days' and not public._blocked(x.user_id, uid)
       order by x.at desc limit 50) t), '[]'));
end $function$;


-- ---------- posting ----------
create or replace function public._crew_post_add(p_dest text, p_name text, p_cat text, p_body text, p_place text, p_rating integer, p_photo text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if p_cat is null or p_cat not in ('Food','Sights','Shopping','Transport','Safety','Other','Deal','News','Swap') then
    raise exception 'Choose a category.'; end if;
  if p_cat = 'Swap' and (p_photo is null or p_dest !~ '^SWAP:[A-Z0-9]{2,3}:[A-Z]{3}$') then
    raise exception 'Add your roster picture to post a swap.'; end if;
  if p_cat <> 'Swap' and p_dest like 'SWAP:%' then raise exception 'Choose a destination first.'; end if;
  if p_dest is null or char_length(p_dest) not between 2 and 80 then
    raise exception 'Choose a destination first.'; end if;
  -- sent again because the answer got lost: the post is already there
  select id into new_id from public.crew_posts where user_id = uid and dest_key = p_dest and category = p_cat and body = txt
    and place is not distinct from plc and photo_path is not distinct from p_photo and created_at > now() - interval '10 minutes' limit 1;
  if new_id is not null then return new_id; end if;
  if (select count(*) from public.crew_posts where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You''ve posted 10 times today. Come back tomorrow to share more.'; end if;
  insert into public.crew_posts (user_id, dest_key, dest_name, category, body, place, rating, photo_path)
  values (uid, p_dest, left(coalesce(nullif(btrim(p_name), ''), p_dest), 80), p_cat, txt, plc, p_rating, p_photo)
  returning id into new_id;
  return new_id;
end $function$;

create or replace function public.crew_chat_send(p_room text, p_body text, p_photo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); nm text; b text := btrim(coalesce(p_body,'')); m public.crew_messages;
begin
  perform public._crew_only();
  select name into nm from public.crew_profiles where user_id = uid;
  if nm is null then raise exception 'Pick your crew name first.'; end if;
  if coalesce(p_room,'') !~ '^[a-z0-9:_-]{2,60}$' then raise exception 'Unknown chat room.'; end if;
  if char_length(b) > 500 then raise exception 'Keep messages under 500 characters.'; end if;
  if b = '' and p_photo is null then raise exception 'Write a message or add a photo.'; end if;
  if p_photo is not null and (p_photo !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' or split_part(p_photo,'/',1) <> uid::text) then
    raise exception 'That photo could not be sent.'; end if;
  if public._count_links(b) > 1 then raise exception 'Messages can contain at most one link.'; end if;
  -- sent again because the answer got lost: it is already there
  select * into m from public.crew_messages where user_id = uid and room = p_room
    and case when p_photo is null then photo_path is null and body = b and created_at > now() - interval '30 seconds' else photo_path = p_photo end
   order by id desc limit 1;
  if m.id is not null then
    return jsonb_build_object('id', m.id, 'name', nm, 'body', m.body, 'photo', m.photo_path, 'at', m.created_at, 'mine', true); end if;
  if (select count(*) from public.crew_messages where user_id = uid and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'Slow down a little. Try again in a minute.'; end if;
  insert into public.crew_messages(room, user_id, body, photo_path) values (p_room, uid, b, p_photo) returning * into m;
  return jsonb_build_object('id', m.id, 'name', nm, 'body', m.body, 'photo', m.photo_path, 'at', m.created_at, 'mine', true);
end $function$;

create or replace function public._crew_posts_antispam()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from public.crew_posts where user_id = new.user_id and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'You''re posting very fast. Wait a few minutes and try again.';
  end if;
  if public._count_links(new.body) > 1 then
    raise exception 'Posts can contain at most one link.';
  end if;
  if char_length(new.body) >= 3 and exists (
       select 1 from public.crew_posts
       where user_id = new.user_id and lower(body) = lower(new.body) and created_at > now() - interval '24 hours'
         and not (new.category = 'Deal' and place is distinct from new.place))   -- the same deal at another place is fine
  then
    raise exception 'You already posted this. Write something new.';
  end if;
  return new;
end $function$;

create or replace function public._crew_set_name(p_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if uid is null then raise exception 'Sign in to choose a crew name.'; end if;
  if nm !~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{1,18}[A-Za-z0-9]$' then
    raise exception 'Use 3 to 20 letters (A to Z, no accents) or numbers. Spaces, dots, dashes and underscores are fine in the middle.'; end if;
  -- the app's own name is for the owner
  if lower(regexp_replace(nm, '[^A-Za-z0-9]', '', 'g')) ~ '^(the)?layoverlogbook' and not exists (select 1 from auth.users u join public.crew_owners o on o.email = lower(u.email) where u.id = uid) then
    raise exception 'That name is taken. Try another one.'; end if;
  if exists (select 1 from public.crew_profiles where lower(name) = lower(nm) and user_id <> uid) then
    raise exception 'That name is taken. Try another one.'; end if;
  insert into public.crew_profiles (user_id, name) values (uid, nm)
  on conflict (user_id) do update set name = excluded.name;
  return nm;
end $function$;


-- ---------- deleting an account: other people's posts keep the right counts ----------
create or replace function public.delete_my_account() returns void
 language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); liked bigint[]; said bigint[];
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select array_agg(post_id) into liked from public.crew_post_likes where user_id = uid;
  select array_agg(distinct post_id) into said from public.crew_comments where user_id = uid;
  delete from public.flight_time_reports where user_id = uid;
  update public.flight_routes set updated_by = null where updated_by = uid;
  delete from auth.users where id = uid;
  update public.crew_posts p set likes = (select count(*) from public.crew_post_likes l where l.post_id = p.id) where p.id = any(liked);
  update public.crew_posts p set comments = (select count(*) from public.crew_comments c where c.post_id = p.id) where p.id = any(said);
end $$;


-- ---------- flights ----------
-- Airports corrected by one crew member changed them for everyone at once. Now it works like the times: the correction counts for the
-- others when a second crew member gives the same airports (or when the flight had none yet).
create table if not exists public.flight_route_reports (
  flight text not null check (flight ~ '^[A-Z0-9]{2}[0-9]{1,4}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  route text not null check (route ~ '^[A-Z]{3}(-[A-Z]{3}){1,3}$'),
  created_at timestamptz not null default now(),
  primary key (flight, user_id)
);
create index if not exists flight_route_reports_user on public.flight_route_reports (user_id, created_at);
alter table public.flight_route_reports enable row level security;
revoke all on public.flight_route_reports from anon, authenticated;

create or replace function public.flight_route_set(p_flight text, p_route text) returns void
 language plpgsql security definer set search_path to '' as $$
declare f text := upper(regexp_replace(coalesce(p_flight,''), '[^A-Za-z0-9]', '', 'g'));
        r text := upper(regexp_replace(coalesce(p_route,''), '\s', '', 'g'));
        me uuid := auth.uid(); agree int; owner uuid := 'fe7fdf52-55b1-4dac-b2bd-3aafe479b3cf';
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if f !~ '^[A-Z0-9]{2}[0-9]{1,4}$' then raise exception 'That flight number doesn''t look right.'; end if;
  if r !~ '^[A-Z]{3}(-[A-Z]{3}){1,3}$' then raise exception 'Use airport codes like DOH-LHR.'; end if;
  if (select count(*) from public.flight_route_reports where user_id = me and created_at > now() - interval '1 day') >= 60 then
    raise exception 'That''s a lot of changes today. Try again tomorrow.'; end if;
  insert into public.flight_route_reports(flight, user_id, route) values (f, me, r)
    on conflict (flight, user_id) do update set route = excluded.route, created_at = now();
  select count(*) into agree from public.flight_route_reports where flight = f and route = r;
  if me = owner or agree >= 2 or not exists (select 1 from public.flight_routes where flight = f) then
    insert into public.flight_routes(flight, route, source, updated_by) values (f, r, 'crew', me)
    on conflict (flight) do update set
      confirms = case when flight_routes.route = excluded.route then flight_routes.confirms + 1 else 1 end,
      route = excluded.route, source = 'crew', updated_by = me, updated_at = now();
    delete from public.flight_route_reports where flight = f and route <> r;   -- changing it back takes two again
  end if;
end $$;


-- ---------- swaps ----------
-- can this request still be accepted? Both trips are still offered, both crew have the same rank, and nobody blocked the other
create or replace function public._swap_live(r public.swap_requests) returns boolean
 language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.swap_offers o
    where o.id = r.offer_id and o.active and o.ends > now() and not public._blocked(o.user_id, r.from_user)
      and (r.give_offer is null or exists (select 1 from public.swap_offers g where g.id = r.give_offer and g.active and g.ends > now()))
      and (select rank from public.crew_profiles where user_id = o.user_id) = (select rank from public.crew_profiles where user_id = r.from_user))
$$;
revoke execute on function public._swap_live(public.swap_requests) from public, anon, authenticated;

create or replace function public.swap_badge(p_seen timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select count(*) from public.swap_requests r join public.swap_offers o on o.id = r.offer_id
          where o.user_id = (select auth.uid()) and r.status = 'pending' and public._swap_live(r))::int
       -- someone said yes to what I asked for
       + (select count(*) from public.swap_requests r where r.from_user = (select auth.uid()) and r.status = 'accepted'
            and r.decided_at > coalesce(p_seen, now() - interval '7 days'))::int
       + (select count(*) from public.swap_messages m join public.swap_requests r on r.id = m.request_id join public.swap_offers o on o.id = r.offer_id
          where r.status = 'accepted' and (select auth.uid()) in (o.user_id, r.from_user) and m.user_id <> (select auth.uid())
            and m.created_at > coalesce(p_seen, now() - interval '7 days'))::int
$function$;

create or replace function public.swap_inbox()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  perform public._crew_only();
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'mine', public._swap_offer_json(o),
        'give', case when g.id is not null then public._swap_offer_json(g) end,
        'name', coalesce((select name from public.crew_profiles where user_id = r.from_user), 'Crew member'),
        'av', (select avatar from public.crew_profiles where user_id = r.from_user)) order by r.created_at desc)
      from public.swap_requests r join public.swap_offers o on o.id = r.offer_id left join public.swap_offers g on g.id = r.give_offer
      where o.user_id = uid and r.status = 'pending' and public._swap_live(r)), '[]'),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'status', case when r.status = 'pending' and not public._swap_live(r) then 'closed' else r.status end, 'trip', public._swap_offer_json(o)) order by r.created_at desc)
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
end $function$;

create or replace function public.swap_decide(p_request bigint, p_accept boolean) returns void
 language plpgsql security definer set search_path to '' as $$
declare q public.swap_requests;
begin
  perform public._crew_only();
  select r.* into q from public.swap_requests r join public.swap_offers o on o.id = r.offer_id
   where r.id = p_request and o.user_id = (select auth.uid()) and r.status = 'pending' for update of r;
  if q.id is null then raise exception 'This request is no longer open.'; end if;
  if p_accept and not public._swap_live(q) then
    raise exception 'This swap isn''t possible any more: one of the trips was taken off, or a rank changed.'; end if;
  update public.swap_requests set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now() where id = q.id;
end $$;

create or replace function public.swap_swipe(p_offer bigint, p_right boolean, p_give bigint default null) returns jsonb
 language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); o public.swap_offers; rid bigint; st text := 'pending';
begin
  perform public._crew_only();
  if not p_right then   -- a skip never changes a request that is already there
    insert into public.swap_requests (offer_id, from_user, liked, status)
    select id, uid, false, 'skipped' from public.swap_offers where id = p_offer and user_id <> uid
    on conflict (offer_id, from_user) do nothing;
    return jsonb_build_object('status', 'skipped');
  end if;
  select * into o from public.swap_offers where id = p_offer and active and ends > now();
  if o.id is null or public._blocked(o.user_id, uid) then raise exception 'This trip is no longer offered.'; end if;
  if o.user_id = uid then raise exception 'That is your own trip.'; end if;
  if coalesce((select rank from public.crew_profiles where user_id = o.user_id) <> public.crew_my_rank(), true) then
    raise exception 'You can only swap with crew of your rank.'; end if;
  if p_give is not null and not exists (select 1 from public.swap_offers where id = p_give and user_id = uid and active) then
    raise exception 'The flight you give was taken off SwapSwipe. Ask again.'; end if;
  -- they asked me for exactly this exchange already: it's a match, one for the two of us
  update public.swap_requests r set status = 'accepted', decided_at = now()
   where r.offer_id = p_give and r.from_user = o.user_id and r.give_offer = p_offer and r.status = 'pending' returning r.id into rid;
  if rid is not null then return jsonb_build_object('id', rid, 'status', 'accepted'); end if;
  insert into public.swap_requests as r (offer_id, from_user, give_offer, liked, status) values (p_offer, uid, p_give, true, 'pending')
  on conflict (offer_id, from_user) do update set liked = true, give_offer = excluded.give_offer, status = 'pending', created_at = now()
    where r.status in ('skipped', 'pending')
  returning r.id into rid;
  if rid is null then   -- answered meanwhile: the match (and its chat) or the no stays
    select r.id, r.status into rid, st from public.swap_requests r where r.offer_id = p_offer and r.from_user = uid; end if;
  return jsonb_build_object('id', rid, 'status', st);
end $$;

-- ask for a trip and put the flight I give on SwapSwipe, both or neither
create or replace function public.swap_ask(p_offer bigint, p_airline text, p_base text, p_trip jsonb) returns jsonb
 language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); g bigint; k text := left(p_trip->>'key', 160);
begin
  perform public._crew_only();
  select id into g from public.swap_offers where user_id = uid and trip_key = k and active;
  if g is null then
    perform public.swap_offer_add(p_airline, p_base, jsonb_build_array(p_trip), null);
    select id into g from public.swap_offers where user_id = uid and trip_key = k;
  end if;
  return public.swap_swipe(p_offer, true, g);
end $$;
revoke execute on function public.swap_ask(bigint, text, text, jsonb) from public, anon;
grant execute on function public.swap_ask(bigint, text, text, jsonb) to authenticated;

create or replace function public.swap_deck(p_airline text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid()); my_rank text := public.crew_my_rank();   -- none chosen yet: no trips
begin
  perform public._crew_only();
  return coalesce((select jsonb_agg(public._swap_offer_json(o) order by o.ends) from (
      select * from public.swap_offers o
      where o.active and o.ends > now() and o.airline = upper(left(p_airline, 4)) and o.user_id <> uid
        and (select rank from public.crew_profiles where user_id = o.user_id) = my_rank
        and not public._blocked(o.user_id, uid)
        and not exists (select 1 from public.swap_requests r where r.offer_id = o.id and r.from_user = uid)
        -- its owner offered it to me for one of my trips: that request is under Requests, or was answered
        and not exists (select 1 from public.swap_requests r join public.swap_offers m on m.id = r.offer_id
                        where r.give_offer = o.id and r.from_user = o.user_id and m.user_id = uid and r.status <> 'skipped')
      order by o.ends limit 40) o), '[]');
end $function$;

create or replace function public.swap_offer_add(p_airline text, p_base text, p_trips jsonb, p_note text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    on conflict (user_id, trip_key) do update set active = true, note = case when swap_offers.active then coalesce(excluded.note, swap_offers.note) else excluded.note end, lines = excluded.lines,
      kind = excluded.kind, nights = excluded.nights, ends = excluded.ends, airline = excluded.airline, base = excluded.base;
    n := n + 1;
  end loop;
  if (select count(*) from public.swap_offers where user_id = uid and active and ends > now()) > 60 then
    raise exception 'You have a lot of trips on SwapSwipe already. Remove some first.'; end if;
  return n;
end $function$;

create or replace function public.swap_say(p_request bigint, p_body text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b text := btrim(coalesce(p_body,'')); nid bigint;
begin
  if not public._swap_party(p_request) then raise exception 'Only the two crew of this match can write here.'; end if;
  if b = '' then raise exception 'Write a message.'; end if;
  -- sent again because the answer got lost: it is already there
  select m.id into nid from public.swap_messages m where m.request_id = p_request and m.user_id = (select auth.uid()) and m.body = left(b, 1000)
    and m.created_at > now() - interval '30 seconds' and m.id = (select max(id) from public.swap_messages where request_id = p_request);
  if nid is not null then return nid; end if;
  if (select count(*) from public.swap_messages where user_id = (select auth.uid()) and created_at > now() - interval '1 minute') >= 20 then raise exception 'Slow down a little.'; end if;
  insert into public.swap_messages (request_id, user_id, body) values (p_request, (select auth.uid()), left(b, 1000)) returning id into nid;
  return nid;
end $function$;

create or replace function public.swap_history()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := (select auth.uid());
begin
  perform public._crew_only();
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', r.id, 'dir', case when o.user_id = uid then 'in' else 'out' end,
      'status', case when r.status = 'pending' and not public._swap_live(r) then 'closed' else r.status end, 'at', coalesce(r.decided_at, r.created_at), 'asked', r.created_at,
      'trip', jsonb_build_object('code', o.code, 'city', o.city, 'when', o.when_txt, 'kind', o.kind, 'lines', o.lines),
      'give', case when g.id is not null then jsonb_build_object('code', g.code, 'city', g.city, 'when', g.when_txt, 'kind', g.kind, 'lines', g.lines) end,
      'name', case when r.status = 'accepted' then
        (select name from public.crew_profiles where user_id = case when o.user_id = uid then r.from_user else o.user_id end) end) x
    from public.swap_requests r join public.swap_offers o on o.id = r.offer_id left join public.swap_offers g on g.id = r.give_offer
    where r.liked and (o.user_id = uid or r.from_user = uid)
    order by coalesce(r.decided_at, r.created_at) desc limit 300) t), '[]');
end $function$;

