-- 202612051300_ar_drawdowns (owner 2026-12-05: «عايزك تجهز لي في حسابه لما اخش على حسابه من هنا مكان لما اكتب فيه المبلغ واختار الخزنة … تقوم جاي
-- منفذ نفس العملية دي», then «انت هتعلم الروبوت بتاعي ان انا لما ادوس على الزرار يعمل العملية دي كلها كاملة». Mockup mockups\drawdown_2026-12-05.png.)
-- ASKER «⬇ تنزيل من الحساب» on the Pharma Mall statement: HE writes the amount, picks the box and presses; HIS robot on the laptop then does the three
-- steps in PharmaFly's own screens (the purchase by value on Pharma Mall, the cash sale of the same, the transfer drawer -> that box).
--   ar_drawdowns : one row per press: amount (whole pounds), the destination box (never the drawer, box 1), status:
--       requested  he pressed: waits for the laptop
--       running    the laptop took it
--       stopped    it could not go on (why = the reason); only HIS «كمّل» sends it again
--       done       the three steps are saved
--       cancelled  he closed it
--       expired    nothing was started within 12 hours of his press
--     steps = {"purchase": {"state": typing|done|stopped, "doc", "at"}, "sale": {...}, "transfer": {...}}
--   One open request (requested / running / stopped) at a time.
-- Who writes: only HIS signed-in account makes a request or sends it again (ar_drawdown_request / ar_drawdown_act). The laptop's key can only take a
-- request and report on it (ar_drawdown_claim / get / report): it can never make one, never change the amount or the box, never bring a stopped one back.
-- Read: the OWNER only. Nothing here touches PharmaFly.
-- Rollback: drop function public.ar_drawdown_report(text, bigint, text, text, text, text, text); drop function public.ar_drawdown_get(text, bigint);
--   drop function public.ar_drawdown_claim(text); drop function public.ar_drawdown_act(bigint, text);
--   drop function public.ar_drawdown_request(numeric, int, boolean); drop function public.ar_drawdown_age(); drop table public.ar_drawdowns;

create table if not exists public.ar_drawdowns (
  id bigint generated always as identity primary key,
  amount numeric(12, 2) not null check (amount >= 1 and amount <= 500000 and amount = trunc(amount)),
  account_id int not null check (account_id <> 1),
  account_name text not null check (char_length(account_name) between 1 and 120),
  again boolean not null default false,
  status text not null default 'requested' check (status in ('requested', 'running', 'stopped', 'done', 'cancelled', 'expired')),
  steps jsonb not null default '{}'::jsonb check (jsonb_typeof(steps) = 'object'),
  why text check (why is null or char_length(why) <= 300),
  created_at timestamptz not null default now(),
  pressed_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index if not exists ar_drawdowns_one_open on public.ar_drawdowns ((true)) where status in ('requested', 'running', 'stopped');
create index if not exists ar_drawdowns_recent on public.ar_drawdowns (created_at desc);
alter table public.ar_drawdowns enable row level security;
drop policy if exists "Owner reads ar drawdowns" on public.ar_drawdowns;
create policy "Owner reads ar drawdowns" on public.ar_drawdowns for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);

-- 12 hours after his last press an unfinished one is never started by surprise: nothing done = «expired», something done = «stopped» (his «كمّل»)
create or replace function public.ar_drawdown_age()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.ar_drawdowns
     set status = case when steps = '{}'::jsonb then 'expired' else 'stopped' end,
         why = 'عدّى 12 ساعة من غير ما يخلص',
         closed_at = case when steps = '{}'::jsonb then now() end,
         updated_at = now()
   where status in ('requested', 'running') and pressed_at < now() - interval '12 hours';
end $function$;
revoke all on function public.ar_drawdown_age() from public, anon, authenticated;

