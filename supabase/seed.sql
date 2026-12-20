-- Demo data for local development and the video demo. ALL PEOPLE ARE FICTIONAL.
-- Logins (local only): manager@shiftsync.test / employee emails below, password: demo-password-2026

select set_config('shiftsync.trusted', 'on', false);

do $$
declare
  pw text := extensions.crypt('demo-password-2026', extensions.gen_salt('bf'));
  people jsonb := '[
    {"id":"10000000-0000-4000-8000-000000000001","email":"manager@shiftsync.test","name":"Ганна Шевчук","role":"employer","color":"#16213A"},
    {"id":"10000000-0000-4000-8000-000000000002","email":"marta@shiftsync.test","name":"Марта Коваль","role":"employee","color":"#0078BF","pos":"Бариста","max":32},
    {"id":"10000000-0000-4000-8000-000000000003","email":"oleh@shiftsync.test","name":"Олег Ярема","role":"employee","color":"#FF48B0","pos":"Бариста","max":40},
    {"id":"10000000-0000-4000-8000-000000000004","email":"iryna@shiftsync.test","name":"Ірина Лис","role":"employee","color":"#00A95C","pos":"Касир","max":30},
    {"id":"10000000-0000-4000-8000-000000000005","email":"danylo@shiftsync.test","name":"Данило Бойко","role":"employee","color":"#E0B000","pos":"Бариста","max":24},
    {"id":"10000000-0000-4000-8000-000000000006","email":"sofia@shiftsync.test","name":"Софія Мельник","role":"employee","color":"#765BA7","pos":"Касир","max":20}
  ]';
  p jsonb;
begin
  for p in select * from jsonb_array_elements(people) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', (p->>'id')::uuid, 'authenticated', 'authenticated', p->>'email', pw, now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p->>'name', 'role', p->>'role'), now(), now(),
      '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), (p->>'id')::uuid, p->>'id',
      jsonb_build_object('sub', p->>'id', 'email', p->>'email', 'email_verified', true), 'email', now(), now(), now());
  end loop;

  insert into public.workplaces (id, name, owner_id, invite_code, min_rest_hours)
  values ('20000000-0000-4000-8000-000000000001', 'Кавʼярня «Зерно»', '10000000-0000-4000-8000-000000000001', 'C0FFEE26', 10);

  for p in select * from jsonb_array_elements(people) loop
    update public.profiles
      set workplace_id = '20000000-0000-4000-8000-000000000001',
          color = p->>'color',
          position = p->>'pos',
          max_hours_week = coalesce((p->>'max')::int, 40)
      where id = (p->>'id')::uuid;
  end loop;
end $$;

-- This week: published shifts. Next week: drafts waiting for "Скласти автоматично".
with wk as (select date_trunc('week', current_date)::date as mon),
tpl(day, st, en, need, pos) as (values
  (0,'07:30','14:00',2,'Бариста'), (0,'14:00','21:00',1,'Бариста'), (0,'10:00','18:00',1,'Касир'),
  (1,'07:30','14:00',2,'Бариста'), (1,'14:00','21:00',1,'Бариста'), (1,'10:00','18:00',1,'Касир'),
  (2,'07:30','14:00',2,'Бариста'), (2,'14:00','21:00',1,'Бариста'), (2,'10:00','18:00',1,'Касир'),
  (3,'07:30','14:00',2,'Бариста'), (3,'14:00','21:00',1,'Бариста'), (3,'10:00','18:00',1,'Касир'),
  (4,'07:30','14:00',2,'Бариста'), (4,'14:00','22:00',2,'Бариста'), (4,'10:00','18:00',1,'Касир'),
  (5,'09:00','15:00',2,'Бариста'), (5,'15:00','22:00',2,'Бариста'), (5,'10:00','18:00',1,'Касир'),
  (6,'09:00','16:00',1,'Бариста'), (6,'15:00','21:00',1,'Бариста'))
