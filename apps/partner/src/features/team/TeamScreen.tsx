'use client';

import type { PartnerCafe } from '@gog/domain';

import { Skeleton } from '@/components/Skeleton';
import { CafeScreen } from '@/features/cafes/CafeScreen';
import { copy as cafesCopy, loadErrorMessage } from '@/features/cafes/copy';
import { Panel } from '@/features/cafes/summaries';

import { copy } from './copy';
import { InviteForm } from './InviteForm';
import { Invites } from './Invites';
import { Members } from './Members';
import { useInvites, useMembers } from './queries';

function Team({ cafe }: { cafe: PartnerCafe }) {
  const members = useMembers(cafe.id);
  const invites = useInvites(cafe.id);

  if (members.data === undefined || invites.data === undefined) {
    const error = members.error ?? invites.error;
    return error === null ? (
      <Skeleton label={copy.loading} />
    ) : (
      <div role="alert">
        <p className="font-semibold">{copy.failed}</p>
        <p className="text-muted mt-1">{loadErrorMessage(error)}</p>
        <button
          type="button"
          onClick={() => {
            void members.refetch();
            void invites.refetch();
          }}
          className="btn btn-primary mt-4"
        >
          {cafesCopy.tryAgain}
        </button>
      </div>
    );
  }
  const hasOwner = [...members.data, ...invites.data].some(({ role }) => role === 'owner');
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={copy.membersTitle}>
        <Members cafe={cafe} members={members.data} />
      </Panel>
      <div className="grid gap-4">
        <Panel title={copy.invitesTitle}>
          <Invites cafeId={cafe.id} invites={invites.data} />
        </Panel>
        <Panel title={copy.inviteTitle}>
          <InviteForm cafeId={cafe.id} firstRole={hasOwner ? 'staff' : 'owner'} />
        </Panel>
      </div>
    </div>
  );
}

/** Who works at a cafe, for its owners and the operator. */
export function TeamScreen() {
  return (
    <CafeScreen>
      {(cafe) => (
        <>
          <h1 className="page-title">{copy.title}</h1>
          <p className="text-muted mt-1">{cafe.role === 'staff' ? copy.notForStaff : copy.lead}</p>
          {cafe.role === 'staff' ? null : (
            <div className="mt-6">
              <Team key={cafe.id} cafe={cafe} />
            </div>
          )}
        </>
      )}
    </CafeScreen>
  );
}