-- ---------- his button ----------
create or replace function public.ar_drawdown_request(p_amount numeric, p_account int, p_again boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_acc text; v_id bigint;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 500000 or p_amount <> trunc(p_amount) then
    return jsonb_build_object('ok', false, 'error', 'amount');
  end if;
  select a.name into v_acc from public.ar_cash_accounts a where a.id = p_account and a.id <> 1;
  if v_acc is null then return jsonb_build_object('ok', false, 'error', 'account'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_drawdowns'));
  perform public.ar_drawdown_age();
  select d.id into v_id from public.ar_drawdowns d where d.status in ('requested', 'running', 'stopped') limit 1;
  if v_id is not null then return jsonb_build_object('ok', false, 'error', 'open', 'id', v_id); end if;
  -- the same amount already went in today: asked once more before a second one
  if not coalesce(p_again, false) and exists (
       select 1 from public.ar_drawdowns d
        where d.amount = p_amount and (d.status = 'done' or d.steps -> 'purchase' ->> 'state' = 'done')
          and (d.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date) then
    return jsonb_build_object('ok', false, 'error', 'same_today');
  end if;
  insert into public.ar_drawdowns (amount, account_id, account_name, again)
  values (p_amount, p_account, left(v_acc, 120), coalesce(p_again, false))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'requested');
end $function$;
revoke all on function public.ar_drawdown_request(numeric, int, boolean) from public, anon;
grant execute on function public.ar_drawdown_request(numeric, int, boolean) to authenticated;

create or replace function public.ar_drawdown_act(p_id bigint, p_action text)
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
  perform pg_advisory_xact_lock(hashtext('public.ar_drawdowns'));
  perform public.ar_drawdown_age();
  select * into d from public.ar_drawdowns x where x.id = p_id for update;
  if d.id is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if p_action = 'cancel' then
    -- a running one only while the laptop has typed nothing yet
    if d.status = 'running' and d.steps <> '{}'::jsonb then return jsonb_build_object('ok', false, 'error', 'running'); end if;
    if d.status not in ('requested', 'running', 'stopped') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    update public.ar_drawdowns set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  elsif p_action = 'resume' then
    if d.status <> 'stopped' then return jsonb_build_object('ok', false, 'error', 'not_stopped'); end if;
    -- the laptop stopped because that amount already went in today («لو عايز واحد تاني دوس «كمّل»»): HIS «كمّل» is that yes
    update public.ar_drawdowns set status = 'requested', why = null, again = again or coalesce(why like '%بنفس المبلغ النهارده%', false),
           pressed_at = now(), updated_at = now() where id = p_id;
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  select x.status into v_st from public.ar_drawdowns x where x.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;
revoke all on function public.ar_drawdown_act(bigint, text) from public, anon;
grant execute on function public.ar_drawdown_act(bigint, text) to authenticated;

-- ---------- the laptop: take, read, report (with the laptop key) ----------
create or replace function public.ar_drawdown_claim(p_key text)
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
  perform pg_advisory_xact_lock(hashtext('public.ar_drawdowns'));
  perform public.ar_drawdown_age();
  select d.id into v_id from public.ar_drawdowns d where d.status in ('requested', 'running') order by d.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  update public.ar_drawdowns set status = 'running', updated_at = now() where id = v_id;
  select to_jsonb(d) into v_row from public.ar_drawdowns d where d.id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_drawdown_claim(text) from public;
grant execute on function public.ar_drawdown_claim(text) to anon, authenticated;

create or replace function public.ar_drawdown_get(p_key text, p_id bigint)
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
  select to_jsonb(d) into v_row from public.ar_drawdowns d where d.id = p_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_drawdown_get(text, bigint) from public;
grant execute on function public.ar_drawdown_get(text, bigint) to anon, authenticated;

create or replace function public.ar_drawdown_report(p_key text, p_id bigint, p_step text default null, p_state text default null,
  p_doc text default null, p_status text default null, p_why text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; d record; v_steps jsonb; v_st text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_drawdowns'));
  select * into d from public.ar_drawdowns x where x.id = p_id for update;
  if d.id is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if d.status not in ('running', 'stopped') then return jsonb_build_object('ok', false, 'error', 'closed', 'status', d.status); end if;
  v_steps := d.steps;
  if p_step is not null then
    if p_step not in ('purchase', 'sale', 'transfer') or p_state is null or p_state not in ('typing', 'done', 'stopped') then
      return jsonb_build_object('ok', false, 'error', 'step');
    end if;
    -- a saved step never goes back
    if v_steps -> p_step ->> 'state' = 'done' and p_state <> 'done' then return jsonb_build_object('ok', false, 'error', 'done_already'); end if;
    v_steps := v_steps || jsonb_build_object(p_step, jsonb_build_object('state', p_state, 'doc', nullif(left(btrim(coalesce(p_doc, '')), 60), ''), 'at', now()));
  end if;
  if p_status is not null then
    if p_status not in ('stopped', 'done') then return jsonb_build_object('ok', false, 'error', 'status'); end if;
    if p_status = 'done' and not (coalesce(v_steps -> 'purchase' ->> 'state', '') = 'done'
         and coalesce(v_steps -> 'sale' ->> 'state', '') = 'done' and coalesce(v_steps -> 'transfer' ->> 'state', '') = 'done') then
      return jsonb_build_object('ok', false, 'error', 'not_all_done');
    end if;
  end if;
  v_st := coalesce(p_status, d.status);
  update public.ar_drawdowns
     set steps = v_steps, status = v_st,
         why = case when v_st = 'done' then null when p_why is not null then nullif(left(btrim(p_why), 300), '') else d.why end,
         closed_at = case when v_st = 'done' then now() end,
         updated_at = now()
   where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;
revoke all on function public.ar_drawdown_report(text, bigint, text, text, text, text, text) from public;
grant execute on function public.ar_drawdown_report(text, bigint, text, text, text, text, text) to anon, authenticated;
