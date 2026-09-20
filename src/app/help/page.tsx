export default function HelpPage() {
  const faqs = [
    {
      q: "How does renting work?",
      a: "Browse listings, pick your dates, and send a request. Once the owner accepts, you both sign a digital agreement in-app, then arrange payment, deposit, and pickup or delivery directly with each other. Coordinate over chat.",
    },
    {
      q: "How do I list an item?",
      a: "Sign up, click \"List an item\", add photos, a price, and your city. Your listing goes live immediately.",
    },
    {
      q: "Does Rentsify handle payment or deposits?",
      a: "Not at launch. Rentsify shows you the calculated rental amount, but payment and any security deposit are arranged directly between you and the other party. Rentsify doesn't collect, hold, or refund money, and can't guarantee that private transaction.",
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
