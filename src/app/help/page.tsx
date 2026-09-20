export default function HelpPage() {
  const faqs = [
    {
      q: "How does renting work?",
      a: "Browse listings, pick your dates, and send a request. Once the owner accepts, you both sign a digital agreement in-app and then pay securely. Coordinate pickup or delivery over chat.",
    },
    {
      q: "How do I list an item?",
      a: "Sign up, click \"List an item\", add photos, a price, and your city. Your listing goes live immediately.",
    },
    {
      q: "Is my money protected?",
      a: "Payments are processed securely through Razorpay. Security deposits are refunded after the item is returned in good condition.",
    },
    {
      q: "What if there's a dispute?",
      a: "Start by messaging the other party directly. If you can't resolve it, contact support with your request ID.",
    },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <h1 className="text-2xl font-semibold mb-8">Help Center</h1>
      <div className="space-y-6">
        {faqs.map((f) => (
          <div key={f.q}>
            <h2 className="font-medium text-sm">{f.q}</h2>
            <p className="text-sm text-neutral-600 mt-1">{f.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
