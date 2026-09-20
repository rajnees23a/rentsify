import Razorpay from "razorpay";
import { requireEnv } from "@/lib/env";

export function getRazorpayClient() {
  return new Razorpay({
    key_id: requireEnv("RAZORPAY_KEY_ID"),
    key_secret: requireEnv("RAZORPAY_KEY_SECRET"),
  });
}

// Razorpay expects amounts in the smallest currency unit (paise for INR).
export function toPaise(rupees: number) {
  return Math.round(rupees * 100);
}
