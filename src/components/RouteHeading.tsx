import { formatBearing } from '../lib/format';
import type { Coordinates } from '../lib/geo';
import { headingAlongRoute, type QiblaResult } from '../lib/qibla';

interface Props {
  start: Coordinates;
  qibla: QiblaResult;
  progress: number;
  onProgress: (progress: number) => void;
}

/** Shows that the Qibla is the first heading of the route, not one held all the way. */
export function RouteHeading({ start, qibla, progress, onProgress }: Props) {
  if (qibla.bearing === null) return null;
  const heading = `${formatBearing(headingAlongRoute(start, progress), 1)}°`;
  const percent = Math.round(progress * 100);
  return (
    <section aria-labelledby="route-heading">
      <h2 id="route-heading" className="mb-1 font-semibold">
        The heading changes along the way
      </h2>
      <p>
        The Qibla is the direction to face at your location, where the shortest route begins. Someone travelling that
        route would keep adjusting course, arriving on {formatBearing(qibla.finalBearing!, 1)}°.
      </p>
      <label className="mt-3 block">
        <span className="flex justify-between gap-4">
          <span>{percent === 0 ? 'At your location' : percent === 100 ? 'On arrival' : `${percent}% of the way`}</span>
          <output className="font-semibold tabular-nums">Heading {heading}</output>
        </span>
        <input
          id="route-progress"
          type="range"
          min={0}
          max={100}
          value={percent}
          aria-valuetext={`${percent}% of the way, heading ${heading}`}
          onChange={(event) => onProgress(Number(event.target.value) / 100)}
          className="h-11 w-full accent-qibla"
        />
      </label>
      {qibla.rhumbBearing !== null && (
        <p className="text-soft">
          One constant compass heading of {formatBearing(qibla.rhumbBearing, 1)}° would also reach Makkah, but by a longer
          path. It is not the Qibla shown here.
        </p>
      )}
    </section>
  );
}
