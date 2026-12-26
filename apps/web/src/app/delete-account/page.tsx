import type { Metadata } from 'next';
import Link from 'next/link';

import { DeletionRequest } from '@/components/DeletionRequest';
import { site } from '@/config/site';
import { paths } from '@/lib/paths';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Delete your account',
  description: `How to delete your ${site.name} account in the app or without it, what is deleted and what stays.`,
  path: paths.deleteAccount,
});

/** The web address Google Play asks for (iteration 2, 07-launch.md): it must work without the app. */
export default function DeleteAccountPage() {
  return (
    <div className="container-x max-w-3xl py-12 sm:py-16">
      <p className="eyebrow mb-3">Your account</p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Delete your {site.name} account
      </h1>
      <div className="mt-8 flex flex-col gap-8 leading-7">
        <section aria-labelledby="app-heading" className="flex flex-col gap-3">
          <h2 id="app-heading" className="font-display text-xl font-semibold">
            In the app
          </h2>
          <ol className="list-decimal pl-6">
            <li>Open the {site.name} app and go to Profile.</li>
            <li>Tap Delete account.</li>
            <li>Read what goes, and tap Delete account again.</li>
          </ol>
          <p>The account is deleted at once and you are signed out.</p>
        </section>
        <section aria-labelledby="request-heading" className="flex flex-col gap-3">
          <h2 id="request-heading" className="font-display text-xl font-semibold">
            Without the app
          </h2>
          <DeletionRequest whatsapp={site.whatsapp} email={site.email} />
        </section>
        <section aria-labelledby="gone-heading" className="flex flex-col gap-3">
          <h2 id="gone-heading" className="font-display text-xl font-semibold">
            What is deleted
          </h2>
          <ul className="list-disc pl-6">
            <li>Your account, with your phone number and the records of your sign-ins.</li>
            <li>
              Your place in every booking. Bookings that have not started are cancelled, and their
              seats go back on sale.
            </li>
            <li>Your access to any cafe you own or work at in our partner app.</li>
          </ul>
        </section>
        <section aria-labelledby="kept-heading" className="flex flex-col gap-3">
          <h2 id="kept-heading" className="font-display text-xl font-semibold">
            What stays
          </h2>
          <ul className="list-disc pl-6">
            <li>
              The cafe keeps the bookings you made there: stations, time, number of seats, price and
              whether they were cancelled. Nothing in them says that they were yours.
            </li>
            <li>
              If you worked at a cafe, the record of what was changed there stays, without who did
              it.
            </li>
            <li>
              Backups and technical logs can still hold your phone number for up to 7 days. Then
              they are gone too.
            </li>
          </ul>
          <p>You can sign up again with the same number later. You start with an empty account.</p>
        </section>
        <section aria-labelledby="owner-heading" className="flex flex-col gap-3">
          <h2 id="owner-heading" className="font-display text-xl font-semibold">
            If you are the only owner of a cafe
          </h2>
          <p>
            Make someone else an owner in the partner app first. Until then the account cannot be
            deleted, because nobody would be left to run the cafe&apos;s page.
          </p>
        </section>
        <p>
          More on what we keep and why is in the{' '}
          <Link href={paths.privacy} className="link-accent">
            privacy notice
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
