-- 202612131500_ar_transfers (owner 2026-12-13: «عاوزك تحولى … من خزنه … لخزنه … وبعد ما تخلص تعملى اوبشن التحويل بين الخزن فى السيستم»).
-- ASKER «🔁 تحويل بين الخزن» on «الحسابات ← الخزن»: HE picks the box the money leaves, the box it goes to and the amount, and presses; HIS robot on the
-- laptop then does the transfer on PharmaFly's own screen («معاملات النقدية ← تحويل نقدية بين الحسابات») and says so back. Any box to any box.
--   ar_transfers : one row per press: amount (whole pounds), from / to box (never the same one), status:
--       requested  he pressed: waits for the laptop
--       running    the laptop took it
--       stopped    it could not go on (why = the reason); only HIS «كمّل» sends it again
--       done       the transfer is saved in PharmaFly
--       cancelled  he closed it
--       expired    nothing was started within 12 hours of his press
--     typed = the laptop has begun typing it into PharmaFly (from then on «الغي» is refused while it runs; «done» needs it).
--   One open request (requested / running / stopped) at a time.
-- Who writes: only HIS signed-in account makes a request or sends it again (ar_transfer_request / ar_transfer_act). The laptop's key can only take a
-- request and report on it (ar_transfer_claim / get / report): it can never make one, never change the amount or the boxes, never bring a stopped one back.
-- Read: the OWNER only. Nothing here touches PharmaFly: the laptop does, with its own never-twice journal and a look at the pharmacy's copy.
-- Rollback: drop function public.ar_transfer_report(text, bigint, boolean, text, text); drop function public.ar_transfer_get(text, bigint);
--   drop function public.ar_transfer_claim(text); drop function public.ar_transfer_act(bigint, text);
--   drop function public.ar_transfer_request(numeric, int, int, boolean); drop function public.ar_transfer_age(); drop table public.ar_transfers;

create table if not exists public.ar_transfers (
  id bigint generated always as identity primary key,
  amount numeric(12, 2) not null check (amount >= 1 and amount <= 500000 and amount = trunc(amount)),
  from_id int not null,
  from_name text not null check (char_length(from_name) between 1 and 120),
  to_id int not null,
  to_name text not null check (char_length(to_name) between 1 and 120),
  again boolean not null default false,
  status text not null default 'requested' check (status in ('requested', 'running', 'stopped', 'done', 'cancelled', 'expired')),
  typed boolean not null default false,
  why text check (why is null or char_length(why) <= 300),
  created_at timestamptz not null default now(),
  pressed_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create unique index if not exists ar_transfers_one_open on public.ar_transfers ((true)) where status in ('requested', 'running', 'stopped');
create index if not exists ar_transfers_recent on public.ar_transfers (created_at desc);
alter table public.ar_transfers enable row level security;
drop policy if exists "Owner reads ar transfers" on public.ar_transfers;
create policy "Owner reads ar transfers" on public.ar_transfers for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);

-- 12 hours after his last press an unfinished one is never started by surprise: nothing typed = «expired», something typed = «stopped» (his «كمّل»)
create or replace function public.ar_transfer_age()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.ar_transfers
     set status = case when typed then 'stopped' else 'expired' end,
         why = 'عدّى 12 ساعة من غير ما يخلص',
         closed_at = case when not typed then now() end,
         updated_at = now()
   where status in ('requested', 'running') and pressed_at < now() - interval '12 hours';
end $function$;
revoke all on function public.ar_transfer_age() from public, anon, authenticated;

