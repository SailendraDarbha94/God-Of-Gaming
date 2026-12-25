-- A cafe's team: inviting, removing and changing the role of its members, and the two lists the team
-- page shows (docs/spec/03-database.md, Functions > Partner reads and Membership; ADR 0015). Joining is
-- accept_cafe_invites() (migration 121200). All security definer, granted to authenticated only.

-- partner_cafe_members(p_cafe_id uuid)
--   returns table (user_id, role, display_name, phone_last4, joined_at, is_self)
--
-- Contract: the cafe's members, owners first, then by when they joined. For owner and operator. A member
-- is shown by their display name and the last four digits of their number, never the whole number.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
create function public.partner_cafe_members(p_cafe_id uuid)
returns table (
  user_id uuid,
  role public.cafe_member_role,
  display_name text,
  phone_last4 text,
  joined_at timestamptz,
  is_self boolean
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  perform public.require_cafe_role(p_cafe_id, array['owner', 'operator']);

  return query
    select
      m.user_id,
      m.role,
      p.display_name,
      right(coalesce(u.phone, ''), 4),
      m.created_at,
      m.user_id = auth.uid()
    from public.cafe_members m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    where m.cafe_id = p_cafe_id
    order by (m.role = 'owner') desc, m.created_at, m.user_id;
end;
$$;

revoke execute on function public.partner_cafe_members(uuid) from public, anon, authenticated;
grant execute on function public.partner_cafe_members(uuid) to authenticated;

-- partner_cafe_invites(p_cafe_id uuid) returns table (invite_id, phone, role, invited_at, expires_at)
--
-- Contract: the cafe's pending invitations (not accepted, not revoked, not expired), oldest first, with
-- the whole number as digits, so an owner can spot a typo. For owner and operator.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
create function public.partner_cafe_invites(p_cafe_id uuid)
returns table (
  invite_id uuid,
  phone text,
  role public.cafe_member_role,
  invited_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  perform public.require_cafe_role(p_cafe_id, array['owner', 'operator']);

  return query
    select i.id, i.phone, i.role, i.created_at, i.expires_at
    from public.cafe_invites i
    where i.cafe_id = p_cafe_id
      and i.accepted_at is null
      and i.revoked_at is null
      and i.expires_at > now()
    order by i.created_at, i.id;
end;
$$;

revoke execute on function public.partner_cafe_invites(uuid) from public, anon, authenticated;
grant execute on function public.partner_cafe_invites(uuid) to authenticated;

-- invite_cafe_member(p_cafe_id uuid, p_phone text, p_role cafe_member_role) returns uuid
--
-- Contract: invites a number (E.164, +91 and ten digits) to join the cafe, and returns the invite's id.
-- The invite expires after 14 days. An expired invite to the same number is revoked first, because it
-- still holds its place in cafe_invites_pending_key, so a missed invitation never blocks a new one. For
-- owner and operator. Audited `invite_member` with the role, never the number.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or there is no such cafe
--   GG010  the caller is staff
--   GG011  not an Indian mobile number, or no role
--   GG012  a member of the cafe has that number, or a pending invite to it exists
create function public.invite_cafe_member(p_cafe_id uuid, p_phone text, p_role public.cafe_member_role)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_digits text;
  v_invite_id uuid;
begin
  if p_phone is null or p_phone !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'phone: must be an Indian mobile number as +91 and ten digits' using errcode = 'GG011';
  end if;
  if p_role is null then
    raise exception 'role: must be owner or staff' using errcode = 'GG011';
  end if;
  -- The form GoTrue stores in auth.users.phone.
  v_digits := substr(p_phone, 2);

  if exists (
    select 1
    from public.cafe_members m
    join auth.users u on u.id = m.user_id
    where m.cafe_id = p_cafe_id
      and u.phone = v_digits
  ) then
    raise exception 'phone: this number already belongs to a member' using errcode = 'GG012';
  end if;

  update public.cafe_invites i
  set revoked_at = now(),
      revoked_by = auth.uid()
  where i.cafe_id = p_cafe_id
    and i.phone = v_digits
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at <= now();

  begin
    insert into public.cafe_invites (cafe_id, phone, role, invited_by)
    values (p_cafe_id, v_digits, p_role, auth.uid())
    returning id into v_invite_id;
  exception
    when unique_violation then
      raise exception 'phone: this number already has a pending invite' using errcode = 'GG012';
  end;

  perform public.partner_audit(
    p_cafe_id, v_role, 'invite_member', v_invite_id, jsonb_build_object('role', p_role)
  );
  return v_invite_id;
end;
$$;

revoke execute on function public.invite_cafe_member(uuid, text, public.cafe_member_role) from public, anon, authenticated;
grant execute on function public.invite_cafe_member(uuid, text, public.cafe_member_role) to authenticated;

-- revoke_cafe_invite(p_invite_id uuid) returns void
--
-- Contract: takes back an invitation nobody has accepted. For owner and operator at the invite's cafe.
-- It locks the row, as accept_cafe_invites does, so an invite is accepted or revoked, never both.
-- Audited `revoke_invite`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  no such invite, or the caller has no role at its cafe
--   GG008  the invite is already accepted or revoked
--   GG010  the caller is staff
create function public.revoke_cafe_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_invite public.cafe_invites%rowtype;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  select * into v_invite from public.cafe_invites where id = p_invite_id for update;
  if not found then
    raise exception 'invite not found' using errcode = 'GG007';
  end if;
  v_role := public.require_cafe_role(v_invite.cafe_id, array['owner', 'operator']);

  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    raise exception 'the invite is already accepted or revoked' using errcode = 'GG008';
  end if;

  update public.cafe_invites
  set revoked_at = now(),
      revoked_by = auth.uid()
  where id = p_invite_id;

  perform public.partner_audit(v_invite.cafe_id, v_role, 'revoke_invite', p_invite_id, '{}'::jsonb);
end;
$$;

revoke execute on function public.revoke_cafe_invite(uuid) from public, anon, authenticated;
grant execute on function public.revoke_cafe_invite(uuid) to authenticated;

-- remove_cafe_member(p_cafe_id uuid, p_user_id uuid) returns void
--
-- Contract: ends a membership. An owner removes staff; an operator removes anyone; anyone removes
-- themselves (leaving). Removing an owner other than the caller is operator-only: an owner stays signed in
-- on a shared counter PC, where someone could otherwise invite their own number as owner and then remove
-- the real one. The cafe's owner rows are locked before the count, in user order, so two owners leaving at
-- the same moment cannot both pass it. Takes effect on the removed person's next request. Audited
-- `remove_member`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or p_user_id is not a member
--   GG010  staff removing someone else, or an owner removing another owner
--   GG013  the cafe would be left without an owner
create function public.remove_cafe_member(p_cafe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'staff', 'operator']);
  v_is_self boolean := p_user_id is not distinct from auth.uid();
  v_member_role public.cafe_member_role;
begin
  if v_role = 'staff' and not v_is_self then
    raise exception 'staff may only remove themselves' using errcode = 'GG010';
  end if;

  perform 1
  from public.cafe_members m
  where m.cafe_id = p_cafe_id
    and m.role = 'owner'
  order by m.user_id
  for update;

  select m.role
  into v_member_role
  from public.cafe_members m
  where m.cafe_id = p_cafe_id
    and m.user_id = p_user_id
  for update;
  if not found then
    raise exception 'member not found' using errcode = 'GG007';
  end if;

  if v_member_role = 'owner' then
    if v_role <> 'operator' and not v_is_self then
      raise exception 'only an operator removes another owner' using errcode = 'GG010';
    end if;
    if not exists (
      select 1
      from public.cafe_members m
      where m.cafe_id = p_cafe_id
        and m.role = 'owner'
        and m.user_id <> p_user_id
    ) then
      raise exception 'the cafe would be left without an owner' using errcode = 'GG013';
    end if;
  end if;

  delete from public.cafe_members m
  where m.cafe_id = p_cafe_id
    and m.user_id = p_user_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'remove_member', p_user_id, jsonb_build_object('role', v_member_role)
  );
