import type { Metadata } from 'next';
import Link from 'next/link';

import { DraftNotice } from '@/components/DraftNotice';
import { site } from '@/config/site';
import { paths } from '@/lib/paths';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy',
  description: `What ${site.name} keeps about you on the website and in the app, why, for how long, and how to delete it. Draft.`,
  path: paths.privacy,
});

/** Itemised, with the purpose of each, as Rule 3 of the DPDP Rules asks of a notice. */
const KEPT = [
  {
    what: 'Your mobile number',
    why: 'To sign you in with a one-time code, and to reach you about a booking, for example if the cafe has to cancel it.',
    howLong: 'Until you delete your account.',
  },
  {
    what: 'Your bookings',
    why: 'To hold your seats, to show the booking to the cafe and to list it for you. A booking has the cafe, the kind of station and which ones, the time, the number of seats and, where the price depends on it, of players, its status and the price.',
    howLong:
      'Until you delete your account. The cafe then keeps the booking, and nothing in it says that it was yours.',
  },
  {
    what: 'Records of your sign-ins',
    why: 'To keep you signed in and to protect your account: when you signed in, the internet (IP) address, and the kind of app or device.',
    howLong:
      'The record of a device until you sign out on it. The time of your last sign-in until you delete your account.',
  },
] as const;

export default function PrivacyPage() {
  return (
    <div className="container-x max-w-3xl py-12 sm:py-16">
      <p className="eyebrow mb-3">Legal</p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Privacy</h1>
      <div className="mt-8">
        <DraftNotice>
          It describes what the website and the app do today. A lawyer has not reviewed it yet, and
          the last section names what is still missing.
        </DraftNotice>
      </div>
      <div className="flex flex-col gap-8 leading-7">
        <section aria-labelledby="website-heading" className="flex flex-col gap-3">
          <h2 id="website-heading" className="font-display text-xl font-semibold">
            This website
          </h2>
          <p>
            The website has no accounts, no forms and no analytics. It sets no cookies. It reads
            public cafe and event listings and nothing about you. Vercel hosts it and sees your
            internet (IP) address when it sends you a page, as any website&apos;s host does.
          </p>
        </section>
        <section aria-labelledby="app-heading" className="flex flex-col gap-3">
          <h2 id="app-heading" className="font-display text-xl font-semibold">
            What the app keeps, and why
          </h2>
          <p>
            You can look at cafes without an account. When you sign in to book, the {site.name} app
            keeps three things:
          </p>
          <ul className="flex flex-col gap-4">
            {KEPT.map((item) => (
              <li key={item.what} className="card flex flex-col gap-2 p-5">
                <h3 className="font-display font-semibold">{item.what}</h3>
                <p>{item.why}</p>
                <p className="text-muted text-sm">How long: {item.howLong}</p>
              </li>
            ))}
          </ul>
          <p>
            It does not ask for your name, your email address, your contacts, your location or any
            payment details.
          </p>
        </section>
        <section aria-labelledby="sharing-heading" className="flex flex-col gap-3">
          <h2 id="sharing-heading" className="font-display text-xl font-semibold">
            Who sees it
          </h2>
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li>
              <strong className="font-semibold">The cafe you book.</strong> It receives the booking
              under a short code, so it can seat you. It does not get your name or your phone number
              from us: you show the code at the counter.
            </li>
            <li>
              <strong className="font-semibold">Us.</strong> We can look up the phone number behind
              a booking from when you book until 24 hours after the booking ends, to contact you
              about it. Every look is recorded.
            </li>
            <li>
              <strong className="font-semibold">The companies that run the service for us.</strong>{' '}
              Supabase keeps the database and signs you in, on servers in Mumbai. An SMS company
              delivers your one-time codes.
            </li>
          </ul>
          <p>Nothing is sold, and nothing is shared for advertising.</p>
        </section>
        <section aria-labelledby="choices-heading" className="flex flex-col gap-3">
          <h2 id="choices-heading" className="font-display text-xl font-semibold">
            Your choices
          </h2>
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li>
              <strong className="font-semibold">Take back your agreement.</strong> Delete your
              account in the app, under Profile. It takes two taps, and you can do it without the
              app too:{' '}
              <Link href={paths.deleteAccount} className="link-accent">
                how to delete your account
              </Link>
              , with what goes and what stays. Backups and technical logs can hold your number for
              up to 7 days after that.
            </li>
            <li>
              <strong className="font-semibold">See or correct what we keep.</strong> The app shows
              your number and your bookings. For anything else, write to us.
            </li>
            <li>
              <strong className="font-semibold">Complain.</strong> Write to us first. If our answer
              does not settle it, you can go to the Data Protection Board of India.
            </li>
          </ul>
        </section>
        <section aria-labelledby="cafes-heading" className="flex flex-col gap-3">
          <h2 id="cafes-heading" className="font-display text-xl font-semibold">
            If you own or work at a cafe
          </h2>
          <p>
            You use the same account in our partner app, which has its own privacy notice about what
            it keeps for the cafe.
          </p>
        </section>
        <section aria-labelledby="contact-heading" className="flex flex-col gap-3">
          <h2 id="contact-heading" className="font-display text-xl font-semibold">
            Questions
          </h2>
          <p>
            {site.email
              ? `Write to ${site.email}.`
              : 'A contact address will be published here before launch.'}
          </p>
        </section>
        <section aria-labelledby="open-heading" className="flex flex-col gap-3">
          <h2 id="open-heading" className="font-display text-xl font-semibold">
            Still missing from this draft
          </h2>
          <ul className="list-disc pl-6">
            <li>The registered name and address of the business behind {site.name}.</li>
            <li>
              The name of the SMS company, and how long it keeps a record of the codes it sent.
            </li>
            <li>How players under 18 sign up with a parent&apos;s consent.</li>
            <li>
              Whether the law makes us keep some records for a year after an account is deleted,
              from May 2027.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
