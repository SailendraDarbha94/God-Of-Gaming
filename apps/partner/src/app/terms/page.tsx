import { PARTNER_TERMS_VERSION } from '@gog/domain';
import type { Metadata } from 'next';

import { LegalContact, LegalPage, LegalSection } from '@/components/LegalPage';
import { site } from '@/config/site';

export const metadata: Metadata = {
  title: 'Partner terms',
};

/**
 * What an owner accepts before the cafe is listed. A change to what it says needs a new
 * `PARTNER_TERMS_VERSION`, so that earlier acceptances keep saying what was accepted.
 */
export default function TermsPage() {
  return (
    <LegalPage
      title="Partner terms"
      note={`Version ${PARTNER_TERMS_VERSION}. A lawyer reviews these terms before the first cafe signs, and the final text gets a new version, which owners are asked to accept again.`}
    >
      <LegalSection title="Who this is between">
        <p>
          Your cafe, and{' '}
          {site.legalEntity ??
            `the business that runs ${site.name}, whose legal name is added here before the first cafe signs`}
          . An owner accepts these terms for the cafe.
        </p>
      </LegalSection>
      <LegalSection title="What it costs">
        <p>
          ₹0. Listing is free, and so are the bookings that come through the app. Players pay you
          directly, at your counter, and we take no share of it.
        </p>
        <p>
          If we ever want to charge a fee, we tell you in writing before it starts, so that you can
          leave first.
        </p>
      </LegalSection>
      <LegalSection title="What stays yours">
        <ul className="grid list-disc gap-2 pl-6">
          <li>
            There is no exclusivity. Walk-ins, phone bookings and any other app or website stay as
            they are.
          </li>
          <li>You set your prices, your hours and which stations the app may sell.</li>
          <li>You can turn app bookings off, or hide the cafe, whenever you want.</li>
        </ul>
      </LegalSection>
      <LegalSection title="What we ask of you">
        <ul className="grid list-disc gap-2 pl-6">
          <li>
            Keep the listing true: the prices, the hours and the stations players will find when
            they arrive.
          </li>
          <li>
            Do not write customers&apos; names or phone numbers in the notes of this app. Notes are
            for your staff.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="What we may do">
        <p>
          We may hide a cafe, for example when its listing is wrong or it turns away players who
          have a booking. We do not promise you any number of bookings.
        </p>
      </LegalSection>
      <LegalSection title="Leaving">
        <p>
          You can leave on any day, without a reason and without a charge. Hide the cafe yourself in
          this app, or ask us to take it down.
        </p>
      </LegalSection>
      <LegalSection title="Questions">
        <LegalContact />
      </LegalSection>
    </LegalPage>
  );
}
