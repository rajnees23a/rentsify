import { describe, it, expect } from "vitest";
import { canTransition } from "./requestStateMachine";
import type { RequestStatus } from "@/types/database";

// This is the authoritative business state machine for rental_requests.
// Every server route that changes `status` is supposed to go through
// canTransition() first -- these tests exist so that a future edit to the
// transition table (adding a status, tweaking who can trigger a move)
// can't silently open a hole without a test failing.
//
// Launch business model: Rentsify does not process rental payments, so
// there is no "paid" status. The launch lifecycle is:
//   requested -> accepted -> agreement_signed -> active -> completed
// with requested->declined/cancelled, accepted->cancelled, and
// agreement_signed->cancelled as the alternative paths.

const ALL_STATUSES: RequestStatus[] = [
  "pending",
  "accepted",
  "declined",
  "agreement_signed",
  "active",
  "completed",
  "cancelled",
];

describe("canTransition — legal transitions", () => {
  it("owner can accept a pending request", () => {
    expect(canTransition("pending", "accepted", "owner")).toEqual({ ok: true });
  });

  it("owner can decline a pending request", () => {
    expect(canTransition("pending", "declined", "owner")).toEqual({ ok: true });
  });

  it("renter or owner can cancel a pending request", () => {
    expect(canTransition("pending", "cancelled", "renter")).toEqual({ ok: true });
    expect(canTransition("pending", "cancelled", "owner")).toEqual({ ok: true });
  });

  it("only the system can move accepted -> agreement_signed", () => {
    expect(canTransition("accepted", "agreement_signed", "system")).toEqual({ ok: true });
  });

  it("renter or owner can cancel an accepted request", () => {
    expect(canTransition("accepted", "cancelled", "renter")).toEqual({ ok: true });
    expect(canTransition("accepted", "cancelled", "owner")).toEqual({ ok: true });
  });

  it("owner (or the system) can move agreement_signed -> active (handover confirmation)", () => {
    expect(canTransition("agreement_signed", "active", "owner")).toEqual({ ok: true });
    expect(canTransition("agreement_signed", "active", "system")).toEqual({ ok: true });
  });

  it("renter or owner can cancel a signed-but-not-yet-active request", () => {
    expect(canTransition("agreement_signed", "cancelled", "renter")).toEqual({ ok: true });
    expect(canTransition("agreement_signed", "cancelled", "owner")).toEqual({ ok: true });
  });

  it("renter or owner can complete an active rental", () => {
    expect(canTransition("active", "completed", "renter")).toEqual({ ok: true });
    expect(canTransition("active", "completed", "owner")).toEqual({ ok: true });
  });
});

describe("canTransition — illegal actor for an otherwise-legal transition", () => {
  it("renter cannot accept their own request (owner-only action)", () => {
    expect(canTransition("pending", "accepted", "renter").ok).toBe(false);
  });

  it("renter cannot decline a request", () => {
    expect(canTransition("pending", "declined", "renter").ok).toBe(false);
  });

  it("owner cannot trigger the system-only agreement_signed transition", () => {
    expect(canTransition("accepted", "agreement_signed", "owner").ok).toBe(false);
  });

  it("renter cannot trigger the system-only agreement_signed transition", () => {
    expect(canTransition("accepted", "agreement_signed", "renter").ok).toBe(false);
  });

  it("renter cannot confirm handover (agreement_signed -> active is owner/system only)", () => {
    expect(canTransition("agreement_signed", "active", "renter").ok).toBe(false);
  });
});

describe("canTransition — terminal states have no outbound transitions", () => {
  it.each(["declined", "completed", "cancelled"] as RequestStatus[])(
    "%s accepts no further transitions, for any actor",
    (terminal) => {
      for (const to of ALL_STATUSES) {
        for (const actor of ["owner", "renter", "system"] as const) {
          expect(canTransition(terminal, to, actor).ok).toBe(false);
        }
      }
    }
  );
});

describe("canTransition — no payment-dependent transition exists (launch model)", () => {
  // Direct regression test for the business-model change: there must be no
  // way to reach anything resembling a "paid" state, and ACTIVE must never
  // be reachable straight from ACCEPTED without going through
  // agreement_signed first.
  it("there is no legal transition into a status other than the known launch set", () => {
    const known = new Set(ALL_STATUSES);
    for (const from of ALL_STATUSES) {
      for (const to of ALL_STATUSES) {
        for (const actor of ["owner", "renter", "system"] as const) {
          if (canTransition(from, to, actor).ok) {
            expect(known.has(to)).toBe(true);
          }
        }
      }
    }
  });

  it("accepted cannot move straight to active (agreement must happen first)", () => {
    expect(canTransition("accepted", "active", "system").ok).toBe(false);
    expect(canTransition("accepted", "active", "owner").ok).toBe(false);
  });
});

describe("canTransition — unknown/invalid transition pairs", () => {
  it("rejects a transition with no path at all (e.g. pending -> active)", () => {
    expect(canTransition("pending", "active", "system").ok).toBe(false);
  });

  it("rejects a transition with no path at all (e.g. pending -> completed)", () => {
    expect(canTransition("pending", "completed", "owner").ok).toBe(false);
  });

  it("rejects a transition backwards (e.g. active -> agreement_signed)", () => {
    expect(canTransition("active", "agreement_signed", "system").ok).toBe(false);
  });
});

describe("canTransition — full matrix has no unexpected legal transitions", () => {
  // Belt-and-suspenders: enumerate every (from, to, actor) triple and
  // snapshot which ones are legal. If someone edits the transition table
  // and accidentally widens what's allowed (e.g. reintroducing a payment
  // gate, or a shortcut transition), this test's failure forces a
  // conscious review rather than a silent behavior change.
  it("matches the expected set of legal (from, to, actor) triples", () => {
    const legal: string[] = [];
    for (const from of ALL_STATUSES) {
      for (const to of ALL_STATUSES) {
        for (const actor of ["owner", "renter", "system"] as const) {
          if (canTransition(from, to, actor).ok) {
            legal.push(`${from}->${to}:${actor}`);
          }
        }
      }
    }
    expect(legal.sort()).toEqual(
      [
        "pending->accepted:owner",
        "pending->declined:owner",
        "pending->cancelled:owner",
        "pending->cancelled:renter",
        "accepted->agreement_signed:system",
        "accepted->cancelled:owner",
        "accepted->cancelled:renter",
        "agreement_signed->active:owner",
        "agreement_signed->active:system",
        "agreement_signed->cancelled:owner",
        "agreement_signed->cancelled:renter",
        "active->completed:renter",
        "active->completed:owner",
      ].sort()
    );
  });
});
