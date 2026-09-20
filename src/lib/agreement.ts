import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { RentalRequest, Listing, Profile, Agreement } from "@/types/database";

interface AgreementData {
  request: RentalRequest;
  listing: Listing;
  owner: Profile;
  renter: Profile;
  agreement?: Pick<
    Agreement,
    "owner_signed_at" | "owner_signed_name" | "renter_signed_at" | "renter_signed_name"
  >;
}

// Generates a plain-language digital rental agreement as a PDF.
// This is an in-app "click to sign" agreement (typed name + timestamp + IP,
// recorded server-side) — a lightweight e-signature, not a legally certified
// signature scheme like Aadhaar eSign/DSC. Good enough to document the terms
// both parties agreed to; swap in a licensed e-sign provider before relying
// on this for anything with real legal weight.
export async function generateAgreementPdf(data: AgreementData): Promise<Uint8Array> {
  const { request, listing, owner, renter, agreement } = data;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 800;
  const marginX = 50;
  const lineHeight = 18;

  const draw = (text: string, opts: { bold?: boolean; size?: number; gap?: number } = {}) => {
    page.drawText(text, {
      x: marginX,
      y,
      size: opts.size ?? 11,
      font: opts.bold ? boldFont : font,
      color: rgb(0.1, 0.1, 0.1),
      maxWidth: 495,
    });
    y -= opts.gap ?? lineHeight;
  };

  draw("Rental Agreement", { bold: true, size: 20, gap: 30 });
  draw(`Agreement Reference: ${request.id}`, { size: 9, gap: 22 });

  draw("Parties", { bold: true, size: 13, gap: 20 });
  draw(`Owner: ${owner.full_name}${owner.phone ? " (" + owner.phone + ")" : ""}`);
  draw(`Renter: ${renter.full_name}${renter.phone ? " (" + renter.phone + ")" : ""}`, {
    gap: 26,
  });

  draw("Item", { bold: true, size: 13, gap: 20 });
  draw(`${listing.title}`);
  draw(`Location: ${listing.city}${listing.area ? ", " + listing.area : ""}`, { gap: 26 });

  draw("Rental Terms", { bold: true, size: 13, gap: 20 });
  draw(`Rental period: ${request.start_date} to ${request.end_date}`);
  draw(`Rental price: Rs. ${request.total_amount.toFixed(2)}`);
  draw(`Security deposit: Rs. ${request.deposit_amount.toFixed(2)}`, { gap: 26 });

  draw("Terms & Conditions", { bold: true, size: 13, gap: 20 });
  const terms = [
    "1. The renter agrees to return the item in the same condition as received,",
    "   normal wear and tear excepted, by the end date above.",
    "2. The security deposit will be refunded within 3 business days of the item",
    "   being returned in good condition, less any deductions for damage or loss.",
    "3. The owner confirms the item is in working condition as described in the",
    "   listing at the time of handover.",
    "4. Both parties are responsible for arranging pickup/delivery and agree to",
    "   the handover method discussed in chat.",
    "5. Any disputes will first be handled directly between the parties, and may",
    "   be escalated through the platform's support channel.",
  ];
  terms.forEach((line) => draw(line, { size: 10, gap: 14 }));
  y -= 14;

  draw("Signatures", { bold: true, size: 13, gap: 22 });
  draw(
    `Owner: ${
      agreement?.owner_signed_name
        ? `${agreement.owner_signed_name} — signed ${new Date(
            agreement.owner_signed_at!
          ).toLocaleString("en-IN")}`
        : "Not yet signed"
    }`,
    { gap: 16 }
  );
  draw(
    `Renter: ${
      agreement?.renter_signed_name
        ? `${agreement.renter_signed_name} — signed ${new Date(
            agreement.renter_signed_at!
          ).toLocaleString("en-IN")}`
        : "Not yet signed"
    }`,
    { gap: 26 }
  );

  page.drawText(
    "Generated electronically. This document records the terms both parties accepted in-app.",
    { x: marginX, y: 40, size: 8, font, color: rgb(0.5, 0.5, 0.5) }
  );

  return pdfDoc.save();
}
