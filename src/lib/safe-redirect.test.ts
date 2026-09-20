import { describe, it, expect } from "vitest";
import { getSafeNextPath } from "./safe-redirect";

// getSafeNextPath() is the only thing standing between a crafted
// ?next=<url> query param (in a shared login/signup link) and an
// open-redirect right after a user authenticates. These tests are the
// security regression suite the audit asked for around this function.

describe("getSafeNextPath — accepts legitimate in-app paths", () => {
  it("accepts a plain relative path", () => {
    expect(getSafeNextPath("/listings/123")).toBe("/listings/123");
  });

  it("accepts the root path", () => {
    expect(getSafeNextPath("/")).toBe("/");
  });

  it("accepts a path with a query string", () => {
    expect(getSafeNextPath("/search?city=Noida")).toBe("/search?city=Noida");
  });
});

describe("getSafeNextPath — rejects null/empty input", () => {
  it("returns null for null", () => {
    expect(getSafeNextPath(null)).toBeNull();
  });

  it("returns null for undefined", () => {
    expect(getSafeNextPath(undefined)).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(getSafeNextPath("")).toBeNull();
  });
});

describe("getSafeNextPath — rejects open-redirect attempts", () => {
  it("rejects an absolute URL to another domain", () => {
    expect(getSafeNextPath("https://evil.com")).toBeNull();
  });

  it("rejects an absolute http URL to another domain", () => {
    expect(getSafeNextPath("http://evil.com/phishing")).toBeNull();
  });

  it("rejects a protocol-relative URL (//evil.com)", () => {
    expect(getSafeNextPath("//evil.com")).toBeNull();
  });

  it("rejects a path that doesn't start with /", () => {
    expect(getSafeNextPath("evil.com")).toBeNull();
  });

  it("rejects a value containing :// anywhere, even mid-string", () => {
    expect(getSafeNextPath("/redirect?to=https://evil.com")).toBeNull();
  });

  it("rejects a javascript: pseudo-protocol smuggled without a leading slash", () => {
    expect(getSafeNextPath("javascript:alert(1)")).toBeNull();
  });
});
