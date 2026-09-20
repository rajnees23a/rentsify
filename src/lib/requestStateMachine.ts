import type { RequestStatus } from "@/types/database";

// Single source of truth for which status transitions are legal, and who
// (owner or renter) is allowed to trigger each one. Every server route that
// changes a rental_request's status must go through canTransition() below --
// never write `status` directly without checking this table first.
//
// Launch business model: Rentsify does NOT process rental payments. The
// renter and owner arrange payment (and any deposit) directly between
// themselves, outside the app. There is deliberately no "paid" status and
// no payment-dependent transition anywhere in this table. Payment is a
// separate, future phase and must never be reintroduced here without a
// conscious decision (see requestStateMachine.test.ts's full-matrix test,
// which will fail loudly if this table is ever widened silently).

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
    // Owner confirms handover once the item has actually changed hands.
    // No payment step sits between "both signed" and "active" at launch.
    { to: "active", allowedActors: ["owner", "system"] },
    { to: "cancelled", allowedActors: ["renter", "owner"] },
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
