import {
  type Coordinates,
  EARTH_RADIUS_KM,
  isValidCoordinates,
  normalizeBearing,
  normalizeLongitude,
  toDegrees,
  toRadians,
} from './geo';

export const KAABA: Readonly<Coordinates> = Object.freeze({ lat: 21.422487, lon: 39.826206 });

/** Inside this radius the point is on the Ka'bah itself, so no direction exists. */
const COINCIDENT_KM = 0.02;
/** Inside this radius a small error in the coordinates turns the bearing visibly. */
const NEARBY_KM = 25;
/** Beyond this distance (150° of arc) the Earth's flattening shifts the bearing by over 0.4°. */
const NEAR_ANTIPODE_KM = toRadians(150) * EARTH_RADIUS_KM;
const POLE_LATITUDE = 90 - 1e-6;

/**
 * Initial great-circle bearing (forward azimuth) from `from` to `to`, in
 * degrees clockwise from true north, in [0, 360).
 *
 *   θ = atan2( sin Δλ · cos φ2 ,  cos φ1 · sin φ2 − sin φ1 · cos φ2 · cos Δλ )
 *
 * The second argument is evaluated in the equivalent form
 *   sin(φ2 − φ1) + 2 · sin φ1 · cos φ2 · sin²(Δλ / 2)
 * because the textbook form subtracts two nearly equal numbers when the points
 * are close together, which loses digits right where the bearing is sensitive.
 */
export function initialBearing(from: Coordinates, to: Coordinates): number {
  const φ1 = toRadians(from.lat);
  const φ2 = toRadians(to.lat);
  const Δφ = toRadians(to.lat - from.lat);
  const Δλ = toRadians(normalizeLongitude(to.lon - from.lon));
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.sin(Δφ) + 2 * Math.sin(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return normalizeBearing(toDegrees(Math.atan2(y, x)));
}

/** Angle between two points seen from the Earth's centre, in radians (haversine). */
export function centralAngle(a: Coordinates, b: Coordinates): number {
  const sinLat = Math.sin(toRadians(b.lat - a.lat) / 2);
  const sinLon = Math.sin(toRadians(b.lon - a.lon) / 2);
  const h = sinLat ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * sinLon ** 2;
  return 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export const distanceKm = (a: Coordinates, b: Coordinates) => centralAngle(a, b) * EARTH_RADIUS_KM;

/** The point reached by travelling `angle` radians from `start` on `bearing`. */
export function destination(start: Coordinates, bearing: number, angle: number): Coordinates {
  const φ1 = toRadians(start.lat);
  const θ = toRadians(bearing);
  const sinφ2 = Math.sin(φ1) * Math.cos(angle) + Math.cos(φ1) * Math.sin(angle) * Math.cos(θ);
  const y = Math.sin(θ) * Math.sin(angle) * Math.cos(φ1);
  const x = Math.cos(angle) - Math.sin(φ1) * sinφ2;
  return {
    lat: toDegrees(Math.asin(Math.min(1, Math.max(-1, sinφ2)))),
    lon: normalizeLongitude(start.lon + toDegrees(Math.atan2(y, x))),
  };
}

/** Direction of travel, in degrees, after `fraction` (0 to 1) of the route to the Ka'bah. */
export function headingAlongRoute(start: Coordinates, fraction: number): number {
  // At the end no direction to the destination is left, so look back and reverse.
  if (fraction >= 1) return normalizeBearing(initialBearing(KAABA, start) + 180);
  const angle = centralAngle(start, KAABA) * Math.max(0, fraction);
  return initialBearing(destination(start, initialBearing(start, KAABA), angle), KAABA);
}

/**
 * The one compass heading that, held all the way, also arrives (a rhumb line).
 * It is a different and longer path. Shown for comparison only: not the Qibla.
 */
export function rhumbBearing(from: Coordinates, to: Coordinates): number {
  const isometric = (lat: number) => Math.asinh(Math.tan(toRadians(lat)));
  const Δλ = toRadians(normalizeLongitude(to.lon - from.lon));
  return normalizeBearing(toDegrees(Math.atan2(Δλ, isometric(to.lat) - isometric(from.lat))));
}

/**
 * - `exact`:    the ordinary case
 * - `nearby`:   a real bearing, but sensitive to the exact starting point
 * - `near-antipode`: likewise, close to the point opposite the Ka'bah
 * - `pole`:     every direction is south (or north), so the bearing is only
 *               meaningful relative to the meridian of the given longitude
 * - `at-kaaba`: no direction, the point is on the Ka'bah
 * - `antipode`: no single direction, every great circle leads there
 */
export type QiblaKind = 'exact' | 'nearby' | 'near-antipode' | 'pole' | 'at-kaaba' | 'antipode';

export interface QiblaResult {
  kind: QiblaKind;
  /** Degrees clockwise from true north, or null where no direction exists. */
  bearing: number | null;
  distanceKm: number;
  /** Heading on arrival in Makkah, or null where no direction exists. */
  finalBearing: number | null;
  rhumbBearing: number | null;
}

export function calculateQibla(from: Coordinates): QiblaResult {
  if (!isValidCoordinates(from)) {
    throw new RangeError('Latitude must be within ±90° and longitude within ±180°.');
  }
  const distance = distanceKm(from, KAABA);
  const halfway = Math.PI * EARTH_RADIUS_KM;

  if (distance < COINCIDENT_KM || halfway - distance < COINCIDENT_KM) {
    return {
      kind: distance < COINCIDENT_KM ? 'at-kaaba' : 'antipode',
      bearing: null,
      distanceKm: distance,
      finalBearing: null,
      rhumbBearing: null,
    };
  }
  const atPole = Math.abs(from.lat) >= POLE_LATITUDE;
  let kind: QiblaKind = 'exact';
  if (atPole) kind = 'pole';
  else if (distance < NEARBY_KM) kind = 'nearby';
  else if (distance > NEAR_ANTIPODE_KM) kind = 'near-antipode';

  return {
    kind,
    bearing: initialBearing(from, KAABA),
    distanceKm: distance,
    finalBearing: headingAlongRoute(from, 1),
    rhumbBearing: atPole ? null : rhumbBearing(from, KAABA),
  };
}
