import { NextResponse } from "next/server";

// This temporary test-only endpoint has been neutralized after use during
// E2E test setup (it generated a signup-confirmation link for a second
// local test account, since Resend's shared sender can't deliver to it).
// Safe to delete this whole src/app/api/dev/ folder.
export async function POST() {
  return NextResponse.json({ error: "Gone" }, { status: 410 });
}
