-- 202612301400_ar_vendor_pay_robot (needs the owner's approval on the phone)
-- Owner 2026-12-30: «ايوة» to teaching the robot suppliers' payments, «أيوه، ابدأ» on the mockup supplier_payment_2026-12-30, then «خد بالك بس عشان متعملش عمليات وهميه».
--   1. ar_pay_orders (the payment orders of 2026-11-19) learn the robot: robot = asked (he approved, the laptop has not taken it) · running · stopped (it needs him) ·
--      saved (it pressed «حفظ» and read PharmaFly's answer). null = he types it in PharmaFly himself, as before. A payment exists only from HIS signed-in press or his spoken yes.
--   2. The same supplier and the same amount on the same day (or since an order was written down, when he presses it later) is refused once («same_today» + when) until he says it is
--      another payment. again_at = when he said so: it covers what he was asked about, never a payment that came after it. Two that got through are told afterwards (twice_id).
--   3. What the robot is saving, or has saved, cannot be cancelled. When it stops he is asked with buttons («🤖 الروبوت محتاج رأيك», job «vendor_pay»), and the same buttons are in
--      the supplier's account. The title says no name and no amount.
--   4. ar_pay_match (the check in the pharmacy's data) closes the order as before; one that was saved and is not in newer data is said, never typed again by itself.
--   5. «آدم»: a supplier's payment with the box said («من الدرج») is such an order after his «أيوه»; with no box it is only written down, as before.
-- Rollback: re-run ar_pay_order_save from 202611190400, ar_pay_order_act from 202611190300, ar_pay_match from 202611190930, ar_robot_answer / ar_robot_sales_poll / ar_adam_do from
--   202612301100; drop trigger ar_pay_tell on public.ar_pay_orders; drop the functions ar_pay_tell, ar_pay_when, ar_pay_same_today, ar_pay_robot_age / _claim / _get / _report; drop the new columns.

alter table public.ar_pay_orders
  add column if not exists robot text,
  add column if not exists robot_at timestamptz,
  add column if not exists robot_typed boolean not null default false,
  add column if not exists robot_code text,
  add column if not exists robot_why text,
  add column if not exists again_at timestamptz,
  add column if not exists twice_id bigint,
  add column if not exists robot_saved_at timestamptz,
  add column if not exists adam_request bigint,
  add column if not exists adam_seq int;
alter table public.ar_pay_orders drop constraint if exists ar_pay_orders_robot_check;
alter table public.ar_pay_orders add constraint ar_pay_orders_robot_check check (robot is null or (kind = 'vendor' and robot in ('asked', 'running', 'stopped', 'saved')));
create unique index if not exists ar_pay_orders_one_adam on public.ar_pay_orders (adam_request, adam_seq) where adam_request is not null;

-- ---------- a time as he reads it: «2:05 م», with its day when that is not today ----------
create or replace function public.ar_pay_when(p_at timestamp)
returns text
language sql
stable
set search_path to ''
as $function$
  select case when p_at::date = (now() at time zone 'Africa/Cairo')::date then 'النهارده' else 'يوم ' || to_char(p_at, 'FMDD/FMMM') end
      || ' الساعة ' || to_char(p_at, 'FMHH12:MI') || case when extract(hour from p_at) >= 12 then ' م' else ' ص' end;
$function$;
revoke all on function public.ar_pay_when(timestamp) from public, anon, authenticated;

-- ---------- the same supplier and amount today: when (the pharmacy's clock), null = none ----------
-- an order that was written down before looks back to when it was written: he may have paid it by hand since. What he already said is another payment does not count again.
create or replace function public.ar_pay_same_today(p_vendor bigint, p_amount numeric, p_self bigint)
returns timestamp
language sql
stable
security definer
set search_path to ''
as $function$
  with day as (select date_trunc('day', now() at time zone 'Africa/Cairo') as d0),
  me as (
    -- (his word was about that supplier and that amount: an order edited to another one starts again)
    select case when o.vendor_id = p_vendor and o.amount = p_amount then o.skip else '{}'::bigint[] end as skip, case when o.vendor_id = p_vendor and o.amount = p_amount then o.again_at end as again_at,
           least(day.d0, (o.created_at at time zone 'Africa/Cairo') - interval '30 minutes') as since from public.ar_pay_orders o, day where o.id = p_self
    union all
    select '{}'::bigint[], null::timestamptz, least(day.d0, (now() at time zone 'Africa/Cairo') - interval '30 minutes') from day where p_self is null)
  select max(t.at) from (
    select c.at from me, day, public.ar_cash_moves c
     where c.op = 9 and c.dealer_id = p_vendor and c.amount = -p_amount and c.at >= me.since and not (c.id = any (me.skip))
       -- another order's own payment: of an earlier day, or one he knew of when he said «another payment»
       and not exists (select 1 from public.ar_pay_orders x where x.move_id = c.id and x.status = 'matched' and x.id is distinct from p_self
                          and (c.at < day.d0 or greatest(x.created_at, x.approved_at, x.robot_at) < me.again_at))
    union all
    select greatest(o.created_at, o.approved_at, o.robot_at) at time zone 'Africa/Cairo' from me, day, public.ar_pay_orders o
     where o.kind = 'vendor' and o.vendor_id = p_vendor and o.amount = p_amount and o.status <> 'cancelled' and o.id is distinct from p_self
       and greatest(o.created_at, o.approved_at, o.robot_at) at time zone 'Africa/Cairo' >= day.d0
       and (me.again_at is null or greatest(o.created_at, o.approved_at, o.robot_at) >= me.again_at)
       -- (one that is closed by an earlier day's move, or by one he already said is another payment, is counted above or not at all)
       and not (o.status = 'matched' and coalesce((o.move ->> 'amount')::numeric, 0) = -p_amount)) t;
$function$;
revoke all on function public.ar_pay_same_today(bigint, numeric, bigint) from public, anon, authenticated;

-- ---------- matching ----------
create or replace function public.ar_pay_match()
returns int
language plpgsql
security definer
set search_path to ''
as $function$
declare
  o record; m record; v_id bigint; v_at timestamp; v_acc int; v_amt numeric; v_who text; v_from timestamp; v_n int := 0;
  v_fix bigint[]; v_sum numeric;
begin
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
  -- 1) the exact move: oldest order first, oldest move first, a move closes one order only
  for o in select p.*, r.own from public.ar_pay_orders p, (values (true), (false)) r(own)
            where p.status in ('approved', 'mismatch') and (not r.own or p.robot_saved_at is not null) order by r.own desc, p.robot_typed desc, p.created_at, p.id loop
    if exists (select 1 from public.ar_pay_orders x where x.id = o.id and x.status = 'matched') then continue; end if;
    v_from := (o.created_at at time zone 'Africa/Cairo') - interval '30 minutes';
    v_id := null;
    select c.id, c.at, c.account_id, c.amount, c.who into v_id, v_at, v_acc, v_amt, v_who
      from public.ar_cash_moves c
     where c.account_id = o.account_id and c.amount = -o.amount and c.at >= v_from
       and (not o.own or c.at between (o.robot_saved_at at time zone 'Africa/Cairo') - interval '10 minutes' and (o.robot_saved_at at time zone 'Africa/Cairo') + interval '2 minutes')
       and ((o.kind = 'vendor' and c.op = 9 and (c.dealer_id = o.vendor_id or (c.dealer_id is null and c.who = o.who)))
         or (o.kind = 'expense' and c.op = 1000 + o.cat_id)
         or (o.kind = 'owner' and c.op = 51))
       and not (c.id = any (o.skip))
       and not exists (select 1 from public.ar_pay_orders x where x.move_id = c.id and x.status = 'matched')
     order by c.at, c.id
     limit 1;
    if v_id is not null then
      update public.ar_pay_orders
         set status = 'matched', move_id = v_id, closed_at = now(), updated_at = now(),
             move = jsonb_build_object('id', v_id, 'at', v_at, 'account_id', v_acc, 'amount', v_amt, 'who', v_who)
       where id = o.id;
      v_n := v_n + 1;
    end if;
  end loop;
  -- 1b) paid MORE than the order from the same box, then «دعم من صاحب المنشأة» in that box for the difference (owner 2026-11-19)
  for o in select * from public.ar_pay_orders where status in ('approved', 'mismatch') order by created_at, id loop
    v_from := (o.created_at at time zone 'Africa/Cairo') - interval '30 minutes';
    for m in select c.id, c.at, c.account_id, c.amount, c.who
               from public.ar_cash_moves c
              where c.account_id = o.account_id and -c.amount > o.amount and c.at >= v_from
                and ((o.kind = 'vendor' and c.op = 9 and (c.dealer_id = o.vendor_id or (c.dealer_id is null and c.who = o.who)))
                  or (o.kind = 'expense' and c.op = 1000 + o.cat_id)
                  or (o.kind = 'owner' and c.op = 51))
                and not (c.id = any (o.skip))
                and not exists (select 1 from public.ar_pay_orders x where x.move_id = c.id and x.status = 'matched')
              order by c.at, c.id
              limit 20
    loop
      v_fix := public.ar_pay_fix(m.account_id, m.at, -m.amount - o.amount, o.id);
      if v_fix is not null then
        select coalesce(sum(c.amount), 0) into v_sum from public.ar_cash_moves c where c.id = any (v_fix);
        update public.ar_pay_orders
           set status = 'matched', move_id = m.id, fix_ids = v_fix, closed_at = now(), updated_at = now(),
               move = jsonb_build_object('id', m.id, 'at', m.at, 'account_id', m.account_id, 'amount', m.amount, 'who', m.who,
                                         'fix', v_sum, 'fix_ids', to_jsonb(v_fix))
         where id = o.id;
        v_n := v_n + 1;
        exit;
      end if;
    end loop;
  end loop;
  -- 1c) the robot saved it, a later move of the pharmacy is here (so the copy is newer than the save) and the payment is not: he is told, nothing is typed again
  update public.ar_pay_orders p
     set robot = 'stopped', robot_code = 'missing', robot_why = 'الروبوت داس «حفظ» والدفعة مش باينة في داتا الصيدلية. بص في فارمافلاي قبل ما تعمل واحدة تانية', updated_at = now()
   where p.status = 'approved' and p.robot = 'saved' and p.robot_saved_at < now() - interval '15 minutes'
     and exists (select 1 from public.ar_cash_moves c where c.at > (p.robot_saved_at at time zone 'Africa/Cairo') + interval '5 minutes');
  -- 2) what is still open: a move of the same party after the order, that no order took and the owner did not say «not it»
  -- (one the robot still has to type, or has just saved, waits for its own move: another payment of that supplier is not its difference)
  for o in select * from public.ar_pay_orders where status in ('approved', 'mismatch') and coalesce(robot, '') not in ('asked', 'running', 'saved') order by created_at, id loop
    -- (one the robot stopped at: since his approval, it may have been written down days before)
    v_from := ((case when o.robot is null then o.created_at else coalesce(o.approved_at, o.created_at) end) at time zone 'Africa/Cairo') - interval '30 minutes';
    v_id := null;
    select c.id, c.at, c.account_id, c.amount, c.who into v_id, v_at, v_acc, v_amt, v_who
      from public.ar_cash_moves c
     where c.at >= v_from and c.amount < 0
       and ((o.kind = 'vendor' and c.op = 9 and (c.dealer_id = o.vendor_id or (c.dealer_id is null and c.who = o.who)))
         or (o.kind = 'expense' and c.op = 1000 + o.cat_id)
         or (o.kind = 'owner' and c.op = 51))
       and not (c.id = any (o.skip))
       and not exists (select 1 from public.ar_pay_orders x where x.move_id = c.id and x.status = 'matched')
     order by c.at, c.id
     limit 1;
    if v_id is not null then
      if o.status <> 'mismatch' or o.move_id is distinct from v_id then
        update public.ar_pay_orders
           set status = 'mismatch', move_id = v_id, updated_at = now(),
               move = jsonb_build_object('id', v_id, 'at', v_at, 'account_id', v_acc, 'amount', v_amt, 'who', v_who)
         where id = o.id;
      end if;
    elsif o.status = 'mismatch' then
      update public.ar_pay_orders set status = 'approved', move_id = null, move = null, updated_at = now() where id = o.id;
    end if;
  end loop;
  -- 3) the robot's payment is in, and so is another one like it on that day that no order made and he was never asked about (paid by hand minutes before his press, and the copy came
  -- after it): two went out. He is told once; nothing is changed
  for o in select * from public.ar_pay_orders where status = 'matched' and kind = 'vendor' and robot is not null and twice_id is null and closed_at > now() - interval '2 days' order by id loop
    v_id := null;
    select c.id, c.at into v_id, v_at from public.ar_cash_moves c
     where c.op = 9 and c.dealer_id = o.vendor_id and c.amount = -o.amount and c.id <> o.move_id and c.at::date = (o.move ->> 'at')::timestamp::date and not (c.id = any (o.skip))
       and not exists (select 1 from public.ar_pay_orders x where x.id <> o.id and ((x.move_id = c.id and x.status in ('matched', 'mismatch')) or x.twice_id = c.id))
     order by c.at, c.id limit 1;
    if v_id is null then continue; end if;
    update public.ar_pay_orders set twice_id = v_id, updated_at = now() where id = o.id;
    insert into public.ar_robot_reports (job, ref_id, title, details, options)
    values ('vendor_pay', o.id::text, 'دفعتين زي بعض لنفس المورد في يوم واحد',
            left(coalesce(o.who, '') || ' · ' || rtrim(to_char(o.amount, 'FM999999990.99'), '.') || ' ج: الروبوت سجّل واحدة ' || public.ar_pay_when((o.move ->> 'at')::timestamp)
                 || '، وفيه واحدة تانية ' || public.ar_pay_when(v_at) || '. بص عليهم في فارمافلاي لو واحدة منهم زيادة', 2000),
            '[{"key":"seen","label":"تمام، بصّيت"}]'::jsonb);
  end loop;
  return v_n;
