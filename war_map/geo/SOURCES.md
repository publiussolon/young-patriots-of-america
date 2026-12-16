# War Map boundaries: counties and precincts

Outlines and names only. Nothing in these files says whether a party seat is filled or open, and there is no personal data.

| Layer | Source | URL | Retrieved |
|---|---|---|---|
| Counties (and county-equivalents) | U.S. Census Bureau 2024 cartographic boundary file, counties, 1:500,000 (cb_2024_us_county_500k) | https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_500k.zip | 2026-12-15 |
| Precincts | U.S. Census Bureau 2020 TIGER/Line voting districts, P.L. 94-171 redistricting files (tl_2020_<state FIPS>_vtd20) | https://www2.census.gov/geo/tiger/TIGER2020PL/LAYER/VTD/2020/ | 2026-12-15 |

Per-file URLs and processing steps are in [sources.json](sources.json). Counts and per-state notes are in [index.json](index.json).

**Caveat shown on the precinct layer:** Precinct lines are from the U.S. Census Bureau's 2020 voting districts and may not match current precincts. Check with your county election office.

## Files
- `counties/<xx>.json`: one TopoJSON per state (plus DC), loaded when a state is selected.
- `precincts/<xx>/<county FIPS>.json`: one TopoJSON per county, loaded when a county is selected.
- `index.json`: counties, voting districts, Census "pseudo" voting districts and notes per state.

## Gaps and choices
- **California, Hawaii, Oregon:** the Census Bureau's 2020 voting-district directory has no files for these states, so they show counties only.
- **Maine:** no 2020 voting districts in 10 of 16 counties (Aroostook, Franklin, Hancock, Knox, Lincoln, Oxford, Penobscot, Piscataquis, Somerset, Washington).
- **West Virginia:** no 2020 voting districts in 13 of 55 counties (Brooke, Hampshire, Harrison, Kanawha, Marion, Marshall, McDowell, Mercer, Monroe, Morgan, Preston, Raleigh, Wood).
- **Pseudo voting districts:** the Census Bureau flags some voting districts as "pseudo" (VTDI20 = P) rather than actual. This is most of Arkansas, Iowa, Kansas, Missouri, Utah and West Virginia, and part of Florida, New Jersey and Alabama. The map notes this per state and in the precinct tooltip.
- **Connecticut:** the nine planning regions (Census county-equivalents since 2022) instead of the eight historical counties; voting districts are placed in the region they fall in.
- **Alaska:** boroughs and census areas; **Louisiana:** parishes; **Virginia:** independent cities show as their own outlines.
- **New England (CT, MA, ME, NH, RI, VT):** voting districts are town or city wards and precincts.

Rebuild: /workspace/ypa-geo-work/build.py (mapshaper) then post.py.
