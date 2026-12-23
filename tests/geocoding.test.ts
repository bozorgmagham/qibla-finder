import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type CityRow, interpretQuery, parseCoordinates, searchCityList, searchPlaces } from '../src/lib/geocoding';

const cities: CityRow[] = JSON.parse(readFileSync(new URL('../public/cities.json', import.meta.url), 'utf8'));
const result = (name: string, country_code: string, admin1: string) => ({
  id: 1, name, country_code, admin1, country: country_code, latitude: 1, longitude: 2, feature_code: 'PPL',
});
const respond = (...results: object[]) => vi.fn(async (_url: string) => new Response(JSON.stringify({ results })));

afterEach(() => vi.unstubAllGlobals());

describe('reading the search text', () => {
  it('reads coordinates with signs or hemispheres', () => {
    expect(parseCoordinates('47.61, -122.33')).toEqual({ lat: 47.61, lon: -122.33 });
    expect(parseCoordinates('33.87° S, 151.21° E')).toEqual({ lat: -33.87, lon: 151.21 });
    expect(parseCoordinates('47.61 122.33 W')).toEqual({ lat: 47.61, lon: -122.33 });
    expect(parseCoordinates('Area 51')).toBeUndefined();
  });

  it('separates city and country with or without a comma', () => {
    expect(interpretQuery('Paris, France')[0]).toMatchObject({ name: 'Paris', within: { countryCode: 'FR' } });
    expect(interpretQuery('Lahore Pakistan')[1]).toMatchObject({ name: 'Lahore', within: { countryCode: 'PK' } });
    expect(interpretQuery('Auckland New Zealand')[1]).toMatchObject({ name: 'Auckland', within: { countryCode: 'NZ' } });
    expect(interpretQuery('UK')[0]).toEqual({ name: 'United Kingdom' });
    expect(interpretQuery('New York')).toEqual([{ name: 'New York' }]);
  });
});

describe('search', () => {
  it('keeps only matches in the named country or state', async () => {
    vi.stubGlobal('fetch', respond(result('Atlanta', 'US', 'Texas'), result('Atlanta', 'US', 'Georgia')));
    const { places } = await searchPlaces('Atlanta, Georgia');
    expect(places.map((p) => p.region)).toEqual(['Georgia']);
  });

  it('rejects impossible coordinates', async () => {
    await expect(searchPlaces('95, 10')).rejects.toThrow(RangeError);
  });

  it('uses the built-in list when the service fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('open-meteo')) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(cities));
    }));
    const { source, places } = await searchPlaces('Seattle, USA');
    expect(source).toBe('offline');
    expect(places[0]).toMatchObject({ name: 'Seattle', region: 'WA', country: 'United States' });
  });

  it('finds cities and countries in the built-in list', () => {
    expect(searchCityList(cities, 'Paris')[0].country).toBe('France');
    expect(searchCityList(cities, 'Egypt')[0].name).toBe('Cairo');
    expect(searchCityList(cities, 'sao paulo')[0].name).toBe('São Paulo');
  });
});
