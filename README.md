# Waypoint — Travel Planner

A single-page travel planner built with plain HTML, CSS, and JavaScript. No build step, no server required.

## Run it

Unzip the folder and open `index.html` in any modern browser (Chrome, Firefox, Safari, Edge). That's it.

Weather and map search need an internet connection (they call free public APIs). Everything else works fully offline.

## Features

- **Trip planner (Itinerary tab)** — add days with a date and theme, then add timed stops within each day.
- **Budget calculator** — set a total trip budget, break it into categories (lodging, food, transport…), and see a live allocation meter.
- **Weather** — live current conditions and a 7-day forecast for any city, powered by [Open-Meteo](https://open-meteo.com/) (free, no API key needed). Includes a shortcut to check the weather for your trip's destination field.
- **Map** — search any place or address and drop a pin, powered by Leaflet + OpenStreetMap tiles and Nominatim geocoding.
- **Packing checklist** — add your own items by category, check them off, or load a starter list to begin from.
- **Expense tracking** — log real expenses against your budget categories and see spent vs. remaining at a glance.

## Data & privacy

All trip data (itinerary, budget, expenses, packing list, saved map pins) is stored only in your browser's `localStorage` — nothing is sent to a server except the weather and map searches you trigger, which go directly to Open-Meteo / OpenStreetMap. Use "Clear trip data" in the footer to wipe everything and start over.

## File structure

```
travel-planner/
├── index.html        # markup for all six panels
├── css/
│   └── style.css     # design system + layout
├── js/
│   └── app.js         # all app logic, organized by feature
└── README.md
```

## Notes on "Java"

This build uses **JavaScript** (which runs natively in the browser), not the Java programming language — that's the standard choice for an interactive, in-browser app like this one and requires no separate runtime or server to install. If you specifically need a Java (JVM) backend or Android app version, let me know and that can be scoped out separately.
