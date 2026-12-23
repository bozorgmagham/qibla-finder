// Regenerates public/cities.json, the built-in list that search falls back to
// when the geocoding service cannot be reached. Source: GeoNames (CC BY 4.0).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const MIN_POPULATION = 50_000;
const cities = createRequire(import.meta.url)('all-the-cities');

const rows = cities
  .filter((c) => c.population >= MIN_POPULATION || c.featureCode === 'PPLC')
  .filter((c) => c.featureCode !== 'PPLX') // districts inside a larger city
  .sort((a, b) => b.population - a.population)
  .map((c) => [
    c.name,
    c.country,
    c.country === 'US' ? c.adminCode : '',
    c.loc.coordinates[1],
    c.loc.coordinates[0],
    c.featureCode === 'PPLC' ? 1 : 0,
  ]);

writeFileSync(new URL('../public/cities.json', import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${rows.length} cities`);
