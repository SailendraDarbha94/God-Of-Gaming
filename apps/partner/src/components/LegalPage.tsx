import Link from 'next/link';
import type { ReactNode } from 'react';

import { site } from '@/config/site';

interface Props {
  title: string;
  /** Which text this is: a version, or what it still waits for. */
  note: string;
  children: ReactNode;
}

/** A page of text anyone can open, signed in or not, rendered on the server like nothing else here. */
export function LegalPage({ title, note, children }: Props) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <p className="text-muted text-sm">{site.name} for cafes</p>
      <h1 className="page-title mt-1">{title}</h1>
      <p
        role="note"
        className="border-accent bg-surface mt-6 rounded-md border-l-4 px-4 py-3 text-sm"
      >
        <strong className="font-semibold">Draft.</strong> {note}
      </p>
      <div className="mt-8 grid gap-8 leading-7">{children}</div>
      <nav
        aria-label="Other pages"
        className="border-border mt-12 flex flex-wrap gap-x-6 border-t pt-4 text-sm"
      >
        <Link href="/terms" className="text-link">
          Partner terms
        </Link>
        <Link href="/privacy" className="text-link">
          Privacy
        </Link>
        <Link href="/sign-in" className="text-link">
          Sign in
        </Link>
      </nav>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** Whom to write to, or that the address is still to come. */
export function LegalContact() {
  return (
    <p>
      {site.supportEmail === null
        ? 'A contact address is added here before the first cafe signs.'
        : `Write to ${site.supportEmail}.`}
    </p>
  );
}
