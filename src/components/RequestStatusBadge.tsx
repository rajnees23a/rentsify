const LABELS: Record<string, { text: string; className: string }> = {
  pending: { text: "Pending", className: "bg-amber-50 text-amber-700" },
  accepted: { text: "Accepted", className: "bg-blue-50 text-blue-700" },
  declined: { text: "Declined", className: "bg-red-50 text-red-700" },
  agreement_signed: { text: "Agreement signed", className: "bg-indigo-50 text-indigo-700" },
  paid: { text: "Paid", className: "bg-brand-50 text-brand-700" },
  active: { text: "Active", className: "bg-brand-50 text-brand-700" },
  completed: { text: "Completed", className: "bg-neutral-100 text-neutral-700" },
  cancelled: { text: "Cancelled", className: "bg-neutral-100 text-neutral-500" },
};

export default function RequestStatusBadge({ status }: { status: string }) {
  const info = LABELS[status] ?? { text: status, className: "bg-neutral-100 text-neutral-700" };
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap ${info.className}`}>
      {info.text}
    </span>
  );
}
