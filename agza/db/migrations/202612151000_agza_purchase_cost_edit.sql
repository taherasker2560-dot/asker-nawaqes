-- 202612151000_agza_purchase_cost_edit — أجزا (2026-12-15): تعديل فاتورة «بحساب سعر التكلفة لكل صنف» بعد ما سعر الصنف في الكارت اتغيّر مايغيّرش تكلفة السطور.
-- المطلوب: ph.purchase_line_costs كانت بتحوّل التكلفة المكتوبة لخصم على سعر الكارت (coalesce(it.public_price, price))، لكن ph.edit_purchase_core بيسعّر
--   السطر الموجود بسعره القديم المحفوظ في السطر (ol.public_price) لو السعر جاي فاضي أو زي سعر السطر. فلو السعر 100 والتكلفة 80 والكارت بعدها بقى 120،
--   تعديل في الملاحظة بس كان بيخزّن 66.67. دلوقتي السطر الموجود (فيه line_id ورقم الفاتورة purchase_id) اللي سعره فاضي أو زي سعره المحفوظ بيتحسب خصمه
--   على سعره المحفوظ: نفس السعر اللي _core هيستخدمه، فالتكلفة بتفضل زي ما اتكتبت بالظبط. غير كده (سطر جديد، أو set_price، أو سعر مختلف) زي ما كان.
-- الرجوع: أعد ph.purchase_line_costs(jsonb) من 202612109900_agza_purchase_cost_mode.sql.

create or replace function ph.purchase_line_costs(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  l       jsonb;
  v_out   jsonb := '[]'::jsonb;
  v_cost  numeric;
  v_price numeric;
  v_lid   bigint;
  v_pid   bigint;
  v_oldp  numeric;
  it      ph.items;
begin
  if not exists (select 1 from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) x where x.value ? 'cost') then return p; end if;
  v_pid := nullif(p ->> 'purchase_id', '')::bigint;
  for l in select value from jsonb_array_elements(p -> 'lines') loop
    if not (l ? 'cost') then v_out := v_out || l; continue; end if;
    select * into it from ph.items where id = (l ->> 'item_id')::bigint;
    if not found then v_out := v_out || l; continue; end if;   -- _core بيقول «صنف مش موجود»
    begin
      v_cost := (l ->> 'cost')::numeric;
    exception when others then
      raise exception 'التكلفة في % رقم بس', it.name_en;
    end;
    if v_cost is null or v_cost < 0 then raise exception 'تكلفة غلط في %', it.name_en; end if;
    -- نفس السعر اللي _core هيحسب بيه: الجديد مع set_price، والسطر الموجود بسعره المحفوظ (لو السعر فاضي أو زيه)، وإلا سعر الكارت
    v_lid := nullif(l ->> 'line_id', '')::bigint;
    v_oldp := null;
    if v_lid is not null and v_pid is not null then
      select x.public_price into v_oldp from ph.purchase_invoice_lines x where x.id = v_lid and x.invoice_id = v_pid and x.item_id = it.id;
    end if;
    v_price := case when coalesce((l ->> 'set_price')::boolean, false) then (l ->> 'price')::numeric
                    when v_oldp is not null and (nullif(l ->> 'price', '') is null or (l ->> 'price')::numeric = v_oldp) then v_oldp
                    else coalesce(it.public_price, (l ->> 'price')::numeric) end;
    if v_price is null or v_price <= 0 then v_out := v_out || l; continue; end if;   -- _core بيقول «مالوش سعر بيع»
    if v_cost > v_price then
      raise exception 'سعر تكلفة % (%) أعلى من سعر بيعه (%): عدّل سعر البيع الأول (I أو «تعديل سعر البيع»)', it.name_en, v_cost, v_price;
    end if;
    -- مقطوع لـ 23 رقم ومكتوب بـ 25: _core بيقسم على 100 بنفس عدد الأرقام، فالقسمة بتطلع بالظبط من غير تقريب لفوق
    v_out := v_out || (l || jsonb_build_object('disc', trunc(100 - (100 * v_cost)::numeric(60, 30) / v_price, 23)::numeric(60, 25), 'disc2', 0));
  end loop;
  return jsonb_set(p, '{lines}', v_out);
end $$;
revoke all on function ph.purchase_line_costs(jsonb) from public, anon, authenticated;
