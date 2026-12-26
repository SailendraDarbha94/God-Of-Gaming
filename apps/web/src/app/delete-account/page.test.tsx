import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DeletionRequest } from '@/components/DeletionRequest';
import { site } from '@/config/site';
import DeleteAccountPage from './page';

/** ADR 0004: the website takes no input, so a request leaves through the visitor's own apps. */
const TAKES_INPUT = /<(form|input|textarea|select|button)\b/;

describe('the account deletion page', () => {
  it('names the app and explains both ways, with no form', () => {
    const html = renderToStaticMarkup(<DeleteAccountPage />);
    expect(html).toContain(site.name);
    expect(html).toContain('In the app');
    expect(html).toContain('Without the app');
    expect(html).toContain('What stays');
    expect(html).not.toMatch(TAKES_INPUT);
  });
});

describe('DeletionRequest', () => {
  it('opens WhatsApp or the mail app with the message written', () => {
    const html = renderToStaticMarkup(
      <DeletionRequest whatsapp="+919999800031" email="hello@example.com" />,
    );
    expect(html).toContain('href="https://wa.me/919999800031?text=Please%20delete%20my');
    expect(html).toContain(
      'href="mailto:hello@example.com?subject=Delete%20my%20account&amp;body=',
    );
    expect(html).not.toMatch(TAKES_INPUT);
  });

  it('offers only the way there is', () => {
    const html = renderToStaticMarkup(
      <DeletionRequest whatsapp={null} email="hello@example.com" />,
    );
    expect(html).toContain('mailto:');
    expect(html).not.toContain('wa.me');
  });

  it('says that a contact is still to come while there is none', () => {
    const html = renderToStaticMarkup(<DeletionRequest whatsapp={null} email={null} />);
    expect(html).toContain('before launch');
    expect(html).not.toContain('href');
  });
});
