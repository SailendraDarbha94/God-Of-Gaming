import { whatsappUrl } from '@gog/domain';

import { site } from '@/config/site';

const MESSAGE = `Please delete my ${site.name} account.`;

interface Props {
  /** E.164, or null while there is none. */
  whatsapp: string | null;
  email: string | null;
}

/**
 * How to ask for a deletion without the app: links that open the visitor's own WhatsApp or mail app
 * with the message written, never a form (ADR 0004). Whoever answers follows "Deleting an account on
 * request" in docs/spec/iteration-2/07-launch.md.
 */
export function DeletionRequest({ whatsapp, email }: Props) {
  if (whatsapp === null && email === null) {
    return <p>The number and address to write to will be published here before launch.</p>;
  }
  return (
    <>
      <p>
        Send us a message. We check that the number is yours, delete the account within 7 days and
        tell you when it is done.
      </p>
      <ul className="flex list-disc flex-col gap-2 pl-6">
        {whatsapp === null ? null : (
          <li>
            <a
              href={`${whatsappUrl(whatsapp)}?text=${encodeURIComponent(MESSAGE)}`}
              rel="noopener noreferrer"
              className="link-accent"
            >
              Ask on WhatsApp
            </a>
            , from the number you sign in with. That shows us it is yours.
          </li>
        )}
        {email === null ? null : (
          <li>
            <a
              href={`mailto:${email}?subject=${encodeURIComponent('Delete my account')}&body=${encodeURIComponent(`${MESSAGE} The number I sign in with is: `)}`}
              className="link-accent"
            >
              Email {email}
            </a>{' '}
            with the number you sign in with. We call that number before we delete anything.
          </li>
        )}
      </ul>
    </>
  );
}
