import { handle, parseBody } from "@/lib/api";
import { SOLAR_ASSUMPTIONS, estimateSolar } from "@/lib/calculations/solar";
import { solarSchema } from "@/lib/validation";
import { DEFAULT_PLACE, isTamilNaduPin, placeForPincode } from "@/lib/weather/places";
import { pvgisYield } from "@/services/pvgis";

/**
 * Stateless estimate: nothing is stored, so it works for visitors who have not onboarded. The yield comes from
 * PVGIS for the roof's own spot (from the map), else the PIN code's town, else Chennai.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { lat, lon, pincode, ...input } = await parseBody(request, solarSchema);
    const town = pincode ? placeForPincode(pincode) : null;
    const spot = lat !== undefined && lon !== undefined ? { latitude: lat, longitude: lon, city: "your roof" } : town ?? DEFAULT_PLACE;
    const solarYield = await pvgisYield(spot.latitude, spot.longitude, spot.city);
    const estimate = estimateSolar({ ...input, solarYield: solarYield ?? undefined, tamilNadu: pincode ? isTamilNaduPin(pincode) : true });
    return { estimate, assumptions: SOLAR_ASSUMPTIONS, yieldFrom: solarYield ? "pvgis" : "fallback" };
  });
}
