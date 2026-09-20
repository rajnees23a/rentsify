import Razorpay from "razorpay";

export function getRazorpayClient() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
}

// Razorpay expects amounts in the smallest currency unit (paise for INR).
export function toPaise(rupees: number) {
  return Math.round(rupees * 100);
}