end $function$;
revoke all on function public.ar_pay_match() from public, anon, authenticated;

-- ---------- an approval older than 12 hours is not typed the next day without him ----------
create or replace function public.ar_pay_robot_age()
returns void
language sql
security definer
set search_path to ''
as $function$
  update public.ar_pay_orders
     set robot = 'stopped', robot_code = 'old', robot_why = 'عدّى 12 ساعة من غير ما تتنفذ، وما اتكتبتش في فارمافلاي', updated_at = now()
   where status = 'approved' and robot in ('asked', 'running') and not robot_typed and robot_at < now() - interval '12 hours';
$function$;
revoke all on function public.ar_pay_robot_age() from public, anon, authenticated;

-- ---------- it stopped: he is asked, and the question closes by itself when the payment goes on or ends ----------
create or replace function public.ar_pay_tell()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ask boolean := coalesce(new.robot, '') = 'stopped' and new.status = 'approved'; v_was boolean := coalesce(old.robot, '') = 'stopped' and old.status = 'approved';
begin
  if v_ask = v_was and (not v_ask or new.robot_code is not distinct from old.robot_code) then return null; end if;
  update public.ar_robot_reports set status = 'done', done_at = now() where job = 'vendor_pay' and ref_id = new.id::text and status = 'open';
  if v_ask then
    insert into public.ar_robot_reports (job, ref_id, title, details, options)
    values ('vendor_pay', new.id::text,
            case new.robot_code when 'ready' then 'دفعة لمورد: أول مرة، مستنية «حفظ» منك' when 'same' then 'دفعة لمورد: فيه دفعة زيها' when 'missing' then 'دفعة لمورد محتاجة مراجعة' else 'دفعة لمورد: الروبوت وقف' end,
            left(coalesce(new.who, '') || ' · ' || rtrim(to_char(new.amount, 'FM999999990.99'), '.') || ' ج من ' || coalesce(new.account_name, '') || '. ' || coalesce(new.robot_why, ''), 2000),
            case when new.robot_code = 'ready' then '[{"key":"seen","label":"تمام، هحفظها على اللاب"},{"key":"cancel","label":"الغيها"}]'::jsonb
                 when new.robot_code = 'same' then '[{"key":"robot_again","label":"دي دفعة تانية، نفّذها"},{"key":"cancel","label":"لأ، الغيها"}]'::jsonb
                 when new.robot_typed then '[{"key":"robot","label":"شوف تاني في الداتا"},{"key":"cancel","label":"الغيها"}]'::jsonb
                 else '[{"key":"robot","label":"جرّب تاني"},{"key":"cancel","label":"الغيها"}]'::jsonb end);
  end if;
  return null;
