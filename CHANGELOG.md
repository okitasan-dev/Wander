# Wander changelog

## Unreleased

## 3.91.1

- Closed everyday businesses from OpenStreetMap, such as a chain restaurant, no longer show in History unless something says they matter: a date, a listing, an article, a description or a notable former use.

## 3.91.0

- Badges for notable events: I was there and Decade hopper, plus two surprises.
- Marking an event Seen no longer marks its venue or another event there. Events already marked Seen count once the app is opened.

## 3.90.0

- Filter's From my AI guides works like Kinds and Sources: uncheck a guide to hide its places and walking tours without deleting it. A place another guide or source has too stays.
- Only shows just one guide; Show all and Hide all cover the section; Latest import moved to Show only.

## 3.89.0

- The AI guide's Focus has Notable events: famous visits, concerts, protests, crashes, firsts and more, tied to a spot. Everything now makes a separate search for them.
- Events show their date and why they mattered on the card, and have their own theme chip.
- An event no longer folds into the card of the place it happened at. The syntax test also catches a name declared in both common.js and a page.

## 3.88.3

- Photo credit links on cards, and any other link without a color of its own, are readable in dark mode.

## 3.88.2

- Place and day trip cards show what the place is, with a dot in its pin's color, and its themes, in the same words as the filters. Settings → Show can hide it.
- Ruins & lost places is now dark red and Public art & oddities magenta, so they are easy to tell from Ancient & archaeological.

## 3.88.1

- In My guides, swipe an import left (or tap it) to delete just that import. Places another import also found stay.
- Undo stays in view while you scroll the guide list.

## 3.88.0

- Filter has a new section, From my AI guides: all your guides, the latest import, and a row for each Focus that found places here, in the Focus menu's words.
- After importing a guide, Show only these shows just that import.
- Older guide places are listed under a Focus only where it's certain which search found them.

## 3.87.2

- Audio tour asks ChatGPT to leave sources out of its replies, so Read Aloud no longer speaks them. Ask for them in the chat if you want them.

## 3.87.1

- The satellite map no longer shows thin white lines between its squares, most visible part-way through a zoom.

## 3.87.0

- Tap a card's title, or the lines under it, to open or close it: places, area cards and day trips with an AI guide. An open walking tour closes from its title too.
- A place's own page, which the title used to open, is now **Full page** among an open card's buttons. The extra Show less at the top of open area cards is gone.
- AI guide → Focus marks topics already researched nearby with a plain dot instead of a second checkmark, and "Previously researched nearby" names the AIs.

## 3.86.0

- Low data, a new switch at the end of Settings → Search & display, off by default. It uses ordinary-size satellite images (about a quarter of the data), smaller versions of large photos, and keeps only the small photos when saving an area offline.

## 3.85.0

- Satellite images are sharper on phones and other high-resolution screens: each square is drawn from the next zoom level's images, still from Esri with no key. A view downloads about four times as much image data.
- Satellite zooms one step closer. Where Esri has no close-up, or with no signal, the wider image is enlarged instead of a grey "Map data not yet available" square.
- Up to 1,200 map images are kept for offline (600 before), and satellite ones are saved at their real size.

## 3.84.1

- The map library (Leaflet and its grouped pins) is stored with Wander in `vendor/` rather than loaded from cdnjs, so a first visit no longer fails when that site is down or blocked.
- Tests each use their own port, so they can run at the same time.

## 3.84.0

- History shows vanished places from OpenHistoricalMap, up to 40 per search, with their dates and a link to the source. They feed Then and now and have their own Filter entry, "Vanished place".
- Renamed buildings that still stand are left out, and guessed closing dates show as "First recorded" instead.
- Approximate years on cards read "≈ 1967" rather than "≈ around 1967".

## 3.83.0

- Heritage listings load in cities with thousands of them, such as Rome, Paris and London, where the search used to time out.
- In crowded cities, History adds up to 40 of the best-known places in the whole search radius when Wikipedia's nearest 40 articles run out before its edge.
- An opened AI guide card keeps the details it loads, so its timeline shows again.
- When a far better GPS fix shows the first search was in the wrong place, Wander searches the right spot at once.

## 3.82.22

- Nearby searches prefer working OpenStreetMap servers and pause failing ones. Wander checks maps.mail.ru before sending it search coordinates as a fallback. Up to 64 saved areas remain available for 30 days during outages.

## 3.82.21

- Map diagnostics fit the app's look: the app's chevron on the fold, and the report in a light rounded box.

## 3.82.20

- Map diagnostics now recognize ID-only XML test results, show HTTP status and response format when available, and explain missing details in saved searches.

## 3.82.19

- Expand an OpenStreetMap warning to check response times, test both servers and copy a report without location details.

