# Wander: notes for Claude

Wander shows the history and nature around your GPS position, as you walk. It's a mobile-first **static web app on GitHub Pages**: https://okitasan-dev.github.io/Wander/ (repo `okitasan-dev/Wander`). It has no build step, no server and no npm dependencies. Every data source is called straight from the browser, so it must allow cross-origin requests (CORS).

## Working rules (from the owner)

- **Push straight to main when done.** Work on the session branch, then push it to main: `git push origin <branch>:main`. If the push is blocked, ask the owner to say "push".
- **Bump the version on every change.** Use major.minor.patch for big / medium / small changes. The version lives in four places, all of which must match:
  - `common.js`: `const WANDER_VERSION = 'x.y.z'` (shown in the footer)
  - `index.html`: `<script src="common.js?v=x.y.z">`
  - `place.html`: `<script src="common.js?v=x.y.z">`
  - `sw.js`: `const APP = 'wander-app-vx.y.z'` (a new cache name makes phones fetch the update)
  
  Quick way: `sed -i 's/OLD/NEW/' index.html place.html common.js sw.js`.
- **Credit every new data source** in the footer in `index.html`. Nature-only credits go in the `.nat-only` span.
- **Use as many quality sources as possible**, as long as they don't hurt speed. Merge sources rather than replacing them: the same place or species from two sources becomes one entry.
- **Write for the owner in plain language,** and test before pushing (see Testing).

## Secrets

**Never commit a key** (eBird or any other). Keys live only in the app's Settings on the owner's phone (`localStorage` `wander.ebirdKey`). The repo is public. The eBird test reads `WANDER_EBIRD_KEY` from the environment and skips itself without it.

## Files

| File | What it does |
|---|---|
| `index.html` | The whole main app: CSS, HTML, and one big inline script. It covers the map (Leaflet 1.9.4 from cdnjs), list, dock, sheets (Settings, AI guide, Places), Look mode, both modes, all data loaders and the AI prompts. |
| `place.html` | The detail page for a Wikidata item (`?id=Q…&lang=…`): hero, summary, facts, the History timeline (preview plus full view, see Timeline), gallery, and the AI guide's entry. It follows the mode's colours via the `wander.mode` key. |
| `common.js` | Shared by both pages. It holds helpers (`fetchJSON`, `fmtDist`, `cap`, `esc`, `yearOf` including deep-time dates, `byDate`), Wikipedia/Wikidata helpers, translation, Wikipedia term links, `morphHTML` (change-only redraws), **AI guide storage**: `normalizeGuide`, `addGuide`, `mergeEntry`, `samePlace`, `loadGuides`, and **the timeline** (`tl…`, see Design decisions: Timeline) with its CSS. |
| `sw.js` | The service worker. **App files are cache-first** (see Design decisions: Offline). Data APIs are network-first with a 6 s fallback to cache. Tiles, photos, fonts and libraries are cache-first. New data hosts must be added to its host lists. **`design/` pages are left alone** (3.29.1): it used to save every same-origin page cache-first, so a mockup opened once stayed on its first copy until the next version bump. If the pages' Leaflet or Google Fonts URL changes, update `LIBS`/`FONTS` in `sw.js` too. |
| `data/us-thermal-springs.json` | NOAA's US Thermal Springs List: 1,661 springs, compacted from PANGAEA (doi:10.1594/PANGAEA.981233, CC BY 4.0). Loaded only for US hot springs. |
| `design/timeline-mockup.html` | The vertical timeline mockup (Tokoname data, stand-in Wikipedia moments and photos); options in its top comment. The app's timeline (3.30.0) was built from it; it stays as the design reference. |
| `design/journal-mockup.html` | Mockup of Seen ticks (place cards, pins, species tiles), badges and "Your journal" at the end of Settings (tiles Places · Seen · Badges, newest five, See all sheet). Options in its top comment (`?dark=1`, `&nature=1`, `&tab=`, `&sheet=1`, `&pop=1`). Not built into the app yet. |
| `design/mockup-themes.js` | CSS for the theme mockups A–F. The app doesn't use it yet (see Open threads). |
| `manifest.webmanifest`, `icons/` | The home-screen app definition and its icons. |
| `tests/` | Playwright tests (see Testing). |

## Modes

The dock's right-hand switch toggles **History** (columns icon) and **Nature** (leaf icon). The choice is stored as `wander.mode`, and the page gets `:root.nature`, which applies the Lush-forest colours.

