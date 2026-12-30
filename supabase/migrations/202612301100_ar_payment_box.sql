-- 202612301100_ar_payment_box (needs the owner's approval on the phone)
-- Owner 2026-12-30: «عاوزك تضيفلى فى حساب عميل لما انزل من حسابه مبلغ تخيرنى بين خزنه النفديه و خزنه فودافون و خزنه انستا بحيث لو اخترت النقديه تمام لو اخترت انستا او
-- فودافون الروبوت يبقا يحولها بعد مينفذ الدفعه و عاوز الموافقه للربوت تبقى من نفس المكان», then «أيوه، ابنيه وبعدين متخليهوش ينتظر التحديث عشان يكمل التحويل».
--   1. ar_temp_sales.pay_box: the box a customer's payment ends in (null = the cash drawer, as before). PharmaFly takes every payment into the drawer, so the robot
--      enters it as always and then makes the transfer drawer -> box.
--   2. ar_transfers.sale_id: that transfer. The database makes it by itself the moment the payment is marked «entered», once per payment, never from the page.
--        requested = the robot may type it now: the payment was his (his press, his ask, or his spoken yes to Adam) and the robot itself saved it
--        waiting   = nobody approved it yet: a staff member's payment, or a payment entered in PharmaFly by hand
--      He says yes («كمّل») or leaves the money in the drawer («سيبها») in the customer's account, or on the question the robot shows (ar_robot_reports, job «transfer»).
--   3. his own transfer button keeps its rules (one open at a time, whole pounds); a payment's transfer follows the payment's amount and may wait beside others.
--   4. «آدم»: a customer's payment he records after the owner's spoken yes now waits in «البيع المؤقت» with that ask, so the robot really enters it (it used to stay in ar_ops).
--   5. what the robot is typing right now cannot be cancelled or deleted, and one that went in cannot be called cancelled (found by the review of 12-30: a cancel that arrived in
--      the second between the robot's reading and its typing was accepted while the payment went in). A staff member's change of a payment takes the owner's word off it.
-- Every function here is the live one of 12-30 with only these changes. Nothing is written to PharmaFly from here.
-- Rollback: put back the functions of 202611221500 / 202612131500 / 202611151100 / 202611220100, drop the triggers ar_payment_to_box + ar_transfer_tell + ar_temp_sales_hold and their functions,
--   delete from ar_transfers where sale_id is not null; drop the two columns and put back the index ar_transfers_one_open and the checks of 202612131500.

alter table public.ar_temp_sales add column if not exists pay_box int;
alter table public.ar_temp_sales drop constraint if exists ar_temp_sales_pay_box_check;
alter table public.ar_temp_sales add constraint ar_temp_sales_pay_box_check check (pay_box is null or (kind = 'payment' and pay_box in (3, 11)));

alter table public.ar_transfers add column if not exists sale_id uuid;
create unique index if not exists ar_transfers_one_per_sale on public.ar_transfers (sale_id) where sale_id is not null;
drop index if exists public.ar_transfers_one_open;
create unique index ar_transfers_one_open on public.ar_transfers ((true)) where status in ('requested', 'running', 'stopped') and sale_id is null;
alter table public.ar_transfers drop constraint if exists ar_transfers_status_check;
alter table public.ar_transfers add constraint ar_transfers_status_check check (status in ('requested', 'running', 'stopped', 'done', 'cancelled', 'expired')
  or (status = 'waiting' and sale_id is not null));
alter table public.ar_transfers drop constraint if exists ar_transfers_amount_check;
alter table public.ar_transfers add constraint ar_transfers_amount_check check (amount > 0 and (sale_id is not null or (amount >= 1 and amount <= 500000 and amount = trunc(amount))));

-- ---------- the payment went into PharmaFly: its transfer ----------
create or replace function public.ar_payment_to_box() returns trigger
language plpgsql security definer set search_path = '' as $function$
declare
  v_from text; v_to text; v_yes boolean; v_known boolean;
begin
  if new.kind <> 'payment' or new.pay_box is null or new.status <> 'entered' or old.status is not distinct from 'entered' then return null; end if;
  select a.name into v_from from public.ar_cash_accounts a where a.id = 1;
  select a.name into v_to from public.ar_cash_accounts a where a.id = new.pay_box;
  -- the box still is what the page called it: a renumbered box is never guessed
  v_known := coalesce(v_from, '') <> '' and coalesce(v_to, '') like case new.pay_box when 3 then '%فودافون%' else '%انست%' end;
  -- a staff member's row always carries his own id (the row rule), so «adam_request» without an author is Adam's own
  v_yes := coalesce(current_setting('ar.robot_saved', true), '') = '1'
       and (coalesce(old.robot_ask_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid, false) or coalesce(new.created_by = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid, false)
            or (new.adam_request is not null and new.created_by is null));
  insert into public.ar_transfers (amount, from_id, from_name, to_id, to_name, sale_id, status, why)
  values (new.paid, 1, left(coalesce(nullif(v_from, ''), 'الدرج'), 120), new.pay_box, left(coalesce(nullif(v_to, ''), 'خزنة ' || new.pay_box), 120), new.id,
          case when not v_known then 'stopped' when v_yes then 'requested' else 'waiting' end,
          case when not v_known then 'اسم الخزنة في فارمافلاي اتغير: مش هحوّل من غير ما تتأكد منها' end)
  on conflict do nothing;
  return null;
end $function$;
revoke all on function public.ar_payment_to_box() from public, anon, authenticated;
drop trigger if exists ar_payment_to_box on public.ar_temp_sales;
create trigger ar_payment_to_box after update on public.ar_temp_sales for each row execute function public.ar_payment_to_box();

-- ---------- a payment's transfer that needs him: «🤖 الروبوت محتاج رأيك», closed by itself when it goes on ----------
-- (the title says no name and no amount: only the screen shows them)
create or replace function public.ar_transfer_tell() returns trigger
language plpgsql security definer set search_path = '' as $function$
declare
  v_no bigint; v_who text;
begin
  if new.sale_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.status = old.status then return null; end if;
  if new.status in ('stopped', 'waiting') then
    select s.no, s.customer_name into v_no, v_who from public.ar_temp_sales s where s.id = new.sale_id;
    insert into public.ar_robot_reports (job, ref_id, title, details, options)
    values ('transfer', new.id::text,
            left('دفعة ' || coalesce(v_no::text, '') || case when new.status = 'stopped' then ': التحويل وقف' else ': التحويل مستني موافقتك' end, 200),
            left(coalesce(v_who, '') || ' · ' || trim(to_char(new.amount, 'FM999999990.99'), '.') || ' ج من ' || new.from_name || ' إلى ' || new.to_name || '. الدفعة نفسها دخلت فارمافلاي ومش هتتكرر.'
                 || coalesce(' ' || new.why, ''), 2000),
            case when new.status = 'stopped' then '[{"key":"resume","label":"كمّل التحويل"},{"key":"cancel","label":"سيب الفلوس في الدرج"}]'::jsonb
                 else '[{"key":"resume","label":"أيوه، حوّلها"},{"key":"cancel","label":"سيب الفلوس في الدرج"}]'::jsonb end);
  elsif tg_op = 'UPDATE' and old.status in ('stopped', 'waiting') then
    update public.ar_robot_reports set status = 'done', done_at = now() where job = 'transfer' and ref_id = new.id::text and status = 'open';
  end if;
  return null;
end $function$;
revoke all on function public.ar_transfer_tell() from public, anon, authenticated;
drop trigger if exists ar_transfer_tell on public.ar_transfers;
create trigger ar_transfer_tell after insert or update on public.ar_transfers for each row execute function public.ar_transfer_tell();

-- ---------- his «ادخلها دلوقتي» is signed as before; Adam's row after his spoken yes carries the same ask ----------
create or replace function public.ar_temp_sales_robot_ask() returns trigger
language plpgsql security definer set search_path = '' as $function$
begin
  if tg_op = 'UPDATE' and new.robot_ask_at is not distinct from old.robot_ask_at and new.robot_ask_by is not distinct from old.robot_ask_by then
    -- (his word was for that amount, that customer and that box: a staff member who changes one of them needs it again)
    if new.robot_ask_at is not null and 'payment' in (new.kind, old.kind) and (select auth.uid()) <> 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid
       and (new.kind, new.paid, new.customer_id, new.pay_box) is distinct from (old.kind, old.paid, old.customer_id, old.pay_box) then
      new.robot_ask_by := null; new.robot_ask_at := null;
    end if;
    return new;   -- the ask was not touched (the page saving the bill, a resend, the robot marking it …)
  end if;
  if new.robot_ask_at is not null and ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid or coalesce(current_setting('ar.adam_yes', true), '') = '1') then
    new.robot_ask_by := 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid;   -- («ar.adam_yes» is set inside ar_adam_do only)
  else
    new.robot_ask_by := null; new.robot_ask_at := null;
  end if;
  return new;
end $function$;

-- ---------- while the robot types it, it is not cancelled ----------
create or replace function public.ar_temp_sales_hold() returns trigger
language plpgsql security definer set search_path = '' as $function$
begin
  if tg_op = 'UPDATE' and (new.status is distinct from 'cancelled' or old.status = 'cancelled') then
    -- «ادخلها دلوقتي» from a page that is a little old clears the robot's state: not while it is typing, or the cancel below would pass
    if (select auth.uid()) is not null and old.status = 'pending' and old.robot_state = 'typing' and old.robot_state_at > now() - interval '10 minutes' then
      new.robot_state := old.robot_state; new.robot_state_at := old.robot_state_at;
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' and (select auth.uid()) is null then return old; end if;
  if old.status = 'pending' and old.robot_state = 'typing' and old.robot_state_at > now() - interval '10 minutes' then
    raise exception 'الروبوت بيكتبها في فارمافلاي دلوقتي' using errcode = '55006';
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'entered' then raise exception 'دخلت فارمافلاي خلاص' using errcode = '55006'; end if;
    return new;
  end if;
  if exists (select 1 from public.ar_transfers t where t.sale_id = old.id and t.status in ('requested', 'running')) then
    raise exception 'فلوسها بتتحوّل لخزنتها دلوقتي' using errcode = '55006';
  end if;
  return old;
end $function$;
revoke all on function public.ar_temp_sales_hold() from public, anon, authenticated;
drop trigger if exists ar_temp_sales_hold on public.ar_temp_sales;
create trigger ar_temp_sales_hold before update or delete on public.ar_temp_sales for each row execute function public.ar_temp_sales_hold();

-- ---------- his transfer button: one open at a time among his own ----------
CREATE OR REPLACE FUNCTION public.ar_transfer_request(p_amount numeric, p_from integer, p_to integer, p_again boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  select t.id into v_id from public.ar_transfers t where t.status in ('requested', 'running', 'stopped') and t.sale_id is null limit 1;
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

-- ---------- yes / leave it, also for a payment that waits for him ----------
CREATE OR REPLACE FUNCTION public.ar_transfer_act(p_id bigint, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if d.status not in ('requested', 'running', 'stopped', 'waiting') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    update public.ar_transfers set status = 'cancelled', closed_at = now(), updated_at = now() where id = p_id;
  elsif p_action = 'resume' then
    -- «waiting» = a payment's transfer that has no approval of his yet: his press here is the approval
    if d.status not in ('stopped', 'waiting') then return jsonb_build_object('ok', false, 'error', 'not_stopped'); end if;
    -- the laptop stopped because the same transfer is already in PharmaFly («لو عايز واحد تاني دوس «كمّل»»): HIS «كمّل» is that yes
    update public.ar_transfers set status = 'requested', why = null, again = again or coalesce(why like '%نفس التحويل%', false),
           pressed_at = now(), updated_at = now() where id = p_id;
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  select x.status into v_st from public.ar_transfers x where x.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_st);
end $function$;

-- ---------- the laptop takes the next one ----------
CREATE OR REPLACE FUNCTION public.ar_transfer_claim(p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hash text; v_id bigint; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_transfers'));
  perform public.ar_transfer_age();
  -- one that was already taken first, then a payment's (its money sits in the drawer), then his own button's; last, one whose «حفظ» was pressed and waits for the copy to tell
  select t.id into v_id from public.ar_transfers t where t.status in ('requested', 'running')
   order by (t.status = 'running' and t.typed), (t.status = 'running') desc, (t.sale_id is null), t.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  update public.ar_transfers set status = 'running', updated_at = now() where id = v_id;
  select to_jsonb(t) || jsonb_build_object('sale_at', (select s.entered_at from public.ar_temp_sales s where s.id = t.sale_id)) into v_row from public.ar_transfers t where t.id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;

-- ---------- the laptop reads it once more before «حفظ» ----------
CREATE OR REPLACE FUNCTION public.ar_transfer_get(p_key text, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hash text; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  -- sale_at: when its payment went into PharmaFly (the laptop's copy of the drawer may be older than that)
  select to_jsonb(t) || jsonb_build_object('sale_at', (select s.entered_at from public.ar_temp_sales s where s.id = t.sale_id)) into v_row from public.ar_transfers t where t.id = p_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;

-- ---------- a press older than 12 hours ----------
CREATE OR REPLACE FUNCTION public.ar_transfer_age()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.ar_transfers
     set status = case when typed then 'stopped' else 'expired' end,
         why = 'عدّى 12 ساعة من غير ما يخلص',
         closed_at = case when not typed then now() end,
         updated_at = now()
   where status in ('requested', 'running') and pressed_at < now() - interval '12 hours'
     -- a payment's transfer that was never typed keeps waiting for the laptop: he approved it with the payment
     and (sale_id is null or typed);
end $function$;

-- ---------- the robot saved a waiting bill ----------
drop function if exists public.ar_robot_sale_mark(text, uuid, bigint);
CREATE OR REPLACE FUNCTION public.ar_robot_sale_mark(p_key text, p_id uuid, p_ticket bigint DEFAULT NULL::bigint, p_by_hand boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_n int;
begin
  perform public.ar_invoice_review_auth(p_key);
  if p_ticket is not null and p_ticket <= 0 then raise exception 'bad ticket'; end if;
  -- read by ar_payment_to_box: the robot itself saved it (its transfer may go on), or he said he had entered it by hand (his word is asked first)
  perform set_config('ar.robot_saved', case when coalesce(p_by_hand, false) then '' else '1' end, true);
  update public.ar_temp_sales
     set status = 'entered', entered_at = coalesce(entered_at, now()), entered_ticket = coalesce(p_ticket, entered_ticket), updated_at = now(),
         robot_ask_at = null, robot_ask_by = null, robot_state = null, robot_state_at = null
   where id = p_id
     and (status = 'pending' or (status = 'entered' and entered_ticket is null and p_ticket is not null));
  get diagnostics v_n = row_count;
  perform set_config('ar.robot_saved', '', true);
  return jsonb_build_object('ok', v_n = 1);
end $function$;
revoke all on function public.ar_robot_sale_mark(text, uuid, bigint, boolean) from public;
grant execute on function public.ar_robot_sale_mark(text, uuid, bigint, boolean) to anon, authenticated;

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
  v_from text; v_to text; v_box int;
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
    -- the box the money goes to in the end (null = the drawer): a customer's payment only
    if v_box is not null and (v_party <> 'customer' or v_box not in (3, 11)) then return jsonb_build_object('ok', false, 'error', 'args'); end if;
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
