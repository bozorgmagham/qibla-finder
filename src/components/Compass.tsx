import { useRef } from 'react';
import { compassPointName, formatBearing } from '../lib/format';
import { shortestTurn } from '../lib/geo';

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

/** A fixed, north-up compass rose with an arrow turned to the bearing. */
export function Compass({ bearing }: { bearing: number | null }) {
  // The angle keeps counting past 360 so the arrow always turns the short way.
  const angle = useRef(bearing ?? 0);
  if (bearing !== null) angle.current += shortestTurn(angle.current, bearing);

  const label =
    bearing === null
      ? 'Compass. No single direction from here.'
      : `Compass. The arrow points ${formatBearing(bearing)} degrees from true north, ${compassPointName(bearing)}.`;

  return (
    <svg viewBox="-120 -120 240 240" role="img" aria-label={label} className="block w-full">
      <circle r="117" className="fill-field" />
      <circle r="78" className="fill-page" />
      {TICKS.map((degrees) => (
        <line
          key={degrees}
          y1={-117}
          y2={degrees % 45 === 0 ? -108 : degrees % 15 === 0 ? -110 : -113}
          transform={`rotate(${degrees})`}
          className="stroke-ink"
          strokeWidth={degrees % 45 === 0 ? 2 : 0.8}
        />
      ))}
      {POINTS.map((name, i) => {
        const θ = (i * Math.PI) / 4;
        return (
          <text
            key={name}
            x={93 * Math.sin(θ)}
            y={-93 * Math.cos(θ)}
            textAnchor="middle"
            dominantBaseline="central"
            className={name.length === 1 ? 'fill-ink text-[21px] font-semibold' : 'fill-soft text-[12px]'}
          >
            {name}
          </text>
        );
      })}
      {bearing !== null && (
        <g
          data-bearing={bearing}
          style={{ transform: `rotate(${angle.current}deg)` }}
          className="transition-transform duration-1000 ease-out motion-reduce:transition-none"
        >
          <path d="M0 -76 L20 -30 L5 -36 L5 62 L-5 62 L-5 -36 L-20 -30 Z" className="fill-qibla" />
        </g>
      )}
      <circle r="9" className="fill-page stroke-ink" strokeWidth="2.5" />
    </svg>
  );
}