- **Everything a mode changes is in `MODES` in `index.html`:** hero text, area heading, legend labels, source names, Settings labels, status text and theme colours.
- **What's shared:** GPS, map and layers, radius, Look, Places library and guide storage.
- **Go box (both modes):** type a place, address, coordinates or a Maps link (`#placeForm`). It starts the row under the map; while you type it widens over the row and Types/Sources step aside (`:has(#placeInput:focus)`); the arrow button keeps the focus on press (`pointerdown` preventDefault), or the row would shrink back under the finger. Before there is a position (no map yet) it sits under the welcome title in `#goSlot`, outside `#listWrap`, which results redraw (`placeGoBox` moves the one form). It is no longer in Settings. A jump empties it; the "Exploring …" bar shows where you went.
- **Dropped pin (both modes):** a long press on the map (Leaflet's `contextmenu`, which it also makes from a long press on iPhone; a right-click on a computer) drops a pin with a **Look around here** button (`dropPin`). The button searches that spot like the Go box (`setManual`, recorded in Places as Searched); closing the popup removes the pin. It asks first because a stray long press would otherwise throw away the current results.
- **Map filter (both modes):** pins, list numbers and the chips under the map are coloured by **category**, meaning what a place is, not which source found it (`CATS`, `catOf`, `pinClass` in `index.html`). History: Buildings, Religious sites, Monuments & plaques, Indigenous & ancient, Events & stories, Art & quirky, Museums, Folklore, Other. Nature: Water, Peaks & landforms, Rocks & minerals, Trees & plants, Wildlife, Parks & reserves, Viewpoints, Camping & trails, Other. The row under the map holds the **Go box** and two round icon buttons, **Types** (grid) and **Sources** (filter lines), named for screen readers; each opens a small menu of checkboxes (one menu open at a time), with **Show all** / **Hide all** at the top. Types lists only categories with places in range (`wander.hiddenCat`); Sources lists the sources (`wander.hiddenSrc`). Each button shows a dot while something in its menu with places in range is off. The menu fits itself above the dock and scrolls inside if needed. Hot springs and Fishing are their own entries in the Types menu, under an "Excursions" heading (still `wander.hiddenSrc` keys `spring`/`fish`); Types' Show all / Hide all covers them, their counts follow the Wild/Developed filter so they match the list, and a switched-off one is named in the "places hidden" note. Pins stay numbered to match the cards; AI-guide-only places get a white inner ring.
- **`refresh()` branches on `state.mode`:**
  - History: Wikipedia geosearch, Wikidata heritage and archaeology, the national registers, OpenStreetMap historic features, Wikivoyage sights, and Commons photos.
  - **Sources join as each answers** (3.26.0), in a fixed order (Wikidata, registers, OpenStreetMap, Wikivoyage) so the same place found twice still merges: heritage and register cards no longer wait for OpenStreetMap (up to 25 s, or 50 s when both its servers are tried).
  - Nature: a Wikidata natural-features query, OpenStreetMap natural features, Wikivoyage outdoor listings, `loadNature()` for the "About this land" card, and `loadFar()` for Excursions.
- **Switching mode** clears items and pins and searches again. The session (`wander.session`) is per mode.
- **Adding a mode:** add a `MODES` entry, a branch in `refresh()`, an area card, a prompt, and CSS tokens under `:root.<mode>`.

### History mode

- **Cards** come from Wikipedia articles near you, enriched by Wikidata facts.
- **Not-places skipped** (`chainCheck`): Wikipedia articles about a chain, company, organization, agency, sports team or tournament (Acapulco Mexican Restaurant pinned to a Glendale branch, the Onassis Foundation, the LAPD, the LA Open) are left out when **every** Wikidata type is under `NOT_PLACE_TREES` (chain `Q65553774`, law enforcement agency, sports team/club, recurring sporting event, foundation, with subclasses) or in `CHAIN_ONLY_TYPES` (business, company, brand, organization, nonprofit, NGO, government agency, golf tournament…, exact type only). A museum or the Music Center that is also "nonprofit organization" keeps its place type and stays. Kept if listed heritage, or the intro mentions the first/original/flagship location together with this town or neighbourhood, or a historic building or landmark (`chainKeep`). "Restaurant", "hotel" and "school" sit under business/organization in Wikidata, so those classes are never tested with P279*.
  - **When:** Wikipedia cards are checked as they arrive in `loadNearby`, hidden (`it.checking`) until the answer comes or 4 s pass, so other redraws (area cards, photos) can't show them; the end-of-search check used to leave them visible for the whole search (20 s+ with a slow Overpass). `loadFacts` checks every other card (other sources, cards restored from `wander.session` on reopening), 60 to a query.
  - **How:** Wikidata returns each card's types and whether each sits under a tree (`OPTIONAL { VALUES ?root {…} ?t wdt:P279* ?root }`); the app decides. Testing "has another type" inside SPARQL with `FILTER NOT EXISTS { VALUES … P279* }` gave wrong answers and took 12 s. Only the request is in try/catch, so a code error isn't swallowed (that hid a missing `chainKeep` once).
- **Registers:** national heritage registers merge into matching cards, adding the designation, a **Listing** link and the register's text. Anything unmatched becomes its own card.
- **Area cards** (`loadAreaCards`, in the background so the list isn't held up): the closest area with a Wikipedia article first, then wider ones, e.g. Crest Park, Lake Arrowhead, San Bernardino County. With more than one, they sit under "Right here" and "Wider area" (the widest), with a smaller heading. Each card has the area's article, its facts (including "Name in Māori" etc.), "The name" (the article's etymology section), "Earliest peoples" (its Indigenous/prehistory section, or the history section's opening paragraph when that is about the first peoples; `earlyPeoples`/`nameOrigin` in `common.js`), and a **Timeline** (3.30.0; see Design decisions: Timeline): up to 25 dated sentences from the history and earliest-peoples sections (skipping those already shown above), Wikidata's founding date, the AI guide's timeline and, on the first card, Commons photos at least 30 years old.
- **AI prompt:** includes Indigenous and prehistoric history, folklore and sensitive-site rules.
- **AI guide in the area card** (3.28.1): the nearest History guide area within 6 mi (`GUIDE_REACH`, as for its places; Nature's ground facts keep 3 km, since land changes) goes on the first area card. Closed, the card's "More about …" carries an **AI guide** tag (`.agtag`). Open, Wikipedia's intro stays at the top and the guide's summary leads a labelled "From your AI guide · <guide's area>" section (`guideHTML(ag, {summary, name, noTl})`) with key points, local finds and sources; its timeline joins the card's Timeline (only entries with no date it can place stay in the section, as "Also in its timeline"). Before, the AI summary silently replaced Wikipedia's intro, and a guide only applied within 3 km, so the owner couldn't tell anything had been added.

### Nature mode

- **"About this land" card** (`natureAreaHTML`), section by section:
  - Bedrock and surface deposits
  - Ground: elevation and soil
  - Water
  - Climate
  - Shaping forces: earthquakes and faults
  - In season, with group chips
  - Birds lately (eBird)
  - Plants: native, introduced and street trees, with plant-group chips
  - Life, with group chips
  - Photos
- **AI content in the card** sits in boxes labelled "AI guide · for this area".
- **Show less:** open area cards (this one and History's) have a Show less right under the heading as well as at the bottom; closing from the bottom scrolls back up to the card.
- **Excursions** (hot springs and fishing) use their own radius (Settings → Excursion range: 10/25/50/100 mi), their own chips and pins (♨ and fish), and a Wild/Developed filter for springs.
- **Look mode** adds skyline peaks (`skylineAhead`) in the direction the phone points.

## Data sources

**General quirks:**
- Wikimedia (Wikipedia, Commons, Wikivoyage, the www.wikidata.org API) often answers **429 from the sandbox's shared IP**. The phone is fine.
- `query.wikidata.org` SPARQL works from the sandbox with curl, but the test browser often gets **429 with no CORS header** (seen Dec 2026), so live-Wikidata tests (`chain-skip`) can fail there while the code is fine. To check, answer `query.wikidata.org` in `page.route` with the same URL fetched by curl (`child_process.execFile`).
- Nominatim allows 1 request/s (throttled in `nominatim()`).
- ArcGIS **MapServer** queries reject `resultRecordCount` ("Pagination is not supported"); **FeatureServer** queries accept it.

### Used by both modes
| Source | Use and quirks |
|---|---|
| Nominatim (OSM) | Reverse geocoding: neighbourhood (or hamlet), city, `cc`, and `state.sub` (`ISO3166-2-lvl4`, e.g. `GB-SCT`, which picks the UK register). Area cards use zoom 14, 12 (skipped when zoom 14 is already a town or city) and 10, closest first. |
| Wikipedia | Geosearch and extracts in the user's language and the local one |
| Wikivoyage | Reads the 2 nearest destination articles per language (up to 3 languages) and parses `{{see}}`/`{{do}}`/`{{listing}}`/`{{vCard}}`/`{{voir}}`… templates with coordinates. History mode takes sights; Nature mode takes outdoor keywords. A match adds "Wikivoyage: …" to that card. |
| Wikimedia Commons | Geosearch for files (ns 6), photos from before 1950 first; used as a fallback thumbnail for a matching card. Only standard thumbnail widths (250/330/500/960/1280) work; others give 400. |
| OSM tiles, Esri imagery, OpenTopoMap | Street, Satellite and Terrain layers |
| Macrostrat tiles plus national geology | Geology layer: BGS (GB), GSJ (JP, max zoom 13), Geoscience Australia, BRGM (FR, **unverified**, it blocks the sandbox) |

### History mode
| Source | Use and quirks |
|---|---|
| Wikidata SPARQL | Three queries: heritage (`P1435`; **museum pieces left out**: a thing in a collection (`P195`) stays only at its own non-museum owner within 500 m, so Tōdai-ji's Great Buddha stays and the scrolls and swords of the national museums go (43 of 104 listings near Gion, 100+ at Ueno); museum buildings, their gates and gardens have no collection and stay, so "located in a museum" (`P276`) is deliberately not a test; limit 500 *rows*, one per type and designation, and the nearest `HERITAGE_MAX` = 120 become cards; the old limit of 150 rows dropped places at random, e.g. Yasaka Shrine, 25 m from the Gion sample), **archaeological sites in their own query** (limit 80), so that listed buildings can't crowd them out, and **Indigenous and ancient site types** (limit 60: petroglyph, rock art, geoglyph, midden, earthworks, burial mound, kofun, pueblo, village site, marae, pā, heiau, ahu; QIDs verified; urupā and other burial grounds deliberately left out). Strong in New Zealand, some in Canada, thin in California. Names: `P1705` (native label) and `P1448` (official name) in an Indigenous or older language (`ORIG_LANGS`) become "Name in …" facts for areas and places. Ordinary labels in those languages are **not** used: most are translations of the modern name (a Navajo label for New York). |
| OpenStreetMap Overpass | Plaques, memorials, ruins. **Blocked from the sandbox** (connections cut), so tests simulate it. |
| Historic England (England) | ArcGIS `services-eu1…/NHLE_v02_VIEW`. Covers Grade I and II\* (**Grade II excluded**: it's ~90% of entries, down to lamp posts), scheduled monuments, parks and gardens, battlefields, wrecks and World Heritage Sites. Names come in CAPS and are tidied by `heTitle`. |
| Historic Environment Scotland | `inspire.hes.scot`: Category A listed, Properties in Care, scheduled monuments, gardens, battlefields, World Heritage Sites, plus **Canmore** archaeology (`ARCHAEOLOG='Y'`, with "No class/event/findspot" dropped). The `services-eu1…/HES_Scheduled_Monuments` copy belongs to a council, so don't use it. |
| Northern Ireland HED | `services2.arcgis.com/BdBkthNLO9mzGAMO/…`: monuments, Grade A/B+ buildings, battle sites (with sides and outcome), parks |
| Ireland | NIAH (`NIAHBuildingsOpenData`, ratings National/International only, with appraisal text) and the SMR (`SMROpenData`, excluding "Redundant"/"Non-antiquity") |

### Nature mode
| Source | Use and quirks |
|---|---|
| Wikidata SPARQL | Natural features: `P31/P279?` in `NATURE_CLASSES` (QIDs verified), with `NOT_NATURE` filtering out tennis courts, zoos and the like |
| OSM Overpass | Springs, peaks, trees (named, notable or heritage only), viewpoints, quarries, survey markers; street-tree counts; skyline peaks; Excursions |
| Macrostrat | Bedrock at the point plus its source map (`defs/sources`, often a USGS report). The more detailed of Macrostrat and the national survey leads (`geoPair`). |
| BGS / GSJ / Geoscience Australia | Point lookups. BGS returns GeoJSON with bedrock and superficial deposits; Geoscience Australia only does Esri XML (GeoJSON is listed but rejected). |
| Open-Meteo | Elevation, and 10 years of daily ERA5 weather turned into a Köppen climate type in the app. Rate-limited from the sandbox. |
| ISRIC SoilGrids | Soil class; slow (~12 s), so it fills in later |
| USGS | Earthquakes (FDSN, worldwide; needs `starttime`, which defaults to 30 days) and the watershed (WBD, US only) |
| iNaturalist | Species, groups, native/introduced plants (via the most local standard place; **species rank only**, `hrank=species`, since a genus such as *Taraxacum* counts as native when any of its species is), In season, and names/photos for other sources' species. **Queued at 3 requests at a time, 250 ms apart** (`inatJSON`); name/photo lookups go one a second in the background (`taxonLookup`). |
| GBIF | Merged into Life, groups, In season and thin Plants. One request per list using `facet=scientificName`; last 25 years; group filtering via `GBIF_TAXA` keys. |
| eBird | Only with the owner's key: recent sightings, rare birds and hotspots (`X-eBirdApiToken` header; CORS works) |
| NOAA (bundled), OSM, Wikidata, Wikipedia | Hot springs. NOAA's abbreviations are spelled out and a bare "Spring"/"Hot Springs" is named after its USGS map, "Spring near Strawberry" (`noaaName`; about 150 such names, 11 left bare). Wikidata is strong for Japanese onsen and thin for US wild springs. **Temperature:** NOAA, OSM `temperature`, Wikidata `P2076` (only ~11 of 846 springs have it), else the first °F/°C in the spring's Wikipedia intro. **Closed / Historic site tags:** Wikidata `P576`/`P3999`/`P5817` (almost never filled in) and OSM `disused`/`abandoned`/`access=no`/`historic`; mostly from the Wikipedia intro (`springFromText`): a sentence saying it closed, was demolished etc. marks it Closed (not if it says it reopened) and the card shows that sentence unless the summary already does; "historic" or "was a…" in the first sentence marks a Historic site. The intro also becomes the card's summary. |
| OSM and iNaturalist | Fishing spots, and fish recorded in the area |

### Checked and rejected
- **France (Mérimée):** the culture data portal moved to a platform that can't search by distance. It's covered by Wikidata `P1435` (~45k items with Mérimée IDs).
- **Japan cultural properties:** no open API; covered by Wikidata.
- **Kew Plants of the World Online:** returns 403 to apps, so native status comes from iNaturalist plus GBIF.
- **Native Land Digital:** needs an API key and licence.
- **PANGAEA:** used once, to build the NOAA file; not called at runtime.

## Design decisions

- **Register caps:** in dense centres (Westminster, Edinburgh Old Town), only the **nearest 40 new cards per register layer** are added, and register-made cards hold at most 5 facts. Matches with existing cards are always merged, and a card keeps one grade (the first, highest-ranked).
- **How categories are decided:** rules run in priority order (e.g. Indigenous & ancient before Religious before Buildings), first on what sources say a place is (Wikidata types, register entries, OSM tags, the AI guide's `kind`/`folklore`), then on its name and first lines. Protection labels ("Scheduled monument", "Grade II listed") are set aside first, because they say how a place is listed, not what it is; a listed place with nothing else to go on counts as a Building. eBird hotspots are Wildlife. Type labels are matched in English, so other reader languages lean on OSM tags and names more. The result is cached on the item until its facts change.
- **Dedup everywhere:** name overlap (`nameOverlap(...).cont ≥ .5`) plus distance (150 m for points, 500 m for areas). The same place from two registers becomes one card.
- **AI guides** are stored in `wander.guides` (max 20) and normalised and sanitised on import.
  - History guides carry `indigenousName` for the area and each place (the Indigenous or earliest known name, its people or language and meaning), shown as "Original name".
  - Each guide is tagged `mode` (history/nature) and optionally `topic` (springs/fishing).
  - Guides merge only with the same mode and topic, within 800 m (8 km for topic guides). Places within a guide merge by `samePlace`.
  - Nature guides carry `ground` (bedrock, surface, soil, water, climate, plants, trees, hazards) and `species`.
  - Topic guides add temperature, access, land, season, species, rules and safety per place.
  - Importing a guide for the other mode switches to it.
  - **Shown out to 6 mi** (`GUIDE_REACH`): guide places (and cards a guide enriched) show within 6 mi of you whatever the Settings radius (the AI guide's widest Area, Town, is 5 mi; the extra mile allows for pins placed a little long), so a town-wide guide can be seen whole, also when exploring from afar. Those past the radius sit in a last list section, "From your AI guide · beyond <radius>, up to 6 mi". Farther ones (another town's guide) stay hidden. Topic guides (springs/fishing) follow the Excursion range as before.
  - **Area choices:** ¼, ½, 1, 2, 3 mi and Town (5 mi) (`GUIDE_SIZES`). The Settings search radius stays at ¼–3 mi: several sources cap their own reach (Overpass 1.5 km, Wikidata heritage and the registers about 3 km), so a Town search radius would mostly widen Wikipedia only.
  - **Addresses move pins** (`geocodeGuide`): a place's address is looked up in OpenStreetMap (one a second) and its pin moves there unless the guide's own position came from a precise source. Pins already drawn follow (`movePin` in `updateMap` and `updateFarPins`, 3.25.2); before that the card showed the new distance while the pin stayed put until the app was reopened.
  - **Sent in parts** (`replyRules`): every prompt asks for the data in parts of 8 places (12 for town-wide guides; 3.26.1 tried 12/16 and ChatGPT timed out again), part 1 with the full area, later parts with only the area's name and position, each ending "Send any message (even just \".\") for part N of M", and any reply counts as "next". Long single replies made ChatGPT's stream time out, so the parts can't be sent automatically: a chat AI can't start a reply on its own, and all parts in one reply is that same long reply. `decodeGuidePayloads` reads one block or several (a whole pasted chat); later parts of the same reply fold into one guide without raising its count, and "keep only the newest" keeps every part (`latest.partsSeen`). The import message says which parts are in and what's next. A cut-off block is salvaged and keeps its part number.
  - **Already in my AI guide** (3.29.0, `guideKnown`): every prompt (History, Nature, hot springs, fishing) lists the places already in AI guides of the same mode and topic near enough (1.5× the guide radius, at least +800 m; Excursions 1.15× their range), up to 150, as `id | name (localName)`, asking the assistant not to repeat them (unless correcting) and to spend its places on new ones, so running a prompt again adds places. The "already knows" list of 30 nearest (`state.nearby`) now leaves out guide places (`it.ai`), so its slots go to other sources' places; the Excursions list already left them out.
  - **Reply as** (3.28.0, `wander.guideReply`, both modes): **Parts to paste** (the parts above, the default) or **File to download**: the prompt asks the assistant to write one `wander.json` with its code tool (built in steps, checked with `json.load`), give a download link and not paste the JSON; where it can't make files, it falls back to parts. **Import file** (`#gFileBtn`/`#gFile`, several files allowed) runs each file through `importGuide`, like a paste. ChatGPT made a complete 24-place Tokoname guide this way (`tests/fixtures/tokoname-guide.json`). Paste and the import box stay for both.
- **Wikidata names link to Wikipedia:** names in "Did you know" (died, buried, lived here, set or filmed here, events, oldest/tallest) and in the fact grid (Architect, Founded by, Created by, Named after, Dedicated to, Commemorates, Commissioned by, Part of, Owned by) are drawn as `<span class="wdn" data-q>` (`wdName`). After each redraw, `applyWikiLinks` calls `linkWdNames`, which asks Wikidata for those items' articles in one small query (reader's language, else English) and turns them into article-panel links. The fact queries themselves are unchanged: putting the article lookup inside them made area queries 2–4× slower. Answers are remembered for the visit; a failed lookup leaves names plain.
- **AI vs service data:** service data leads, and the AI fills gaps or adds detail, always labelled. When two maps disagree, both are shown.
- **iNaturalist pacing:** Nature mode makes about 12 iNaturalist calls per spot for its lists, and parallel bursts got 429s, hence the queue. iNaturalist asks apps to stay at about 60 requests a minute, and a first search at a new spot used to add 17–37 name lookups in the same few seconds (29–49 in 6–8 s in the audit), so those now run one a second in the background (3.26.0, `taxonLookup`): lists show at once with scientific names, which fill in. Lookups are cached in `wander.taxa`; a miss is stored as `{miss: 1}` (an old `{}` miss is tried once more).
- **Species names merge across sources** (3.26.0): GBIF's backbone can lag iNaturalist's taxonomy (*Anas penelope* vs *Mareca penelope*). A lookup accepts iNaturalist's `matched_term`, the entry takes iNaturalist's name, and `dedupeTaxa` merges the two (larger count). Known limit: GBIF's *Anas poecilorhyncha* in Japan is really the Eastern Spot-billed Duck, but the name resolves to the Indian one.
- **Season test (3.25.0, `seasonVerdict`):** each species in "In season" (this month and its neighbours) is checked against the same three months six months on, in iNaturalist and GBIF.
  - *Expected* = the records it would have then if it were here all year: its records now × (records then ÷ records now for all species). A quieter season lowers it; a busier one never raises it (summer's extra records are mostly insects and plants). The sources overlap (GBIF holds iNaturalist's research-grade records), so the stronger source counts, not the sum.
  - **Seasonal** if expected ≥ 5 and its records then are ≤ 15% of expected (tile: "Not/Seldom recorded here in May–Jul"); **Here all year** if they are ≥ 50%; otherwise, or with expected under 5, **no claim** (the tile shows its count).
  - Why: the old test (2.5× its usual share of the year) could never flag visitors that stay half the year. Live in December, Fallbrook's Yellow-rumped Warbler (402 records then 1), White-crowned Sparrow, Ruby-crowned Kinglet and Kyoto's winter ducks were all "Here all year", while Kyoto's resident pygmy woodpecker and bamboo were "seasonal". Same number of requests as before.
- **eBird key on the device:** the repo and site are public, so a committed key would be visible to anyone.
- **Photos rows:** tiles show 2 rows that scroll sideways (`speciesRow`); 6 or fewer show as a plain grid.
- **Group chips:** counts come from iNaturalist and show "+" when GBIF adds more. Per-group GBIF counts would cost 10 more requests.
- **Look cone on the map** (3.30.2, both modes): bright amber (`#FFA21F`, 78% opaque) with a 2.5 px white edge and a soft shadow (`.look-cone`), the same on every layer and in dark mode. The old brass at 22% was hard to see, worst on satellite.
- **Appearance** (Settings → Appearance: Auto / Light / Dark, `wander.appearance`): dark mode stays as `@media (prefers-color-scheme:dark)` blocks in each page's CSS. A small script in each page's `<head>` (`applyAppearance`) rewrites those blocks' conditions (`all` / `not all`) and the theme-color metas (`data-scheme`) before the first paint, so there's no flash. New dark-mode CSS must go in such a media block in the page's own `<style>` to be covered.
- **Offline / weak signal (3.24.0):** the app used to ask GitHub for its own files first, so with one bar of signal the phone showed a white screen while it waited. Now:
  - App files (`SHELL`), Leaflet and the fonts open from the saved copy, never waiting on the network. Leaflet and fonts are saved at install, so one visit is enough.
  - A new version is saved whole when `sw.js` changes (the `APP` name): files are fetched with `?v=<version>` to get past GitHub's 10-minute server cache, and `common.js` must contain the new `WANDER_VERSION`, or the install fails and the old copy stays (the phone retries later). The old copy is deleted only after that.
  - The new version runs from the next open (option B). Settings → App shows "Version x · saved for offline", or "Version y is ready" with **Reload**. Since 3.27.0 a small pop-up over the bottom of the map also says "Wander y is ready" with **Reload** and × (`#updPop`, the owner's choice; it used to be Settings only). × hides it for that version (`wander.updSkip`); with the Exploring bar showing it sits above it; with the map hidden it sits under the map buttons. Not on the place page. The app also checks for a new version when brought back to the front (at most every 30 min).
  - No saved copy and no signal: a small "No signal" page instead of white.
  - Home-screen app only: `navigator.storage.persist()` asks the phone not to clear the saved data (other browsers can prompt for it).
  - Edits to app files only reach phones with a version bump (the `sw.js` name), as the working rules already require.
  - **Tiles and photos saved at their real size** (3.26.0): `<img>` requests have no CORS, so their answers are opaque, and Chrome counts each saved opaque answer as ~7 MB. For hosts checked to allow CORS (`CORS_OK`: OpenStreetMap tiles, Macrostrat tiles, Wikimedia uploads) `cacheFirst` fetches the copy in CORS form; other hosts as before. The tile and photo caches became `-v2`, so the padded v1 copies are deleted.
- **Redraws change only what differs** (3.24.1, `morphHTML` in `common.js`): `render()` updates `#areaWrap` and `#listWrap` in place rather than replacing their HTML, which made every photo reload (a flash) and sideways rows jump back to the first tile each time data arrived. Elements are matched by `data-key` (cards), a land-card section's `h4` (`.layer`), a species tile's `href` (`.sp`, repeats matched in order), otherwise by position. Consequences:
  - Attributes not in the new HTML are removed, so mark elements with JS properties (`el._x`), not attributes or ids, if a mark must survive a redraw (the group chip row's `_centred`).
  - Click handling is delegated from `document`, so kept elements need no new handlers. Don't attach handlers to list elements after each render: kept elements would collect duplicates.
  - The group chip row scrolls to the picked group only when the pick changes, so a row the reader scrolled stays put.
  - **Unchanged keyed elements are skipped** (3.26.0): each keyed element remembers the HTML it was last drawn from (`el._html`); when the new HTML is the same, it is left alone. With 150 cards a redraw took ~180 ms on a 4× slowed CPU (most of it re-comparing unchanged cards), about once a second while walking; now ~60–75 ms. What other code added to a kept element (Wikipedia links) stays, as it would have been redrawn the same way.
- **Timeline** (3.30.0, `common.js`, designed in `design/timeline-mockup.html`): one vertical timeline, oldest at the top, for the History area card, each place card in the list (Wikipedia's dated sentences, Wikidata's founded/opened/closed dates and milestones `m.keys`/`m.events`, the AI guide's timeline) and the place page (those plus events held there, burials, works set there, old photos). It replaced "History in brief", "Milestones", the guide's separate Timeline list and the place page's sideways strip and its sheet.
  - **Merging** (`tlMerge`): moments `{y, date, text, src: wiki|wd|ai|photo, …}`; the same year with mostly the same words, or a Wikidata date (`key`), become one moment with Wikipedia's words and every source's link. Dates in words ("Middle Jōmon period", "Edo period", "late Victorian") get a year from the period tables (`tlYearOf`; a bare period is its middle; Jōmon has its own sub-periods).
  - **Preview in a card** (`tlPreviewHTML(id, events, {title, cc, head})`): a bar of the whole span to scale (era colours, dots stacked where crowded), the first four moments (tap to open in place, two lines fading out when closed) and **Open timeline · N moments**. It is plain HTML, so it survives `morphHTML`: an opened moment is remembered in `TL.liOpen` and drawn with the class; clicks are delegated from `document` (`data-tlopen`, `data-tli`).
  - **Full view** (`tlOpen`, a fixed layer over everything; Back, × and Escape close it): Decades / Centuries / All (`wander.tlZoom`); the line to true scale, coloured by world era (Dawn: ancient, medieval, early modern, modern, living memory; `--e0`…`--e4` in each page's own CSS, with dark versions); century bands; the country's own periods in a strip beside the line (`TL_PERIODS`: jp, gb, gb-sct, gb-wls, gb-nir, ie, us, cn, kr, fr, it, de, mx; from `state.cc`/`state.sub`, and on the place page from the saved session); else era names in the bands. Long empty stretches fold (tap to open, "fold back ▴" to close); moments too close to show one by one become a group with a bracket (tap to spread out, a dotted stretch of line); a moment opens in place with its whole text, period, years ago, a large photo (tap for full screen) and source links; the deep past (over 3,000 years ago) sits above on a ×10 scale; an overview bar on the right is draggable.
  - **Class names:** source classes are `k-svc`/`k-ai`/`k-photo` and the fade is `tl-fade`, because the main page already styles `.ai` and `.more`.
- **Persistence:** these settings are saved on the device: appearance, mode, radius, sight, layer, Excursion range, spring filter, group picks, guide topic/radius/depth (per mode), hidden sources, visit recording and the timeline's zoom. The session also keeps the UK nation (`state.sub`, 3.30.0).

## Open threads and ideas

- **Theme picker** (deferred by the owner): Classic (current), plus the mockups in `design/mockup-themes.js`:
  - A Terracotta, B Golden hour, C Dusk (dark A), from the Tuscan-sunset palette: #E35336, #FFD3AC, #9988A1, #8A2B0E.
  - D Slate, E Overcast, F Storm (dark D), from the Stormy-morning palette: #6A89A7, #BDDDFC, #88BDF2, #384959.
  - Planned as a Settings section next to Appearance (Auto/Light/Dark, done in 3.21.0). B and E have no dark version yet.
- **Wales (Cadw)** register: not added; check whether DataMapWales WFS allows CORS.
- **Indigenous history (History mode):** the owner wants Indigenous history, prehistory, prominent Indigenous cultural sites and original place names, not territory maps (Native Land Digital isn't needed). Done in 3.12.0: area-card sections, Wikidata site types and names, guide `indigenousName`. Possible later: official dual names from New Zealand's Gazetteer (LINZ, needs a key) and Canada's CGNDB (`geogratis.gc.ca`, not on the sandbox allowlist, CORS unchecked); Australia has no single open source.
- **Unverified live** (blocked from the sandbox): OSM Overpass features (street trees, OSM peaks and springs, fishing spots), the BRGM geology layer, and Wikivoyage/Commons (tested with simulated responses only).
- **Only testable on a phone:** haptics, compass/Look, Add to Home Screen, Google Maps links, and a real long press on the map (tests use a right-click, which fires the same event).
- **New sources the owner chose (next):** Europeana, DPLA, Trove, NPS, Flickr, Mapillary, OpenTripMap, MapTiler, Mindat and Recreation.gov, each with a free key stored on the device like eBird. Check each one's CORS first and add its host to the sandbox allowlist for live tests. **Photo and archive sources (Flickr, Mapillary, Europeana, DPLA, Trove) enrich existing cards and pins with photos, not new pins.** NPS, OpenTripMap, Mindat and Recreation.gov add places, which slot into the categories.
- **Possible later:** more registers (Netherlands Rijksmonumenten, Wales), and France via the new data.gouv API if it gains geo search.

## Testing

Playwright and Chromium are preinstalled (`require('playwright')` works anywhere). Run a test from the repo root:

```bash
node tests/nature.test.js
```

Each test prints its findings and ends with `errors []` (page errors). Screenshots go to `tests/out/` (gitignored).

- **Local server:** tests that need real network answers start `tests/serve.js` (`http://localhost:<port>`). Several services (Nominatim, Open-Meteo) refuse pages opened from `file://`, and service workers need http. Tests run with `serviceWorkers: 'block'`, because requests made by a service worker bypass Playwright's routes (except `offline`, which needs it and uses its own server; Playwright's `setOffline` doesn't reach the service worker either).
- **Simulated responses:** tests use `page.route` to let real hosts through and fulfil the rest with fixtures in the documented formats. Fixtures live in `tests/fixtures/`: stand-in photos, map tiles, and a sample Burbank guide. Wikimedia (429 from the sandbox) and Overpass (blocked) are always simulated.
- **Live tests:** `geology-live`, `in-season`, `soil-climate-quakes`, `gbif`, `heritage-registers`, `skyline`, `excursions` and `ebird` can time out when a service rate-limits after many runs. Re-run later before suspecting the code.
- **Network:** the cloud environment's allowlist already includes every data service above (Wikidata, Wikipedia, Commons, Macrostrat, GSJ, BGS, BRGM, Geoscience Australia, iNaturalist, GBIF, eBird, Open-Meteo and its archive, USGS, ISRIC, the HES/HED/NIAH/HE ArcGIS hosts, Wikivoyage en/ja, PANGAEA, Overpass, Kew, the French portal). The live tests need nothing extra.

| Test | Covers |
|---|---|
| `nature` | Mode switch, Nature sources (simulated), land card, prompt, guide import, reload |
| `places-library`, `go-box`, `gps-toggle`, `dock`, `sheets`, `depth-help` | Places library, Go box parsing and geocoding, GPS pause, dock, sheets, ? help |
| `area-name` | Nature card heading follows the place: away spot, then back to GPS, then a mode swap (jumping mid-search) |
| `show-less` | Open Nature and History area cards: Show less at the top and the bottom, and closing from the bottom scrolls back to the card |
| `wikidata-links` | "Where … died" and fact-grid names become article links after one lookup (simulated Wikidata), names without articles stay plain, redraws reuse the answers, tapping opens the panel |
| `guide-known` | Prompts list places already in AI guides in their own section (Tokoname: 24, ids and Japanese names, once even after a second import), the 30-place list keeps other places, none when too far, a Town guide reaches further; History, Nature, hot springs and fishing kept apart |
| `area-guide` | History area card with ChatGPT's Tokoname guide (simulated Nominatim/Wikipedia): AI guide tag when closed; Wikipedia intro kept and the AI summary in the labelled section, named for the guide's area, its 8-step timeline in the card's Timeline; reaches 5 mi not 7; Nature ground facts 3 km |
| `timeline` | Dates in words, merging (guide + Wikidata + Wikipedia as one); Tokoname area card (simulated Nominatim, Wikipedia history, Wikidata founded date, Commons photos): one Timeline, bar to scale, first four moments open in place and stay open through a redraw; full view with Japan's periods, centuries, era-coloured line, folds open and fold back, a group spreads out, a moment opened with its period and sources, photo full screen, All/Decades (remembered), no sideways scrolling, Back and × close; a guide place card's timeline; dark era colours; place page with England's periods from the session |
| `guide-file` | Reply as: Parts to paste by default; File to download changes every prompt (wander.json, built in steps, fallback to parts) and is remembered; Import file reads ChatGPT's Tokoname file (24 places), two part files at once, and a non-guide file says so |
| `guide-parts` | Prompts ask for parts of 8 (12 town-wide), any reply continues; parts pasted one by one or all at once become one guide; a cut-off last part; a single block as before |
| `chain-skip` | Not-places skipped (Acapulco, In-N-Out, Starbucks, El Torito, LAPD, Onassis Foundation, LA Open; live Wikidata types), kept when first-here or historic; restaurants, museums, the Music Center and LGBT Center kept; a saved card is checked on reopening; a 46th card is checked; during a whole search with a slow Overpass the chain card never shows |
| `appearance` | Settings → Appearance on a dark and a light phone: Auto follows, Light and Dark override (page and status bar), remembered after a reload with a correct first frame, the place page too |
| `go-row` | The Go box under the title with no position, then starting the row under the map with the Types/Sources icons on one line (390 px), widening while typing, the arrow searches and empties it, no "You", none in Settings |
| `guide-reach` | AI guide Area has 3 mi; guide places out to 6 mi show with a ½ mi radius, in their own section; a 10 km one and another town's guide stay hidden; from elsewhere exactly those within 6 mi show |
| `drop-pin` | Long press (right-click in the test) drops a pin; closing removes it; Look around here searches there, moves the map and records it in Places |
| `area-levels` | History area cards closest first (hamlet, town, county near Lake Arrowhead; simulated Nominatim), the two sections, a city with one card |
| `steady-rows` | Nature land card (live iNaturalist lists, stand-in photos): redraws keep photo elements and a sideways row's scroll; a section arriving above (simulated eBird) doesn't disturb it; a scrolled group chip row stays; list cards reorder keeping their elements |
| `offline` | Service worker on: first visit saves app, Leaflet and fonts; a 20 s-slow server still opens instantly; no connection opens app and place page; a half-published version is refused; a new version shows "ready · Reload" in Settings and in a pop-up over the map (× hides it for that version), and the pop-up's Reload runs it offline; nothing saved → "No signal" page |
| `look-cone` | The Look cone on the map: bright amber with a white edge and a shadow, on the street map and satellite, light and dark |
| `map-layers`, `source-chips` | Street/Satellite/Terrain layers (simulated tiles), chip counts |
| `history-prompt`, `heritage-registers`, `wikivoyage-commons-he` | History prompt and archaeology, live registers (Edinburgh, Belfast, Dublin, Newgrange, London), Wikivoyage/Commons merge |
| `season-check` | In season verdicts on simulated iNaturalist and GBIF records: winter visitor seasonal, residents here all year, thin records no claim, overlapping sources not counted twice, a busier summer not scaled up, a GBIF-only visitor, a season saved by the old version, request count |
| `wd-heritage` | Wikidata heritage query: museum pieces left out (collection item kept only at its own non-museum owner), no P276 test, 500-row limit, nearest 120 listings become cards, archaeological sites never capped, two designations kept as facts (simulated Wikidata) |
| `guide-pin-move` | An AI guide place moved to its looked-up address moves its pin too: a History guide place (numbered pin, card distance) and a hot-springs guide place (Excursions pin) (simulated Nominatim) |
| `species-names` | GBIF/eBird names looked up one a second in the background; an older name (*Anas penelope*) becomes iNaturalist's and the two entries merge; an old cached miss is retried; a new miss is remembered (simulated iNaturalist) |
| `history-progressive` | Heritage cards show before a 12 s OpenStreetMap answers; its plaque joins later; the same place from both merges (simulated) |
| `sw-tiles` | Service worker on: OpenStreetMap and Macrostrat tiles saved in CORS form (not opaque), still shown, shown again offline; old v1 caches deleted (live tiles) |
| `small-fixes` | Settings checkbox words toggle the box; footer credits every source; NOAA names; native plants species only; a Nature guide link opens Nature mode; the place page asks for facts before the event check answers |
| `excursion-chips` | Hot springs chip count matches the Excursions list under each Wild/Developed filter; a switched-off section is named in the hidden note; Hot springs inside the Types menu; temperature and Closed/Historic flags (live NOAA + Wikidata, stand-in Wikipedia intros, Burbank) |
| `categories` | Category rules on 24 sample places (both modes), pin colours, the Types and Sources menus, Show all / Hide all |
| `indigenous-history` | "The name" and "Earliest peoples" (simulated Wikipedia, incl. Burbank/London/Kyoto samples), "Name in Māori" and site types (live Wikidata: Auckland marae, Stanley Park village site), guide `indigenousName` |
| `geology-live`, `soil-climate-quakes`, `in-season`, `species-groups`, `species-rows`, `gbif`, `ebird` | Live Nature data (`ONLY="Kyoto,London"` limits the places in the first three) |
| `excursions`, `skyline`, `place-timeline`, `deep-time-dates` | Hot springs and fishing, skyline peaks, place-page guide timeline, date parsing |
