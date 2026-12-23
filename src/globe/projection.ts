import { Vector3 } from 'three';
import { type Coordinates, toRadians } from '../lib/geo';
import { centralAngle, destination, initialBearing } from '../lib/qibla';

/**
 * Position on the globe: +Y is the north pole and +X is 0° N 0° E, which is
 * where three.js puts the middle of an equirectangular texture.
 */
export function toVector({ lat, lon }: Coordinates, radius = 1): Vector3 {
  const φ = toRadians(lat);
  const λ = toRadians(lon);
  return new Vector3(Math.cos(φ) * Math.cos(λ), Math.sin(φ), -Math.cos(φ) * Math.sin(λ)).multiplyScalar(radius);
}

/** Points along the great circle, starting on the calculated bearing. */
export function greatCircle(from: Coordinates, to: Coordinates, steps = 256): Coordinates[] {
  const bearing = initialBearing(from, to);
  const angle = centralAngle(from, to);
  return Array.from({ length: steps + 1 }, (_, i) =>
    i === 0 ? from : i === steps ? to : destination(from, bearing, (angle * i) / steps),
  );
}
