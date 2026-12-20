-- Adds 5 FICTIONAL colleagues + this/next week schedule to YOUR workplace.
-- Run in Supabase → SQL Editor. Safe to run twice (skips what already exists).
-- Colleagues can log in with <email below> / demo-password-2026 (all fictional, .test domain).
--
-- Which workplace: put your invite code (Команда → код запрошення) into v_code.
-- If left empty, the most recently created workplace is used.

do $$
declare
  v_code text := '';            -- e.g. 'AB12CD34'
  v_wp uuid;
  v_mon date := date_trunc('week', current_date)::date;
  pw text := extensions.crypt('demo-password-2026', extensions.gen_salt('bf'));
  people jsonb := '[
    {"id":"30000000-0000-4000-8000-000000000001","email":"team1@shiftsync.test","name":"Марко Гнатюк","color":"#00A95C","pos":"Бариста","max":32},
    {"id":"30000000-0000-4000-8000-000000000002","email":"team2@shiftsync.test","name":"Олена Савчук","color":"#FF48B0","pos":"Бариста","max":40},
    {"id":"30000000-0000-4000-8000-000000000003","email":"team3@shiftsync.test","name":"Богдан Кравець","color":"#E0B000","pos":"Касир","max":30},
    {"id":"30000000-0000-4000-8000-000000000004","email":"team4@shiftsync.test","name":"Вікторія Дмитренко","color":"#765BA7","pos":"Бариста","max":24},
    {"id":"30000000-0000-4000-8000-000000000005","email":"team5@shiftsync.test","name":"Назар Ткачук","color":"#F15060","pos":"Касир","max":20}
  ]';
  p jsonb;
  s record;
  w int;
  k int;
  picked uuid;
