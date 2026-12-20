-- ShiftSync initial schema: workplaces, profiles, shifts, assignments,
-- availability, time off, swap requests, notifications. RLS on every table.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.workplaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  owner_id uuid not null references auth.users (id) on delete cascade,
  invite_code text not null unique,
  timezone text not null default 'Europe/Kyiv',
  min_rest_hours int not null default 10 check (min_rest_hours between 0 and 24),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  role text not null check (role in ('employer', 'employee')),
  workplace_id uuid references public.workplaces (id) on delete set null,
  position text check (position is null or char_length(position) <= 40),
  max_hours_week int not null default 40 check (max_hours_week between 1 and 80),
  color text not null default '#0078BF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  telegram_chat_id text check (telegram_chat_id is null or telegram_chat_id ~ '^-?[0-9]{1,20}$'),
  created_at timestamptz not null default now()
);
create index profiles_workplace_idx on public.profiles (workplace_id);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  workplace_id uuid not null references public.workplaces (id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  required_staff int not null default 1 check (required_staff between 1 and 20),
  position text check (position is null or char_length(position) <= 40),
  note text check (note is null or char_length(note) <= 200),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  check (start_time <> end_time)
);
create index shifts_workplace_date_idx on public.shifts (workplace_id, date);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  workplace_id uuid not null references public.workplaces (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  employee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (shift_id, employee_id)
);
create index assignments_employee_idx on public.assignments (employee_id);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  workplace_id uuid not null references public.workplaces (id) on delete cascade,
  employee_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  kind text not null default 'available' check (kind in ('available', 'preferred', 'unavailable')),
  created_at timestamptz not null default now(),
  check (start_time <> end_time)
);
create index availability_employee_date_idx on public.availability (employee_id, date);
create index availability_workplace_date_idx on public.availability (workplace_id, date);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  workplace_id uuid not null references public.workplaces (id) on delete cascade,
  employee_id uuid not null references public.profiles (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text check (reason is null or char_length(reason) <= 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  workplace_id uuid not null references public.workplaces (id) on delete cascade,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  from_employee uuid not null references public.profiles (id) on delete cascade,
  claimed_by uuid references public.profiles (id) on delete set null,
  note text check (note is null or char_length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'claimed', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now()
);
create unique index swap_one_active_per_assignment
  on public.swap_requests (assignment_id) where status in ('open', 'claimed');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  workplace_id uuid references public.workplaces (id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can read profiles without recursion)
-- ---------------------------------------------------------------------------

create or replace function public.my_workplace()
returns uuid language sql stable security definer set search_path = public as $$
  select workplace_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_employer()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'employer' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.random_invite_code()
returns text language sql volatile as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
$$;

-- New auth user -> profile. Role comes from sign-up metadata and only decides
-- whether the user may create their own workplace.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  palette text[] := array['#0078BF','#FF48B0','#00A95C','#FF6C2F','#765BA7','#00838A','#E0B000','#F15060'];
  v_role text := coalesce(new.raw_user_meta_data ->> 'role', 'employee');
begin
  if v_role not in ('employer', 'employee') then
    v_role := 'employee';
  end if;
  insert into public.profiles (id, full_name, role, color)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 80),
    v_role,
    palette[1 + floor(random() * array_length(palette, 1))::int]
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Block privilege escalation through plain UPDATEs on profiles.
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('shiftsync.trusted', true), '') = 'on' then
    return new;
  end if;
  if new.role is distinct from old.role or new.workplace_id is distinct from old.workplace_id then
    raise exception 'role and workplace can only change through ShiftSync functions';
  end if;
  if new.max_hours_week is distinct from old.max_hours_week and not public.is_employer() then
    raise exception 'only the employer can change weekly hour limits';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_workplace(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_employer() then
    raise exception 'only employers can create a workplace';
  end if;
  if public.my_workplace() is not null then
    raise exception 'you already have a workplace';
  end if;
  insert into public.workplaces (name, owner_id, invite_code)
  values (trim(p_name), auth.uid(), public.random_invite_code())
  returning id into v_id;
  perform set_config('shiftsync.trusted', 'on', true);
  update public.profiles set workplace_id = v_id where id = auth.uid();
  return v_id;
end $$;

create or replace function public.join_workplace(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if public.is_employer() then
    raise exception 'employers manage their own workplace';
  end if;
  select id into v_id from public.workplaces where invite_code = upper(trim(p_code));
  if v_id is null then
    raise exception 'invite code not found';
  end if;
  perform set_config('shiftsync.trusted', 'on', true);
  update public.profiles set workplace_id = v_id where id = auth.uid();
  insert into public.notifications (user_id, workplace_id, title, body, link)
  select p.id, v_id, 'Новий працівник у команді',
         (select full_name from public.profiles where id = auth.uid()) || ' приєднався(-лася) за кодом.',
         '/team'
  from public.profiles p where p.workplace_id = v_id and p.role = 'employer';
  return v_id;
end $$;

create or replace function public.regenerate_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare v_code text := public.random_invite_code();
begin
  update public.workplaces set invite_code = v_code
  where id = public.my_workplace() and owner_id = auth.uid();
  if not found then raise exception 'not allowed'; end if;
  return v_code;
end $$;

create or replace function public.remove_employee(p_employee uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_employer() then raise exception 'not allowed'; end if;
  delete from public.assignments a using public.shifts s
    where a.shift_id = s.id and a.employee_id = p_employee and s.date >= current_date
      and a.workplace_id = public.my_workplace();
  perform set_config('shiftsync.trusted', 'on', true);
  update public.profiles set workplace_id = null
    where id = p_employee and workplace_id = public.my_workplace() and role = 'employee';
end $$;

-- In-app notification to one teammate or to all employers of my workplace.
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = p_user and workplace_id = public.my_workplace()) then
    raise exception 'recipient is not in your workplace';
  end if;
  insert into public.notifications (user_id, workplace_id, title, body, link)
  values (p_user, public.my_workplace(), left(p_title, 120), left(p_body, 400), p_link);
end $$;

create or replace function public.notify_employers(p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, workplace_id, title, body, link)
  select id, workplace_id, left(p_title, 120), left(p_body, 400), p_link
  from public.profiles
  where workplace_id = public.my_workplace() and role = 'employer';
end $$;

-- Swap flow: open -> claimed (teammate) -> approved/rejected (employer).
create or replace function public.claim_swap(p_swap uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.swap_requests;
begin
  select * into r from public.swap_requests where id = p_swap and workplace_id = public.my_workplace() for update;
  if r.id is null or r.status <> 'open' then raise exception 'swap is not open'; end if;
  if r.from_employee = auth.uid() then raise exception 'cannot claim your own shift'; end if;
  if public.is_employer() then raise exception 'employers approve, not claim'; end if;
  if exists (select 1 from public.assignments where shift_id = r.shift_id and employee_id = auth.uid()) then
    raise exception 'you already work this shift';
  end if;
  update public.swap_requests set status = 'claimed', claimed_by = auth.uid() where id = p_swap;
end $$;

create or replace function public.decide_swap(p_swap uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r public.swap_requests;
begin
  if not public.is_employer() then raise exception 'not allowed'; end if;
  select * into r from public.swap_requests where id = p_swap and workplace_id = public.my_workplace() for update;
  if r.id is null or r.status <> 'claimed' then raise exception 'swap is not waiting for approval'; end if;
  if p_approve then
    update public.assignments set employee_id = r.claimed_by where id = r.assignment_id;
    update public.swap_requests set status = 'approved' where id = p_swap;
  else
    update public.swap_requests set status = 'rejected' where id = p_swap;
  end if;
  insert into public.notifications (user_id, workplace_id, title, body, link)
  select u, r.workplace_id,
         case when p_approve then 'Обмін зміною погоджено' else 'Обмін зміною відхилено' end,
         null, '/requests'
  from unnest(array[r.from_employee, r.claimed_by]) as u;
end $$;

create or replace function public.cancel_swap(p_swap uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.swap_requests set status = 'cancelled'
  where id = p_swap and from_employee = auth.uid() and status in ('open', 'claimed');
  if not found then raise exception 'cannot cancel'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.workplaces enable row level security;
alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.assignments enable row level security;
alter table public.availability enable row level security;
alter table public.time_off enable row level security;
alter table public.swap_requests enable row level security;
alter table public.notifications enable row level security;

create policy workplaces_select on public.workplaces for select
  using (id = public.my_workplace());
create policy workplaces_update on public.workplaces for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy profiles_select on public.profiles for select
  using (id = auth.uid() or (workplace_id is not null and workplace_id = public.my_workplace()));
create policy profiles_update_self on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_by_employer on public.profiles for update
  using (public.is_employer() and workplace_id = public.my_workplace())
  with check (workplace_id = public.my_workplace());

create policy shifts_select on public.shifts for select
  using (workplace_id = public.my_workplace() and (public.is_employer() or status = 'published'));
create policy shifts_write on public.shifts for all
  using (public.is_employer() and workplace_id = public.my_workplace())
  with check (public.is_employer() and workplace_id = public.my_workplace());

create policy assignments_select on public.assignments for select
  using (
    workplace_id = public.my_workplace()
    and (public.is_employer() or exists (
      select 1 from public.shifts s where s.id = shift_id and s.status = 'published'))
  );
create policy assignments_write on public.assignments for all
  using (public.is_employer() and workplace_id = public.my_workplace())
  with check (public.is_employer() and workplace_id = public.my_workplace());

create policy availability_select on public.availability for select
  using (employee_id = auth.uid() or (public.is_employer() and workplace_id = public.my_workplace()));
create policy availability_write_own on public.availability for all
  using (employee_id = auth.uid())
  with check (employee_id = auth.uid() and workplace_id = public.my_workplace());

create policy time_off_select on public.time_off for select
  using (employee_id = auth.uid() or (public.is_employer() and workplace_id = public.my_workplace()));
create policy time_off_insert_own on public.time_off for insert
  with check (employee_id = auth.uid() and workplace_id = public.my_workplace() and status = 'pending');
create policy time_off_delete_own_pending on public.time_off for delete
  using (employee_id = auth.uid() and status = 'pending');
create policy time_off_decide on public.time_off for update
  using (public.is_employer() and workplace_id = public.my_workplace())
  with check (public.is_employer() and workplace_id = public.my_workplace());

create policy swaps_select on public.swap_requests for select
  using (workplace_id = public.my_workplace());
create policy swaps_insert_own on public.swap_requests for insert
  with check (
    from_employee = auth.uid() and status = 'open' and claimed_by is null
    and workplace_id = public.my_workplace()
    and exists (select 1 from public.assignments a
                where a.id = assignment_id and a.employee_id = auth.uid() and a.shift_id = shift_id)
  );

create policy notifications_select on public.notifications for select
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete
  using (user_id = auth.uid());

-- Only authenticated users may call the RPCs.
revoke execute on function public.create_workplace(text), public.join_workplace(text),
  public.regenerate_invite_code(), public.remove_employee(uuid),
  public.notify_user(uuid, text, text, text), public.notify_employers(text, text, text),
  public.claim_swap(uuid), public.decide_swap(uuid, boolean), public.cancel_swap(uuid)
  from public, anon;
grant execute on function public.create_workplace(text), public.join_workplace(text),
  public.regenerate_invite_code(), public.remove_employee(uuid),
  public.notify_user(uuid, text, text, text), public.notify_employers(text, text, text),
  public.claim_swap(uuid), public.decide_swap(uuid, boolean), public.cancel_swap(uuid)
  to authenticated;

-- One Telegram chat links to at most one profile (the bot resolves people by it).
create unique index profiles_telegram_unique on public.profiles (telegram_chat_id) where telegram_chat_id is not null;
