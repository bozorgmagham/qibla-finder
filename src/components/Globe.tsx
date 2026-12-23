import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { GlobeScene } from '../globe/GlobeScene';
import { formatCoordinates } from '../lib/format';
import type { Place } from '../lib/geocoding';
import { KAABA } from '../lib/qibla';

interface Props {
  place: Place;
  /** How far along the route the travelling arrow is, 0 to 1. */
  progress: number;
}

const LABEL = 'pointer-events-none invisible absolute left-0 top-0 rounded-md px-2.5 py-1 text-sm leading-snug';
const BUTTON =
  'grid h-11 min-w-11 place-items-center rounded-full bg-black/35 px-3 text-white transition-colors hover:bg-black/60';
const TURN: Record<string, [number, number]> = {
  ArrowLeft: [-12, 0],
  ArrowRight: [12, 0],
  ArrowUp: [0, 12],
  ArrowDown: [0, -12],
};

export function Globe({ place, progress }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const placeLabel = useRef<HTMLDivElement>(null);
  const kaabaLabel = useRef<HTMLDivElement>(null);
  const northLabel = useRef<HTMLDivElement>(null);
  const scene = useRef<GlobeScene | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    try {
      scene.current = new GlobeScene(container.current!, {
        place: placeLabel.current!,
        kaaba: kaabaLabel.current!,
        north: northLabel.current!,
      });
    } catch {
      setUnsupported(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.setStart(place), [place]);
  useEffect(() => scene.current?.setTraveller(progress), [progress]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (TURN[event.key]) scene.current?.turn(...TURN[event.key]);
    else if (event.key === '+' || event.key === '=') scene.current?.zoom(0.7);
    else if (event.key === '-') scene.current?.zoom(1.4);
    else return;
    event.preventDefault();
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-globe">
      <div
        ref={container}
        role="application"
        tabIndex={0}
        aria-label={`Globe with the route from ${place.name} to the Ka'bah. Arrow keys turn it, plus and minus zoom.`}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
      >
        <div ref={placeLabel} className={`${LABEL} max-w-52 bg-white text-[#0d2b33]`}>
          <strong className="block font-semibold">{place.name}</strong>
          {formatCoordinates(place, 2)}
        </div>
        <div ref={kaabaLabel} className={`${LABEL} bg-[#11181a] text-white`}>
          <strong className="block font-semibold">Ka'bah, Makkah</strong>
          {formatCoordinates(KAABA, 2)}
        </div>
        <div ref={northLabel} className={`${LABEL} px-0 py-0 font-semibold text-white [text-shadow:0_0_4px_#000]`}>
          North
        </div>
      </div>
      {unsupported && (
        <p className="absolute inset-0 grid place-items-center p-8 text-center text-white">
          This browser cannot draw the 3D globe because WebGL is off. The bearing and compass still work.
        </p>
      )}
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button type="button" className={BUTTON} onClick={() => scene.current?.showRoute()}>
          Show route
        </button>
        <button type="button" className={`${BUTTON} text-2xl leading-none`} aria-label="Zoom out" onClick={() => scene.current?.zoom(1.6)}>
          −
        </button>
        <button type="button" className={`${BUTTON} text-2xl leading-none`} aria-label="Zoom in" onClick={() => scene.current?.zoom(0.6)}>
          +
        </button>
      </div>
    </div>
  );
}
