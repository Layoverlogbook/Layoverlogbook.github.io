-- Layover Logbook: roster swap group.
-- Crew post their roster picture with the category "Swap". dest_key is "SWAP:<airline>:<base>", e.g. "SWAP:QR:DOH",
-- so the Swaps view can show crew of the same airline and base, or everyone.
-- Swap and News posts stay out of the Everywhere feed (they have their own places).

alter table public.crew_posts drop constraint if exists crew_posts_category_check;
alter table public.crew_posts add constraint crew_posts_category_check
  check (category = any (array['Food','Sights','Shopping','Transport','Safety','Other','Deal','News','Swap']));
create index if not exists crew_posts_swap_idx on public.crew_posts (dest_key, id desc) where category = 'Swap' and not hidden;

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
  if p_cat is null or p_cat not in ('Food','Sights','Shopping','Transport','Safety','Other','Deal','News','Swap') then
    raise exception 'Choose a category.'; end if;
  if p_cat = 'Swap' and (p_photo is null or p_dest !~ '^SWAP:[A-Z0-9]{2,3}:[A-Z]{3}$') then
    raise exception 'Add your roster picture to post a swap.'; end if;
  if p_cat <> 'Swap' and p_dest like 'SWAP:%' then raise exception 'Choose a destination first.'; end if;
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
  open_mode boolean := p_mode in ('deals','author','news','swaps');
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
    where not p.hidden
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

create or replace function public.crew_feed_view(p_mode text, p_dest text default null::text, p_before bigint default null::bigint)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
begin
  perform public._crew_only();
  if p_mode not in ('following','deals','news','swaps') then raise exception 'Unknown view.'; end if;
  return public._crew_feed2(p_mode, p_dest, p_before) || jsonb_build_object('member', true);
end $function$;
