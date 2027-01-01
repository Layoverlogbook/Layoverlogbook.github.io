# Database additions (applied to Supabase project layover-logbook)

## Anti-spam (migration `crew_antispam_triggers`)
Triggers that run before a row is added, on top of the daily limits already in `crew_post_add` and `crew_comment_add`:
- `crew_posts`: at most 3 posts in 10 minutes, at most 1 link, no identical post within 24 hours.
- `crew_comments`: at most 10 comments in 5 minutes, at most 1 link, no identical comment on the same post within 1 hour.
- `crew_post_reports`: at most 20 reports in 24 hours.

## Visit counting (migration `cookieless_page_views`)
- Table `page_views`: page path, referring domain, 2-letter language, device type, first-page-of-visit flag, time. No IP, no user id, no cookie. RLS on with no policies, so it can't be read or written directly.
- `track_view(...)`: called by `/analytics.js` on every page; checks and cleans the values, ignores floods.
- `site_stats(p_days)`: totals, views per day, top pages, referrers, devices and languages. Only works for an owner listed in `crew_owners`; shown in the app under Notebook → Account and data → Site statistics.

## Off together roster sharing (migrations `roster_sharing_off_together`, `roster_sharing_fix_days_check`)
Crew share only day types (O off, L leave, P part day, S standby, D duty, A away, - unknown), never flights, routes or times.
- `roster_shares`: one row per user: display name, first day, the day string (max 400 days) and a private 10-character code.
- `roster_links`: who may see whose days (owner -> viewer). Connecting with a code adds both directions.
- `roster_connect_attempts`: limits code guesses to 20 an hour per user.
- RLS is on with no policies, so the tables can only be reached through these functions (signed-in users only):
  `roster_publish(name, start, days)` returns my code · `roster_connect(code)` · `roster_friends()` (Pro when the paywall is on) ·
  `roster_mine()` · `roster_disconnect(friend)` · `roster_new_code()` · `roster_unpublish()`.
- Rows are removed with the account (`on delete cascade`).

## Crew chat (`backend/crew-chat.sql`)
Floating chat for invited crew (`chat.js`). Rooms: `lounge` and `city:<destination>`.
- `crew_messages` (room, sender, text up to 500, optional photo in the `crew-photos` bucket, hidden flag) and `crew_message_reports` (3 reports hide a message).
- Functions (signed-in crew only, checked with `_crew_only()`): `crew_chat_send`, `crew_chat_list`, `crew_chat_delete` (own messages, owners any), `crew_chat_report`.
- Limits: 8 messages a minute, one link per message, no repeats within 30 seconds.
- The app keeps the chat bubble hidden until these functions exist.

## Connect your AI: MCP server (migrations `ai_keys_for_mcp`, `ai_key_create_plain_error`; Edge Function `mcp`)
Pro feature. Lets an AI assistant (Claude, ChatGPT, Cursor, any MCP app) read the user's own logbook and add expenses or wishlist items.
- `ai_keys`: one row per key: name, SHA-256 fingerprint of the key (never the key itself), last 4 characters, last use, a per-minute call counter. RLS on with no policies.
- `ai_key_create(p_name)`, `ai_key_list()`, `ai_key_revoke(p_id)`: called by the app (Notebook → Connect your AI). Creating needs Pro when the paywall is on; up to 5 keys per user.
- `ai_resolve(p_hash)`, `ai_tx_add(p_uid, p_item)`, `ai_wish_add(p_uid, p_code, p_item)`: service role only, used by the Edge Function. Writes are atomic appends to `user_data`, tagged `via:"ai"` with a time `at`, so the app merges them in before it next saves (see `mergeAI` in app.html).
- Edge Function `mcp` (`backend/mcp.ts`, JWT verification off, it checks the key itself): Model Context Protocol over HTTP at
  `https://zzgtxastnmxzffygdkrg.supabase.co/functions/v1/mcp`. Key as `Authorization: Bearer llb_...` or `?key=llb_...`. 120 calls a minute per key.
- Tools: get_overview, list_layovers, get_layover_plan, spending_summary, list_expenses, add_expense, get_city_notes, add_wishlist_item.

## Free roster read and airline news

Run `roster-free-and-news.sql` once. It adds:

- `roster_free_reads`: free users get one roster read. `roster-read.ts` checks `roster_free_left()` and calls `roster_free_use()` after a read that found duties.
- `airline_news` and `airline_news_state`: headlines cache. Deploy `airline-news.ts` as the Edge Function `airline-news` with JWT verification off. It refreshes from public aviation feeds at most every 3 hours and keeps headlines for 60 days. Only the title, source, date and link are stored.
- Crew posts can use the category `News`; `crew_feed_view('news')` lists them.

## Crew rank (`backend/crew-rank.sql`, migration `crew_rank`)
- `crew_profiles.rank`: the code of the rank (F1, F2, CS or CSD at Qatar Airways), chosen once by every crew member together with the airline (after the crew name) and changed in the profile settings. The app holds the ranks of each airline (`RANKS` in `app.html`); the database only checks the format. A code must never stand for two different ranks.
- The airline is not in the database as a column: it is kept with the home base in the account's own data (`home.al`), and every trip put on SwapSwipe carries its code.
- `crew_my_rank()` and `crew_set_rank(rank)`: my rank. It isn't returned with anyone's profile.
- `swap_deck` returns only trips from crew with my rank, `swap_swipe` refuses a request across ranks, and `swap_offer_add` asks for a rank first.

## Before the launch (`backend/before-launch.sql`, migration `before_launch`)
Run it before the app that goes with it: the app calls `swap_ask`, `crew_block` and `crew_blocked`. It can be run again without harm.
- **Blocking** is in the account: table `crew_blocks` (RLS on, no policies), `crew_block(name, on)`, `crew_blocked()`. Every function that shows someone's posts, comments, messages, notifications or trips leaves out both sides (`_blocked`).
- **Private accounts**: comments, likes and reports follow the same rule as the feed (`_can_see`): only the crew it accepted.
- **SwapSwipe**: `swap_ask` offers the flight given in exchange and asks for the trip in one go, so a request never stands without it. `_swap_live` tells whether a request can still be accepted; `swap_badge` and `swap_inbox` count and show an accepted request to the one who asked. At most 60 open offers per person.
- **Deleting an account** keeps the like and comment counts of other people's posts right, and takes the person's flight corrections with it.
- **Airports corrected by crew**: `flight_route_set` keeps one answer per person and flight in `flight_route_reports`. It changes `flight_routes` for everyone when two crew members say the same (or when the flight was unknown, or for the owner). Times already worked that way.

## Real flight times (`backend/flight-times.sql`)
Run `flight-times.sql` once, then redeploy `flight-lookup`. It adds `flight_times` (scheduled local departure/arrival, UTC offsets, block minutes per flight number; RLS on, no policies). `flight-lookup` fills it when called with `times: true`, and the app uses it to replace guessed report/release times on rosters that only show flight numbers.