end $function$;
revoke all on function public.ar_pay_tell() from public, anon, authenticated;
drop trigger if exists ar_pay_tell on public.ar_pay_orders;
create trigger ar_pay_tell after update on public.ar_pay_orders for each row execute function public.ar_pay_tell();

-- ---------- save: p_robot = «ادفع ونفّذ دلوقتي» (a supplier only); p_again = false asks about the same payment today, true = he said it is another one, null = an older page ----------
drop function if exists public.ar_pay_order_save(bigint, text, int, bigint, numeric, text, boolean);
create or replace function public.ar_pay_order_save(p_id bigint, p_kind text, p_account int, p_party bigint, p_amount numeric, p_memo text, p_approve boolean default false,
                                                    p_robot boolean default false, p_again boolean default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_acc text; v_who text; v_amt numeric; v_memo text; v_id bigint; v_st text; v_at timestamp; v_skip bigint[] := '{}';
  v_robot boolean := coalesce(p_robot, false); v_yes boolean := coalesce(p_approve, false) or coalesce(p_robot, false);
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('vendor', 'expense', 'owner') or (v_robot and p_kind <> 'vendor') then return jsonb_build_object('ok', false, 'error', 'kind'); end if;
  v_amt := round(p_amount, 2);
  if v_amt is null or v_amt <= 0 or v_amt > 5000000 then return jsonb_build_object('ok', false, 'error', 'amount'); end if;
  select a.name into v_acc from public.ar_cash_accounts a where a.id = p_account;
  if v_acc is null then return jsonb_build_object('ok', false, 'error', 'account'); end if;
  if p_kind = 'vendor' then
    select coalesce(nullif(v.name, ''), v.short) into v_who from public.ar_vendors v where v.id = p_party;
  elsif p_kind = 'owner' then
    v_who := 'صاحب المنشأة';
  else
    select c.name into v_who from public.ar_cash_cats c where c.id = p_party;
  end if;
  if v_who is null then return jsonb_build_object('ok', false, 'error', 'party'); end if;
  v_memo := nullif(left(btrim(coalesce(p_memo, '')), 200), '');
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));   -- two presses at once: the second one sees the first
  if p_kind = 'vendor' then
    if p_again is false or (v_robot and p_again is null) then
      v_at := public.ar_pay_same_today(p_party, v_amt, p_id);
      if v_at is not null then return jsonb_build_object('ok', false, 'error', 'same_today', 'at', to_char(v_at, 'YYYY-MM-DD"T"HH24:MI:SS')); end if;
    elsif p_again then
      -- the payments he already knows of are not this one
      select coalesce(array_agg(c.id), '{}') into v_skip from public.ar_cash_moves c
       where c.op = 9 and c.dealer_id = p_party and c.amount = -v_amt
         and c.at >= least(now() - interval '1 day', (select w.created_at from public.ar_pay_orders w where w.id = p_id) - interval '30 minutes') at time zone 'Africa/Cairo';
    end if;
  end if;
  if p_id is null then
    insert into public.ar_pay_orders (kind, account_id, account_name, vendor_id, cat_id, who, amount, memo, status, approved_at, skip, robot, robot_at, again_at)
    values (p_kind, p_account, left(v_acc, 120), case when p_kind = 'vendor' then p_party end, case when p_kind = 'expense' then p_party::int end,
            left(v_who, 160), v_amt, v_memo, case when v_yes then 'approved' else 'waiting' end, case when v_yes then now() end, v_skip,
            case when v_robot then 'asked' end, case when v_robot then now() end, case when p_again then now() end)
    returning id into v_id;
  else
    update public.ar_pay_orders
       set kind = p_kind, account_id = p_account, account_name = left(v_acc, 120),
           vendor_id = case when p_kind = 'vendor' then p_party end, cat_id = case when p_kind = 'expense' then p_party::int end,
           who = left(v_who, 160), amount = v_amt, memo = v_memo, skip = skip || v_skip,
           status = case when v_yes then 'approved' else 'waiting' end, approved_at = case when v_yes then now() end, updated_at = now(),
           robot = case when v_robot then 'asked' end, robot_at = case when v_robot then now() end, again_at = case when p_again then now() when vendor_id = p_party and amount = v_amt then again_at end, robot_typed = false, robot_code = null, robot_why = null
     where id = p_id and status = 'waiting'
    returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_waiting'); end if;
  end if;
  if v_yes then perform public.ar_pay_match(); end if;
  select o.status into v_st from public.ar_pay_orders o where o.id = v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', v_st);
