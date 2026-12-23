import geodesic from 'geographiclib-geodesic';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { greatCircle, toVector } from '../src/globe/projection';
import { formatBearing } from '../src/lib/format';
import { normalizeBearing, shortestTurn, toDegrees, toRadians } from '../src/lib/geo';
import { calculateQibla, centralAngle, destination, headingAlongRoute, initialBearing, KAABA } from '../src/lib/qibla';

const CITIES: [string, number, number][] = [
  ['Seattle', 47.60621, -122.33207],
  ['New York', 40.71427, -74.00597],
  ['Mexico City', 19.42847, -99.12766],
  ['Anchorage', 61.21806, -149.90028],
  ['São Paulo', -23.5475, -46.63611],
  ['Ushuaia', -54.8, -68.3],
  ['London', 51.50853, -0.12574],
  ['Istanbul', 41.01384, 28.94966],
  ['Reykjavik', 64.13548, -21.89541],
  ['Longyearbyen', 78.22334, 15.64689],
  ['Tokyo', 35.6895, 139.69171],
  ['Jakarta', -6.21462, 106.84513],
  ['Karachi', 24.8608, 67.0104],
  ['Tashkent', 41.26465, 69.21627],
  ['Cairo', 30.06263, 31.24967],
  ['Lagos', 6.45407, 3.39467],
  ['Nairobi', -1.28333, 36.81667],
  ['Cape Town', -33.92584, 18.42322],
  ['Sydney', -33.86785, 151.20732],
  ['Perth', -31.95224, 115.8614],
  ['Auckland', -36.84853, 174.76349],
  ['Suva', -18.14161, 178.44149],
  ['Honolulu', 21.30694, -157.85833],
  ['Papeete', -17.53733, -149.5665],
  ['Jeddah', 21.49012, 39.18624],
  ['Madinah', 24.46861, 39.61417],
];
const at = ([, lat, lon]: [string, number, number]) => ({ lat, lon });
const difference = (a: number, b: number) => Math.abs(shortestTurn(a, b));

/** The same bearing by 3D vectors, sharing no formula with the application. */
function vectorBearing(from: { lat: number; lon: number }, to: { lat: number; lon: number }): number {
  const xyz = (lat: number, lon: number) => [
    Math.cos(toRadians(lat)) * Math.cos(toRadians(lon)),
    Math.cos(toRadians(lat)) * Math.sin(toRadians(lon)),
    Math.sin(toRadians(lat)),
  ];
  const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const λ = toRadians(from.lon);
  const north = xyz(from.lat + 90, from.lon);
  const target = xyz(to.lat, to.lon);
  return normalizeBearing(toDegrees(Math.atan2(dot(target, [-Math.sin(λ), Math.cos(λ), 0]), dot(target, north))));
}

/** Angle at the first point of the drawn route, clockwise from the drawn north. */
function drawnBearing(from: { lat: number; lon: number }): number {
  const [a, b] = greatCircle(from, KAABA).map((p) => toVector(p));
  const east = new Vector3(0, 1, 0).cross(a).normalize();
  const north = a.clone().cross(east);
  const step = b.clone().sub(a);
  return normalizeBearing(toDegrees(Math.atan2(step.dot(east), step.dot(north))));
}

