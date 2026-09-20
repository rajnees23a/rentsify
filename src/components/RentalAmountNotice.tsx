// Replaces the old PaymentPanel. Rentsify does not collect rental payment,
// commission, or security deposits at launch -- the renter and owner
// arrange payment and any deposit directly between themselves. This
// component only displays the server-calculated amount for reference; it
// never charges anything and never claims Rentsify holds or guarantees the
// money.
interface Props {
  totalAmount: number;
  depositAmount: number;
}

export default function RentalAmountNotice({ totalAmount, depositAmount }: Props) {
  return (
    <div className="card p-4">
      <h3 className="text-sm font-medium">Rental amount</h3>
      <p className="text-sm text-neutral-700 mt-1">
        ₹{totalAmount.toLocaleString("en-IN")} total
        {depositAmount > 0 ? ` + ₹${depositAmount.toLocaleString("en-IN")} deposit` : ""}
      </p>
      <p className="text-xs text-neutral-500 mt-2">
        Rentsify doesn&apos;t collect this payment. Pay the owner and arrange any deposit directly
        between yourselves — Rentsify does not guarantee this private transaction.
      </p>
    </div>
  );
}
