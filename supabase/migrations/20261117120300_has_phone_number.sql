-- has_phone_number(p_text text) returns boolean
-- (docs/spec/03-database.md, Functions > Access helpers; ADR 0017.)
--
-- Contract: true when the text holds a run of seven or more digits once spaces, dots, brackets, plus
-- signs and hyphens are removed; false for null. The note and reason checks of bookings and
-- cafe_closures call it, so a cafe cannot keep a player's number in free text, and the partner
-- functions call it before they write, to answer GG011 rather than 23514. Mirrored by
-- containsPhoneNumber() in @gog/domain. Security invoker, immutable; granted to nobody: every write to
-- those tables runs inside a security-definer function.
-- Errors: none.
create function public.has_phone_number(p_text text)
returns boolean
language sql
immutable
set search_path = public, extensions
as $$
  select regexp_replace(coalesce(p_text, ''), '[\s().+-]', '', 'g') ~ '[0-9]{7,}'
$$;

revoke execute on function public.has_phone_number(text) from public, anon, authenticated;
