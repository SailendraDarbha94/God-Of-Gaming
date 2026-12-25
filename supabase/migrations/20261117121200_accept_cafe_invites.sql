-- accept_cafe_invites() returns table (cafe_id uuid, role cafe_member_role)
-- (docs/spec/03-database.md, Functions > Membership; ADR 0014.)
--
-- Contract: turns every pending invitation for the caller's own phone number into a membership, and
-- returns the memberships it created. Pending means not accepted, not revoked and not expired. An invite
-- to a cafe the caller already belongs to is marked accepted, and changes and returns nothing: the role
-- they have stays. Returns no rows unless the session was opened with an SMS code and the account's phone
-- is confirmed, so whoever registered the number with a password accepts nothing. The partner app calls
-- it after every sign-in, on every start with a stored session and before each read of "My cafes", so it
-- is safe to repeat; two calls at once queue on the invite rows, and the second finds nothing left.
-- Audited `accept_invite` per invite. Security definer; granted to authenticated only.
--
-- Errors (SQLSTATE):
--   GG001  auth.uid() is null
create function public.accept_cafe_invites()
returns table (cafe_id uuid, role public.cafe_member_role)
language plpgsql
security definer
set search_path = public, extensions
as $$
-- The output columns share their names with cafe_members' columns.
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_phone text;
  v_invite public.cafe_invites%rowtype;
  v_created boolean;
  v_role public.cafe_member_role;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = 'GG001';
  end if;

  if not public.is_otp_session() then
    return;
  end if;

  select u.phone
  into v_phone
  from auth.users u
  where u.id = v_user_id
    and u.phone_confirmed_at is not null;

  for v_invite in
    select *
    from public.cafe_invites i
    where i.phone = v_phone
      and i.accepted_at is null
      and i.revoked_at is null
      and i.expires_at > now()
    order by i.id
    for update
  loop
    insert into public.cafe_members (cafe_id, user_id, role)
    values (v_invite.cafe_id, v_user_id, v_invite.role)
    on conflict (cafe_id, user_id) do nothing;
    v_created := found;

    update public.cafe_invites i
    set accepted_at = now(),
        accepted_by = v_user_id
    where i.id = v_invite.id;

    -- The role the caller holds now, which is the invite's unless they were already a member.
    select m.role
    into strict v_role
    from public.cafe_members m
    where m.cafe_id = v_invite.cafe_id
      and m.user_id = v_user_id;

    perform public.partner_audit(
      v_invite.cafe_id, v_role::text, 'accept_invite', v_invite.id, jsonb_build_object('role', v_invite.role)
    );

    if v_created then
      return query select v_invite.cafe_id, v_invite.role;
    end if;
  end loop;
end;
$$;

revoke execute on function public.accept_cafe_invites() from public, anon, authenticated;
grant execute on function public.accept_cafe_invites() to authenticated;
