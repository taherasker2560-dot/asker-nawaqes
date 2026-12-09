-- 202612092900_agza_tasks_notes_like_pf — أجزا (2026-12-09): «قائمة المهام» و«مفكرة الأحوال» زي فارما فلاي.
-- 1) «قائمة المهام»: فارما فلاي بيعرض المفتوحة + اللي خلصت حديثًا (Completed = 1 And EndTime > …) تحتها
--    (Order By Completed, Id Desc)، والقديم اللي خلص مابيظهرش؛ وتقدر ترجّع مهمة (Completed = 0, EndTime = Null = task_done(id, false)).
--    هنا «حديثًا» = خلصت في يوم الصيدلية ده (غالبًا زي فارما فلاي اللي بيقارن بتاريخ النهارده). كل مهمة معاها done.
-- 2) «مفكرة الأحوال»: الموضوع لحد 255 حرف (Remarks.Remark Varchar(255)). مذكرات تقرير النواقص زي ما هي (500).
-- الرجوع: نسخة 202612081200 من ph.task_list و ph.note_save.

create or replace function ph.task_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'item', t.item_id, 'done', t.done)
                                    order by t.done, t.at desc, t.id desc), '[]'::jsonb)
          from ph.tasks t
          where not t.done or (t.done_at is not null and ph.business_day(t.done_at) = ph.business_day()));
end $$;

-- p_id فاضي = «اضافة» (أي موظف)، وإلا «تعديل» (المالك والمدير والصيدلي)
create or replace function ph.note_save(p_kind text, p_id bigint, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_id   bigint := p_id;
begin
  perform ph.require_role(case when p_id is null then array['owner', 'manager', 'pharmacist', 'cashier']
                               else array['owner', 'manager', 'pharmacist'] end);
  if coalesce(p_kind, '') not in ('shift', 'reorder') then raise exception 'نوع المذكرة مش معروف'; end if;
  if v_body = '' then raise exception 'اكتب المذكرة'; end if;
  if p_kind = 'shift' and char_length(v_body) > 255 then raise exception 'الموضوع لحد 255 حرف'; end if;
  v_body := left(v_body, 500);
  if p_id is null then
    insert into ph.notes (kind, body, by_user) values (p_kind, v_body, auth.uid()) returning id into v_id;
  else
    update ph.notes set body = v_body where id = p_id and kind = p_kind;
    if not found then raise exception 'المذكرة مش موجودة'; end if;
  end if;
  return jsonb_build_object('id', v_id, 'list', ph.note_list(p_kind));
end $$;
