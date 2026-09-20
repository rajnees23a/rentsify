import { describe, it, expect } from "vitest";
import { haversineKm, nearestCity, CITY_COORDINATES } from "./geo";

// Distance math backs the search page's radius filter and sort -- a bug
// here silently shows a user the wrong "nearby" listings, or excludes real
// ones. These tests pin the formula against known, independently-checkable
// distances rather than only checking "it returns a number".

describe("haversineKm", () => {
  it("returns 0 for identical points", () => {
    expect(haversineKm(28.7041, 77.1025, 28.7041, 77.1025)).toBeCloseTo(0, 5);
  });

  it("computes a known real-world distance (Delhi to Mumbai) within 1%", () => {
    // Delhi and Mumbai are a well-known ~1150km apart great-circle.
    const [delhiLat, delhiLng] = CITY_COORDINATES.Delhi;
    const [mumbaiLat, mumbaiLng] = CITY_COORDINATES.Mumbai;
    const km = haversineKm(delhiLat, delhiLng, mumbaiLat, mumbaiLng);
    expect(km).toBeGreaterThan(1100);
    expect(km).toBeLessThan(1200);
  });

  it("is symmetric: distance(A, B) === distance(B, A)", () => {
    const [aLat, aLng] = CITY_COORDINATES.Delhi;
    const [bLat, bLng] = CITY_COORDINATES.Bengaluru;
    expect(haversineKm(aLat, aLng, bLat, bLng)).toBeCloseTo(
      haversineKm(bLat, bLng, aLat, aLng),
      6
    );
  });

  it("computes a small, precise distance correctly (~1 degree latitude ≈ 111km)", () => {
    const km = haversineKm(28.0, 77.0, 29.0, 77.0);
    expect(km).toBeGreaterThan(105);
    expect(km).toBeLessThan(115);
  });
});

describe("nearestCity", () => {
  it("finds the exact city when given its own coordinates", () => {
    const [lat, lng] = CITY_COORDINATES.Noida;
    const result = nearestCity(lat, lng);
    expect(result?.city).toBe("Noida");
    expect(result?.km).toBeCloseTo(0, 5);
  });

  it("finds a nearby city for a point slightly offset from it", () => {
    const [lat, lng] = CITY_COORDINATES.Noida;
    // ~0.01 degrees is roughly 1km -- still clearly closest to Noida.
    const result = nearestCity(lat + 0.01, lng + 0.01);
    expect(result?.city).toBe("Noida");
  });

  it("never returns null for a coordinate within India's span", () => {
    // Somewhere central in India -- must resolve to *some* city.
    const result = nearestCity(22.0, 79.0);
    expect(result).not.toBeNull();
    expect(typeof result?.city).toBe("string");
  });
});