## 3.82.18

- On desktop, the handle at the top of Settings and other popups looks like the side panel's handle, with no grey pill on hover. Click it to close.

## 3.82.17

- On desktop, click the handle at the top of Settings or another popup to close it.

## 3.82.16

- Nearby defaults to 2 miles and remembers your chosen distance. Wander can read OpenStreetMap XML results and retries empty failed searches on reopening. Shorter desktop windows with a mouse keep the wide layout.

## 3.82.15

- Audio tour asks ChatGPT to open with an evocative scene and follow a place through its history before returning to the present.

## 3.82.14

- Removed the explanation beside Retry in the nearby error notice.

## 3.82.13

- Removed furigana, its settings and the offline dictionary. Japanese names and original article text remain intact.

## 3.82.12

- Furigana readings sit centred over their words without spreading the kanji apart, and kana such as の stays in line.
- Dictionary guesses only for words of two kanji or more; single-kanji guesses were mostly wrong in names.
- Settings: the furigana note is shortened to "Dotted readings are dictionary guesses."

## 3.82.11

- Japanese titles without supplied readings now use an offline dictionary. The first use downloads 1.34 MB. Dotted underlines mark estimated readings, which can be wrong for names.

## 3.82.10

- Regular map cards now show furigana above Japanese titles when Wikipedia, OpenStreetMap or Wikidata supplies a matching reading.

## 3.82.9

- Japanese guide prompts now ask for hiragana readings. Show supplied readings above Japanese place names on cards, dropped pins in My guides and tour stops. Furigana is on by default and can be switched off in Settings.

## 3.82.8

- My guides shows saved names and place types for dropped pins. Expand a pin for a short description or search by local name or place type.

## 3.82.7

- Single-place answers to “What’s here?” stay on your dropped pin even when the assistant gives a different location or only an address. Paste the original answer again under AI Guide to restore a missing marker.

## 3.82.6

- Audio tour asks ChatGPT to offer Continue and two local topics as tappable replies between sections, with a spoken question if suggestions are unavailable.

## 3.82.5

- Choose Audio tour below Explore in the ChatGPT menu for a guided story in three replies. Use Read Aloud for each part, then pick a topic or say “keep going”.

## 3.82.4

- The eBird and National Park Service keys sit with the translation email and Listen with Azure at the end of Settings → Search & display.
- On a summary in another language, each Listen button names its language: "Listen · Japanese" under the original, "Listen · English" inside the translation box.

## 3.82.3

- Listen with Azure moved into Settings → Search & display, beside the other keys and the translation email, as a one-row section that opens to its settings.

## 3.82.2

- Listen with Azure fits the app's look: a small Listen chip on cards, a compact player above the dock (glass in iOS style, a raised surface in Material) with play/pause and close icons, and a tidier Settings section that opens like Search & display, with the usage bar under the monthly limit.

## 3.82.1

- Listen with Azure estimates monthly characters and card narrations remaining in this browser. Get warnings at 80% and 95% usage and optionally stop new requests at your chosen limit. Saved audio still plays.

## 3.82.0

- Listen to card descriptions with Azure Speech. Choose a voice and speed in Settings, preview English and Japanese, and replay saved audio. The default voice is William Multilingual (Australia).

## 3.81.8

- Dragging a desktop row sideways no longer opens an item when you release the mouse.

## 3.81.7

- On desktop, drag sideways with the mouse or use the scrollbar to browse species, group filters, themes and walking tours.

## 3.81.6

- The translation email setting now looks and saves like the eBird and NPS key fields: it saves as you type, shows a check mark once saved, and is removed by deleting the text.
- When MyMemory's free daily translations run out, the sources chip above the list says so, with when the limit resets and, if no email is saved, where to add one.

## 3.81.5

- Settings → Search & display now lets you save or remove an optional email for MyMemory translation requests. Wander excludes it from backups.

## 3.81.4

- The "sources unavailable" line above the list is now a small chip. Tap it to see why each source failed (busy, a service problem, no answer in time, no connection) and to retry.

## 3.81.3

- After you tap More in the tour, a new screen, The full story, lights up the opened card so you can see what it revealed before moving on.

## 3.81.2

- The tour no longer offers "Do it for me": where a tap is expected, "Your turn: tap the glow" waits for you to find and tap it yourself. Back and Exit stay.
- The tour's AI guide screen has Show me now: four short steps through the AI guide menu (pick a focus, open ChatGPT, paste the reply, or import a file). Practice taps send and import nothing. Next still finishes the tour.

## 3.81.1

- In dark mode the tour's panel is lighter, with an accent edge, and the rest of the screen dims more, so the panel stands out from the app. It also follows Settings → Appearance when that differs from the phone.

