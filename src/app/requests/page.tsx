import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import RequestStatusBadge from "@/components/RequestStatusBadge";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: asRenter } = await supabase
    .from("rental_requests")
    .select("*, listing:listings(title)")
    .eq("renter_id", user.id)
    .order("created_at", { ascending: false });

  const { data: asOwner } = await supabase
    .from("rental_requests")
    .select("*, listing:listings(title)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  const Row = ({ r }: { r: any }) => (
    <Link
      href={`/requests/${r.id}`}
      className="card p-4 flex items-center justify-between hover:bg-neutral-50"
    >
      <div>
        <p className="font-medium text-sm">{r.listing?.title}</p>
        <p className="text-xs text-neutral-500 mt-0.5">
          {r.start_date} → {r.end_date} · ₹{Number(r.total_amount).toLocaleString("en-IN")}
        </p>
      </div>
      <RequestStatusBadge status={r.status} />
    </Link>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-10">
      <div>
        <h2 className="text-lg font-semibold mb-3">Items I&apos;m renting</h2>
        <div className="space-y-2">
          {asRenter && asRenter.length > 0 ? (
            asRenter.map((r) => <Row key={r.id} r={r} />)
          ) : (
            <p className="text-sm text-neutral-500">No rental requests yet.</p>
          )}
        </div>
      </div>
      <div>
        <h2 className="text-lg font-semibold mb-3">Requests on my listings</h2>
        <div className="space-y-2">
          {asOwner && asOwner.length > 0 ? (
            asOwner.map((r) => <Row key={r.id} r={r} />)
          ) : (
            <p className="text-sm text-neutral-500">No requests on your listings yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
