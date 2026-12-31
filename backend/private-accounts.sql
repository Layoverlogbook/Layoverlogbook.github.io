-- Public or private crew accounts, follow requests and notifications.
-- Public: everyone in the crew feed sees your posts; new followers show in your notifications (follow back or not).
-- Private: only you and the crew you accept see your posts; a follow is a request you accept or decline.
alter table public.crew_profiles add column if not exists is_private boolean not null default false;
alter table public.crew_profiles add column if not exists notif_seen timestamptz;
create table if not exists public.crew_follow_requests (
  requester uuid not null references auth.users(id) on delete cascade,
  target uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester, target)
);
create index if not exists crew_follow_requests_target on public.crew_follow_requests (target, created_at desc);
alter table public.crew_follow_requests enable row level security;

create or replace function public._can_see(p_author uuid, p_viewer uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_author = p_viewer
      or not coalesce((select is_private from public.crew_profiles where user_id = p_author), false)
      or exists (select 1 from public.crew_follows f where f.follower = p_viewer and f.followee = p_author)
$$;
revoke all on function public._can_see(uuid, uuid) from public, anon, authenticated;

create or replace function public._crew_feed2(p_mode text, p_dest text, p_before bigint, p_author uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare
  uid uuid := (select auth.uid());
  full_access boolean := public._full_access(uid);
  open_mode boolean := p_mode in ('deals','author','news','swaps');
  lim int; total int; posts jsonb;
begin
  lim := case when full_access or open_mode then 20 when p_before is null then 10 else 0 end;
  select count(*) into total from public.crew_posts p
   where not p.hidden and public._can_see(p.user_id, uid)
     and case p_mode
           when 'city' then p.dest_key = p_dest
           when 'following' then exists (select 1 from public.crew_follows f where f.follower = uid and f.followee = p.user_id)
           when 'deals' then p.category = 'Deal' and (p.deal_until is null or p.deal_until >= current_date) and (p_dest is null or p.dest_key = p_dest)
           when 'news' then p.category = 'News'
           when 'swaps' then p.category = 'Swap' and (p_dest is null or p.dest_key = p_dest)
           when 'author' then p.user_id = p_author
           else p.category not in ('Swap','News') end;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]'::jsonb) into posts
  from (
    select p.id, coalesce(pr.name, 'Crew member') as name, pr.avatar as av, p.dest_key, p.dest_name, p.category as c, p.body as t,
           p.place, p.rating, p.photo_path as photo, p.likes, p.comments, p.created_at as at,
           p.deal, p.deal_until as until,
           p.user_id = uid as mine,
           exists (select 1 from public.crew_post_likes l where l.post_id = p.id and l.user_id = uid) as liked
    from public.crew_posts p
    left join public.crew_profiles pr on pr.user_id = p.user_id
    where not p.hidden and public._can_see(p.user_id, uid)
      and case p_mode
            when 'city' then p.dest_key = p_dest
            when 'following' then exists (select 1 from public.crew_follows f where f.follower = uid and f.followee = p.user_id)
            when 'deals' then p.category = 'Deal' and (p.deal_until is null or p.deal_until >= current_date) and (p_dest is null or p.dest_key = p_dest)
            when 'news' then p.category = 'News'
            when 'swaps' then p.category = 'Swap' and (p_dest is null or p.dest_key = p_dest)
            when 'author' then p.user_id = p_author
            else p.category not in ('Swap','News') end
      and (p_before is null or ((full_access or open_mode) and p.id < p_before))
    order by p.id desc
    limit lim
  ) r;
  return jsonb_build_object('full', full_access or open_mode, 'total', total, 'posts', posts,
    'me', (select name from public.crew_profiles where user_id = uid),
    'me_av', (select avatar from public.crew_profiles where user_id = uid));
end $function$;

create or replace function public.crew_follow(p_name text, p_on boolean default true)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare uid uuid := (select auth.uid()); tgt uuid; priv boolean; requested boolean := false;
begin
  perform public._crew_only();
  if not exists (select 1 from public.crew_profiles where user_id = uid) then raise exception 'Choose your crew name first.'; end if;
  select user_id, is_private into tgt, priv from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if tgt is null then raise exception 'That crew member isn''t here any more.'; end if;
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

create or replace function public.crew_profile(p_name text, p_before bigint default null)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare uid uuid := (select auth.uid()); them public.crew_profiles%rowtype; see boolean;
begin
  perform public._crew_only();
  select * into them from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if not found then raise exception 'That crew member isn''t here any more.'; end if;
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

-- follower lists of a private account are only for the people who can see it
create or replace function public.crew_follow_list(p_name text, p_kind text)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare uid uuid := (select auth.uid()); target uuid;
begin
  perform public._crew_only();
  select user_id into target from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  if target is null then raise exception 'That crew member isn''t here any more.'; end if;
  if not public._can_see(target, uid) then raise exception 'This account is private.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', pr.name, 'av', pr.avatar,
             'i_follow', exists (select 1 from public.crew_follows x where x.follower = uid and x.followee = pr.user_id),
             'is_me', pr.user_id = uid) order by f.created_at desc)
    from (select * from public.crew_follows f
           where (p_kind = 'followers' and f.followee = target) or (p_kind = 'following' and f.follower = target)
           order by f.created_at desc limit 300) f
    join public.crew_profiles pr on pr.user_id = case when p_kind = 'followers' then f.follower else f.followee end
  ), '[]'::jsonb);
