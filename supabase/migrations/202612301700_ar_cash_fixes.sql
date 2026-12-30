-- 202612301700_ar_cash_fixes («تصحيح حركة الخزنة», owner 2026-12-30: «السيستم بتاعنا بيفهم المفروض انما فارما فلاى مبيفهمش عاوزين نعدلها هنا
-- و نعمل اساس ليها كمان عشان لو اتعملت تانى»; mockup cash_fix_2026-12-30, «أيوه، ابنيه»).
-- PharmaFly cannot take a wrong withdrawal or expense back: the money returns to the box as «دعم من صاحب المنشأة» (CashFlow op 50), so what he
-- took out keeps showing the wrong first amount. Here he says which «دعم» corrects which move, and everything that counts what was spent counts the net.
--   ar_cash_fixes  : one row per «دعم» he answered: 'yes' = it corrects out_id, 'no' = other money. Nothing is counted without his yes.
--   ar_cash_spend  : every expense and owner move of the last year with what came back of it and the net (a view that keeps the tables' own rules: the owner only).
--   ar_cash_fix_asks() : the ones that look like a correction and wait for his answer: a «دعم» with no note, in the same box, within 10 minutes after an
--                    expense or an owner withdrawal that still holds that much (the nearest one before it). One with a note («ارباح») is never asked about, nor one
--                    with a supplier's payment that could hold it in between. One that closed a payment order of his is asked about whatever the time between them.
--   ar_cash_fix_set(ins, out, answer) : yes / no / undo. «No» on one that had closed an order opens that order again.
--   ar_cash_fixed_days(key, days) : for the laptop's day file (Hub\day\BUILD_DAY.ps1).
-- The boxes, their balances and their statements do not change, and PharmaFly is not touched. A payment to a supplier is left out: his account in PharmaFly
-- counts the whole payment. A «دعم» that already closed a payment order (ar_pay_fix) can only be the correction of that order's own move, and the other way round.
-- Rollback: re-run ar_pay_fix from 202611190930; drop function public.ar_cash_fixed_days(text, int); drop function public.ar_cash_fix_set(bigint[], bigint, text);
--   drop function public.ar_cash_fix_asks(); drop view public.ar_cash_spend; drop table public.ar_cash_fixes;

create table if not exists public.ar_cash_fixes (
  in_id bigint primary key,
  out_id bigint,
  answer text not null check (answer in ('yes', 'no')),
  by uuid default auth.uid(),
  at timestamptz not null default now(),
  check (answer = 'no' or out_id is not null)
);
create index if not exists ar_cash_fixes_out on public.ar_cash_fixes (out_id) where answer = 'yes';
alter table public.ar_cash_fixes enable row level security;
drop policy if exists "Owner reads ar cash fixes" on public.ar_cash_fixes;
create policy "Owner reads ar cash fixes" on public.ar_cash_fixes for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);
revoke all on public.ar_cash_fixes from public, anon, authenticated;
grant select on public.ar_cash_fixes to authenticated;

create or replace view public.ar_cash_spend with (security_invoker = true) as
select o.id, o.account_id, o.at, o.op, o.kind, o.amount, o.who, o.memo,
       case when o.amount < 0 then least(coalesce(f.back, 0), -o.amount) else 0 end as back,
       -o.amount - case when o.amount < 0 then least(coalesce(f.back, 0), -o.amount) else 0 end as net,
       coalesce(f.fixes, '[]'::jsonb) as fixes
  from public.ar_cash_moves o
  left join (select x.out_id, sum(i.amount) as back,
                    jsonb_agg(jsonb_build_object('id', i.id, 'at', to_char(i.at, 'YYYY-MM-DD"T"HH24:MI:SS'), 'account_id', i.account_id, 'amount', i.amount, 'said_at', x.at) order by i.at, i.id) as fixes
               from public.ar_cash_fixes x
               join public.ar_cash_moves i on i.id = x.in_id and i.op = 50 and i.amount > 0
              where x.answer = 'yes'
              group by x.out_id) f on f.out_id = o.id
 where o.kind in ('expense', 'owner');
revoke all on public.ar_cash_spend from public, anon, authenticated;
grant select on public.ar_cash_spend to authenticated;

