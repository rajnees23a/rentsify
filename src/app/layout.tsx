import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Caveat } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";

// Display/body font -- a warm, rounded-but-confident geometric sans, distinct
// from the generic Tailwind-default look. Loaded via next/font so it's
// self-hosted at build time (no external request at runtime, no layout
// shift).
const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600", "700", "800"],
});

// Used ONLY for the small hand-drawn-style annotations in the hero (see
// HomeHero) -- never for real UI copy or body text.
const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "Rentsify — Rent anything, nearby",
  description: "Peer-to-peer rental marketplace for everyday items across India.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${hand.variable}`}>
      <body className="font-display">
        <Navbar />
        <main className="min-h-screen pb-16 sm:pb-0">{children}</main>
        <Footer />
        <BottomNav />
      </body>
    </html>
  );
}
