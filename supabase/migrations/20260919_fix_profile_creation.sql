-- Fix: signup was inserting the profiles row from the browser client right
-- after auth.signUp(), but with "Confirm email" ON, signUp() returns no
-- session until the user actually confirms -- so that insert ran with
-- auth.uid() = null and was correctly rejected by the "Users can insert
-- their own profile" RLS policy (auth.uid() = id). The auth user and the
-- confirmation email both still worked; only the profile row was lost.
--
-- Fix: create the profile server-side, via a trigger on auth.users, driven
-- by the signup metadata (full_name/phone/city) the client now passes in
-- auth.signUp({ options: { data: {...} } }). This runs at signup time
-- regardless of confirmation state and is immune to client session timing.

create or replace function public.handle_new_user() returns trigger as $$
begin
  insert into public.profiles (id, full_name, phone, city)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data->>'phone'), ''),
    nullif(trim(new.raw_user_meta_data->>'city'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
