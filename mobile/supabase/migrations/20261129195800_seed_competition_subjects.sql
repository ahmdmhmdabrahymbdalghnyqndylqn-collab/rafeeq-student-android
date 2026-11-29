-- Subject choices shown by the competition matcher.  They are scoped by
-- country and study track, so a student never sees an irrelevant subject.
insert into public.subjects (country_code, study_track, code, name_ar, name_en, active)
values
  ('EG', 'scientific', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('EG', 'scientific', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('EG', 'scientific', 'mathematics', 'الرياضيات', 'Mathematics', true),
  ('EG', 'scientific', 'physics', 'الفيزياء', 'Physics', true),
  ('EG', 'scientific', 'chemistry', 'الكيمياء', 'Chemistry', true),
  ('EG', 'scientific', 'biology', 'الأحياء', 'Biology', true),

  ('EG', 'literary', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('EG', 'literary', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('EG', 'literary', 'history', 'التاريخ', 'History', true),
  ('EG', 'literary', 'geography', 'الجغرافيا', 'Geography', true),
  ('EG', 'literary', 'psychology', 'علم النفس', 'Psychology', true),
  ('EG', 'literary', 'sociology', 'علم الاجتماع', 'Sociology', true),

  ('EG', 'math', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('EG', 'math', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('EG', 'math', 'mathematics', 'الرياضيات', 'Mathematics', true),
  ('EG', 'math', 'physics', 'الفيزياء', 'Physics', true),
  ('EG', 'math', 'chemistry', 'الكيمياء', 'Chemistry', true),

  ('JO', 'scientific', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('JO', 'scientific', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('JO', 'scientific', 'islamic', 'التربية الإسلامية', 'Islamic education', true),
  ('JO', 'scientific', 'history', 'تاريخ الأردن', 'History of Jordan', true),
  ('JO', 'scientific', 'geography', 'الجغرافيا', 'Geography', true),
  ('JO', 'scientific', 'mathematics', 'الرياضيات', 'Mathematics', true),
  ('JO', 'scientific', 'physics', 'الفيزياء', 'Physics', true),
  ('JO', 'scientific', 'chemistry', 'الكيمياء', 'Chemistry', true),
  ('JO', 'scientific', 'biology', 'الأحياء', 'Biology', true),

  ('JO', 'literary', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('JO', 'literary', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('JO', 'literary', 'islamic', 'التربية الإسلامية', 'Islamic education', true),
  ('JO', 'literary', 'history', 'تاريخ الأردن', 'History of Jordan', true),
  ('JO', 'literary', 'geography', 'الجغرافيا', 'Geography', true),
  ('JO', 'literary', 'mathematics', 'الرياضيات', 'Mathematics', true),

  ('JO', 'math', 'arabic', 'اللغة العربية', 'Arabic language', true),
  ('JO', 'math', 'english', 'اللغة الإنجليزية', 'English language', true),
  ('JO', 'math', 'islamic', 'التربية الإسلامية', 'Islamic education', true),
  ('JO', 'math', 'mathematics', 'الرياضيات', 'Mathematics', true),
  ('JO', 'math', 'physics', 'الفيزياء', 'Physics', true),
  ('JO', 'math', 'chemistry', 'الكيمياء', 'Chemistry', true)
on conflict (country_code, study_track, code)
do update set
  name_ar = excluded.name_ar,
  name_en = excluded.name_en,
  active = true;

