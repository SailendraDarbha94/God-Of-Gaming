-- cafe_role, require_cafe_role and partner_audit (docs/spec/03-database.md, Functions > Access helpers;
-- ADR 0014, ADR 0015). Every partner function starts with require_cafe_role and ends an audited change
-- with partner_audit. All three are granted to nobody: only security-definer functions call them.

-- cafe_role(p_cafe_id uuid) returns text
--
-- Contract: the caller's role at the cafe: 'operator' for a platform operator when the cafe exists,
-- otherwise their cafe_members role, otherwise null. A session that was not opened with an SMS code has
-- no role anywhere (is_otp_session), although it shares the member's user id. Read live on every call,
-- so removing a member applies to their next request. Security definer.
-- Errors: none.
create function public.cafe_role(p_cafe_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if public.is_platform_operator() then
    if exists (select 1 from public.cafes c where c.id = p_cafe_id) then
      return 'operator';
    end if;
    return null;
  end if;

  if not public.is_otp_session() then
    return null;
  end if;

  return (
    select m.role::text
    from public.cafe_members m
    where m.cafe_id = p_cafe_id
      and m.user_id = auth.uid()
  );
end;
$$;

revoke execute on function public.cafe_role(uuid) from public, anon, authenticated;

-- require_cafe_role(p_cafe_id uuid, p_allowed text[]) returns text
--
-- Contract: returns the caller's role at the cafe when it is one of p_allowed ('owner', 'staff',
-- 'operator'), and raises otherwise. A cafe the caller has no role at and a cafe that does not exist
-- give the same error, so a stranger learns nothing about drafts. Security invoker.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller has a role there, but not one of p_allowed
create function public.require_cafe_role(p_cafe_id uuid, p_allowed text[])
returns text
language plpgsql
stable
set search_path = public, extensions
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  v_role := public.cafe_role(p_cafe_id);
  if v_role is null then
    raise exception 'cafe not found' using errcode = 'GG007';
  end if;

  if v_role <> all (p_allowed) then
    raise exception 'not allowed for this role' using errcode = 'GG010';
  end if;

  return v_role;
end;
$$;

revoke execute on function public.require_cafe_role(uuid, text[]) from public, anon, authenticated;

-- partner_audit(p_cafe_id uuid, p_actor_role text, p_action text, p_subject_id uuid, p_details jsonb)
--   returns void
--
-- Contract: writes one partner_audit_log row with actor_id = auth.uid(). p_details holds field names and
-- ids, never a phone number or free text a person typed; the callers keep to that. Security invoker.
-- Errors: none of our own.
create function public.partner_audit(
  p_cafe_id uuid,
  p_actor_role text,
  p_action text,
  p_subject_id uuid,
  p_details jsonb
)
returns void
language plpgsql
set search_path = public, extensions
as $$
begin
  insert into public.partner_audit_log (cafe_id, actor_id, actor_role, action, subject_id, details)
  values (p_cafe_id, auth.uid(), p_actor_role, p_action, p_subject_id, p_details);
end;
$$;

revoke execute on function public.partner_audit(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
