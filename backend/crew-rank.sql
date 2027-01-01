-- Rank: every crew member says which rank they fly as (F1, F2, CS or CSD). On SwapSwipe they only get trips from crew of the
-- same airline and the same rank.
alter table public.crew_profiles add column if not exists rank text
  constraint crew_profiles_rank_check check (rank ~ '^[A-Z0-9]{2,4}$');   -- the app lists the ranks to choose from

-- my rank: null until I choose one
create or replace function public.crew_my_rank() returns text
language sql stable security definer set search_path to '' as $$
  select rank from public.crew_profiles where user_id = (select auth.uid())
$$;

create or replace function public.crew_set_rank(p_rank text) returns text
language plpgsql security definer set search_path to '' as $$
declare r text := upper(btrim(coalesce(p_rank, '')));
begin
  perform public._crew_only();
  if r !~ '^[A-Z0-9]{2,4}$' then raise exception 'Choose your rank.'; end if;
  update public.crew_profiles set rank = r where user_id = (select auth.uid());
  if not found then raise exception 'Choose your crew name first.'; end if;
  return r;
end $$;

revoke all on function public.crew_my_rank(), public.crew_set_rank(text) from public, anon;
grant execute on function public.crew_my_rank(), public.crew_set_rank(text) to authenticated;

-- The swap functions that use the rank (swap_offer_add, swap_deck, swap_swipe) are in swap-swipe.sql.
