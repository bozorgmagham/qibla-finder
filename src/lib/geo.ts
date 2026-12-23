/** A point on Earth in decimal degrees. North and east are positive. */
export interface Coordinates {
  lat: number;
  lon: number;
}

export const DEG = Math.PI / 180;

/** Mean Earth radius (IUGG R1), in kilometres. */
export const EARTH_RADIUS_KM = 6371.0088;

export const toRadians = (degrees: number) => degrees * DEG;
export const toDegrees = (radians: number) => radians / DEG;

/** Wraps any angle into [0, 360). */
export function normalizeBearing(degrees: number): number {
  const wrapped = ((degrees % 360) + 360) % 360;
  // A tiny negative input such as -1e-15 rounds up to exactly 360 above.
  // Adding 0 turns -0 into 0.
  return wrapped >= 360 ? 0 : wrapped + 0;
}

/** Wraps a longitude, or a difference of longitudes, into [-180, 180). */
export function normalizeLongitude(degrees: number): number {
  return normalizeBearing(degrees + 180) - 180;
}

/** Signed shortest turn from one bearing to another, in [-180, 180). */
export const shortestTurn = (from: number, to: number) => normalizeLongitude(to - from);

export function isValidCoordinates({ lat, lon }: Coordinates): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