end $function$;

create or replace function public.crew_set_private(p_on boolean) returns boolean
language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid());
begin
  perform public._crew_only();
  update public.crew_profiles set is_private = coalesce(p_on, false) where user_id = uid;
  if not found then raise exception 'Choose your crew name first.'; end if;
  if not coalesce(p_on, false) then   -- going public: waiting requests become followers
    insert into public.crew_follows (follower, followee) select requester, target from public.crew_follow_requests where target = uid on conflict do nothing;
    delete from public.crew_follow_requests where target = uid;
  end if;
  return coalesce(p_on, false);
end $$;

-- notifications: follow requests to answer, and crew who started following you
create or replace function public.crew_notifications() returns jsonb
language plpgsql security definer set search_path to '' as $$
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
       join public.crew_profiles pr on pr.user_id = f.follower), '[]'));
end $$;

create or replace function public.crew_notif_count() returns int
language sql stable security definer set search_path to '' as $$
  select (select count(*) from public.crew_follow_requests where target = (select auth.uid()))::int
       + (select count(*) from public.crew_follows f where f.followee = (select auth.uid())
            and f.created_at > coalesce((select notif_seen from public.crew_profiles where user_id = (select auth.uid())), now() - interval '30 days'))::int
$$;

create or replace function public.crew_notif_seen() returns void
language sql security definer set search_path to '' as $$
  update public.crew_profiles set notif_seen = now() where user_id = (select auth.uid());
$$;

create or replace function public.crew_follow_answer(p_name text, p_accept boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); who uuid;
begin
  perform public._crew_only();
  select user_id into who from public.crew_profiles where lower(name) = lower(btrim(coalesce(p_name, '')));
  delete from public.crew_follow_requests where requester = who and target = uid;
  if not found then raise exception 'This request is no longer open.'; end if;
  if p_accept then insert into public.crew_follows (follower, followee) values (who, uid) on conflict do nothing; end if;
end $$;

revoke all on function public.crew_set_private(boolean), public.crew_notifications(), public.crew_notif_count(), public.crew_notif_seen(), public.crew_follow_answer(text, boolean) from public, anon;
grant execute on function public.crew_set_private(boolean), public.crew_notifications(), public.crew_notif_count(), public.crew_notif_seen(), public.crew_follow_answer(text, boolean) to authenticated;

-- Later: crew_post_likes got created_at; crew_notifications() returns 'activity' (likes and comments
-- on your posts, last 30 days) and crew_notif_count() counts new ones. See migration notifications_likes_comments.
