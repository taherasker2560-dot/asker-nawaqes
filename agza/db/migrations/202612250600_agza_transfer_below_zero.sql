-- 202612250600_agza_transfer_below_zero
-- «تحويل نقدية بين الحسابات» بأكتر من رصيد الحساب: كان بيترفض، وفارما فلاي بيحوّل والرصيد بينزل بالسالب
-- (بيحصل كل شوية: التحويل بيتسجل قبل ما الفلوس اللي دخلت الحساب تتسجل). دلوقتي الشاشة بتسأل زي «صرف نقدية متنوعة»:
-- «… رصيده هيبقى بالسالب»، و«نعم» بتبعت below. من غيرها الدفتر بيرفض زي الأول.
-- الرجوع: ph.post_cash_transfer من 202612080100.

create or replace function ph.post_cash_transfer(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_from ph.cash_accounts; v_to ph.cash_accounts; t ph.cash_transfers;
  v_amount numeric := (p ->> 'amount')::numeric;
  v_bal numeric; v_sf bigint; v_st bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if (p ->> 'client_uuid') is not null then
    select * into t from ph.cash_transfers where client_uuid = (p ->> 'client_uuid')::uuid;
    if found then return t.no; end if;
  end if;
  select * into v_from from ph.cash_accounts where id = (p ->> 'from_account')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتحول منه'; end if;
  select * into v_to from ph.cash_accounts where id = (p ->> 'to_account')::smallint and active;
  if not found then raise exception 'اختار الحساب اللي هيتحول له'; end if;
  if v_from.id = v_to.id then raise exception 'التحويل لازم بين حسابين مختلفين'; end if;
  if coalesce(v_amount, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  perform 1 from ph.cash_accounts where id = v_from.id for update;
  select sh.id into v_sf from ph.shifts sh where sh.account_id = v_from.id and sh.status = 'open' order by sh.opened_at desc limit 1;
  select sh.id into v_st from ph.shifts sh where sh.account_id = v_to.id and sh.status = 'open' order by sh.opened_at desc limit 1;
  select coalesce(sum(amount), 0) into v_bal from ph.money_moves where account_id = v_from.id;
  if v_amount > v_bal and not coalesce((p ->> 'below')::boolean, false) then raise exception 'في % بس % ج: مايكفيش لتحويل %', v_from.name, v_bal, v_amount; end if;
  insert into ph.cash_transfers (no, from_account, to_account, amount, note, client_uuid)
  values (ph.next_doc_no('CT', v_from.branch_id), v_from.id, v_to.id, v_amount, nullif(btrim(p ->> 'note'), ''), (p ->> 'client_uuid')::uuid)
  returning * into t;
  insert into ph.money_moves (account_id, amount, doc_type, doc_id, shift_id)
  values (v_from.id, -v_amount, 'transfer', t.id, v_sf), (v_to.id, v_amount, 'transfer', t.id, v_st);
  return t.no;
end $$;
