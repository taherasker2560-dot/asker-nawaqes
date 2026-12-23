-- 202612232330_agza_recode_generated — أجزا (2026-12-23)، من تجربة كارت الصنف: «تغيير كود هذا الصنف» كان بيترفض لأي صنف عليه فاتورة مشتريات
--   («سطور مستند مرحّل مابتتعدلش»). السبب: ph.purchase_invoice_lines.real_discount عمود محسوب، وPostgres بيبعته فاضي لتريجر «قبل»،
--   فالقفل كان شايف خانة تانية اتغيرت. الأعمدة المحسوبة بتطلع من المقارنة: قيمتها من باقي الأعمدة، والباقي كله بيتقارن زي ما هو.
-- الرجوع: ph.item_recode_allows من 202612181500.

create or replace function ph.item_recode_allows(p_rel regclass, p_old jsonb, p_new jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  x      record;
  v_cols text[];
  v_gen  text[];
  c      text;
  v_key  text;
  v_ok   boolean;
begin
  if p_old is null or p_new is null then return false; end if;
  for x in select k.old_id, k.new_id from ph.item_code_changes k where k.xact = txid_current() and k.done_at is null loop
    -- أعمدة الجدول بتتحسب مرة في العملية (الصنف ممكن يكون له آلاف الحركات)
    -- (القيمة بتبدأ برقم العملية: قيمة متسابة من برّه العملية دي مابتتقريش)
    v_key := 'ph.recode_cols_' || p_rel::oid::text;
    if coalesce(split_part(current_setting(v_key, true), '|', 1), '') <> txid_current()::text then
      perform set_config(v_key, txid_current()::text || '|'
        || (select coalesce(array_agg(distinct r.col), '{}')::text from ph.item_ref_columns r where r.tbl = p_rel) || '|'
        || (select coalesce(array_agg(a.attname::text), '{}')::text from pg_catalog.pg_attribute a
             where a.attrelid = p_rel and a.attgenerated <> '' and not a.attisdropped), true);
    end if;
    v_cols := split_part(current_setting(v_key), '|', 2)::text[];
    v_gen := split_part(current_setting(v_key), '|', 3)::text[];
    if cardinality(v_cols) = 0 then return false; end if;
    if (p_new - v_cols - v_gen) is distinct from (p_old - v_cols - v_gen) then return false; end if;   -- أي خانة تانية اتغيرت = لأ
    v_ok := false;
    foreach c in array v_cols loop
      continue when (p_new -> c) is not distinct from (p_old -> c);
      if (p_old ->> c)::bigint is distinct from x.old_id or (p_new ->> c)::bigint is distinct from x.new_id then v_ok := null; exit; end if;
      v_ok := true;
    end loop;
    if v_ok then return true; end if;
  end loop;
  return false;
end $$;
