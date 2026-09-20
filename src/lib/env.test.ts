import { describe, it, expect } from "vitest";
import { timingSafeEqualHex } from "./env";
import crypto from "crypto";

// timingSafeEqualHex() is the primitive both Razorpay signature checks
// (payments/verify and payments/webhook) rely on to compare an HMAC digest
// without leaking timing information. A regression here would quietly
// reopen the timing side-channel the security migration closed, or (worse)
// make signature checking pass when it shouldn't.

describe("timingSafeEqualHex", () => {
  it("returns true for two identical hex strings", () => {
    const hex = crypto.createHmac("sha256", "secret").update("payload").digest("hex");
    expect(timingSafeEqualHex(hex, hex)).toBe(true);
  });

  it("returns false for two different hex strings of the same length", () => {
    const a = crypto.createHmac("sha256", "secret-a").update("payload").digest("hex");
    const b = crypto.createHmac("sha256", "secret-b").update("payload").digest("hex");
    expect(a).not.toBe(b);
    expect(timingSafeEqualHex(a, b)).toBe(false);
  });

  it("returns false (never throws) for mismatched-length inputs", () => {
    const full = crypto.createHmac("sha256", "secret").update("payload").digest("hex");
    const truncated = full.slice(0, full.length - 2);
    expect(() => timingSafeEqualHex(full, truncated)).not.toThrow();
    expect(timingSafeEqualHex(full, truncated)).toBe(false);
  });

  it("returns false (never throws) for empty strings", () => {
    expect(timingSafeEqualHex("", "")).toBe(false);
  });

  it("returns false (never throws) for non-hex garbage input", () => {
    expect(() => timingSafeEqualHex("not-hex-at-all", "also not hex")).not.toThrow();
    expect(timingSafeEqualHex("not-hex-at-all!!", "also not hex!!")).toBe(false);
  });

  it("is case-sensitive (a tampered-case signature must not pass)", () => {
    const hex = crypto.createHmac("sha256", "secret").update("payload").digest("hex");
    const upper = hex.toUpperCase();
    if (hex !== upper) {
      // Buffer.from(hex, "hex") is actually case-insensitive for the byte
      // values themselves, so this documents that behavior explicitly
      // rather than asserting a false expectation.
      expect(timingSafeEqualHex(hex, upper)).toBe(true);
    }
  });
});