-- ---------- his button ----------
create or replace function public.ar_transfer_request(p_amount numeric, p_from int, p_to int, p_again boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_from text; v_to text; v_id bigint;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 500000 or p_amount <> trunc(p_amount) then
    return jsonb_build_object('ok', false, 'error', 'amount');
  end if;
  if p_from is not distinct from p_to then return jsonb_build_object('ok', false, 'error', 'same_box'); end if;
  select a.name into v_from from public.ar_cash_accounts a where a.id = p_from;
  select a.name into v_to from public.ar_cash_accounts a where a.id = p_to;
  if v_from is null or v_to is null then return jsonb_build_object('ok', false, 'error', 'account'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_transfers'));
  perform public.ar_transfer_age();
  select t.id into v_id from public.ar_transfers t where t.status in ('requested', 'running', 'stopped') limit 1;
  if v_id is not null then return jsonb_build_object('ok', false, 'error', 'open', 'id', v_id); end if;
  -- the same amount between the same two boxes less than an hour ago: asked once more before a second one
  if not coalesce(p_again, false) and exists (
       select 1 from public.ar_transfers t
        where t.amount = p_amount and t.from_id = p_from and t.to_id = p_to
          and (t.status = 'done' or t.typed) and t.created_at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'same_recent');
  end if;
  insert into public.ar_transfers (amount, from_id, from_name, to_id, to_name, again)
  values (p_amount, p_from, left(v_from, 120), p_to, left(v_to, 120), coalesce(p_again, false))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'requested');
end $function$;
revoke all on function public.ar_transfer_request(numeric, int, int, boolean) from public, anon;
grant execute on function public.ar_transfer_request(numeric, int, int, boolean) to authenticated;

create or replace function public.ar_transfer_act(p_id bigint, p_action text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  d record; v_st text;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_transfers'));
  perform public.ar_transfer_age();
  select * into d from public.ar_transfers x where x.id = p_id for update;
  if d.id is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if p_action = 'cancel' then
    -- a running one only while the laptop has typed nothing yet
    if d.status = 'running' and d.typed then return jsonb_build_object('ok', false, 'error', 'running'); end if;
    if d.status not in ('requested', 'running', 'stopped') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    update public.ar_transfers set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  elsif p_action = 'resume' then
    if d.status <> 'stopped' then return jsonb_build_object('ok', false, 'error', 'not_stopped'); end if;
    -- the laptop stopped because the same transfer is already in PharmaFly («لو عايز واحد تاني دوس «كمّل»»): HIS «كمّل» is that yes
    update public.ar_transfers set status = 'requested', why = null, again = again or coalesce(why like '%نفس التحويل%', false),
           pressed_at = now(), updated_at = now() where id = p_id;
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  select x.status into v_st from public.ar_transfers x where x.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;
revoke all on function public.ar_transfer_act(bigint, text) from public, anon;
grant execute on function public.ar_transfer_act(bigint, text) to authenticated;

-- ---------- the laptop: take, read, report (with the laptop key) ----------
create or replace function public.ar_transfer_claim(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_id bigint; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_transfers'));
  perform public.ar_transfer_age();
  select t.id into v_id from public.ar_transfers t where t.status in ('requested', 'running') order by t.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  update public.ar_transfers set status = 'running', updated_at = now() where id = v_id;
  select to_jsonb(t) into v_row from public.ar_transfers t where t.id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_transfer_claim(text) from public;
grant execute on function public.ar_transfer_claim(text) to anon, authenticated;

create or replace function public.ar_transfer_get(p_key text, p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  select to_jsonb(t) into v_row from public.ar_transfers t where t.id = p_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_transfer_get(text, bigint) from public;
grant execute on function public.ar_transfer_get(text, bigint) to anon, authenticated;

create or replace function public.ar_transfer_report(p_key text, p_id bigint, p_typing boolean default null, p_status text default null, p_why text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; d record; v_typed boolean; v_st text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_transfers'));
  select * into d from public.ar_transfers x where x.id = p_id for update;
  if d.id is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if d.status not in ('running', 'stopped') then return jsonb_build_object('ok', false, 'error', 'closed', 'status', d.status); end if;
  v_typed := d.typed or coalesce(p_typing, false);
  if p_status is not null then
    if p_status not in ('stopped', 'done') then return jsonb_build_object('ok', false, 'error', 'status'); end if;
    if p_status = 'done' and not v_typed then return jsonb_build_object('ok', false, 'error', 'not_typed'); end if;
  end if;
  v_st := coalesce(p_status, d.status);
  update public.ar_transfers
     set typed = v_typed, status = v_st,
         why = case when v_st = 'done' then null when p_why is not null then nullif(left(btrim(p_why), 300), '') else d.why end,
         closed_at = case when v_st = 'done' then now() end,
         updated_at = now()
   where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;
revoke all on function public.ar_transfer_report(text, bigint, boolean, text, text) from public;
grant execute on function public.ar_transfer_report(text, bigint, boolean, text, text) to anon, authenticated;
