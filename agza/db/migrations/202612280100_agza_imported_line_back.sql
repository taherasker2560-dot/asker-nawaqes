-- 202612280100_agza_imported_line_back — أجزا (2026-12-28): «−» تاني على سطر راجع في فاتورة منقولة من البرنامج القديم بيرجّع بضاعته للمخزون.
-- قبل كده: ph.purchase_line_unback كانت بترجّع اللي طلع تحت الاشعار بس. الفاتورة المنقولة اللي سطرها اتكتب راجع وقت الإدخال حركته دخول وخروج تحت
--   الفاتورة نفسها، فالاشعار صافيه صفر: حساب المورد كان بيتعدّل والرصيد لأ. (تعديل الفواتير المنقولة لسه مقفول: ph.purchase_edit_block.)
-- دلوقتي: في الاشعار المنقول بيرجع سطر الفاتورة كله بالبونص. فواتير أجزا نفسها زي ما هي بالظبط.
-- لسه (قبل فتح تعديل المنقول): كذا سطر على نفس التشغيلة في فاتورة واحدة؛ ph.edit_purchase_core بتحسب حركة التشغيلة كلها على السطر.
-- الرجوع: نفس ph.purchase_line_unback من 202612251700 بـ create or replace.

create or replace function ph.purchase_line_unback(p_purchase bigint, p_batch bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r      ph.purchase_returns;
  rl     ph.purchase_return_lines;
  bt     ph.batches;
  v_out  numeric;
  v_val  numeric;
  v_day  date;
  v_lday date;
  v_last boolean;
  v_n    integer;
  v_line numeric;
  v_got  numeric;
  v_in   numeric;
  v_iday date;
begin
  select x.* into r from ph.purchase_returns x join ph.purchase_return_lines y on y.return_id = x.id
   where x.purchase_id = p_purchase and y.batch_id = p_batch and x.status = 'posted' order by x.id desc limit 1 for update of x;
  if not found then raise exception 'السطر ده مالوش اشعار مرتجع على الفاتورة'; end if;
  if not ph.has_role(array['owner', 'manager']) then raise exception 'اشعار المرتجع على فاتورة محفوظة: للمالك والمدير بس' using errcode = '42501'; end if;
  if exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = r.id) then
    raise exception 'اشعار السطر ده اتقفل في «سداد»: مايتشالش من الفاتورة';
  end if;
  select * into rl from ph.purchase_return_lines y where y.return_id = r.id and y.batch_id = p_batch;
  select * into bt from ph.batches where id = p_batch;
  select coalesce(min(m.business_day), ph.business_day(r.posted_at)) into v_day
  from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = r.id;
  select coalesce(min(g.business_day), v_day) into v_lday
  from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = r.id;
  v_val := coalesce(rl.value, round(rl.qty_units * coalesce(bt.unit_cost, 0), 2));

  perform set_config('ph.editing_return', r.id::text, true);
  select coalesce(-sum(m.qty_units), 0) into v_out from ph.stock_moves m
   where m.doc_type = 'purchase_return' and m.doc_id = r.id and m.batch_id = p_batch;
  if r.legacy_no is not null and bt.source <> 'unbatched' and (select i.track_stock and not i.pass_through from ph.items i where i.id = bt.item_id) then
    -- المنقول من البرنامج القديم: حركته اتبنت من سلسلة الأرصدة، واللي طالع تحت الاشعار مش دايمًا كمية السطر (السطر اللي اتكتب راجع من الأول دخل وطلع
    -- تحت الفاتورة)، وسطر الاشعار نفسه ساعات من غير البونص أو متكرر. اللي بيرجع هو سطر الفاتورة كله بالبونص، واللي ناقص من دخوله بيتسجل على الفاتورة،
    -- عشان تعديل السطر أو حذفه بعد كده يلاقي كميته
    select count(*), coalesce(sum(round((l.packs + l.bonus_packs) * i.pack_parts, 2)), 0) into v_n, v_line
    from ph.purchase_invoice_lines l join ph.items i on i.id = l.item_id where l.invoice_id = p_purchase and l.batch_id = p_batch;
    select coalesce(min(m.business_day), (select ph.business_day(i.posted_at) from ph.purchase_invoices i where i.id = p_purchase)),
           coalesce(sum(m.qty_units) filter (where m.batch_id = p_batch), 0) into v_iday, v_got
    from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = p_purchase;
    v_out := case when v_n = 1 then v_line else least(rl.qty_units, v_line) end;
    v_in := v_line - v_got;
    if v_n > 1 then v_in := greatest(least(v_in, v_out), 0); end if;   -- كذا سطر على نفس التشغيلة: اللي رجع بس
    insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    select x.d, bt.item_id, bt.id, r.location_id, x.q, bt.unit_cost, x.t, x.doc
    from (values (v_iday, v_in, 'purchase', p_purchase), (v_day, v_out - v_in, 'purchase_return', r.id)) x(d, q, t, doc) where x.q <> 0 order by x.q desc;   -- الداخل الأول
  elsif v_out <> 0 then
    insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
    values (v_day, bt.item_id, bt.id, r.location_id, v_out, bt.unit_cost, 'purchase_return', r.id);
  end if;
  delete from ph.purchase_return_lines y where y.return_id = r.id and y.batch_id = p_batch;
  v_last := not exists (select 1 from ph.purchase_return_lines y where y.return_id = r.id);
  if v_last then v_val := coalesce(r.total, 0); end if;             -- آخر سطر: الاشعار كله بيطلع بإجماليه
  if v_last then
    update ph.purchase_returns set status = 'deleted', header_adjust = 0, total = 0 where id = r.id;
  else
    update ph.purchase_returns set total = total - v_val where id = r.id;
  end if;
  if v_val <> 0 then
    insert into ph.party_ledger (business_day, party_type, party_id, amount, doc_type, doc_id, note)
    values (v_lday, 'supplier', r.supplier_id, v_val, 'purchase_return', r.id, 'سطر اترجع شرا على الفاتورة');
  end if;
  insert into ph.purchase_return_edits (return_id, client_uuid, old_total, new_total, changes, before)
  values (r.id, null, coalesce(r.total, 0), coalesce(r.total, 0) - v_val,
          jsonb_build_array(jsonb_build_object('kind', case when v_last then 'delete_return' else 'delete' end, 'code', r.credit_note_no, 'lines', 1,
            'item_id', bt.item_id, 'name', (select i.name_en from ph.items i where i.id = bt.item_id))),
          jsonb_build_object('id', r.id, 'code', r.credit_note_no, 'total', r.total, 'purchase_id', p_purchase,
            'line', jsonb_build_object('batch_id', p_batch, 'qty_units', rl.qty_units, 'value', rl.value)));
  perform set_config('ph.editing_return', '', true);
end $$;
revoke all on function ph.purchase_line_unback(bigint, bigint) from public, anon, authenticated;