## 3.81.0

- The guided tour is restyled like a game tutorial: 11 short screens with progress dots, a glowing target to tap (or "Do it for me"), and a "Nice! You did it." when you tap it yourself.
- The tour highlights the ChatGPT button on each card: what one tap gets you (old and new photos, a map of nearby sights, a timeline, stories and legends), free with no paid plan, and a real "Try it for real" link.
- Finishing the tour earns the new Tour complete badge. A first visit offers the tour by itself, once. Settings' replay is now a small "Replay tour" link in the App row.

## 3.80.1

- The map opens in Satellite view with road and place labels when there is no saved map style. Wander remembers your choice in Map layers.

## 3.80.0

- Take a guided tour from the welcome screen or replay it from Settings. Try your own location or explore Bath, England.
- Follow the highlights to open a place card, change your search distance, explore AI features and find Nature mode. Distance choices are saved. Practice steps do not send questions to AI or import guides.

## 3.79.3

- On desktops and tablets, search stays centered where space allows, with the loading circle on its left. Filters and Then and now open below their buttons.
- Tap the list handle to collapse or fully expand the list. Drag or swipe to stop halfway.

## 3.79.2

- On desktop and tablets, the search bar leaves room on its left for the loading circle and stays in place while results load.

## 3.79.1

- Saved guide places on the map fit the app's look: crowded dots join a small ring with their count, the popup has pill buttons (Explore here, View details) like a dropped pin's, the Map layers switch says "Saved guide places", and a lost place's years show once in its details.

## 3.79.0

- Saved guide places beyond the nearby search appear as dots on the map. Groups show how many places are saved. Hide them in Map layers.
- Tap a dot to read saved details or choose Explore here to start a nearby search there. Panning leaves the list unchanged.

## 3.78.3

- Nearby reuses complete OpenStreetMap searches for 24 hours, including after a radius change. If a live search fails, Wander can show saved results up to seven days old.
- Separate notices identify partial results, saved copies and unavailable sources. Simplified History and Nature searches.

## 3.78.2

- Tap the place count above Nearby results to change the search radius. The choice stays in sync with Settings.

## 3.78.1

- Vanished pins keep their kind's colour with a dashed ring, so their numbers are readable; Explore on map no longer fades every pin.
- The note about partial coverage in a wide map search is styled like the other notices; walking time is left out past an hour; a lost place's year is no longer shown twice.

## 3.78.0

- Nearby respects the selected radius and lists vanished places by distance. Day trips and regional guides keep their own ranges.
- Explore on map fits saved guide places and tour stops. Tap Nearby to return to your usual radius.

## 3.77.3

- Show sourced approximate locations for vanished places with dotted pins and labels. Enable uncertain locations in Then and now to see lower confidence pins.
- Guide imports summarize location confidence and offer a shortcut to the map.

## 3.77.2

- While a search loads, the notice over the map is just a small spinning circle at its top left, so it no longer covers the map buttons. Messages such as errors still show in full.

## 3.77.1

- The AI guide sheet matches the iOS and Material looks: Create guide / My guides as one switch, each city a rounded card with chevrons, rounded action buttons, and research history without raw coordinates or zero counts.

## 3.77.0

- Browse saved guides by locality in My guides. Search by area, place or focus and sort by distance, date or name.
- Check nearby research before creating a guide, review search details for new imports and export individual guide backups.

## 3.76.1

- Any time now respects the checkbox for vanished places with no known date.
- Map markers use the same vanished-place rules as the list, including former uses and ruins.

## 3.76.0

- The year slider is replaced by Then and now (the clock under the map): show places Still here, Vanished or Both, and vanished places from before 50, 75 or 100 years ago, or any time. Places count by when they first existed, so a 1960s general store shows and a recent chain shop doesn't.
- Vanished places are grouped by when they went. Places with no known date are tagged and can be switched off. Ruins and buildings whose old use is gone count as vanished.
- Every History search now looks for closed or demolished places of any kind in Wikidata (the earlier lookup found nothing), and for former shops in OpenStreetMap.
- The Vanished places AI guide uses the same date rule and a smaller research budget.

## 3.75.1

- History guides now offer separate focuses for Vanished places and Ghost towns & abandoned places.
- Around me with Everything also asks for a brief search for vanished sites.

## 3.75.0

- In History, choose Vanished to see places gone today. Move the year slider to see which stood then, or choose All places to follow successive buildings at one address.
- Cards can show former names, previous uses, shared architects and historical photographs. Nearby views are labeled.
- The lost-places guide asks for evidence linking each site to its exact location.

## 3.74.0