end $function$;
revoke all on function public.ar_pay_order_save(bigint, text, int, bigint, numeric, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.ar_pay_order_save(bigint, text, int, bigint, numeric, text, boolean, boolean, boolean) to authenticated;

-- ---------- approve / robot / robot_again / cancel / accept / skip ----------
create or replace function public.ar_pay_order_act(p_id bigint, p_action text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  o record; v_st text; v_at timestamp; v_skip bigint[] := '{}';
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
  select * into o from public.ar_pay_orders where id = p_id for update;
  if o.id is null then return jsonb_build_object('ok', false, 'error', 'no_order'); end if;
  if p_action = 'approve' then
    if o.status <> 'waiting' then return jsonb_build_object('ok', false, 'error', 'not_waiting'); end if;
    update public.ar_pay_orders set status = 'approved', approved_at = now(), updated_at = now() where id = p_id;
    perform public.ar_pay_match();
  elsif p_action in ('robot', 'robot_again') then
    -- «ادفع ونفّذ دلوقتي» on a saved order, «جرّب تاني» on a stopped one, «دي دفعة تانية» on the question about the same payment
    if o.kind <> 'vendor' then return jsonb_build_object('ok', false, 'error', 'kind'); end if;
    if o.robot = 'saved' and o.status = 'approved' then return jsonb_build_object('ok', false, 'error', 'entered'); end if;
    if o.robot in ('asked', 'running') and o.status = 'approved' then return jsonb_build_object('ok', false, 'error', 'running'); end if;
    -- another payment of that supplier has shown up: he says first whether it is this one
    if o.status = 'mismatch' then return jsonb_build_object('ok', false, 'error', 'mismatch'); end if;
    if o.status not in ('waiting', 'approved') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    -- he said he types it himself: he may have done it already and the copy is minutes behind
    if o.status = 'approved' and o.robot is null then return jsonb_build_object('ok', false, 'error', 'by_hand'); end if;
    if p_action = 'robot' and not o.robot_typed then
      v_at := public.ar_pay_same_today(o.vendor_id, o.amount, o.id);
      if v_at is not null then
        update public.ar_pay_orders set robot_code = 'same', robot_why = 'فيه دفعة لنفس المورد بنفس المبلغ ' || public.ar_pay_when(v_at) || '. ما اتكتبتش حاجة', updated_at = now()
         where id = p_id and robot = 'stopped';   -- the question about it changes to that one
        return jsonb_build_object('ok', false, 'error', 'same_today', 'at', to_char(v_at, 'YYYY-MM-DD"T"HH24:MI:SS'));
      end if;
    elsif p_action = 'robot_again' then
      select coalesce(array_agg(c.id), '{}') into v_skip from public.ar_cash_moves c
       where c.op = 9 and c.dealer_id = o.vendor_id and c.amount = -o.amount and c.at >= least(now() - interval '1 day', o.created_at - interval '30 minutes') at time zone 'Africa/Cairo';
    end if;
    update public.ar_pay_orders
       set status = 'approved', approved_at = coalesce(approved_at, now()), move_id = null, move = null, skip = skip || v_skip, updated_at = now(),
           robot = 'asked', robot_at = now(), again_at = case when p_action = 'robot_again' then now() else again_at end, robot_code = null, robot_why = null
     where id = p_id;
    perform public.ar_pay_match();
  elsif p_action = 'cancel' then
    if o.status not in ('waiting', 'approved', 'mismatch') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    if o.robot = 'saved' then return jsonb_build_object('ok', false, 'error', 'entered'); end if;
    if o.robot = 'running' and o.robot_typed then return jsonb_build_object('ok', false, 'error', 'running'); end if;
    update public.ar_pay_orders set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  elsif p_action = 'accept' then
    -- «هي دي»: the move that differs is this order's payment
    if o.status <> 'mismatch' or o.move_id is null then return jsonb_build_object('ok', false, 'error', 'not_mismatch'); end if;
    if exists (select 1 from public.ar_pay_orders x where x.move_id = o.move_id and x.status = 'matched') then
      return jsonb_build_object('ok', false, 'error', 'taken');
    end if;
    update public.ar_pay_orders set status = 'matched', closed_at = now(), updated_at = now() where id = p_id;
    perform public.ar_pay_match();
  elsif p_action = 'skip' then
    -- «مش هي»: that move is another payment; the order waits for its own
    if o.status <> 'mismatch' or o.move_id is null then return jsonb_build_object('ok', false, 'error', 'not_mismatch'); end if;
    update public.ar_pay_orders set status = 'approved', skip = skip || o.move_id, move_id = null, move = null, updated_at = now() where id = p_id;
    perform public.ar_pay_match();
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  select x.status into v_st from public.ar_pay_orders x where x.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;

-- ---------- the laptop: takes the next one, reads it again before «حفظ», says where it got to ----------
create or replace function public.ar_pay_robot_claim(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id bigint; v_row jsonb;
begin
  perform public.ar_invoice_review_auth(p_key);
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
  perform public.ar_pay_robot_age();
  -- one it had already taken first; one whose «حفظ» was pressed and waits for the pharmacy's copy last, every ten minutes
  select o.id into v_id from public.ar_pay_orders o
   where o.kind = 'vendor' and o.status = 'approved' and (o.robot = 'asked' or (o.robot = 'running' and (not o.robot_typed or o.updated_at < now() - interval '10 minutes')))
   order by o.robot_typed, (o.robot = 'running') desc, o.robot_at, o.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  update public.ar_pay_orders set robot = 'running', updated_at = now() where id = v_id;
  select to_jsonb(o) || jsonb_build_object('vendor_name', v.name, 'vendor_short', v.short) into v_row
    from public.ar_pay_orders o left join public.ar_vendors v on v.id = o.vendor_id where o.id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_pay_robot_claim(text) from public;
grant execute on function public.ar_pay_robot_claim(text) to anon, authenticated;

create or replace function public.ar_pay_robot_get(p_key text, p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_row jsonb;
begin
  perform public.ar_invoice_review_auth(p_key);
  select to_jsonb(o) || jsonb_build_object('vendor_name', v.name, 'vendor_short', v.short) into v_row
    from public.ar_pay_orders o left join public.ar_vendors v on v.id = o.vendor_id where o.id = p_id and o.kind = 'vendor';
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_pay_robot_get(text, bigint) from public;
grant execute on function public.ar_pay_robot_get(text, bigint) to anon, authenticated;

create or replace function public.ar_pay_robot_report(p_key text, p_id bigint, p_typing boolean default null, p_state text default null, p_code text default null, p_why text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  o record; v_typed boolean; v_st text; v_robot text;
begin
  perform public.ar_invoice_review_auth(p_key);
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
  select * into o from public.ar_pay_orders where id = p_id and kind = 'vendor' for update;
  if o.id is null then return jsonb_build_object('ok', false, 'error', 'no_order'); end if;
  -- closed in the pharmacy's data meanwhile (the save itself, or his own hand): the robot has nothing left to say about it
  if o.status <> 'approved' or o.robot is null or o.robot not in ('running', 'stopped') then
    return jsonb_build_object('ok', false, 'error', 'closed', 'status', o.status, 'robot', o.robot);
  end if;
  if coalesce(p_typing, false) and o.robot <> 'running' then return jsonb_build_object('ok', false, 'error', 'closed', 'status', o.status, 'robot', o.robot); end if;
  if p_state is not null and p_state not in ('stopped', 'saved', 'wait') then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  -- wait: PharmaFly is busy (code busy) or free again (no code). It is still the robot's, his phone says what it waits for, and he can still take it back
  if p_state = 'wait' then
    if o.robot <> 'running' or o.robot_typed then return jsonb_build_object('ok', false, 'error', 'state'); end if;
    update public.ar_pay_orders set robot_code = nullif(left(btrim(coalesce(p_code, '')), 20), ''), updated_at = now() where id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id, 'status', o.status, 'robot', o.robot);
  end if;
  -- typing false with a stop: it stopped between telling and pressing, so «حفظ» was never pressed and he is not told that it was
  v_typed := (o.robot_typed and not (p_typing is false and p_state = 'stopped' and o.robot_saved_at is null)) or coalesce(p_typing, false);
  if p_state = 'saved' and not v_typed then return jsonb_build_object('ok', false, 'error', 'not_typed'); end if;
  update public.ar_pay_orders
     set robot_typed = v_typed, robot = coalesce(p_state, o.robot),
         robot_code = case when p_state = 'stopped' then nullif(left(btrim(coalesce(p_code, '')), 20), '') when p_state = 'saved' or p_typing then null else o.robot_code end,
         robot_why = case when p_state = 'stopped' then nullif(left(btrim(coalesce(p_why, '')), 300), '') when p_state = 'saved' then null else o.robot_why end,
         robot_saved_at = case when p_state = 'saved' then now() else o.robot_saved_at end,
         updated_at = now()
   where id = p_id;
  if p_state = 'saved' then perform public.ar_pay_match(); end if;
  select x.status, x.robot into v_st, v_robot from public.ar_pay_orders x where x.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st, 'robot', v_robot);
end $function$;
revoke all on function public.ar_pay_robot_report(text, bigint, boolean, text, text, text) from public;
grant execute on function public.ar_pay_robot_report(text, bigint, boolean, text, text, text) to anon, authenticated;

-- ---------- what the laptop reads every minute ----------
CREATE OR REPLACE FUNCTION public.ar_robot_sales_poll(p_key text, p_what text DEFAULT 'pending'::text, p_no bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.ar_invoice_review_auth(p_key);
  if p_what not in ('pending', 'unticketed', 'no') then raise exception 'bad what'; end if;
  -- transfers: payments' transfers that wait for the laptop now
  return jsonb_build_object('ok', true,
    'transfers', (select count(*) from public.ar_transfers t where t.sale_id is not null and (t.status = 'requested'
                    or (t.status = 'running' and (not t.typed or t.updated_at < now() - interval '10 minutes')))),
    -- pays: suppliers' payments he approved for the robot
    'pays', (select count(*) from public.ar_pay_orders p where p.kind = 'vendor' and p.status = 'approved' and (p.robot = 'asked'
                    or (p.robot = 'running' and (not p.robot_typed or p.updated_at < now() - interval '10 minutes')))),
    'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'no', s.no, 'sold_at', s.sold_at, 'kind', s.kind, 'customer_id', s.customer_id, 'customer_name', s.customer_name,
             'items', s.items, 'total', s.total, 'paid', s.paid, 'adjust', s.adjust, 'pay_box', s.pay_box, 'note', s.note, 'status', s.status,
             'entered_ticket', s.entered_ticket, 'entered_at', s.entered_at,
             'by_owner', s.created_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid,
             -- his approval counts only when the server signed it as his (trigger ar_temp_sales_limit_ok)
             'limit_ok', s.limit_ok_at is not null and s.limit_ok_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid,
             'limit_over', s.limit_over,
             -- his «ادخلها دلوقتي»: counts only when the server signed it as his (trigger ar_temp_sales_robot_ask)
             'ask', s.robot_ask_at is not null and s.robot_ask_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid,
             'ask_at', case when s.robot_ask_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then s.robot_ask_at end,
             'credit_limit', c.credit_limit, 'balance', c.balance)
           order by s.no)
      from public.ar_temp_sales s
      left join public.ar_customers c on c.id = s.customer_id
     where (p_what = 'pending' and s.status = 'pending')
        or (p_what = 'unticketed' and s.status = 'entered' and s.entered_ticket is null and s.entered_at > now() - interval '3 days')
        or (p_what = 'no' and s.no = p_no)), '[]'::jsonb));
