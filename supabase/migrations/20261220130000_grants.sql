-- Explicit Data API grants. Newer Supabase projects may not auto-grant access
-- to tables created via SQL, which shows up as "permission denied for table ...".
-- Row Level Security (enabled on every table in the init migration) still
-- decides which rows each user can see; these grants only open the door.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

grant execute on all functions in schema public to authenticated, service_role;
-- anon gets nothing: the app requires sign-in for all data.

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
