import { useState } from 'react';
import { Globe } from './components/Globe';
import { LocationDetails } from './components/LocationDetails';
import { LocationSearch } from './components/LocationSearch';
import { QiblaResultPanel } from './components/QiblaResultPanel';
import { RouteHeading } from './components/RouteHeading';
import { describePlace, type Place } from './lib/geocoding';
import { calculateQibla } from './lib/qibla';

const FIRST_PLACE: Place = {
  id: '5809844',
  name: 'Seattle',
  region: 'Washington',
  country: 'United States',
  lat: 47.60621,
  lon: -122.33207,
  type: 'city',
};

export function App() {
  const [place, setPlace] = useState(FIRST_PLACE);
  const [progress, setProgress] = useState(0);
  const qibla = calculateQibla(place);

  function select(next: Place) {
    setPlace({ ...next }); // a new object, so choosing the same place turns the globe back
    setProgress(0);
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(30rem,5fr)_minmax(0,6fr)]">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-8 lg:min-h-dvh lg:py-8">
        <div>
          <h1 className="mb-5 font-display text-3xl leading-none text-deep">Qibla finder</h1>
          <LocationSearch initialText={describePlace(FIRST_PLACE)} onSelect={select} />
        </div>
        <QiblaResultPanel place={place} qibla={qibla} />
        <div className="-mx-4 h-[min(110vw,70dvh)] sm:-mx-8 lg:fixed lg:inset-y-0 lg:right-0 lg:mx-0 lg:h-auto lg:w-[max(0px,min(54.55vw,100vw-30rem))]">
          <Globe place={place} progress={progress} />
        </div>
        <LocationDetails place={place} distanceKm={qibla.distanceKm} />
        <RouteHeading start={place} qibla={qibla} progress={progress} onProgress={setProgress} />
        <footer className="mt-auto text-sm text-soft">
          <p>
            Bearings are from true north. A magnetic compass needs correcting for the local declination. Places from{' '}
            <a href="https://www.geonames.org/">GeoNames</a> through <a href="https://open-meteo.com/">Open-Meteo</a>, borders
            from Natural Earth, imagery from NASA Blue Marble.
          </p>
        </footer>
      </main>
    </div>
  );
}
