import type { Coordinates } from './geo';

/** Rounds after wrapping, so 359.996 reads 0.00 and never 360.00. */
export function formatBearing(bearing: number, digits = 2): string {
  const text = bearing.toFixed(digits);
  return Number(text) >= 360 ? (0).toFixed(digits) : text;
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const WORDS: Record<string, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };

export const compassPoint = (bearing: number) => POINTS[Math.round(bearing / 22.5) % 16];

/** "NNE" becomes "north-northeast". */
export function compassPointName(bearing: number): string {
  const words = [...compassPoint(bearing)].map((letter) => WORDS[letter]);
  if (words.length === 3) return `${words[0]}-${words[1]}${words[2]}`;
  return words.join('');
}

export const formatLatitude = (lat: number, digits = 4) => `${Math.abs(lat).toFixed(digits)}° ${lat < 0 ? 'S' : 'N'}`;
export const formatLongitude = (lon: number, digits = 4) => `${Math.abs(lon).toFixed(digits)}° ${lon < 0 ? 'W' : 'E'}`;
export const formatCoordinates = (c: Coordinates, digits = 4) =>
  `${formatLatitude(c.lat, digits)}, ${formatLongitude(c.lon, digits)}`;

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString('en', { maximumFractionDigits: km < 100 ? 1 : 0 })} km`;
}