end $function$;

-- ---------- his answer to the robot ----------
CREATE OR REPLACE FUNCTION public.ar_robot_answer(p_id bigint, p_key text, p_text text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row public.ar_robot_reports; v_do jsonb; v_key text := nullif(btrim(coalesce(p_key, '')), ''); v_text text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then return jsonb_build_object('ok', false, 'error', 'owner-only'); end if;
  if v_key is null and v_text is null then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  -- the same order of locks as ar_transfer_act
  if exists (select 1 from public.ar_robot_reports r where r.id = p_id and r.job = 'transfer') then perform pg_advisory_xact_lock(hashtext('public.ar_transfers')); end if;
  if exists (select 1 from public.ar_robot_reports r where r.id = p_id and r.job = 'vendor_pay') then perform pg_advisory_xact_lock(hashtext('public.ar_pay_match')); end if;
  select * into v_row from public.ar_robot_reports where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'missing'); end if;
  if v_row.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  if v_key is not null and not exists (select 1 from jsonb_array_elements(v_row.options) o where o->>'key' = v_key) then
    return jsonb_build_object('ok', false, 'error', 'option');
  end if;
  -- a payment's transfer: his button here is the same as his button in the customer's account, and nothing is left for the laptop to read
  if v_row.job in ('transfer', 'transfer_check') then
    if v_key is null then return jsonb_build_object('ok', false, 'error', 'button'); end if;
    if v_row.job = 'transfer' then v_do := public.ar_transfer_act(v_row.ref_id::bigint, v_key); end if;
    update public.ar_robot_reports set status = 'done', done_at = now(), answer_key = v_key, answer_text = left(v_text, 1000),
           answered_by = (select auth.uid()), answered_at = now()
     where id = p_id;
    return coalesce(v_do, jsonb_build_object('ok', true));
  end if;
  -- a supplier's payment: the same buttons as in the supplier's account; a refusal leaves the question where it is
  if v_row.job = 'vendor_pay' then
    if v_key is null then return jsonb_build_object('ok', false, 'error', 'button'); end if;
    if v_key <> 'seen' then
      v_do := public.ar_pay_order_act(v_row.ref_id::bigint, v_key);
      if not coalesce((v_do ->> 'ok')::boolean, false) then return v_do; end if;
    end if;
    update public.ar_robot_reports set status = 'done', done_at = now(), answer_key = v_key, answer_text = left(v_text, 1000),
           answered_by = (select auth.uid()), answered_at = now()
     where id = p_id;
    return coalesce(v_do, jsonb_build_object('ok', true));
  end if;
  update public.ar_robot_reports set status = 'answered', answer_key = v_key, answer_text = left(v_text, 1000),
         answered_by = (select auth.uid()), answered_at = now()
   where id = p_id;
  return jsonb_build_object('ok', true);
