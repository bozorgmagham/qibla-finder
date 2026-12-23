import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { describePlace, type Place, searchPlaces, type SearchResult } from '../lib/geocoding';
import { formatCoordinates } from '../lib/format';

const DEBOUNCE_MS = 250;

interface Props {
  initialText: string;
  onSelect: (place: Place) => void;
}

export function LocationSearch({ initialText, onSelect }: Props) {
  const [text, setText] = useState(initialText);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  const timer = useRef(0);
  const listId = useId();
  const places = result?.places ?? [];

  const cancel = () => {
    clearTimeout(timer.current);
    request.current?.abort();
  };
  useEffect(() => cancel, []);

  /** Latest search wins: starting one cancels the one before it. */
  async function run(query: string): Promise<SearchResult | null> {
    cancel();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const found = await searchPlaces(query, controller.signal);
      if (controller.signal.aborted) return null;
      setResult(found);
      setActive(-1);
      setMessage(found.places.length ? '' : `No place found for “${query.trim()}”. Check the spelling, or enter coordinates.`);
      return found;
    } catch (error) {
      if (controller.signal.aborted) return null;
      setResult(null);
      setMessage(error instanceof RangeError ? error.message : 'Search is not reachable. Check your connection, or enter coordinates.');
      return null;
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  function onType(value: string) {
    cancel();
    setText(value);
    setMessage('');
    setResult(null);
    setBusy(false);
    setActive(-1);
    if (value.trim().length < 2) return setOpen(false);
    timer.current = window.setTimeout(async () => {
      if (await run(value)) setOpen(true);
    }, DEBOUNCE_MS);
  }

  function choose(place: Place) {
    cancel();
    setBusy(false);
    if (place.type !== 'coordinates') setText(describePlace(place));
    setOpen(false);
    setResult(null);
    setMessage('');
    onSelect(place);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return setMessage('Type a city, a country, or coordinates first.');
    if (active >= 0 && places[active]) return choose(places[active]);
    const found = places.length ? result : await run(text);
    if (found?.places.length) choose(found.places[0]);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') setOpen(false);
    if (!places.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    setOpen(true);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    setActive((active + step + (active < 0 && step < 0 ? 1 : 0) + places.length) % places.length);
  }

  const expanded = open && places.length > 0;
  return (
    <form
      onSubmit={onSubmit}
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor="location" className="mb-2 block font-medium">
        Your location
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <input
            id="location"
            type="text"
            role="combobox"
            autoComplete="off"
            spellCheck={false}
            placeholder="City, country or coordinates"
            value={text}
            aria-expanded={expanded}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            aria-describedby="location-message"
            onChange={(event) => onType(event.target.value)}
            onFocus={(event) => {
              event.target.select();
              if (places.length) setOpen(true);
            }}
            onKeyDown={onKeyDown}
            className="h-13 w-full rounded-xl border-2 border-ink bg-page px-4 text-lg placeholder:text-soft"
          />
          {expanded && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Matching places"
              className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-80 overflow-auto rounded-xl bg-page py-1.5 shadow-xl ring-1 ring-ink/20"
            >
              {places.map((place, i) => (
                <li
                  key={place.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(place)}
                  className={`cursor-pointer px-4 py-2 hover:bg-field ${i === active ? 'bg-field' : ''}`}
                >
                  <span className="block font-medium">{describePlace(place)}</span>
                  <span className="text-sm text-soft">
                    {place.type === 'country' && 'Centre of the country, '}
                    {formatCoordinates(place, 2)}
                  </span>
                </li>
              ))}
              {result?.source === 'offline' && (
                <li role="presentation" className="px-4 py-2 text-sm text-soft">
                  Live search is unavailable. These come from the built-in list of larger cities.
                </li>
              )}
            </ul>
          )}
        </div>
        <button
          type="submit"
          disabled={busy && open}
          className="h-13 rounded-xl bg-qibla-strong px-6 text-lg font-medium text-white transition-[filter] hover:brightness-110"
        >
          Calculate Qibla
        </button>
      </div>
      <p id="location-message" role="status" className="mt-1.5 min-h-5 text-sm text-qibla-strong">
        {message || (busy ? <span className="text-soft">Searching…</span> : '')}
      </p>
    </form>
  );
}
