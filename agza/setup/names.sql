-- أجزا (نسخة التسطيب): رسايل الدفتر من غير اسم أي برنامج تاني. بيعدّي على دوال ph بعد كل بناء أو تحديث، ونفس الكلام في الشاشات
-- بيتغيّر وقت بناء النسخة (build/build.mjs) بنفس القواعد
do $names$
declare r record; d text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('ph', 'auth') and p.prokind = 'f' and p.prosrc ~ 'فلا[يى]' loop
    d := pg_get_functiondef(r.oid);
    d := replace(d, 'بتتعدل في فارما فلاي، والنسخة الليلية بتجيب التعديل', 'للعرض بس');
    d := replace(d, 'بيتعدل في فارما فلاي، والنسخة الليلية بتجيب التعديل', 'للعرض بس');
    d := regexp_replace(d, 'اعدادات فلا[يى]', 'اعدادات أجزا', 'g');
    d := regexp_replace(d, 'فارما ?فلا[يى]', 'البرنامج القديم', 'g');
    execute d;
  end loop;
end $names$;