end;
$$;

revoke execute on function public.remove_cafe_member(uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_cafe_member(uuid, uuid) to authenticated;

-- set_cafe_member_role(p_cafe_id uuid, p_user_id uuid, p_role cafe_member_role) returns void
--
-- Contract: makes a member an owner or staff. An owner changes the role of staff, and their own (stepping
-- down); an operator changes anyone's. Demoting another owner is operator-only, for the reason given with
-- remove_cafe_member, and the owner rows are locked the same way. Setting the role someone already has
-- changes nothing and is not audited. Audited `set_member_role`.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
--   GG007  the caller has no role at the cafe, or p_user_id is not a member
--   GG010  the caller is staff, or an owner demoting another owner
--   GG011  no role given
--   GG013  the cafe would be left without an owner
create function public.set_cafe_member_role(
  p_cafe_id uuid,
  p_user_id uuid,
  p_role public.cafe_member_role
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role text := public.require_cafe_role(p_cafe_id, array['owner', 'operator']);
  v_member_role public.cafe_member_role;
begin
  if p_role is null then
    raise exception 'role: must be owner or staff' using errcode = 'GG011';
  end if;

  perform 1
  from public.cafe_members m
  where m.cafe_id = p_cafe_id
    and m.role = 'owner'
  order by m.user_id
  for update;

  select m.role
  into v_member_role
  from public.cafe_members m
  where m.cafe_id = p_cafe_id
    and m.user_id = p_user_id
  for update;
  if not found then
    raise exception 'member not found' using errcode = 'GG007';
  end if;

  if v_member_role = p_role then
    return;
  end if;

  if v_member_role = 'owner' then
    if v_role <> 'operator' and p_user_id <> auth.uid() then
      raise exception 'only an operator demotes another owner' using errcode = 'GG010';
    end if;
    if not exists (
      select 1
      from public.cafe_members m
      where m.cafe_id = p_cafe_id
        and m.role = 'owner'
        and m.user_id <> p_user_id
    ) then
      raise exception 'the cafe would be left without an owner' using errcode = 'GG013';
    end if;
  end if;

  update public.cafe_members m
  set role = p_role
  where m.cafe_id = p_cafe_id
    and m.user_id = p_user_id;

  perform public.partner_audit(
    p_cafe_id, v_role, 'set_member_role', p_user_id, jsonb_build_object('role', p_role)
  );
end;
$$;

revoke execute on function public.set_cafe_member_role(uuid, uuid, public.cafe_member_role) from public, anon, authenticated;
grant execute on function public.set_cafe_member_role(uuid, uuid, public.cafe_member_role) to authenticated;
