export type PriceUnit = "hour" | "day" | "week" | "month";

// Launch business model: Rentsify does not process rental payments, so
// there is deliberately no "paid" status. See src/lib/requestStateMachine.ts
// for the full transition table this type must stay in sync with.
export type RequestStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "agreement_signed"
  | "active"
  | "completed"
  | "cancelled";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  is_phone_verified: boolean;
  is_id_verified: boolean;
  trust_score: number;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface Listing {
  id: string;
  owner_id: string;
  category_id: number;
  title: string;
  description: string;
  price_amount: number;
  price_unit: PriceUnit;
  deposit_amount: number;
  city: string;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  delivery_available: boolean;
  delivery_radius_km: number | null;
  status: "active" | "paused" | "deleted";
  created_at: string;
  updated_at: string;
}

export interface ListingPhoto {
  id: string;
  listing_id: string;
  url: string;
  sort_order: number;
}

export interface ListingWithDetails extends Listing {
  photos: ListingPhoto[];
  owner: Pick<Profile, "id" | "full_name" | "avatar_url" | "trust_score" | "is_id_verified">;
  category: Category;
}

export interface RentalRequest {
  id: string;
  listing_id: string;
  renter_id: string;
  owner_id: string;
  start_date: string;
  end_date: string;
  total_amount: number;
  deposit_amount: number;
  status: RequestStatus;
  message: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  request_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export interface Agreement {
  id: string;
  request_id: string;
  pdf_url: string | null;
  owner_signed_at: string | null;
  owner_signed_name: string | null;
  renter_signed_at: string | null;
  renter_signed_name: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  request_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}