-- ---------- what waits for his answer: [{out: {the move, left}, back, ins: [{id, at, amount}]}], newest first ----------
create or replace function public.ar_cash_fix_asks()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  i record; o record; v_taken jsonb := '{}'::jsonb; v_out jsonb := '{}'::jsonb; k text;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then return '[]'::jsonb; end if;
  for i in select c.id, c.account_id, c.at, c.amount from public.ar_cash_moves c
            where c.op = 50 and c.amount > 0 and btrim(coalesce(c.memo, '')) = ''
              and not exists (select 1 from public.ar_cash_fixes x where x.in_id = c.id)
            order by c.at, c.id loop
    select s.id, s.account_id, s.at, s.kind, s.amount, s.who, s.memo, s.net into o
      from public.ar_cash_spend s
      left join public.ar_pay_orders q on q.status = 'matched' and q.move_id = s.id and i.id = any (q.fix_ids)
     where s.account_id = i.account_id and s.amount < 0 and s.at <= i.at and s.id < i.id
       and (q.id is not null or (s.at >= i.at - interval '10 minutes'
            and not exists (select 1 from public.ar_cash_moves v where v.account_id = i.account_id and v.op = 9 and -v.amount >= i.amount and v.id < i.id and v.at <= i.at and (v.at, v.id) > (s.at, s.id))))
       and s.net - coalesce((v_taken ->> s.id::text)::numeric, 0) >= i.amount
       and not exists (select 1 from public.ar_pay_orders p where p.status = 'matched' and i.id = any (p.fix_ids) and p.move_id is distinct from s.id)
     order by s.at desc, s.id desc
     limit 1;
    if not found then continue; end if;
    k := o.id::text;
    v_taken := v_taken || jsonb_build_object(k, coalesce((v_taken ->> k)::numeric, 0) + i.amount);
    if not v_out ? k then
      v_out := v_out || jsonb_build_object(k, jsonb_build_object('out', jsonb_build_object('id', o.id, 'account_id', o.account_id, 'at', to_char(o.at, 'YYYY-MM-DD"T"HH24:MI:SS'),
                 'kind', o.kind, 'amount', o.amount, 'who', o.who, 'memo', o.memo, 'net', o.net), 'ins', '[]'::jsonb));
    end if;
    v_out := jsonb_set(v_out, array[k, 'ins'], (v_out -> k -> 'ins') || jsonb_build_object('id', i.id, 'at', to_char(i.at, 'YYYY-MM-DD"T"HH24:MI:SS'), 'amount', i.amount));
    v_out := jsonb_set(v_out, array[k, 'back'], v_taken -> k);
  end loop;
  return coalesce((select jsonb_agg(e.value order by e.value -> 'out' ->> 'at' desc, (e.value -> 'out' ->> 'id')::bigint desc) from jsonb_each(v_out) e), '[]'::jsonb);
end $function$;
revoke all on function public.ar_cash_fix_asks() from public, anon;
grant execute on function public.ar_cash_fix_asks() to authenticated;