end $function$;

-- ---------- «آدم» after his spoken yes ----------
CREATE OR REPLACE FUNCTION public.ar_adam_do(p_key text, p_request bigint, p_action text, p_args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_req record; v_cust bigint; v_args jsonb := coalesce(p_args, '{}'::jsonb);
  v_seq int; v_party text; v_id bigint; v_amount numeric; v_name text; v_bal numeric; v_note text; v_opid bigint;
  v_kind text; v_lines jsonb; v_line jsonb; v_items jsonb := '[]'::jsonb; v_total numeric := 0; v_n int; v_it record;
  v_qty numeric; v_unit text; v_price numeric; v_k int; v_expect numeric; v_paid numeric; v_no bigint; v_uuid uuid;
  v_from text; v_to text; v_box int; v_at timestamp;
begin
  if public.ar_adam_role(p_key) is distinct from 'laptop' then return jsonb_build_object('ok', false, 'error', 'key'); end if;
  select r.id into v_req from public.ar_adam_requests r
   where r.id = p_request and r.status = 'working' and r.answer = 'yes' and r.confirm_of is not null and r.confirmed_at is not null
     and r.confirmed_at > now() - interval '10 minutes';
  if v_req.id is null then return jsonb_build_object('ok', false, 'error', 'not_confirmed'); end if;
  begin
    v_seq := coalesce(nullif(v_args ->> 'seq', '')::int, 1);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'seq');
  end;
  if v_seq < 1 or v_seq > 20 then return jsonb_build_object('ok', false, 'error', 'seq'); end if;

  if p_action in ('stop_credit', 'allow_credit') then
    begin
      v_cust := (v_args ->> 'customer_id')::bigint;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'customer');
    end;
    if v_cust is null or not exists (select 1 from public.ar_customers c where c.id = v_cust) then return jsonb_build_object('ok', false, 'error', 'no_customer'); end if;
    if p_action = 'stop_credit' then
      insert into public.ar_customer_stops (customer_id) values (v_cust) on conflict (customer_id) do nothing;
    else
      delete from public.ar_customer_stops where customer_id = v_cust;
    end if;
    return jsonb_build_object('ok', true, 'action', p_action, 'customer_id', v_cust);
  end if;

  if p_action = 'record_payment' then
    begin
      v_party := v_args ->> 'party';
      v_id := (v_args ->> 'id')::bigint;
      v_amount := round((v_args ->> 'amount')::numeric, 2);
      v_box := nullif(v_args ->> 'box', '')::int;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'args');
    end;
    if v_party not in ('customer', 'vendor') or v_id is null or v_amount is null or v_amount <= 0 or v_amount > 5000000 then
      return jsonb_build_object('ok', false, 'error', 'args');
    end if;
    -- a customer's payment: the box the money goes to in the end (null = the drawer). A supplier's: the box it is paid from (none said = only written down, as before)
    if v_box is not null and v_party = 'customer' and v_box not in (3, 11) then return jsonb_build_object('ok', false, 'error', 'args'); end if;
    v_note := nullif(left(btrim(coalesce(v_args ->> 'note', '')), 300), '');
    if v_party = 'customer' then
      select c.name, c.balance into v_name, v_bal from public.ar_customers c where c.id = v_id;
    else
      select coalesce(nullif(v.name, ''), v.short), v.balance into v_name, v_bal from public.ar_vendors v where v.id = v_id;
    end if;
    if v_name is null then return jsonb_build_object('ok', false, 'error', case when v_party = 'customer' then 'no_customer' else 'no_vendor' end); end if;
    if v_party = 'customer' then
      -- a customer's payment waits in «البيع المؤقت» like the one he records himself, already asked of the robot: his spoken «أيوه» is that press
      v_uuid := gen_random_uuid();
      perform set_config('ar.adam_yes', '1', true);
      begin
        insert into public.ar_temp_sales (id, sold_at, kind, customer_id, customer_name, items, total, paid, note, status, adam_request, adam_seq, pay_box, robot_ask_at)
        values (v_uuid, now(), 'payment', v_id, left(v_name, 120), '[{"c":1,"n":"أصناف متنوعة","q":1,"u":"pack","p":0}]'::jsonb, 0, v_amount,
                left(btrim('آدم ' || coalesce(v_note, '')), 300), 'pending', p_request, v_seq, v_box, now())
        returning no into v_no;
      exception when unique_violation then
        perform set_config('ar.adam_yes', '', true);
        return jsonb_build_object('ok', false, 'error', 'duplicate');
      end;
      perform set_config('ar.adam_yes', '', true);
      return jsonb_build_object('ok', true, 'action', p_action, 'id', v_uuid, 'no', v_no, 'name', v_name, 'amount', v_amount, 'box', v_box);
    end if;
    if v_box is not null then
      -- his spoken «أيوه» is the approval of «ادفع ونفّذ دلوقتي»: the robot types it in PharmaFly
      select a.name into v_to from public.ar_cash_accounts a where a.id = v_box;
      if v_to is null then return jsonb_build_object('ok', false, 'error', 'args'); end if;
      perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
      if exists (select 1 from public.ar_pay_orders p where p.adam_request = p_request and p.adam_seq = v_seq) then return jsonb_build_object('ok', false, 'error', 'duplicate'); end if;
      v_at := public.ar_pay_same_today(v_id, v_amount, null);
      if v_at is not null then return jsonb_build_object('ok', false, 'error', 'same_today', 'at', to_char(v_at, 'HH24:MI')); end if;
      insert into public.ar_pay_orders (kind, account_id, account_name, vendor_id, who, amount, memo, status, approved_at, robot, robot_at, adam_request, adam_seq)
      values ('vendor', v_box, left(v_to, 120), v_id, left(v_name, 160), v_amount, left(btrim('آدم ' || coalesce(v_note, '')), 200), 'approved', now(), 'asked', now(), p_request, v_seq)
      returning id into v_opid;
      return jsonb_build_object('ok', true, 'action', p_action, 'pay_id', v_opid, 'name', v_name, 'amount', v_amount, 'box', v_box, 'box_name', v_to);
    end if;
    begin
      insert into public.ar_ops (kind, party_id, party_name, amount, balance_before, note, request_id, seq)
      values ('vendor_payment', v_id, left(v_name, 160), v_amount, v_bal, v_note, p_request, v_seq)
      returning id into v_opid;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'duplicate');
    end;
    return jsonb_build_object('ok', true, 'action', p_action, 'op_id', v_opid, 'name', v_name, 'amount', v_amount);
  end if;

  if p_action = 'record_sale' then
    v_kind := coalesce(nullif(v_args ->> 'kind', ''), 'sale');
    if v_kind not in ('sale', 'return') then return jsonb_build_object('ok', false, 'error', 'args'); end if;
    v_lines := v_args -> 'lines';
    if jsonb_typeof(v_lines) is distinct from 'array' or jsonb_array_length(v_lines) not between 1 and 30 then return jsonb_build_object('ok', false, 'error', 'lines'); end if;
    begin
      v_cust := nullif(v_args ->> 'customer_id', '')::bigint;
      v_paid := nullif(v_args ->> 'paid', '')::numeric;
      v_expect := nullif(v_args ->> 'expect_total', '')::numeric;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'args');
    end;
    if v_paid is not null and (v_paid < 0 or v_paid > 5000000) then return jsonb_build_object('ok', false, 'error', 'args'); end if;
    v_name := null;
    if v_cust is not null then
      select c.name into v_name from public.ar_customers c where c.id = v_cust;
      if v_name is null then return jsonb_build_object('ok', false, 'error', 'no_customer'); end if;
    end if;
    for v_line in select value from jsonb_array_elements(v_lines) loop
      begin
        v_id := (v_line ->> 'item_id')::bigint;
        v_qty := (v_line ->> 'qty')::numeric;
        v_unit := coalesce(nullif(v_line ->> 'unit', ''), 'pack');
      exception when others then
        return jsonb_build_object('ok', false, 'error', 'lines');
      end;
      if v_id is null or v_qty is null or v_qty <= 0 or v_qty > 999 or v_qty <> floor(v_qty) or v_unit not in ('pack', 'unit') then return jsonb_build_object('ok', false, 'error', 'lines'); end if;
      select s.item_id, s.name, s.price, s.parts, s.packs, s.units into v_it from public.ar_stock s where s.item_id = v_id;
      if v_it.item_id is null or coalesce(v_it.price, 0) <= 0 then return jsonb_build_object('ok', false, 'error', 'no_item', 'item_id', v_id); end if;
      if v_kind = 'sale' and v_it.packs <= 0 and v_it.units <= 0 then return jsonb_build_object('ok', false, 'error', 'no_stock', 'item_id', v_id); end if;
      v_k := case when coalesce(v_it.parts, 1) > 1 then v_it.parts else 1 end;
      if v_unit = 'unit' and v_k = 1 then return jsonb_build_object('ok', false, 'error', 'lines'); end if;
      v_price := case when v_unit = 'unit' then round(v_it.price / v_k, 2) else round(v_it.price, 2) end;
      v_items := v_items || jsonb_build_array(jsonb_build_object('c', v_id, 'n', left(v_it.name, 250), 'q', v_qty, 'u', v_unit, 'p', v_price));
      v_total := v_total + round(v_qty * v_price, 2);
    end loop;
    v_total := round(v_total, 2);
    if v_expect is not null and abs(v_total - v_expect) > 1 then return jsonb_build_object('ok', false, 'error', 'price_changed', 'total', v_total); end if;
    if v_cust is null and v_kind = 'sale' then v_paid := null; end if;
    v_uuid := gen_random_uuid();
    begin
      insert into public.ar_temp_sales (id, sold_at, kind, customer_id, customer_name, items, total, paid, note, status, adam_request, adam_seq)
      values (v_uuid, now(), v_kind, v_cust, left(v_name, 120), v_items, v_total, case when v_paid > 0 then v_paid else null end,
              nullif(left('آدم ' || btrim(coalesce(v_args ->> 'note', '')), 300), 'آدم '), 'pending', p_request, v_seq)
      returning no into v_no;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'duplicate');
    end;
    return jsonb_build_object('ok', true, 'action', p_action, 'no', v_no, 'total', v_total, 'id', v_uuid);
  end if;

  if p_action = 'cancel_op' then
    begin
      v_id := (v_args ->> 'id')::bigint;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'args');
    end;
    if v_args ->> 'target' = 'op' then
      update public.ar_ops set status = 'cancelled', updated_at = now() where id = v_id and status = 'pending' and source = 'adam';
      get diagnostics v_n = row_count;
    elsif v_args ->> 'target' = 'sale' then
      update public.ar_temp_sales set status = 'cancelled', updated_at = now() where no = v_id and status = 'pending' and adam_request is not null
         and not (robot_state is not distinct from 'typing' and robot_state_at > now() - interval '10 minutes');
      get diagnostics v_n = row_count;
    elsif v_args ->> 'target' = 'pay' then
      perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));
      update public.ar_pay_orders set status = 'cancelled', closed_at = now(), updated_at = now() where id = v_id and adam_request is not null and status in ('approved', 'mismatch')
         and not (coalesce(robot, '') = 'saved' or (coalesce(robot, '') = 'running' and robot_typed));
      get diagnostics v_n = row_count;
    else
      return jsonb_build_object('ok', false, 'error', 'args');
    end if;
    if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
    return jsonb_build_object('ok', true, 'action', p_action, 'id', v_id);
  end if;

  if p_action = 'record_bag_move' then
    v_from := v_args ->> 'from'; v_to := v_args ->> 'to';
    v_lines := v_args -> 'items';
    if v_from is null or v_to is null or v_from !~ '^(pv|gs|[0-9]{1,12})$' or v_to !~ '^(pv|gs|[0-9]{1,12})$' or v_from = v_to
       or jsonb_typeof(v_lines) is distinct from 'array' or jsonb_array_length(v_lines) not between 1 and 200 then
      return jsonb_build_object('ok', false, 'error', 'args');
    end if;
    v_n := 0;
    for v_line in select value from jsonb_array_elements(v_lines) loop
      begin
        v_id := (v_line ->> 'i')::bigint;
      exception when others then
        return jsonb_build_object('ok', false, 'error', 'items');
      end;
      if v_id is null or v_id <= 0 then return jsonb_build_object('ok', false, 'error', 'items'); end if;
      update public.ar_bag_moves set status = 'cancelled', updated_at = now() where item_id = v_id and status = 'pending';
      insert into public.ar_bag_moves (item_id, item_name, from_bag, to_bag, item, status)
      values (v_id, nullif(left(coalesce(v_line ->> 'n', ''), 200), ''), v_from, v_to,
              case when jsonb_typeof(v_line -> 'x') = 'object' and pg_column_size(v_line -> 'x') <= 2000 then v_line -> 'x' end, 'pending');
      v_n := v_n + 1;
    end loop;
    return jsonb_build_object('ok', true, 'action', p_action, 'n', v_n, 'name', nullif(left(btrim(coalesce(v_args ->> 'to_name', '')), 160), ''));
  end if;

  if p_action = 'record_purchase_order' then
    begin
      v_id := (v_args ->> 'to')::bigint;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'args');
    end;
    v_lines := v_args -> 'items';
    if v_id is null or v_id <= 0 or jsonb_typeof(v_lines) is distinct from 'array' or jsonb_array_length(v_lines) not between 1 and 200 then
      return jsonb_build_object('ok', false, 'error', 'args');
    end if;
    v_items := '[]'::jsonb;
    for v_line in select value from jsonb_array_elements(v_lines) loop
      begin
        v_k := null;
        if p_action = 'record_purchase_order' then
          v_qty := (v_line ->> 'q')::numeric;
          if v_qty is null or v_qty < 1 or v_qty > 9999 or v_qty <> floor(v_qty) then return jsonb_build_object('ok', false, 'error', 'items'); end if;
        end if;
        if (v_line ->> 'i')::bigint is null or (v_line ->> 'i')::bigint <= 0 then return jsonb_build_object('ok', false, 'error', 'items'); end if;
        v_items := v_items || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('i', (v_line ->> 'i')::bigint, 'n', left(coalesce(v_line ->> 'n', ''), 250),
                     'q', case when p_action = 'record_purchase_order' then (v_line ->> 'q')::numeric end)));
      exception when others then
        return jsonb_build_object('ok', false, 'error', 'items');
      end;
    end loop;
    v_name := nullif(left(btrim(coalesce(v_args ->> 'to_name', '')), 160), '');
    v_note := nullif(left(btrim(coalesce(v_args ->> 'note', '')), 300), '');
    begin
      insert into public.ar_ops (kind, party_id, party_name, amount, items, note, request_id, seq)
      values ('purchase_order', v_id, v_name, null, v_items, v_note, p_request, v_seq)
      returning id into v_opid;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'duplicate');
    end;
    return jsonb_build_object('ok', true, 'action', p_action, 'op_id', v_opid, 'name', v_name, 'n', jsonb_array_length(v_items));
  end if;
  return jsonb_build_object('ok', false, 'error', 'unknown_action');
end $function$;