- Pan the map and tap Search this area to find places in the visible part of the map. Wider views prompt you to zoom in.
- Tap Nearby to return to your selected spot or latest GPS position with your usual radius.

## 3.73.0

- Wander reuses nearby searches for up to ten minutes as you walk. Refresh clears the search cache.
- In dense areas, Wikipedia and OpenStreetMap can add a second batch of places while the first results are visible.
- Redrawing the map skips duplicate comparisons between unchanged places.

## 3.72.0

- Nature shows elevation, geology, species and other sections as their sources respond. Switching locations or modes keeps late results out of the new view.
- Place pages show the main photo as soon as it is available, without waiting for history, trivia or the rest of the gallery.

## 3.71.1

- The All places, Still here and Vanished buttons now use the app's accent colour instead of black.

## 3.71.0

- In History, choose All places, Still here or Vanished in Filter or beside the year slider. Dashed sepia pins mark vanished places and former uses.
- The slider distinguishes founding, occupancy, construction, rebuilding, closure and demolition. Cards flag estimates and conflicting dates.
- Successive places at one address stay separate when their documented dates do not overlap.

## 3.70.0

- Settings → Backup now offers larger on-device storage for guides and Seen. Wander verifies each transfer and lets you move back if the lists fit.
- Added recovery for interrupted restores and protection against conflicting edits across tabs.

## 3.69.0

- Protect saved guides and journal entries when storage fills up or another tab changes a guide.
- Keep the previous offline copy if an update fails. Preserve distinct older guides during backup restores and keep the latest revision of newer guides.

## 3.68.2

- Timelines no longer read money amounts, counts or measures as years ("a $1500 loan" was placed at 1500). A real year later in the same sentence still counts.

## 3.68.1

- Nearby searches identify unavailable sources and offer Retry. Brief network failures get a limited automatic retry, and missing facts can load on refresh.
- While Wikidata is unavailable, Wander uses clear English descriptions to keep obvious events off the map.

## 3.68.0

- Nearby searches start while Wander looks up the address and can continue using coordinates if the lookup fails.
- Guide descriptions and historical facts can appear while slower map results load. Merged places keep their guide descriptions.
- Wander spaces out address requests and cancels outdated searches when you switch locations or modes.

## 3.67.7

- A nearby OpenStreetMap point can refine the pin for a plaque, statue or similar marker when its name and Wikidata ID match.

## 3.67.6

- Recurring events and fairs no longer qualify as places just because their descriptions mention a historic venue or first local appearance.
- Unnamed plaques show inscription excerpts. Wander now keeps distinct markers and similarly named Wikivoyage sights separate.

## 3.67.5

- Cards checked by an earlier version are checked again when the not-a-place rules change, so Pacific Media Expo disappears from saved results too.

## 3.67.4

- Conventions, festivals, parades and fairs (such as Pacific Media Expo) are no longer listed as places. Markets still are.

## 3.67.3

- The Go box's Recent list no longer opens as a thin sliver after it had been scrolled.

## 3.67.2

- AI prompts avoid repeated instructions and use country-specific examples. History requests use the selected spot for local research.
- Guide cards show local names. Google Maps keeps reliable coordinates and uses local names with an address or nearby locality when appropriate.

## 3.67.1

- ChatGPT place questions no longer ask it to close with a research archive, a final photo and a reflection.

## 3.67.0

- “What was here before?” now opens one ChatGPT request from place cards, dropped pins and the map dock. It covers past occupants, buildings and nearby changes, with shorter answers when records are scarce.
- History requests prioritize sources in the local languages of the selected spot and translate findings into your reading language.

## 3.66.1

- ChatGPT depth now offers Quick look and Explore on place cards and in Settings. Previously saved Investigate preferences use Explore.

## 3.66.0

- Choose **What was here before?** from a place card’s ChatGPT menu or from **What’s here?** on a dropped pin or the dock. Explore earlier buildings and land use, trace businesses at an address, or walk the same block through the decades. Answers stay in ChatGPT.

## 3.65.1

- The ChatGPT depth choice opens as a small menu beside its arrow, with a tick on your default: no title, nothing highlighted, and a tap outside, a scroll or Escape closes it. Arrow keys and Tab work on a keyboard.

## 3.65.0

- Choose Quick look, Explore or Investigate for ChatGPT on place cards. Save a default in Settings or use the arrow beside ChatGPT for one question.

## 3.64.0

- ChatGPT place cards tailor illustrated stories, maps and timelines to the location and how you explore it. Long prompts can be copied in full.

- Added shared instructions for Claude and Codex, including task handoffs and pull-request review.

## 3.63.0

- Added Wikidata film and burial themes and possible swimming pools.

Earlier releases are documented in Git history and the project notes in CLAUDE.md.
