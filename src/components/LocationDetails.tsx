import { formatDistance, formatLatitude, formatLongitude } from '../lib/format';
import type { Coordinates } from '../lib/geo';
import type { Place } from '../lib/geocoding';
import { KAABA } from '../lib/qibla';

function Details({ title, rows }: { title: string; rows: [string, string | undefined][] }) {
  return (
    <div>
      <h2 className="mb-1 font-semibold">{title}</h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
        {rows.map(
          ([term, value]) =>
            value && (
              <div key={term} className="contents">
                <dt className="text-soft">{term}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  );
}

const position = (c: Coordinates, digits: number): [string, string][] => [
  ['Latitude', formatLatitude(c.lat, digits)],
  ['Longitude', formatLongitude(c.lon, digits)],
];

export function LocationDetails({ place, distanceKm }: { place: Place; distanceKm: number }) {
  const isCity = place.type === 'city';
  return (
    <section aria-label="Locations" className="grid gap-6 min-[480px]:grid-cols-2">
      <Details
        title="Selected location"
        rows={[
          ['City', isCity ? place.name : undefined],
          ['Region', place.region],
          ['Country', place.country],
          ...position(place, 5),
        ]}
      />
      <Details
        title="Ka’bah"
        rows={[['City', 'Makkah'], ['Country', 'Saudi Arabia'], ...position(KAABA, 6), ['Distance', formatDistance(distanceKm)]]}
      />
    </section>
  );
}
