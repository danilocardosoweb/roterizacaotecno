import { SearchResult } from "@/types/route";

const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";

export async function searchAddress(query: string): Promise<SearchResult[]> {
  if (!query || query.length < 3) return [];

  try {
    const response = await fetch(
      `${NOMINATIM_BASE_URL}/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=5`,
      {
        headers: {
          "User-Agent": "RoutePlannerApp/1.0",
        },
      }
    );

    if (!response.ok) {
      throw new Error("Failed to search address");
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Nominatim search error:", error);
    return [];
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const response = await fetch(
      `${NOMINATIM_BASE_URL}/reverse?lat=${lat}&lon=${lon}&format=json`,
      {
        headers: {
          "User-Agent": "RoutePlannerApp/1.0",
        },
      }
    );

    if (!response.ok) {
      throw new Error("Failed to reverse geocode");
    }

    const data = await response.json();
    return data.display_name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  } catch (error) {
    console.error("Reverse geocode error:", error);
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  }
}