insert into public.shifts (workplace_id, date, start_time, end_time, required_staff, position, status, note)
select '20000000-0000-4000-8000-000000000001', wk.mon + w * 7 + tpl.day, tpl.st::time, tpl.en::time, tpl.need, tpl.pos,
       case when w = 0 then 'published' else 'draft' end,
       case when tpl.day = 2 and tpl.st = '07:30' then 'Прийом зерна о 09:00' end
from wk, tpl, generate_series(0, 1) as w;

-- Assign this week: rotate people per position; morning and late shifts use
-- different offsets so nobody works both back to back. Late shifts that need
-- two people keep one gap on purpose (to demo the pink "nobody took it").
with s as (
  select id, date, position, required_staff, start_time >= '14:00' as late,
         row_number() over (partition by position, start_time >= '14:00' order by date) as rn
  from public.shifts
  where status = 'published'
),
staff as (
  select id, position, row_number() over (partition by position order by full_name) - 1 as idx,
         count(*) over (partition by position) as n
  from public.profiles where role = 'employee'
)
insert into public.assignments (workplace_id, shift_id, employee_id)
select '20000000-0000-4000-8000-000000000001', s.id, staff.id
from s
join generate_series(0, 1) k on k < s.required_staff
join staff on staff.position = s.position
  and staff.idx = ((s.rn + k + case when s.late then 2 else 0 end) % staff.n)
where not (s.late and k = 1)
on conflict do nothing;

-- Next week availability for everyone except Софія (to demo the reminder).
with wk as (select date_trunc('week', current_date)::date + 7 as mon)
insert into public.availability (workplace_id, employee_id, date, start_time, end_time, kind)
select '20000000-0000-4000-8000-000000000001', p.id, wk.mon + d, a.st::time, a.en::time, a.kind
from wk, public.profiles p
cross join generate_series(0, 6) d
cross join lateral (values
  (case when p.full_name like 'Марта%' then '07:00' when p.full_name like 'Олег%' then '13:00' when p.full_name like 'Данило%' then '07:00' else '09:00' end,
   case when p.full_name like 'Марта%' then '15:00' when p.full_name like 'Олег%' then '22:30' when p.full_name like 'Данило%' then '22:00' else '19:00' end,
   case when (p.full_name like 'Марта%' and d in (0, 2)) or (p.full_name like 'Олег%' and d = 4) then 'preferred' else 'available' end)
) as a(st, en, kind)
where p.role = 'employee' and p.full_name not like 'Софія%'
  and not (p.full_name like 'Данило%' and d in (1, 3))
  and not (p.full_name like 'Ірина%' and d = 6);

insert into public.availability (workplace_id, employee_id, date, start_time, end_time, kind)
select '20000000-0000-4000-8000-000000000001', id, date_trunc('week', current_date)::date + 7 + 5, '00:00', '23:59', 'unavailable'
from public.profiles where full_name like 'Данило%';

-- Requests
insert into public.time_off (workplace_id, employee_id, start_date, end_date, reason)
select '20000000-0000-4000-8000-000000000001', id, date_trunc('week', current_date)::date + 13, date_trunc('week', current_date)::date + 13, 'Іспит в університеті'
from public.profiles where full_name like 'Ірина%';

insert into public.swap_requests (workplace_id, assignment_id, shift_id, from_employee, note)
select a.workplace_id, a.id, a.shift_id, a.employee_id, 'Маю візит до лікаря'
from public.assignments a join public.shifts s on s.id = a.shift_id
join public.profiles p on p.id = a.employee_id
where p.full_name like 'Олег%' and s.date >= current_date
order by s.date desc limit 1;

insert into public.notifications (user_id, workplace_id, title, body, link)
select id, workplace_id, 'Ласкаво просимо до ShiftSync', 'Це демо-дані: усі люди вигадані.', '/dashboard'
from public.profiles;
