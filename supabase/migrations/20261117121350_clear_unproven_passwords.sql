-- clear_unproven_password(): trigger function on auth.users (docs/spec/03-database.md, Functions; ADR 0018).
--
-- Contract: `before update of phone_confirmed_at for each row`, when it goes from null to a time: clears
-- encrypted_password. GoTrue lets anyone register a phone number with a password without proving that they
-- hold it, and when the holder first signs in with a code it confirms that same account and keeps the
-- password. Whoever set it could then sign in, change the account's phone to their own number and confirm
-- that with their own code, which gives them a session opened with a code, and with it the holder's cafes.
-- So a password set before anyone proved the number does not outlive the proof. No app signs anyone in
-- with a password (ADR 0011), and the random one GoTrue stores for a code sign-up is never used. Security
-- invoker: it changes only the row being written.
-- Errors: none.
create function public.clear_unproven_password()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  new.encrypted_password := null;
  return new;
end;
$$;

revoke execute on function public.clear_unproven_password() from public, anon, authenticated;

create trigger on_auth_phone_confirmed
  before update of phone_confirmed_at on auth.users
  for each row
  when (old.phone_confirmed_at is null and new.phone_confirmed_at is not null)
  execute function public.clear_unproven_password();