-- ---------- his answer ----------
create or replace function public.ar_cash_fix_set(p_in bigint[], p_out bigint, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_n int; v_in numeric; v_first timestamp; v_amt numeric; v_at timestamp; v_have numeric;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then raise exception 'owner only' using errcode = '42501'; end if;
  if p_answer is null or p_answer not in ('yes', 'no', 'undo') then return jsonb_build_object('ok', false, 'error', 'answer'); end if;
  p_in := array(select distinct u from unnest(coalesce(p_in, '{}')) u where u is not null);
  v_n := cardinality(p_in);
  if v_n < 1 or v_n > 20 then return jsonb_build_object('ok', false, 'error', 'no_move'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_pay_match'));   -- one answer at a time, and never while an order is being closed with the same «دعم»
  if p_answer = 'undo' then
    delete from public.ar_cash_fixes where in_id = any (p_in);
    get diagnostics v_n = row_count;
    perform public.ar_pay_match();
    return jsonb_build_object('ok', true, 'n', v_n);
  end if;
  select sum(c.amount), min(c.at) into v_in, v_first from public.ar_cash_moves c where c.id = any (p_in) and c.op = 50 and c.amount > 0 having count(*) = v_n;
  if v_in is null then return jsonb_build_object('ok', false, 'error', 'no_move'); end if;
  -- one he already tied to another move is undone first, never moved in silence
  if exists (select 1 from public.ar_cash_fixes x where x.in_id = any (p_in) and x.answer = 'yes' and (p_answer = 'no' or x.out_id is distinct from p_out)) then
    return jsonb_build_object('ok', false, 'error', 'answered');
  end if;
  if p_answer = 'yes' then
    select -c.amount, c.at into v_amt, v_at from public.ar_cash_moves c where c.id = p_out and c.kind in ('expense', 'owner') and c.amount < 0;
    if v_amt is null then return jsonb_build_object('ok', false, 'error', 'no_out'); end if;
    if v_at > v_first then return jsonb_build_object('ok', false, 'error', 'before'); end if;
    if exists (select 1 from public.ar_pay_orders p where p.status = 'matched' and p.fix_ids && p_in and p.move_id is distinct from p_out) then
      return jsonb_build_object('ok', false, 'error', 'order');
    end if;
    select coalesce(sum(i.amount), 0) into v_have from public.ar_cash_fixes x join public.ar_cash_moves i on i.id = x.in_id and i.op = 50 and i.amount > 0
     where x.out_id = p_out and x.answer = 'yes' and not (x.in_id = any (p_in));
    if v_have + v_in > v_amt then return jsonb_build_object('ok', false, 'error', 'too_big', 'left', v_amt - v_have); end if;
  end if;
  if p_answer = 'no' then   -- an order that closed on this «دعم» was not paid as it says: open again, and matched anew below
    update public.ar_pay_orders set status = 'approved', move_id = null, move = null, fix_ids = '{}', closed_at = null, updated_at = now()
     where status = 'matched' and kind in ('expense', 'owner') and fix_ids && p_in;
  end if;
  insert into public.ar_cash_fixes as t (in_id, out_id, answer, by, at)
  select u, p_out, p_answer, auth.uid(), now() from unnest(p_in) u
  on conflict (in_id) do update set out_id = excluded.out_id, answer = excluded.answer, by = excluded.by, at = excluded.at
   where (t.out_id, t.answer) is distinct from (excluded.out_id, excluded.answer);
  perform public.ar_pay_match();
  return jsonb_build_object('ok', true, 'n', v_n, 'net', case when p_answer = 'yes' then v_amt - v_have - v_in end);
end $function$;
revoke all on function public.ar_cash_fix_set(bigint[], bigint, text) from public, anon;
grant execute on function public.ar_cash_fix_set(bigint[], bigint, text) to authenticated;

-- ---------- for the laptop's day file: what came back, on the day of the move it corrects ----------
create or replace function public.ar_cash_fixed_days(p_key text, p_days int default 120)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform public.ar_invoice_review_auth(p_key);
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'date', to_char(s.at, 'YYYY-MM-DD'), 'kind', s.kind, 'cat', case when s.kind = 'expense' then s.op - 1000 end, 'who', s.who, 'back', s.back) order by s.id)
                     from public.ar_cash_spend s
                    where s.back > 0 and s.at >= (now() at time zone 'Africa/Cairo')::date - least(greatest(coalesce(p_days, 120), 1), 400)), '[]'::jsonb);
end $function$;
revoke all on function public.ar_cash_fixed_days(text, int) from public;
grant execute on function public.ar_cash_fixed_days(text, int) to anon, authenticated;

-- ---------- the payment orders' own matching keeps to his answers: the same as 202611190930, plus the last condition ----------
create or replace function public.ar_pay_fix(p_acc int, p_after timestamp, p_need numeric, p_self bigint)
returns bigint[]
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_ids bigint[]; v_amts numeric[]; v_n int; v_s numeric; i int; j int;
begin
  if p_acc is null or p_after is null or p_need is null or p_need <= 0 then return null; end if;
  select array_agg(t.id order by t.at, t.id), array_agg(t.amount order by t.at, t.id) into v_ids, v_amts
    from (select c.id, c.at, c.amount
            from public.ar_cash_moves c
           where c.account_id = p_acc and c.op = 50 and c.amount > 0
             and c.at >= p_after and c.at <= p_after + interval '3 days'
             and not exists (select 1 from public.ar_pay_orders x
                              where x.status = 'matched' and x.id is distinct from p_self and c.id = any (x.fix_ids))
             -- he said it is other money, or that it corrects another move
             and not exists (select 1 from public.ar_cash_fixes f left join public.ar_cash_moves o on o.id = f.out_id
                              where f.in_id = c.id and (f.answer = 'no' or o.account_id is distinct from p_acc or o.at is distinct from p_after))
           order by c.at, c.id
           limit 12) t;
  v_n := coalesce(array_length(v_ids, 1), 0);
  for i in 1 .. v_n loop
    v_s := 0;
    for j in i .. v_n loop
      v_s := v_s + v_amts[j];
      if v_s = p_need then return v_ids[i:j]; end if;
      exit when v_s > p_need;
    end loop;
  end loop;
  return null;
end $function$;
revoke all on function public.ar_pay_fix(int, timestamp, numeric, bigint) from public, anon, authenticated;
