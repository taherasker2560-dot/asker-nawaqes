-- 202612170100_agza_return_doc_used — أجزا (2026-12-17): «رقم الاشعار مستعمل من قبل» في «مرتجع مشتريات» زي فارما فلاي.
--   فارما فلاي بعد Enter على «رقم الاشعار» بيقول «رقم الاشعار مستعمل من قبل» لو الرقم اتكتب قبل كده لأي مورد.
--   شاشة المرتجع عندنا كانت بتسكت، فالرقم المكرر ماكانش بيتعرف وقت الكتابة. الدالة دي بترجّع رقم اشعارنا اللي عليه الرقم ده
--   (رقم المورد، أو رقم فارما فلاي للاشعارات اللي اتنقلت)، أو فاضي لو جديد. للمالك والمدير، زي المرتجع نفسه.
-- الرجوع: drop function ph.purchase_return_doc_used(text);

create function ph.purchase_return_doc_used(p_doc text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(r.no, 'مسودة')
  from ph.purchase_returns r
  where btrim(coalesce(r.credit_note_no, r.legacy_no)) = nullif(btrim(coalesce(p_doc, '')), '')
    and ph.has_role(array['owner', 'manager'])
  order by r.id
  limit 1
$$;
comment on function ph.purchase_return_doc_used(text) is 'شاشة مرتجع المشتريات: رقم الاشعار ده اتكتب قبل كده لأي مورد؟ بيرجّع رقم اشعارنا (زي «رقم الاشعار مستعمل من قبل» في فارما فلاي)';
revoke all on function ph.purchase_return_doc_used(text) from public, anon;
grant execute on function ph.purchase_return_doc_used(text) to authenticated;
