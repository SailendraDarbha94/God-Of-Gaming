# 0018. Confirming a phone clears an earlier password

Date: 2026-12-25
Status: Proposed
Amends: ADR 0014 (what protects a number that someone registered before its holder)

## Context

GoTrue, Supabase's sign-in service, lets anyone register a phone number with a password without proving that they hold it, and offers no switch for that. When the holder first signs in with an SMS code, GoTrue confirms that same account and keeps the password. ADR 0014 knew this. It let the two people share the account as a player, and gave cafe and operator powers only to a session opened with a code (the `amr` claim says `otp`). It named clearing such passwords as a later option.

That is not enough. Tried on 25 December 2026 against the local stack that Supabase CLI 2.116.0 runs, with phone confirmations on:

1. Someone registers a cafe owner's number with a password.
2. The owner signs in with a code and becomes a member of their cafes.
3. The other person signs in with the password. They see no cafe, as intended.
4. In that session they change the account's phone to their own number and enter the code sent to it. GoTrue answers with a session whose `amr` says `otp`, on the same account. `partner_cafes` lists the owner's cafes with role `owner`.

Memberships belong to the account, not to the number, so the change of number does not end them. The owner is locked out as well: their number no longer belongs to the account. The operator check compares the number on every call, so this route does not give operator powers.

The options were:

1. Clear the password when the phone is first confirmed, with a trigger on `auth.users`. The other person then has nothing to sign in with.
2. Refuse sessions opened by a phone change. The token does not say which kind of code opened it.
3. Compare the account's number with the invite's on every role check. It would lock out anyone who changes their number for a good reason, and it leaves the shared player account.
4. Refuse password sign-ins with an Auth hook. It would have to be set up by hand on every hosted project, and forgetting it would show nowhere.

## Decision

- Migration `20261117121350` adds a trigger on `auth.users`: when `phone_confirmed_at` goes from null to a time, `encrypted_password` is set to null.
- The code-session check of ADR 0014 stays. It covers a password that is set some other way.
- No app offers a password (ADR 0011), so no one loses a way to sign in.

## Consequences

- Registering someone else's number no longer gives access to anything of theirs, bookings included: the shared player account of ADR 0014 is gone too.
- The random password GoTrue stores for a code sign-up is cleared as well. Nothing uses it.
- An account that someone made with an email address and a password would lose the password when it first confirms a phone. The Email provider is off on every hosted project (`docs/spec/iteration-2/07-launch.md`), so there are none.
- The trigger depends on GoTrue recording the confirmation by updating `phone_confirmed_at`. pgTAP covers the trigger, not GoTrue, so the launch checklist repeats the attempt on staging (`docs/spec/iteration-2/06-verification.md`).
- The founder still checks an operator's `auth.users` row before inserting the operator row (ADR 0014).
