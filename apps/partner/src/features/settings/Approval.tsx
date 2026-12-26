'use client';

import { approvalChecklist, type PartnerCafe } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { Panel } from '@/features/cafes/summaries';
import { saveErrorMessage } from '@/lib/save-error';

import { APPROVAL_REQUIREMENTS, approvedMessage, copy } from './copy';
import { useApproveAppBookings } from './queries';

/** The founder's word that the counter has passed its test booking (ADR 0016). */
export function Approval({ cafe }: { cafe: PartnerCafe }) {
  const approve = useApproveAppBookings(cafe.id);
  const missing = approvalChecklist(cafe);
  const isApproved = cafe.appBookingsApprovedAt !== null;
  const state = useFocusAfterChange<HTMLParagraphElement>(isApproved);
  const isDisabled = approve.isPending || missing.length > 0;
  return (
    <Panel title={copy.approval}>
      <p ref={state} tabIndex={-1} role="status" className="font-semibold">
        {cafe.appBookingsApprovedAt === null
          ? copy.notApproved
          : approvedMessage(cafe.appBookingsApprovedAt)}
      </p>
      <p className="text-muted">{copy.approvalLead}</p>
      {isApproved || missing.length === 0 ? null : (
        <div id="approval-needs" className="mt-3">
          <p className="font-semibold">{copy.approvalNeeds}</p>
          <ul>
            {missing.map((requirement) => (
              <li key={requirement}>{APPROVAL_REQUIREMENTS[requirement]}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4">
        {isApproved ? (
          <ConfirmButton
            label={copy.withdraw}
            question={copy.withdrawQuestion}
            confirmLabel={copy.withdraw}
            isPending={approve.isPending}
            onConfirm={() => {
              approve.mutate(false);
            }}
          />
        ) : (
          <button
            type="button"
            aria-disabled={isDisabled}
            aria-describedby={missing.length === 0 ? undefined : 'approval-needs'}
            onClick={() => {
              if (!isDisabled) {
                approve.mutate(true);
              }
            }}
            className="btn btn-primary aria-disabled:opacity-60"
          >
            {approve.isPending ? copy.approving : copy.approve}
          </button>
        )}
      </div>
      <p role="alert" className="text-danger mt-2 empty:hidden">
        {approve.isError ? saveErrorMessage(approve.error, { not_ready: copy.notReady }) : null}
      </p>
    </Panel>
  );
}
