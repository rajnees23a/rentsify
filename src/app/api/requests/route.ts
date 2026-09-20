import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Creates a rental request. The client only supplies listing_id, dates and
// an optional message -- price, deposit and owner_id are never trusted from
// here. They're recomputed authoritatively by a DB trigger
// (compute_request_pricing, see supabase/migrations/20260919_harden_security.sql)
// on insert, so even a hand-crafted request body can't under/over-pay.
// Overlapping-date conflicts are caught by a DB exclusion constraint and
// surfaced as a 409 below.
export async function POST(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { listingId, startDate, endDate, message } = await req.json();
  if (!listingId || !startDate || !endDate) {
    return NextResponse.json({ error: "Missing listing or dates" }, { status: 400 });
  }
  if (new Date(endDate) < new Date(startDate)) {
    return NextResponse.json({ error: "End date must be on or after start date." }, { status: 400 });
  }

  const { data: listing } = await supabase
    .from("listings")
    .select("id, owner_id, status")
    .eq("id", listingId)
    .maybeSingle();

  if (!listing || listing.status !== "active") {
    return NextResponse.json({ error: "This listing is not available." }, { status: 404 });
  }
  if (listing.owner_id === user.id) {
    return NextResponse.json({ error: "You can't rent your own listing." }, { status: 400 });
  }

  // total_amount/deposit_amount/owner_id are placeholders here -- the
  // BEFORE INSERT trigger overwrites them from the real listing before the
  // row is ever written.
  const { data: request, error: insertError } = await supabase
    .from("rental_requests")
    .insert({
      listing_id: listingId,
      renter_id: user.id,
      owner_id: listing.owner_id,
      start_date: startDate,
      end_date: endDate,
      total_amount: 0,
      deposit_amount: 0,
      message: typeof message === "string" ? message.slice(0, 2000) : null,
    })
    .select()
    .single();

  if (insertError) {
    // Postgres exclusion-constraint violation code is 23P01
    if ((insertError as { code?: string }).code === "23P01") {
      return NextResponse.json(
        { error: "Those dates were just booked by someone else. Try different dates." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: insertError.message }, { status: 400 });
  }

  return NextResponse.json({ request });
}
