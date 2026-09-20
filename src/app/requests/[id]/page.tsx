import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import RequestStatusBadge from "@/components/RequestStatusBadge";
import OwnerActions from "@/components/OwnerActions";
import ChatWindow from "@/components/ChatWindow";
import AgreementPanel from "@/components/AgreementPanel";
import RentalAmountNotice from "@/components/RentalAmountNotice";
import ReviewPanel from "@/components/ReviewPanel";
import CompleteRentalButton from "@/components/CompleteRentalButton";
import ConfirmHandoverButton from "@/components/ConfirmHandoverButton";
import CancelRequestButton from "@/components/CancelRequestButton";

export const dynamic = "force-dynamic";

export default async function RequestDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: request } = await supabase
    .from("rental_requests")
    .select(
      `*, listing:listings(*), renter:profiles!rental_requests_renter_id_fkey(*),
      owner:profiles!rental_requests_owner_id_fkey(*)`
    )
    .eq("id", params.id)
    .single();

  if (!request) notFound();
  if (request.renter_id !== user.id && request.owner_id !== user.id) notFound();

  const isOwner = request.owner_id === user.id;
  const { data: agreement } = await supabase
    .from("agreements")
    .select("*")
    .eq("request_id", request.id)
    .maybeSingle();

  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .eq("request_id", request.id)
    .order("created_at", { ascending: true });

  const { data: existingReview } = await supabase
    .from("reviews")
    .select("*")
    .eq("request_id", request.id)
    .eq("reviewer_id", user.id)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      <div>
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">{request.listing?.title}</h1>
          <RequestStatusBadge status={request.status} />
        </div>
        <p className="text-sm text-neutral-500 mt-1">
          {request.start_date} → {request.end_date} · ₹
          {Number(request.total_amount).toLocaleString("en-IN")}
          {request.deposit_amount > 0
            ? ` + ₹${Number(request.deposit_amount).toLocaleString("en-IN")} deposit`
            : ""}
        </p>
        <p className="text-sm text-neutral-500 mt-1">
          {isOwner ? `Renter: ${request.renter?.full_name}` : `Owner: ${request.owner?.full_name}`}
        </p>
        {request.message && (
          <p className="text-sm bg-neutral-50 border border-neutral-200 rounded-xl p-3 mt-3">
            &ldquo;{request.message}&rdquo;
          </p>
        )}
      </div>

      {isOwner && request.status === "pending" && (
        <OwnerActions requestId={request.id} />
      )}

      {/* The owner already has Accept/Decline while pending, so cancellation
          here is only offered to the renter -- once the request has moved
          past pending, either party can call it off. */}
      {((request.status === "pending" && !isOwner) ||
        ["accepted", "agreement_signed"].includes(request.status)) && (
        <CancelRequestButton requestId={request.id} />
      )}

      {["accepted", "agreement_signed", "active", "completed"].includes(request.status) && (
        <AgreementPanel
          requestId={request.id}
          agreement={agreement ?? null}
          isOwner={isOwner}
          currentUserName={isOwner ? request.owner?.full_name : request.renter?.full_name}
          bothSigned={!!(agreement?.owner_signed_at && agreement?.renter_signed_at)}
        />
      )}

      {["accepted", "agreement_signed", "active", "completed"].includes(request.status) && (
        <RentalAmountNotice
          totalAmount={Number(request.total_amount)}
          depositAmount={Number(request.deposit_amount)}
        />
      )}

      {isOwner && request.status === "agreement_signed" && (
        <ConfirmHandoverButton requestId={request.id} />
      )}

      {request.status === "active" && (
        <CompleteRentalButton requestId={request.id} />
      )}

      {request.status === "completed" && (
        <ReviewPanel
          requestId={request.id}
          revieweeId={isOwner ? request.renter_id : request.owner_id}
          revieweeName={isOwner ? request.renter?.full_name : request.owner?.full_name}
          alreadyReviewed={!!existingReview}
        />
      )}

      <ChatWindow requestId={request.id} currentUserId={user.id} initialMessages={messages ?? []} />
    </div>
  );
}
