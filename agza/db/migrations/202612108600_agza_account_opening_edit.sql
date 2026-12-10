-- أجزا (2026-12-11، الدفعة 105): «حسابات الأموال ← تعديل الحساب» بيغيّر الرصيد الأفتتاحي كمان، زي فارما فلاي.
-- 1) ph.cash_accounts_list: opening = مجموع حركات «رصيد افتتاحي» على الحساب.
-- 2) ph.save_cash_account: {"id", …, "opening"} في التعديل: لو اتغيّر، الفرق بيتسجل حركة «رصيد افتتاحي» جديدة
--    (البيان «تعديل الرصيد الافتتاحي من … لـ …» وباسم اللي عدّل، بتبان في «الحركة»)، والحركة القديمة مابتتمسحش.
--    درج الكاش لأ: رصيده بيتظبط من «تسليم خزينة النقدية».
-- الرجوع: cash_accounts_list من 202612108200، save_cash_account من 202612080300.

create or replace function ph.cash_accounts_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_drawer smallint := ph.cash_drawer_id(); v_safe smallint := ph.handover_target();
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'tab', a.tab, 'kind', a.kind, 'active', a.active,
                                                      'balance', coalesce(b.bal, 0), 'n', coalesce(b.n, 0), 'code', a.legacy_id,
                                                      'drawer', a.id = v_drawer, 'safe', a.id = v_safe,
                                                      'cheques', coalesce(q.amt, 0), 'cheques_n', coalesce(q.n, 0), 'opening', coalesce(b.opening, 0))
                                   order by coalesce(a.legacy_id ~ '^\d+$', false) desc, case when a.legacy_id ~ '^\d+$' then a.legacy_id::int end, a.id)
                   from ph.cash_accounts a
                   left join (select account_id, sum(amount) as bal, count(*) as n, sum(amount) filter (where doc_type = 'opening') as opening
                                from ph.money_moves group by 1) b on b.account_id = a.id
                   left join (select account_id, sum(case when direction = 'in' then amount else -amount end) as amt, count(*) as n
                                from ph.cheques where status = 'pending' group by 1) q on q.account_id = a.id
                   where a.listed or coalesce(b.n, 0) > 0), '[]'::jsonb);
end $$;

-- {"id": null|5, "name": "…", "tab": "cash"|"bank", "active": true, "opening": 0}
create or replace function ph.save_cash_account(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     smallint := nullif(p ->> 'id', '')::smallint;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_tab    text := coalesce(nullif(p ->> 'tab', ''), 'cash');
  v_active boolean := coalesce((p ->> 'active')::boolean, true);
  v_open   numeric := round(coalesce(nullif(p ->> 'opening', '')::numeric, 0), 2);
  a        ph.cash_accounts;
  v_bal    numeric;
  v_cur    numeric;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'اسم الحساب من 2 لـ 60 حرف'; end if;
  if v_tab not in ('cash', 'bank') then raise exception 'نوع الحساب: نقدي أو بنكي'; end if;
  if exists (select 1 from ph.cash_accounts where name = v_name and id is distinct from v_id) then raise exception 'فيه حساب بنفس الاسم'; end if;
  if v_id is null then
    insert into ph.cash_accounts (branch_id, name, kind, tab)
    values ((select id from ph.branches order by id limit 1), v_name, case when v_tab = 'bank' then 'bank' else 'safe' end, v_tab)
    returning * into a;
    if v_open <> 0 then
      insert into ph.money_moves (account_id, amount, doc_type, doc_id, note) values (a.id, v_open, 'opening', a.id, 'رصيد افتتاحي');
    end if;
  else
    select * into a from ph.cash_accounts where id = v_id for update;
    if not found then raise exception 'الحساب مش موجود'; end if;
    -- «الرصيد الأفتتاحي» في التعديل (زي فارما فلاي): الفرق حركة «رصيد افتتاحي» جديدة باسم اللي عدّل، والقديمة زي ما هي
    if p ? 'opening' then
      select coalesce(sum(amount), 0) into v_cur from ph.money_moves where account_id = a.id and doc_type = 'opening';
      if v_open <> v_cur then
        if a.id = ph.cash_drawer_id() then raise exception 'ده درج الكاش: رصيده بيتظبط من «تسليم خزينة النقدية»'; end if;
        insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
        values (a.id, v_open - v_cur, 'opening', a.id, 'تعديل الرصيد الافتتاحي من ' || to_char(v_cur, 'FM999999999990.00') || ' لـ ' || to_char(v_open, 'FM999999999990.00'));
      end if;
    end if;
    if not v_active and a.active then
      if a.id = ph.cash_drawer_id() then raise exception 'ده درج الكاش: مايتوقفش'; end if;
      select coalesce(sum(amount), 0) into v_bal from ph.money_moves where account_id = a.id;
      if v_bal <> 0 then raise exception 'رصيده % ج: حوّله لحساب تاني الأول', v_bal; end if;
    end if;
    update ph.cash_accounts set name = v_name, tab = v_tab, active = v_active, listed = true where id = v_id returning * into a;
  end if;
  return jsonb_build_object('id', a.id, 'name', a.name);
end $$;
