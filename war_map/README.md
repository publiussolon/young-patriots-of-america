# National War Map

`/war_map/` is a US state map in the dark style of the North Carolina War Map (https://www.youngpatriotsnc.com/war_map/). Clicking a state opens its **state party guide**: how that state's Republican Party is organized, how to get in the room, key dates, a "Want help running?" box, the state's Young Patriots chapters, Share and Copy link, and the rules citation with sources.

Files: `index.html`, `war-map.css`, `war-map.js` (plain JS, no build step), `data/states.json`. The map shapes come from `/assets/us-map.js`, and chapters come from `/data/chapters.json`.

Deep link: `/war_map/?state=OK` opens Oklahoma's guide.

## Rules for adding a state

- Use only the state party's own rules, bylaws or plan of organization, or state election law. Every level, step and date needs a `cite`, and every document you used goes in `sources` with its URL and the date you read it.
- An unknown date is `"TBD"`, never a guess. You can put the rule's window in `note` (for example, "In April or May").
- Use aggregate facts only. No names, emails, phones or addresses of party officials.
- A state that is missing from `states.json` shows "Rules for this state haven't been compiled yet. Check with your state GOP."
- `"status": "blank"` is no longer used by any state (Texas was blank until Dec 15, 2026).

## Schema (`data/states.json`)

```
{
  "_verified_through": "YYYY-MM-DD",
  "_schema_version": 2,
  "states": {
    "<USPS code>": {
      "status": "compiled" | "blank",
      "name": "Oklahoma",
      "party": { "name": "Oklahoma Republican Party", "site": "https://okgop.com/" },  // official site, checked
      "method": "meeting" | "ballot",   // how the base seat is filled: precinct meeting/caucus, or primary ballot (map color)
      "base_unit": "one line: the first party seat and how it's filled",
      "summary": "2-3 sentences on how the party is built",
      "levels": [ { "level": "Precinct", "body": "Precinct Committee", "detail": "...", "cite": "Rule 4.2.1" } ],  // bottom to top
      "steps": [ { "title": "Go to your precinct meeting.", "body": "...", "cite": "Rule 6.1.1" } ],  // How to get in the room
      "timing": [ { "label": "State convention (2027)", "value": "TBD | a date the rules back up", "note": "...", "cite": "..." } ],
      "between_elections": null | { "title": "...", "body": "...", "cite": "..." },  // vacancy or appointment route
      "rules_line": "Rules: <document> <sections>. Confirm with your county party.",
      "sources": [ { "title": "...", "url": "https://...", "retrieved": "YYYY-MM-DD" } ],
      "caveats": [ "Anything uncertain or not verified: rules not reviewed, a host outside the party site, a year inferred from a term length" ],
      "deep_link": null | { "url": "...", "label": "...", "note": "..." }  // the state's precinct-level War Map, if any
    }
  }
}
```


## Map build (NC-style, MapLibre)

The page mirrors the NC War Map (youngpatriotsnc.com/war_map/): full-bleed MapLibre GL 4.7.1 map on the OpenFreeMap dark style, topbar only, floating left panel on desktop (map, legend, then panel on mobile), "GOP Party" / "Chapters" layer tabs, Esri ArcGIS search (suggest at 4+ characters; any result resolves to its state), and a state guide modal that opens on click and leaves the state panel open when closed.

- `index.html`, `war-map.css` (NC stylesheet plus a "National War Map" section), `war-map.js`.
- `data/us-states.geojson`: 50 states + DC from the Census cartographic boundary file `cb_2024_us_state_20m`, simplified. Properties: `code`, `name`, `label` [lng,lat], `bbox` (Alaska's bbox is overridden so it fits across the antimeridian).
- Rebuild it with `scripts/build-war-map-states.py` (needs pyshp and shapely; point it at the downloaded shapefile).
- Deep links: `?state=XX` and `&layer=chapters`.

## Compiled states (schema v2, Dec 15, 2026)

50 of 50 states are compiled (AK, AL, AR, AZ, CA, CO, CT, DE, FL, GA, HI, IA, ID, IL, IN, KS, KY, LA, MA, MD, ME, MI, MN, MO, MS, MT, NC, ND, NE, NH, NJ, NM, NV, NY, OH, OK, OR, PA, RI, SC, SD, TN, TX, UT, VA, VT, WA, WI, WV and WY). Texas was added on Dec 15, 2026 from the Republican Party of Texas General Rules (as amended June 12, 2026, texasgop.org) and Texas Election Code chs. 41, 171 and 172; it is red (precinct chairs are elected on the primary ballot).
- `caveats` (new in v2) records every uncertainty for a state. It shows in the state guide under the sources as "Notes on this entry".
- States still built from state law alone (MN, MO, CA, MA, NY, ME, WV, MD, RI) say so in `rules_line`. MO, CA, MA, NY, ME, WV, MD and RI also carry one shared caveat (`STATUTE_CAVEAT` in `/workspace/ypa-warmap-research/apply_entries5.py`) saying party rules and county bylaws may add requirements.
- ID, IL, OH, LA, MI, FL and PA were rebuilt on Dec 15, 2026 from the state party's own rules plus state law. Their caveats note third-party hosting or old amendment dates where that applies.
- The research copies (PDFs, statute pages and text extracts) are in /workspace/ypa-warmap-research/ on the build box.
- DE, MS, NJ, OR, WA and WY were compiled or rebuilt later on Dec 15, 2026 from party rules plus state law (DE 2015 rules via Wayback, MS 2012 bylaws on a third-party blog, NJ 1994-revision constitution on Scribd, OR Feb 2025 bylaws on a county site, WA Aug 2026 bylaws on wagop.org, WY Apr 2026 bylaws on a county site).
- Every compiled guide ends with one shared disclaimer (`disclaimer()` in `war-map.js`): "Based on the best available information. Check with your state or county GOP to confirm. If you've found updated information, please let us know." "let us know" is a mailto to info@youngpatriotsamerica.com with the subject "War Map update: <State>". It isn't shown for states that aren't compiled.

## Chapters tab and state logos (Dec 15, 2026, preview)

- On the **Chapters** tab, clicking a state (or `?state=XX&layer=chapters`) opens a **chapter card** instead of the party-rules guide: the state's official chapters from `/data/chapters.json` with their X handles, or "No chapter here yet. Start one." with `/start-a-chapter/?state=XX`, `info@youngpatriotsamerica.com` and `@YPsOfAmerica`. The side panel behind it shows the same chapter content. The GOP Party tab is unchanged. Since Dec 15, 2026, Texas is no longer blank: on the Chapters tab it shows the "No chapter here yet. Start one." card like any other state without a chapter, and on the GOP Party tab it has its own guide.
- **State logos**: round seals with a transparent outside, shown at 64px (56px on phones) in the header of the chapter card only (since Dec 15, 2026 they are no longer shown in the state party guide header). `logos/logos.json` lists the lowercase codes that have one; other states show no image.
- Add a logo: put the source at `/workspace/ypa-logos-src/<xx>-source.jpg`, then from the repo root run `python3 scripts/make-state-logo.py /workspace/ypa-logos-src/<xx>-source.jpg <xx>`. It writes `war_map/logos/<xx>.png` (256px) and `<xx>@2x.png` (512px) and adds `<xx>` to `logos/logos.json`. Check the crop before publishing.
