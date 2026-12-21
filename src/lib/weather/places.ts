export interface Place {
  city: string;
  latitude: number;
  longitude: number;
}

/**
 * Tamil Nadu PIN prefixes (first three digits, India Post's Tamil Nadu circle, 600-643) with the approximate
 * centre of the main town for each. A forecast or solar yield at town level is accurate enough for household
 * planning; it is not a measurement at the user's own roof. 605 also covers Puducherry.
 */
export const TN_PLACES: Record<string, Place & { district: string }> = {
  "600": { district: "Chennai", city: "Chennai", latitude: 13.08, longitude: 80.27 },
  "601": { district: "Tiruvallur (Ponneri)", city: "Ponneri", latitude: 13.34, longitude: 80.19 },
  "602": { district: "Tiruvallur", city: "Tiruvallur", latitude: 13.14, longitude: 79.91 },
  "603": { district: "Chengalpattu", city: "Chengalpattu", latitude: 12.69, longitude: 79.98 },
  "604": { district: "Villupuram (Tindivanam)", city: "Tindivanam", latitude: 12.23, longitude: 79.65 },
  "605": { district: "Villupuram / Puducherry", city: "Villupuram", latitude: 11.94, longitude: 79.49 },
  "606": { district: "Tiruvannamalai / Kallakurichi", city: "Tiruvannamalai", latitude: 12.23, longitude: 79.07 },
  "607": { district: "Cuddalore", city: "Cuddalore", latitude: 11.75, longitude: 79.75 },
  "608": { district: "Cuddalore (Chidambaram)", city: "Chidambaram", latitude: 11.4, longitude: 79.69 },
  "609": { district: "Mayiladuthurai", city: "Mayiladuthurai", latitude: 11.1, longitude: 79.65 },
  "610": { district: "Tiruvarur", city: "Tiruvarur", latitude: 10.77, longitude: 79.64 },
  "611": { district: "Nagapattinam", city: "Nagapattinam", latitude: 10.77, longitude: 79.84 },
  "612": { district: "Thanjavur (Kumbakonam)", city: "Kumbakonam", latitude: 10.96, longitude: 79.39 },
  "613": { district: "Thanjavur", city: "Thanjavur", latitude: 10.79, longitude: 79.14 },
  "614": { district: "Thanjavur (Pattukkottai)", city: "Pattukkottai", latitude: 10.43, longitude: 79.32 },
  "620": { district: "Tiruchirappalli", city: "Tiruchirappalli", latitude: 10.79, longitude: 78.7 },
  "621": { district: "Perambalur / Ariyalur", city: "Perambalur", latitude: 11.23, longitude: 78.88 },
  "622": { district: "Pudukkottai", city: "Pudukkottai", latitude: 10.38, longitude: 78.82 },
  "623": { district: "Ramanathapuram", city: "Ramanathapuram", latitude: 9.37, longitude: 78.83 },
  "624": { district: "Dindigul", city: "Dindigul", latitude: 10.36, longitude: 77.98 },
  "625": { district: "Madurai", city: "Madurai", latitude: 9.93, longitude: 78.12 },
  "626": { district: "Virudhunagar", city: "Virudhunagar", latitude: 9.58, longitude: 77.96 },
  "627": { district: "Tirunelveli / Tenkasi", city: "Tirunelveli", latitude: 8.71, longitude: 77.76 },
  "628": { district: "Thoothukudi", city: "Thoothukudi", latitude: 8.76, longitude: 78.13 },
  "629": { district: "Kanyakumari", city: "Nagercoil", latitude: 8.18, longitude: 77.41 },
  "630": { district: "Sivaganga", city: "Karaikudi", latitude: 10.07, longitude: 78.78 },
  "631": { district: "Kanchipuram / Ranipet", city: "Kanchipuram", latitude: 12.83, longitude: 79.7 },
  "632": { district: "Vellore", city: "Vellore", latitude: 12.92, longitude: 79.13 },
  "635": { district: "Krishnagiri / Tirupattur", city: "Krishnagiri", latitude: 12.52, longitude: 78.21 },
  "636": { district: "Salem / Dharmapuri", city: "Salem", latitude: 11.66, longitude: 78.15 },
  "637": { district: "Namakkal", city: "Namakkal", latitude: 11.22, longitude: 78.17 },
  "638": { district: "Erode", city: "Erode", latitude: 11.34, longitude: 77.72 },
  "639": { district: "Karur", city: "Karur", latitude: 10.96, longitude: 78.08 },
  "641": { district: "Coimbatore / Tiruppur", city: "Coimbatore", latitude: 11.02, longitude: 76.96 },
  "642": { district: "Coimbatore (Pollachi)", city: "Pollachi", latitude: 10.66, longitude: 77.01 },
  "643": { district: "The Nilgiris", city: "Udhagamandalam", latitude: 11.41, longitude: 76.7 },
};

/** Where the app starts when it knows nothing about the household: Chennai. */
export const DEFAULT_PLACE: Place = { city: "Chennai", latitude: 13.08, longitude: 80.27 };

/** Null for PIN codes outside Tamil Nadu, where the app has no town location. */
export function placeForPincode(pincode: string): Place | null {
  const p = TN_PLACES[pincode.trim().slice(0, 3)];
  return p ? { city: p.city, latitude: p.latitude, longitude: p.longitude } : null;
}

export const isTamilNaduPin = (pincode: string) => Boolean(TN_PLACES[pincode.trim().slice(0, 3)]);