begin
  perform set_config('shiftsync.trusted', 'on', true);

  select id into v_wp from public.workplaces
  where (v_code <> '' and invite_code = upper(v_code)) or v_code = ''
  order by created_at desc limit 1;
  if v_wp is null then
    raise exception 'Workplace not found. Check v_code (invite code) at the top of the script.';
  end if;

  -- 1. Fictional people (auth user → trigger creates profile → move into workplace)
  for p in select * from jsonb_array_elements(people) loop
    if not exists (select 1 from auth.users where id = (p->>'id')::uuid) then
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', (p->>'id')::uuid, 'authenticated', 'authenticated', p->>'email', pw, now(),
        '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p->>'name', 'role', 'employee'), now(), now(),
        '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), (p->>'id')::uuid, p->>'id',
        jsonb_build_object('sub', p->>'id', 'email', p->>'email', 'email_verified', true), 'email', now(), now(), now());
    end if;
    update public.profiles
      set workplace_id = v_wp, color = p->>'color', position = p->>'pos',
          max_hours_week = (p->>'max')::int
      where id = (p->>'id')::uuid;
  end loop;

  -- 2. Shifts for this week (published) and next week (draft), only if that week is empty
  for w in 0..1 loop
    if not exists (select 1 from public.shifts where workplace_id = v_wp
                   and date >= v_mon + w * 7 and date < v_mon + w * 7 + 7) then
      insert into public.shifts (workplace_id, date, start_time, end_time, required_staff, position, status, note)
      select v_wp, v_mon + w * 7 + t.day, t.st::time, t.en::time, t.need, t.pos,
             case when w = 0 then 'published' else 'draft' end,
             case when t.day = 2 and t.st = '07:30' then 'Прийом зерна о 09:00' end
      from (values
        (0,'07:30','14:00',2,'Бариста'), (0,'14:00','21:00',1,'Бариста'), (0,'10:00','18:00',1,'Касир'),
        (1,'07:30','14:00',2,'Бариста'), (1,'14:00','21:00',1,'Бариста'), (1,'10:00','18:00',1,'Касир'),
        (2,'07:30','14:00',2,'Бариста'), (2,'14:00','21:00',1,'Бариста'), (2,'10:00','18:00',1,'Касир'),
        (3,'07:30','14:00',2,'Бариста'), (3,'14:00','21:00',1,'Бариста'), (3,'10:00','18:00',1,'Касир'),
        (4,'07:30','14:00',2,'Бариста'), (4,'14:00','22:00',2,'Бариста'), (4,'10:00','18:00',1,'Касир'),
        (5,'09:00','15:00',2,'Бариста'), (5,'15:00','22:00',2,'Бариста'), (5,'10:00','18:00',1,'Касир'),
        (6,'09:00','16:00',1,'Бариста'), (6,'15:00','21:00',1,'Бариста')
      ) as t(day, st, en, need, pos);
    end if;
  end loop;

  -- 3. Fill this week's published shifts: least-loaded matching employee,
  --    max one shift per person per day. Employees without a position
  --    (e.g. you) can take any shift. Late double shifts keep one pink gap.
  for s in
    select sh.id, sh.date, sh.position,
           sh.required_staff - (select count(*) from public.assignments a where a.shift_id = sh.id)
             - case when sh.start_time >= '14:00' and sh.required_staff > 1 then 1 else 0 end as missing
    from public.shifts sh
    where sh.workplace_id = v_wp and sh.status = 'published'
      and sh.date >= v_mon and sh.date < v_mon + 7
    order by sh.date, sh.start_time
  loop
    for k in 1..greatest(s.missing, 0) loop
      select pr.id into picked
      from public.profiles pr
      where pr.workplace_id = v_wp and pr.role = 'employee'
        and (pr.position is null or pr.position = s.position)
        and not exists (select 1 from public.assignments a join public.shifts x on x.id = a.shift_id
                        where a.employee_id = pr.id and x.date = s.date)
      order by (select coalesce(sum(extract(epoch from (x.end_time - x.start_time))), 0)
                from public.assignments a join public.shifts x on x.id = a.shift_id
                where a.employee_id = pr.id and x.date >= v_mon and x.date < v_mon + 7),
               pr.full_name
      limit 1;
      exit when picked is null;
      insert into public.assignments (workplace_id, shift_id, employee_id)
      values (v_wp, s.id, picked) on conflict do nothing;
    end loop;
  end loop;

  -- 4. Next week availability for 4 of 5 colleagues (Назар "forgot" → demo the reminder)
  if not exists (select 1 from public.availability where workplace_id = v_wp
                 and employee_id = '30000000-0000-4000-8000-000000000001' and date >= v_mon + 7) then
    insert into public.availability (workplace_id, employee_id, date, start_time, end_time, kind)
    select v_wp, x.emp, v_mon + 7 + d, x.st::time, x.en::time,
           case when d = any(x.pref) then 'preferred' else 'available' end
    from (values
      ('30000000-0000-4000-8000-000000000001'::uuid, '07:00', '15:00', array[0, 2]),
      ('30000000-0000-4000-8000-000000000002'::uuid, '13:00', '22:30', array[4]),
      ('30000000-0000-4000-8000-000000000003'::uuid, '09:00', '19:00', array[]::int[]),
      ('30000000-0000-4000-8000-000000000004'::uuid, '07:00', '22:00', array[5])
    ) as x(emp, st, en, pref)
    cross join generate_series(0, 6) d
    where not (x.emp = '30000000-0000-4000-8000-000000000004' and d in (1, 3, 6));

    insert into public.availability (workplace_id, employee_id, date, start_time, end_time, kind)
    values (v_wp, '30000000-0000-4000-8000-000000000004', v_mon + 7 + 6, '00:00', '23:59', 'unavailable');
  end if;

  -- 5. Requests: one pending day off, one open swap
  if not exists (select 1 from public.time_off where employee_id = '30000000-0000-4000-8000-000000000003') then
    insert into public.time_off (workplace_id, employee_id, start_date, end_date, reason)
    values (v_wp, '30000000-0000-4000-8000-000000000003', v_mon + 11, v_mon + 11, 'Іспит в університеті');
  end if;

  if not exists (select 1 from public.swap_requests where from_employee = '30000000-0000-4000-8000-000000000002') then
    insert into public.swap_requests (workplace_id, assignment_id, shift_id, from_employee, note)
    select a.workplace_id, a.id, a.shift_id, a.employee_id, 'Маю візит до лікаря'
    from public.assignments a join public.shifts x on x.id = a.shift_id
    where a.employee_id = '30000000-0000-4000-8000-000000000002' and x.date >= current_date
    order by x.date desc limit 1;
  end if;

  raise notice 'Done: workplace %', v_wp;
end $$;
