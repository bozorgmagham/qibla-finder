import { compassPointName, formatBearing } from '../lib/format';
import type { Place } from '../lib/geocoding';
import type { QiblaKind, QiblaResult } from '../lib/qibla';
import { Compass } from './Compass';

const NOTES: Partial<Record<QiblaKind, string>> = {
  nearby:
    'You are close to the Ka’bah, so a small difference in position turns the direction noticeably. Enter your exact coordinates.',
  'near-antipode':
    'This is close to the point opposite Makkah, where directions diverge. The bearing depends strongly on your exact position and on the Earth’s shape.',
  pole: 'At a pole every direction is the same compass point, so this bearing is measured from the meridian of the longitude you entered.',
  'at-kaaba': 'This location is the Ka’bah itself, so there is no bearing to calculate.',
  antipode: 'This is the point exactly opposite the Ka’bah. Every direction leads there over the same distance.',
};

export function QiblaResultPanel({ place, qibla }: { place: Place; qibla: QiblaResult }) {
  const { bearing, kind } = qibla;
  const note =
    place.type === 'country'
      ? `This uses the centre of ${place.name}. Choose a city for the bearing where you are.`
      : NOTES[kind];
  return (
    <section aria-label="Qibla bearing" className="@container">
      <div className="grid items-center gap-x-6 gap-y-4 @min-[24rem]:grid-cols-[minmax(0,1fr)_min(15rem,42%)]">
        <div aria-live="polite">
          <h2 className="text-lg">Qibla from {place.type === 'coordinates' ? 'these coordinates' : place.name}</h2>
          {bearing === null ? (
            <p className="font-display text-4xl leading-tight">{kind === 'at-kaaba' ? 'You are there' : 'Any direction'}</p>
          ) : (
            <>
              <p data-testid="bearing" className="font-display text-[4rem] @min-[24rem]:text-[min(14.5cqi,5.25rem)] leading-none text-qibla tabular-nums">
                {formatBearing(bearing)}°
              </p>
              <p className="mt-1 text-lg">Clockwise from true north</p>
              <p className="mt-3 text-soft">Face {compassPointName(bearing)}.</p>
            </>
          )}
        </div>
        <div className="mx-auto w-full max-w-64">
          <Compass bearing={bearing} />
        </div>
      </div>
      {note && <p className="mt-4 rounded-lg bg-field px-4 py-3">{note}</p>}
    </section>
  );
}
