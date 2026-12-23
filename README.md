# Qibla finder

A web app that calculates the direction to the Ka'bah from any place on Earth and shows it as a number, on a compass and on an interactive 3D globe.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer. No API key is needed.

```sh
npm install
npm run dev        # then open http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the calculation and search tests |
| `npm run build` | Type-checks, then writes the production site to `dist/` |
| `npm run preview` | Serves `dist/` locally |
| `npm run data:cities` | Rebuilds the built-in city list |

`dist/` is a static site that any web host can serve, including from a sub-folder.

## Deploy it

`.github/workflows/deploy.yml` tests, builds and publishes the site to GitHub Pages on every push to `main`. It needs **Settings > Pages > Source** set to **GitHub Actions** once. The site is then at <https://bozorgmagham.github.io/qibla-finder/>.

## Use it

Type a city, a country, a city with its country (`Lahore Pakistan`, `Atlanta, Georgia`) or coordinates (`47.61, -122.33`). Pick a suggestion, or press **Calculate Qibla** to use the best match. Drag the globe to turn it and scroll or pinch to zoom. With the keyboard, use the arrow keys, `+` and `-`.

A country has no single Qibla, so a country search uses its centre and says so.

## Architecture

React, TypeScript, Tailwind CSS, Three.js and Vite.

```
src/
  lib/
    geo.ts            Coordinate type, angle wrapping, validation
    qibla.ts          Bearing, distance, route points, special cases
    geocoding.ts      Reading the typed text, live search, offline fallback
    countries.ts      Country names and aliases
    format.ts         Numbers and compass points as text
  globe/
    projection.ts     Latitude and longitude to 3D, great-circle points
    GlobeScene.ts     The Three.js scene, with no React in it
  components/
    LocationSearch    Search field, suggestions, Calculate button
    QiblaResultPanel  Large bearing, compass and notes
    Compass           SVG compass
    Globe             React wrapper, labels and zoom buttons
    RouteHeading      How the heading changes on the way
    LocationDetails   Coordinates of both places
  App.tsx             Layout and state
tests/                Calculation and search tests
```

`App` holds the selected place and calls `calculateQibla` once. The number and the compass receive that result, and the globe draws its route from the same functions, so the three cannot disagree. A test measures the angle of the drawn 3D route and compares it with the number.

## Calculation

The destination is 21.422487° N, 39.826206° E. With φ for latitude and λ for longitude, 1 for the start and 2 for the Ka'bah, the initial great-circle bearing is

```
θ = atan2( sin Δλ · cos φ2 ,
           cos φ1 · sin φ2 − sin φ1 · cos φ2 · cos Δλ )
```

wrapped into 0° ≤ θ < 360°, clockwise from true north. The code writes the second argument as `sin(φ2 − φ1) + 2 · sin φ1 · cos φ2 · sin²(Δλ/2)`. That is the same value, but it keeps its digits when the two points are close together. Distance uses the haversine formula with a mean radius of 6371.0088 km.

### Initial bearing and constant heading

The Qibla is the direction to face at your location, which is where the shortest route begins. On a great circle the heading changes as you travel. From Seattle the route starts at 17.6° and arrives at 167.4°. Holding one compass heading instead (a rhumb line, 101.3° from Seattle) is a different and longer path. The app shows both and labels which one is the Qibla.

### Special cases

| Place | What the app does |
| --- | --- |
| Within 20 m of the Ka'bah | Reports that no direction exists |
| Within 25 km | Gives the bearing and asks for exact coordinates |
| Within 20 m of the opposite point | Reports that every direction works |
| Over 150° of arc away | Gives the bearing and warns that it is sensitive there |
| The poles | Measures from the meridian of the longitude entered |

### Accuracy

- **Sphere or ellipsoid.** The formula treats the Earth as a sphere, as is usual for the Qibla. Compared with the WGS84 ellipsoid on a worldwide 1° × 2° grid, the bearing differs by at most 0.2° up to 120° of arc (13,300 km), 0.4° up to 150°, and several degrees close to the opposite point in the South Pacific.
- **The starting point.** City searches return a central point. Elsewhere in the same city the bearing can differ, most of all near Makkah. The two decimals describe the coordinates shown, so enter your own for the best result.
- **True north.** A magnetic compass, including most phone compasses by default, points to magnetic north. Correct it for the local declination.

### Tests

26 cities across all inhabited continents, both hemispheres and both sides of the date line are checked against an independent 3D vector solution (agreement within 10⁻⁸ degrees) and against [GeographicLib](https://geographiclib.sourceforge.io) on the ellipsoid. A grid over the whole world, the 0°/360° boundary, points 300 m from the Ka'bah and the special cases are covered as well.

## Services and data

| Source | Used for | Terms |
| --- | --- | --- |
| [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) | Live search | Free for non-commercial use. Check their terms before commercial use |
| [GeoNames](https://www.geonames.org) | Data behind that search and `public/cities.json` | CC BY 4.0 |
| [Natural Earth](https://www.naturalearthdata.com), through `world-atlas` | Coastlines and borders | Public domain |
| NASA Blue Marble, from the `three-globe` package | Globe picture | Credit NASA |

Open-Meteo is used rather than OpenStreetMap's public Nominatim server because [Nominatim's policy](https://operations.osmfoundation.org/policies/nominatim/) does not allow search-as-you-type. To use another service, replace `searchLive` in `src/lib/geocoding.ts`.

If the live service fails, search falls back to 8,786 larger cities and capitals in `public/cities.json`, and the suggestions say so. The text you type is sent to Open-Meteo. Nothing else leaves the browser.
