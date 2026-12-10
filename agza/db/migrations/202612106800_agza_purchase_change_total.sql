-- 202612106800_agza_purchase_change_total — أجزا (2026-12-10): «لتغيير قيمة الفاتورة» في «تصفية مشتريات» زي فارما فلاي (البند 301).
--   فارما فلاي (TouchScreen1): «ادخل قيمة الفاتورة الآجلة» ← «متأكد من تغيير قيمة الفاتورة».
--   في أجزا: ph.change_purchase_total(p) بيغيّر القيمة الآجلة للفاتورة (أو اشعار المرتجع) اللي اتداس عليها في التصفية:
--     الفرق بيتحط على الفاتورة كلها (header_adjust) وبيتكتب في حساب المورد بيوم الفاتورة في الحساب، وسطورها وتكلفتها زي ما هي.
--     السجل في ph.purchase_edits / ph.purchase_return_edits (kind = total، from = «سداد مشتريات»).
--     نفس صلاحيات «تعديل الفاتورة» (وللمالك والمدير بس زي شاشة التصفية)، والفاتورة المنقولة من فارما فلاي والاشعار المعمول من فاتورة لأ.
-- الرجوع: drop function ph.change_purchase_total(jsonb); delete from ph.menu_rpcs where path = 'rpc/change_purchase_total'.

-- {"client_uuid", "doc_type": "purchase" | "purchase_return", "doc_id", "owed"}: owed = «القيمة الآجلة» الجديدة (زي عمود التصفية، من غير إشارة)
create function ph.change_purchase_total(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_kind  text := coalesce(p ->> 'doc_type', 'purchase');
  v_id    bigint := (p ->> 'doc_id')::bigint;
  v_uuid  uuid := (p ->> 'client_uuid')::uuid;
  v_owed  numeric := round((p ->> 'owed')::numeric, 2);
  i       ph.purchase_invoices;
  x       ph.purchase_returns;
  e       ph.purchase_edits;
  er      ph.purchase_return_edits;
  v_block text;
  v_net   numeric;
  v_lday  date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;
  -- نفس الطلب اتبعت تاني (النت قطع بعد الحفظ): نفس الرد من غير ما يتكتب تاني
  select * into e from ph.purchase_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('doc_type', 'purchase', 'doc_id', e.purchase_id, 'total', e.new_total, 'old_total', e.old_total, 'repeat', true);
  end if;
  select * into er from ph.purchase_return_edits where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('doc_type', 'purchase_return', 'doc_id', er.return_id, 'total', er.new_total, 'old_total', er.old_total, 'repeat', true);
  end if;
  if v_owed is null then raise exception 'ادخل قيمة الفاتورة الآجلة'; end if;
  if v_owed < 0 then raise exception 'قيمة الفاتورة الآجلة بالسالب'; end if;

  if v_kind = 'purchase' then
    select * into i from ph.purchase_invoices where id = v_id for update;
    v_block := ph.purchase_edit_block(v_id);
    if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
    v_net := v_owed + coalesce(i.paid_amount, 0);          -- الآجلة = الإجمالي − اللي اتدفع وقت الشرا
    if v_net = i.total then
      return jsonb_build_object('doc_type', 'purchase', 'doc_id', v_id, 'code', coalesce(i.supplier_doc_no, i.no), 'total', i.total,
                                'old_total', i.total, 'unchanged', true, 'repeat', false);
    end if;
    select coalesce(min(g.business_day), ph.business_day(i.posted_at)) into v_lday
    from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = v_id;
    insert into ph.purchase_edits (purchase_id, client_uuid, old_total, new_total, changes, before)
    values (v_id, v_uuid, i.total, v_net,
            jsonb_build_array(jsonb_build_object('kind', 'total', 'before', i.total, 'after', v_net, 'from', 'سداد مشتريات')), ph.purchase_edit_load(v_id));
    perform set_config('ph.editing_purchase', v_id::text, true);
    update ph.purchase_invoices set header_adjust = header_adjust + (v_net - total), total = v_net where id = v_id;
    perform set_config('ph.editing_purchase', '', true);
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', i.supplier_id, v_net - i.total, 'purchase', v_id, 'تغيير قيمة الفاتورة');
    return jsonb_build_object('doc_type', 'purchase', 'doc_id', v_id, 'code', coalesce(i.supplier_doc_no, i.no), 'total', v_net,
                              'old_total', i.total, 'owed', v_owed, 'repeat', false);

  elsif v_kind = 'purchase_return' then
    select * into x from ph.purchase_returns where id = v_id for update;
    v_block := ph.purchase_return_edit_block(v_id);
    if v_block is not null then raise exception '%', v_block using errcode = '42501'; end if;
    v_net := v_owed;
    if v_net = x.total then
      return jsonb_build_object('doc_type', 'purchase_return', 'doc_id', v_id, 'code', coalesce(x.credit_note_no, x.no), 'total', x.total,
                                'old_total', x.total, 'unchanged', true, 'repeat', false);
    end if;
    select coalesce(min(g.business_day), ph.business_day(x.posted_at)) into v_lday
    from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = v_id;
    insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
    values (v_id, v_uuid, x.total, v_net,
            jsonb_build_array(jsonb_build_object('kind', 'total', 'before', x.total, 'after', v_net, 'from', 'سداد مشتريات')), ph.purchase_return_edit_load(v_id));
    perform set_config('ph.editing_return', v_id::text, true);
    update ph.purchase_returns set header_adjust = header_adjust + (v_net - total), total = v_net where id = v_id;
    perform set_config('ph.editing_return', '', true);
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', x.supplier_id, x.total - v_net, 'purchase_return', v_id, 'تغيير قيمة الاشعار');
    return jsonb_build_object('doc_type', 'purchase_return', 'doc_id', v_id, 'code', coalesce(x.credit_note_no, x.no), 'total', v_net,
                              'old_total', x.total, 'owed', v_owed, 'repeat', false);
  end if;
  raise exception 'نوع مش معروف: %', v_kind;
end $$;
comment on function ph.change_purchase_total(jsonb) is '«لتغيير قيمة الفاتورة» في «تصفية مشتريات» زي فارما فلاي: القيمة الآجلة الجديدة، والفرق على الفاتورة كلها وفي حساب المورد';
revoke all on function ph.change_purchase_total(jsonb) from public, anon;
grant execute on function ph.change_purchase_total(jsonb) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/change_purchase_total', '{paysupplier}');