describe('Qibla bearing', () => {
  it.each(CITIES)('%s: agrees with an independent vector solution', (...city) => {
    const { bearing } = calculateQibla(at(city));
    expect(bearing).toBeGreaterThanOrEqual(0);
    expect(bearing).toBeLessThan(360);
    expect(difference(bearing!, vectorBearing(at(city), KAABA))).toBeLessThan(1e-8);
  });

  it.each(CITIES)('%s: differs from the WGS84 ellipsoid only by the flattening', (...city) => {
    // The gap is under 0.24° / sin(distance), so it widens near the antipode.
    const limit = 0.24 / Math.sin(centralAngle(at(city), KAABA));
    const { azi1 } = geodesic.Geodesic.WGS84.Inverse(city[1], city[2], KAABA.lat, KAABA.lon) as { azi1: number };
    expect(difference(calculateQibla(at(city)).bearing!, azi1)).toBeLessThan(Math.max(limit, 0.24));
  });

  it.each(CITIES)('%s: the route on the globe leaves on the same bearing and arrives', (...city) => {
    const { bearing } = calculateQibla(at(city));
    expect(difference(drawnBearing(at(city)), bearing!)).toBeLessThan(1e-3);
    const end = destination(at(city), bearing!, centralAngle(at(city), KAABA));
    expect(centralAngle(end, KAABA)).toBeLessThan(1e-7);
  });

  it('gives the cardinal directions along the meridian of the Ka’bah', () => {
    expect(initialBearing({ lat: -10, lon: KAABA.lon }, KAABA)).toBeCloseTo(0, 10);
    expect(initialBearing({ lat: 60, lon: KAABA.lon }, KAABA)).toBeCloseTo(180, 10);
    expect(initialBearing({ lat: 0, lon: 0 }, { lat: 0, lon: 10 })).toBeCloseTo(90, 10);
    expect(initialBearing({ lat: 0, lon: 0 }, { lat: 0, lon: -10 })).toBeCloseTo(270, 10);
  });

  it('is continuous across the 0°/360° boundary and the date line', () => {
    const west = initialBearing({ lat: -10, lon: KAABA.lon - 0.001 }, KAABA);
    const east = initialBearing({ lat: -10, lon: KAABA.lon + 0.001 }, KAABA);
    expect(west).toBeLessThan(0.01);
    expect(east).toBeGreaterThan(359.99);
    expect(initialBearing({ lat: 10, lon: 180 }, KAABA)).toBeCloseTo(initialBearing({ lat: 10, lon: -180 }, KAABA), 10);
  });

  it('stays precise a few hundred metres from the Ka’bah', () => {
    for (let θ = 0; θ < 360; θ += 15) {
      const start = destination(KAABA, θ, 0.3 / 6371);
      expect(calculateQibla(start).kind).toBe('nearby');
      expect(difference(calculateQibla(start).bearing!, θ + 180)).toBeLessThan(0.01);
    }
  });

  it('reports the places where no direction exists', () => {
    expect(calculateQibla(KAABA)).toMatchObject({ kind: 'at-kaaba', bearing: null });
    expect(calculateQibla({ lat: -KAABA.lat, lon: KAABA.lon - 180 })).toMatchObject({ kind: 'antipode', bearing: null });
    expect(calculateQibla({ lat: 90, lon: KAABA.lon })).toMatchObject({ kind: 'pole' });
    expect(calculateQibla({ lat: 90, lon: KAABA.lon }).bearing).toBeCloseTo(180, 8);
    expect(calculateQibla({ lat: -17.53733, lon: -149.5665 }).kind).toBe('near-antipode');
    expect(() => calculateQibla({ lat: 91, lon: 0 })).toThrow(RangeError);
    expect(() => calculateQibla({ lat: NaN, lon: 0 })).toThrow(RangeError);
  });

  it('agrees with the vector solution over the whole world', () => {
    for (let lat = -89.5; lat < 90; lat += 3.1) {
      for (let lon = -180; lon <= 180; lon += 3.7) {
        expect(difference(calculateQibla({ lat, lon }).bearing!, vectorBearing({ lat, lon }, KAABA))).toBeLessThan(1e-6);
      }
    }
  });
});

describe('headings and formatting', () => {
  it('changes heading along the route', () => {
    const seattle = at(CITIES[0]);
    expect(headingAlongRoute(seattle, 0)).toBeCloseTo(initialBearing(seattle, KAABA), 8);
    expect(difference(headingAlongRoute(seattle, 0.999999), headingAlongRoute(seattle, 1))).toBeLessThan(0.01);
    expect(difference(headingAlongRoute(seattle, 0), headingAlongRoute(seattle, 1))).toBeGreaterThan(90);
  });

  it('normalises and never prints 360', () => {
    expect(normalizeBearing(-90)).toBe(270);
    expect(normalizeBearing(720)).toBe(0);
    expect(normalizeBearing(-1e-15)).toBe(0);
    expect(formatBearing(359.996)).toBe('0.00');
    expect(formatBearing(359.994)).toBe('359.99');
  });
});
