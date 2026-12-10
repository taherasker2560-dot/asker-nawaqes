-- 202612107000_agza_sale_expiry_tasks — أجزا (2026-12-10): باقي مهام البيع في «قائمة المهام» زي فارما فلاي (البندين 87 و451).
--   من نصوص الـ exe (0x9D440-0x9D760): فارما فلاي عنده جدول [Work] (الرصيد بالصلاحية)، ولما البياع يختار صلاحية أبعد وفيه أقرب
--   عليها رصيد بيقول «يوجد تاريخ صلاحية يجب بيعه قبل التاريخ المدخل» بالجدول الأصفر، ولو كمّل بيكتب «Expiry logic error for [الصنف]»
--   (Operation 2). ولو الصلاحية اللي اتكتبت (من الملصق) مش في [Work]: «تاريخ الصلاحية المدخل غير مسجل بالنظام / هل تريد المتابعة?»،
--   ولو كمّل بيكتب «Non registered ExpiryDate for [الصنف]» (Operation 4).
--   في داتا فارما فلاي المهمة بتتكتب ساعة السؤال، قبل حفظ البيعة (وقتها قبل وقت الفاتورة)، فهنا برضه: الشاشة بتنادي
--   ph.sale_expiry_task لما البياع يكمّل، والدفتر بيتأكد من الشرط بنفسه (من غير ما يصدّق الشاشة) قبل ما يكتب.
-- الرجوع: drop function ph.sale_expiry_task(jsonb); delete from ph.menu_rpcs where path = 'rpc/sale_expiry_task';
create function ph.sale_expiry_task(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item ph.items;
  v_kind text := p ->> 'kind';
  v_exp  date;
  v_month text;
  v_ok   boolean;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_kind is null or v_kind not in ('early', 'unreg') then raise exception 'نوع المهمة غلط'; end if;
  if jsonb_typeof(p -> 'item_id') is distinct from 'number' then raise exception 'الصنف مش موجود'; end if;
  select * into v_item from ph.items where id = (p ->> 'item_id')::bigint;
  if not found then raise exception 'الصنف مش موجود'; end if;

  if v_kind = 'early' then
    -- الصلاحية اللي اتختارت أبعد من صلاحية تانية عليها رصيد في مكان البيع (اللي لسه ماخلصتش، زي قايمة الاختيار)
    select bt.expiry into v_exp from ph.batches bt where bt.id = (p ->> 'batch_id')::bigint and bt.item_id = v_item.id;
    v_ok := v_exp is not null and exists (
      select 1 from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      join ph.locations l on l.id = sb.location_id and l.is_default_sale
      where sb.item_id = v_item.id and sb.qty_units > 0 and bt.expiry is not null
        and bt.expiry >= current_date and bt.expiry < v_exp);
    if v_ok then
      insert into ph.tasks (body, item_id) values (left('Expiry logic error for [' || v_item.name_en || ']', 500), v_item.id);
    end if;
  else
    -- الشهر المكتوب (من الملصق) مالوش أي تشغيلة للصنف في الدفتر
    v_month := btrim(coalesce(p ->> 'month', ''));
    if v_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'الصلاحية لازم تبقى زي 2028-03'; end if;
    v_ok := not exists (select 1 from ph.batches bt where bt.item_id = v_item.id and to_char(bt.expiry, 'YYYY-MM') = v_month);
    if v_ok then
      insert into ph.tasks (body, item_id) values (left('Non registered ExpiryDate for [' || v_item.name_en || ']', 500), v_item.id);
    end if;
  end if;
  return jsonb_build_object('written', v_ok);
end $$;
revoke all on function ph.sale_expiry_task(jsonb) from public, anon;
grant execute on function ph.sale_expiry_task(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/sale_expiry_task', '{sales}');
