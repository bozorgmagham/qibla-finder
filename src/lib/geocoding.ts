import { countryName, findCountry, normalizeText } from './countries';
import { type Coordinates, isValidCoordinates } from './geo';

export interface Place extends Coordinates {
  id: string;
  name: string;
  region?: string;
  country?: string;
  /** What the coordinates stand for: a country only has a rough centre. */
  type: 'city' | 'country' | 'coordinates';
}

export interface SearchResult {
  places: Place[];
  /** `offline` means the live service failed and the built-in list answered. */
  source: 'live' | 'offline' | 'coordinates';
}

export const describePlace = (p: Place) =>
  [p.name, p.region, p.country].filter((part, i, all) => part && all.indexOf(part) === i).join(', ');

// ---------------------------------------------------------------- coordinates

const NUMBER = String.raw`([+\-−]?\d+(?:\.\d+)?)\s*°?\s*`;
const COORDINATES = new RegExp(String.raw`^${NUMBER}([NS])?\s*[,;\s]\s*${NUMBER}([EW])?$`, 'i');

/** Reads "47.61, -122.33" or "47.61° N, 122.33° W". Undefined if it is not coordinates. */
export function parseCoordinates(text: string): Coordinates | undefined {
  const match = COORDINATES.exec(text.trim());
  if (!match) return undefined;
  const read = (digits: string, hemisphere: string | undefined, negative: string) => {
    const value = Number(digits.replace('−', '-'));
    return hemisphere?.toUpperCase() === negative ? -Math.abs(value) : value;
  };
  return { lat: read(match[1], match[2], 'S'), lon: read(match[3], match[4], 'W') };
}

// ---------------------------------------------------------- "city country" text

export interface PlaceQuery {
  name: string;
  /** Country or state typed after the city, as text and as a country code if it is one. */
  within?: { text: string; countryCode?: string };
}

/** The ways to read what was typed, most likely first. */
export function interpretQuery(text: string): PlaceQuery[] {
  const query = text.trim().replace(/\s+/g, ' ');
  const wholeCountry = findCountry(query);
  if (wholeCountry) return [{ name: countryName(wholeCountry) }, { name: query }];

  const parts = query.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    return [{ name: parts[0], within: { text: last, countryCode: findCountry(last) } }];
  }

  const readings: PlaceQuery[] = [{ name: query }];
  const words = query.split(' ');
  for (let i = 1; i < words.length; i++) {
    const tail = words.slice(i).join(' ');
    const countryCode = findCountry(tail);
    if (countryCode) {
      readings.push({ name: words.slice(0, i).join(' '), within: { text: tail, countryCode } });
      break;
    }
  }
  return readings;
}

/** "Georgia" is a country and a US state, so either match counts. */
function isWithin(within: PlaceQuery['within'], countryCode: string | undefined, region: string | undefined): boolean {
  if (!within) return true;
  if (within.countryCode && within.countryCode === countryCode) return true;
  return !!region && normalizeText(region) === normalizeText(within.text);
}

// ------------------------------------------------------ live search: Open-Meteo

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
const TIMEOUT_MS = 6000;
const MAX_RESULTS = 8;

interface OpenMeteoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  feature_code: string;
  country_code?: string;
  country?: string;
  admin1?: string;
}

/** GeoNames codes for towns, countries, administrative areas and islands. */
const USABLE_FEATURE = /^(PPL|PCL|ADM|ISL|TERR)/;

async function requestOpenMeteo(name: string, count: number, signal?: AbortSignal): Promise<OpenMeteoResult[]> {
  const url = `${ENDPOINT}?${new URLSearchParams({ name, count: String(count), language: 'en', format: 'json' })}`;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Geocoding service answered ${response.status}`);
    const body: { results?: OpenMeteoResult[] } = await response.json();
    return (body.results ?? []).filter((r) => USABLE_FEATURE.test(r.feature_code));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

const fromOpenMeteo = (r: OpenMeteoResult): Place => ({
  id: String(r.id),
  name: r.name,
  region: r.admin1,
  country: r.country ?? (r.country_code && countryName(r.country_code)),
  lat: r.latitude,
  lon: r.longitude,
  type: r.feature_code.startsWith('PCL') ? 'country' : 'city',
});

async function searchLive(text: string, signal?: AbortSignal): Promise<Place[]> {
  for (const query of interpretQuery(text)) {
    const results = await requestOpenMeteo(query.name, query.within ? 100 : 20, signal);
    const matches = results.filter((r) => isWithin(query.within, r.country_code, r.admin1));
    if (matches.length) return matches.map(fromOpenMeteo);
  }
  // The service itself understands forms such as "Paris, TX".
  return text.includes(',') ? (await requestOpenMeteo(text.trim(), 20, signal)).map(fromOpenMeteo) : [];
}

// ------------------------------------------------- fallback: built-in city list

/** name, country code, US state, latitude, longitude, 1 for a capital */
export type CityRow = [string, string, string, number, number, 0 | 1];

let cityList: Promise<CityRow[]> | undefined;

function loadCities(): Promise<CityRow[]> {
  cityList ??= fetch(`${import.meta.env.BASE_URL}cities.json`)
    .then((response) => {
      if (!response.ok) throw new Error('City list unavailable');
      return response.json() as Promise<CityRow[]>;
    })
    .catch((error: unknown) => {
      cityList = undefined;
      throw error;
    });
  return cityList;
}

/** `cities` must be sorted by population, largest first. */
export function searchCityList(cities: CityRow[], text: string): Place[] {
  const toPlace = ([name, code, state, lat, lon]: CityRow): Place => ({
    id: `${name}/${lat}/${lon}`,
    name,
    region: state || undefined,
    country: countryName(code),
    lat,
    lon,
    type: 'city',
  });

  const country = findCountry(text);
  if (country) {
    const inCountry = cities.filter((city) => city[1] === country);
    if (inCountry.length) return inCountry.sort((a, b) => b[5] - a[5]).slice(0, MAX_RESULTS).map(toPlace);
  }
  for (const query of interpretQuery(text)) {
    const wanted = normalizeText(query.name);
    const rank = (city: CityRow) => (normalizeText(city[0]) === wanted ? 0 : 1);
    const matches = cities
      .filter((city) => normalizeText(city[0]).startsWith(wanted) && isWithin(query.within, city[1], city[2]))
      .sort((a, b) => rank(a) - rank(b));
    if (matches.length) return matches.slice(0, MAX_RESULTS).map(toPlace);
  }
  return [];
}

// ----------------------------------------------------------------- entry point

/** Finds places for typed text: coordinates, a city, a country, or both. */
export async function searchPlaces(text: string, signal?: AbortSignal): Promise<SearchResult> {
  const point = parseCoordinates(text);
  if (point) {
    if (!isValidCoordinates(point)) {
      throw new RangeError('Latitude must be between -90 and 90, and longitude between -180 and 180.');
    }
    return {
      source: 'coordinates',
      places: [{ ...point, id: `${point.lat}/${point.lon}`, name: 'Entered coordinates', type: 'coordinates' }],
    };
  }
  if (!normalizeText(text)) return { source: 'live', places: [] };
  try {
    return { source: 'live', places: (await searchLive(text, signal)).slice(0, MAX_RESULTS) };
  } catch (error) {
    // Cancelled because newer text was typed. A timeout or a failure goes on.
    if (signal?.aborted) throw error;
    return { source: 'offline', places: searchCityList(await loadCities(), text) };
  }
}
