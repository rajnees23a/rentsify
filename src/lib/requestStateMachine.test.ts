import { describe, it, expect } from "vitest";
import { canTransition } from "./requestStateMachine";
import type { RequestStatus } from "@/types/database";

// This is the authoritative business state machine for rental_requests.
// Every server route that changes `status` is supposed to go through
// canTransition() first -- these tests exist so that a future edit to the
// transition table (adding a status, tweaking who can trigger a move)
// can't silently open a hole without a test failing. This is a direct
// answer to the production audit's "zero automated tests" finding for the
// single most business-critical piece of logic in the app.

const ALL_STATUSES: RequestStatus[] = [
  "pending",
  "accepted",
  "declined",
  "agreement_signed",
  "paid",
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

  it("only the system can move agreement_signed -> paid", () => {
    expect(canTransition("agreement_signed", "paid", "system")).toEqual({ ok: true });
  });

  it("system or owner can move paid -> active (handover)", () => {
    expect(canTransition("paid", "active", "system")).toEqual({ ok: true });
    expect(canTransition("paid", "active", "owner")).toEqual({ ok: true });
  });

  it("owner can cancel a paid request (refund flow)", () => {
    expect(canTransition("paid", "cancelled", "owner")).toEqual({ ok: true });
  });

  it("renter or owner can complete an active rental", () => {
    expect(canTransition("active", "completed", "renter")).toEqual({ ok: true });
    expect(canTransition("active", "completed", "owner")).toEqual({ ok: true });
  });
});

describe("canTransition — illegal actor for an otherwise-legal transition", () => {
  it("renter cannot accept their own request (owner-only action)", () => {
    const result = canTransition("pending", "accepted", "renter");
    expect(result.ok).toBe(false);
  });

  it("renter cannot decline a request", () => {
    const result = canTransition("pending", "declined", "renter");
    expect(result.ok).toBe(false);
  });

  it("owner cannot trigger the system-only agreement_signed transition", () => {
    const result = canTransition("accepted", "agreement_signed", "owner");
    expect(result.ok).toBe(false);
  });

  it("renter cannot trigger the system-only agreement_signed transition", () => {
    const result = canTransition("accepted", "agreement_signed", "renter");
    expect(result.ok).toBe(false);
  });

  it("owner cannot forge a payment (system-only paid transition)", () => {
    const result = canTransition("agreement_signed", "paid", "owner");
    expect(result.ok).toBe(false);
  });

  it("renter cannot forge a payment (system-only paid transition)", () => {
    const result = canTransition("agreement_signed", "paid", "renter");
    expect(result.ok).toBe(false);
  });

  it("renter cannot cancel a paid request (owner-only per current policy)", () => {
    const result = canTransition("paid", "cancelled", "renter");
    expect(result.ok).toBe(false);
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

describe("canTransition — the webhook/verify resurrection scenario (B2)", () => {
  // This is the exact bug class the production audit flagged: a late or
  // duplicate Razorpay webhook must never be able to force a
  // cancelled/completed/declined request back to "paid".
  it.each(["declined", "cancelled", "completed"] as RequestStatus[])(
    "system cannot move a %s request to paid (no resurrection)",
    (from) => {
      expect(canTransition(from, "paid", "system").ok).toBe(false);
    }
  );

  it("system CAN move agreement_signed -> paid (the legitimate case)", () => {
    expect(canTransition("agreement_signed", "paid", "system").ok).toBe(true);
  });

  it("a request already paid cannot be re-transitioned to paid again (no-op path)", () => {
    // canTransition has no explicit "paid -> paid" entry, so this must be
    // false -- the caller (webhook/verify route) is expected to treat "not
    // a legal transition" as "nothing to do", not as an error to surface.
    expect(canTransition("paid", "paid", "system").ok).toBe(false);
  });
});

describe("canTransition — unknown/invalid transition pairs", () => {
  it("rejects a transition with no path at all (e.g. pending -> active)", () => {
    expect(canTransition("pending", "active", "system").ok).toBe(false);
  });

  it("rejects a transition with no path at all (e.g. pending -> completed)", () => {
    expect(canTransition("pending", "completed", "owner").ok).toBe(false);
  });

  it("rejects a transition backwards (e.g. active -> paid)", () => {
    expect(canTransition("active", "paid", "system").ok).toBe(false);
  });
});

describe("canTransition — full matrix has no unexpected legal transitions", () => {
  // Belt-and-suspenders: enumerate every (from, to, actor) triple and
  // snapshot which ones are legal. If someone edits the transition table
  // and accidentally widens what's allowed, this test's failure forces a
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
        "agreement_signed->paid:system",
        "agreement_signed->cancelled:owner",
        "agreement_signed->cancelled:renter",
        "paid->active:system",
        "paid->active:owner",
        "paid->cancelled:owner",
        "active->completed:renter",
        "active->completed:owner",
      ].sort()
    );
  });
});
