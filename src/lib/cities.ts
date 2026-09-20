// Centralized Indian city dataset for the homepage's city picker.
//
// There is no `cities` table in the schema -- city is just a free-text
// column on `listings` (see src/app/page.tsx). That's fine for filtering
// results, but it means the *only* cities a picker built purely from listing
// data would ever offer are ones that already have a listing, which defeats
// the point of a "browse by city" selector on a marketplace that's supposed
// to expand to new cities over time. So this is a small, maintainable,
// single source of truth for "cities we let people search by" -- a curated
// list of major Indian cities -- and the homepage merges in any real listing
// cities that aren't already on it (so a real listing's city is never
// missing from the picker, even before this list is updated).
export const INDIAN_CITIES: string[] = [
  "Agra",
  "Ahmedabad",
  "Ajmer",
  "Aligarh",
  "Amritsar",
  "Aurangabad",
  "Bengaluru",
  "Bhavnagar",
  "Bhopal",
  "Bhubaneswar",
  "Bikaner",
  "Chandigarh",
  "Chennai",
  "Coimbatore",
  "Dehradun",
  "Delhi",
  "Dhanbad",
  "Faridabad",
  "Ghaziabad",
  "Goa",
  "Gorakhpur",
  "Guntur",
  "Gurugram",
  "Guwahati",
  "Gwalior",
  "Hubballi",
  "Hyderabad",
  "Indore",
  "Jabalpur",
  "Jaipur",
  "Jalandhar",
  "Jammu",
  "Jamshedpur",
  "Jodhpur",
  "Kanpur",
  "Kochi",
  "Kolkata",
  "Kota",
  "Lucknow",
  "Ludhiana",
  "Madurai",
  "Mangaluru",
  "Meerut",
  "Mumbai",
  "Mysuru",
  "Nagpur",
  "Nashik",
  "Navi Mumbai",
  "Noida",
  "Patna",
  "Prayagraj",
  "Puducherry",
  "Pune",
  "Raipur",
  "Rajkot",
  "Ranchi",
  "Rourkela",
  "Salem",
  "Shimla",
  "Siliguri",
  "Solapur",
  "Srinagar",
  "Surat",
  "Thane",
  "Thiruvananthapuram",
  "Tiruchirappalli",
  "Udaipur",
  "Vadodara",
  "Varanasi",
  "Vijayawada",
  "Visakhapatnam",
  "Warangal",
];

// Merge in any real listing cities not already covered, so genuine data is
// never hidden from the picker while the curated list catches up.
export function mergeCityLists(realCities: string[]): string[] {
  return Array.from(new Set([...INDIAN_CITIES, ...realCities.filter(Boolean)])).sort((a, b) =>
    a.localeCompare(b)
  );
}
