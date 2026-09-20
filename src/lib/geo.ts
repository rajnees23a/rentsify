// Geo utilities for the marketplace feed's distance filter/sort.
//
// Two things live here:
//
// 1. A Haversine great-circle distance calculator. This is the actual
//    geographic math the brief asks for -- no PostGIS/earthdistance
//    extension is set up in this project, and the dataset is small enough
//    (checked live: the whole `listings` table) that computing this in JS
//    after the Supabase query, rather than in SQL, is the honest
//    "don't overbuild" choice for now. If the catalog grows large enough
//    for this to matter, the same formula belongs in a SQL function/RPC
//    instead -- the call site (src/app/search/page.tsx) is written so that
//    swap wouldn't change anything else.
//
// 2. A small, static table of real city-center coordinates for the cities
//    in INDIAN_CITIES (src/lib/cities.ts). There is no `cities` table in
//    the schema and no geocoding API configured in this project (checked
//    .env.example and package.json -- no Google Maps/Mapbox key or
//    dependency), so there's nothing to look this up from at runtime. These
//    are genuine, publicly known city-center coordinates -- the same kind
//    of static reference data INDIAN_CITIES itself already is -- used only
//    as an approximate reference point when someone filters by a manually
//    selected city rather than their live location. This is explicitly
//    different from a listing's own precise coordinates: a city-center
//    point is clearly an approximation, never presented as "your location".
export const CITY_COORDINATES: Record<string, [lat: number, lng: number]> = {
  Agra: [27.1767, 78.0081],
  Ahmedabad: [23.0225, 72.5714],
  Ajmer: [26.4499, 74.6399],
  Aligarh: [27.8974, 78.088],
  Amritsar: [31.634, 74.8723],
  Aurangabad: [19.8762, 75.3433],
  Bengaluru: [12.9716, 77.5946],
  Bhavnagar: [21.7645, 72.1519],
  Bhopal: [23.2599, 77.4126],
  Bhubaneswar: [20.2961, 85.8245],
  Bikaner: [28.0229, 73.3119],
  Chandigarh: [30.7333, 76.7794],
  Chennai: [13.0827, 80.2707],
  Coimbatore: [11.0168, 76.9558],
  Dehradun: [30.3165, 78.0322],
  Delhi: [28.7041, 77.1025],
  Dhanbad: [23.7957, 86.4304],
  Faridabad: [28.4089, 77.3178],
  Ghaziabad: [28.6692, 77.4538],
  Goa: [15.2993, 74.124],
  Gorakhpur: [26.7606, 83.3732],
  Guntur: [16.3067, 80.4365],
  Gurugram: [28.4595, 77.0266],
  Guwahati: [26.1445, 91.7362],
  Gwalior: [26.2183, 78.1828],
  Hubballi: [15.3647, 75.124],
  Hyderabad: [17.385, 78.4867],
  Indore: [22.7196, 75.8577],
  Jabalpur: [23.1815, 79.9864],
  Jaipur: [26.9124, 75.7873],
  Jalandhar: [31.326, 75.5762],
  Jammu: [32.7266, 74.857],
  Jamshedpur: [22.8046, 86.2029],
  Jodhpur: [26.2389, 73.0243],
  Kanpur: [26.4499, 80.3319],
  Kochi: [9.9312, 76.2673],
  Kolkata: [22.5726, 88.3639],
  Kota: [25.2138, 75.8648],
  Lucknow: [26.8467, 80.9462],
  Ludhiana: [30.901, 75.8573],
  Madurai: [9.9252, 78.1198],
  Mangaluru: [12.9141, 74.856],
  Meerut: [28.9845, 77.7064],
  Mumbai: [19.076, 72.8777],
  Mysuru: [12.2958, 76.6394],
  Nagpur: [21.1458, 79.0882],
  Nashik: [19.9975, 73.7898],
  "Navi Mumbai": [19.033, 73.0297],
  Noida: [28.5355, 77.391],
  Patna: [25.5941, 85.1376],
  Prayagraj: [25.4358, 81.8463],
  Puducherry: [11.9416, 79.8083],
  Pune: [18.5204, 73.8567],
  Raipur: [21.2514, 81.6296],
  Rajkot: [22.3039, 70.8022],
  Ranchi: [23.3441, 85.3096],
  Rourkela: [22.2604, 84.8536],
  Salem: [11.6643, 78.146],
  Shimla: [31.1048, 77.1734],
  Siliguri: [26.7271, 88.3953],
  Solapur: [17.6599, 75.9064],
  Srinagar: [34.0837, 74.7973],
  Surat: [21.1702, 72.8311],
  Thane: [19.2183, 72.9781],
  Thiruvananthapuram: [8.5241, 76.9366],
  Tiruchirappalli: [10.7905, 78.7047],
  Udaipur: [24.5854, 73.7125],
  Vadodara: [22.3072, 73.1812],
  Varanasi: [25.3176, 82.9739],
  Vijayawada: [16.5062, 80.648],
  Visakhapatnam: [17.6868, 83.2185],
  Warangal: [17.9689, 79.5941],
};

/** Great-circle distance between two lat/lng points, in kilometers. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius, km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Finds the nearest known city to a raw lat/lng, for turning a device
 * geolocation reading into a readable label (an honest stand-in for real
 * reverse geocoding, which would need a paid API this project doesn't have
 * configured -- see the comment above). Returns null if for some reason the
 * table is empty; in practice this always resolves to *some* city, since
 * India is fully covered by the list at city-scale granularity.
 */
export function nearestCity(lat: number, lng: number): { city: string; km: number } | null {
  let best: { city: string; km: number } | null = null;
  for (const [city, [cLat, cLng]] of Object.entries(CITY_COORDINATES)) {
    const km = haversineKm(lat, lng, cLat, cLng);
    if (!best || km < best.km) best = { city, km };
  }
  return best;
}

export const DISTANCE_OPTIONS = [1, 2, 5, 10, 20, 50] as const;
