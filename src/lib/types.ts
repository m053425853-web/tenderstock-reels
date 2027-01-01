export type ListingType = "stock" | "tender" | "group" | "auction";
export type Variant = { us?: string; eu?: string; size?: string; qty: number; upc?: string };
export type Specs = { style?: string; color?: string; composition?: string; origin?: string; unit_price?: number };
export type Listing = {
  id: string; type: ListingType; status: string; company_id: string | null; category: string | null; title: string; description: string | null;
  language: string; country_code: string; city: string | null; location: string | null; media: string[]; price: number | null; currency: string | null;
  quantity: number | null; unit: string | null; urgency: string; urgency_reason: string | null; import_targets: string[]; deadline: string | null;
  publisher: string | null; source: string | null; source_url: string | null; created_at: string;
  t_title?: string | null; t_description?: string | null; company_name?: string | null; is_verified?: boolean | null; logo_url?: string | null;
  target_quantity?: number | null; current_quantity?: number | null; participants_count?: number | null; join_deadline?: string | null;
  bidding_open?: boolean | null; stream?: string | null; kashrut?: string | null; reference_unit_price?: number | null;
  specs?: Specs; variants?: Variant[]; start_price?: number | null; min_increment?: number | null; current_price?: number | null; bids_count?: number | null;
  ends_at?: string | null; deposit_amount?: number | null; seller_terms?: string | null; closed_at?: string | null;
};
export type Category = { slug: string; names: Record<string, string>; auction: boolean };
export type Company = {
  id: string; name: string; kind: "supplier" | "institution" | "company" | "private"; country_code: string; city: string | null; website: string | null; categories: string[];
  countries: string[]; capabilities: string | null; certifications: string[]; logo_url: string | null; is_verified: boolean; verification_requested: boolean;
};
export type Profile = { id: string; display_name: string | null; phone: string | null; role: "supplier" | "buyer" | "admin"; locale: string; link_code: string; telegram_chat_id: string | null };
export type Prefs = { types: string[]; categories: string[]; countries: string[]; channels: string[]; price_min: number | null; price_max: number | null; currency: string };
export const isVideo = (url: string) => /\.(mp4|webm|mov)(\?|$)/i.test(url);
