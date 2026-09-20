import type { RequestStatus } from "@/types/database";

// Single source of truth for which status transitions are legal, and who
// (owner or renter) is allowed to trigger each one. Every server route that
// changes a rental_request's status must go through canTransition() below --
// never write `status` directly without checking this table first.

type Actor = "owner" | "renter" | "system";

interface Transition {
  to: RequestStatus;
  allowedActors: Actor[];
}

const TRANSITIONS: Record<RequestStatus, Transition[]> = {
  pending: [
    { to: "accepted", allowedActors: ["owner"] },
    { to: "declined", allowedActors: ["owner"] },
    { to: "cancelled", allowedActors: ["renter", "owner"] },
  ],
  accepted: [
    { to: "agreement_signed", allowedActors: ["system"] }, // set once both parties sign
    { to: "cancelled", allowedActors: ["renter", "owner"] },
  ],
  declined: [],
  agreement_signed: [
    { to: "paid", allowedActors: ["system"] }, // set by payment webhook only
    { to: "cancelled", allowedActors: ["renter", "owner"] },
  ],
  paid: [
    { to: "active", allowedActors: ["system", "owner"] }, // handover happened
    { to: "cancelled", allowedActors: ["owner"] }, // refund flow, rare
  ],
  active: [{ to: "completed", allowedActors: ["renter", "owner"] }],
  completed: [],
  cancelled: [],
};

export function canTransition(
  from: RequestStatus,
  to: RequestStatus,
  actor: Actor
): { ok: true } | { ok: false; reason: string } {
  const options = TRANSITIONS[from] ?? [];
  const match = options.find((t) => t.to === to);
  if (!match) {
    return { ok: false, reason: `Cannot move a "${from}" request to "${to}".` };
  }
  if (!match.allowedActors.includes(actor)) {
    return { ok: false, reason: `A ${actor} is not allowed to make this change.` };
  }
  return { ok: true };
}
