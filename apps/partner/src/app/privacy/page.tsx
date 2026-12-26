import { INVITE_RULES } from '@gog/domain';
import type { Metadata } from 'next';

import { LegalContact, LegalPage, LegalSection } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy for cafe owners and staff',
};

/** What this app keeps about the people who use it (ADR 0017). Players have their own notice. */
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy for cafe owners and staff"
      note="A lawyer reviews this page before the first cafe signs."
    >
      <LegalSection title="What we keep about you">
        <ul className="grid list-disc gap-2 pl-6">
          <li>The mobile number you sign in with, which is how a cafe adds you.</li>
          <li>Your role at each cafe, and when you joined it.</li>
          <li>
            What you did in the app for a cafe, such as accepting the partner terms or marking a
            booking as seen, with your account and the time.
          </li>
        </ul>
        <p>This app has no analytics and no advertising, and we sell nothing about you.</p>
      </LegalSection>
      <LegalSection title="Who sees it">
        <p>
          The owners of your cafe see your name, if you have set one, the last four digits of your
          number, your role and the day you joined. We see it too, because we help every cafe with
          its team.
        </p>
        <p>
          An owner who invites you types your whole number, and it stays on the cafe&apos;s list of
          invitations until you join or the invitation ends, after {INVITE_RULES.expiryDays} days at
          the latest. After that no owner sees the number any more, but we keep a record of the
          invitation.
        </p>
      </LegalSection>
      <LegalSection title="What a cafe sees about players">
        <p>
          The board shows bookings, not players: a code, the stations, the time, the seats, how many
          are playing, the status and what it comes to at your listed rate. It never shows a
          player&apos;s name or number. The player shows the code at the counter.
        </p>
        <p>
          We can look up a player&apos;s number to reach them about a booking, for example if the
          cafe has to cancel it. Every look is recorded.
        </p>
      </LegalSection>
      <LegalSection title="On this device">
        <p>
          The app keeps you signed in on this device until you sign out, so sign out of a computer
          that others use.
        </p>
      </LegalSection>
      <LegalSection title="Leaving, and questions">
        <p>You can leave a cafe yourself, from the Account menu.</p>
        <LegalContact />
      </LegalSection>
    </LegalPage>
  );
}
