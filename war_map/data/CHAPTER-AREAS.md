# Chapter areas (War Map, Chapters layer)

`chapter-areas.geojson` gives each city and county chapter in `/data/chapters.json` a red dot and, where one exists, an outline. Entries match a chapter by `id` **and** `state`. A city or county chapter with no entry here gets no dot. "Area" chapters (`state-region`) get a dot only if they have an entry here (Southern Shenandoah has a dot, no outline); Western Kansas and Northeast Ohio have no entry and are listed as before.

Properties: `id`, `state`, `kind` (`city`, `county`, `area`, `cdp` or `point`), `label`, `geoid` (Census GEOID, where there is one), `pt` ([lng, lat] of the dot), `src`.

| Chapter | Outline | Dot |
|---|---|---|
| Mesa AZ, Wichita KS, Miami FL, Atlanta GA, Coeur d'Alene ID, Lewiston ID, Kansas City KS, Charlotte NC, Raleigh NC, Youngsville NC, Cincinnati OH, Columbus OH, Portland OR, Dallas TX, Richmond VA, Eau Claire WI | City limits: U.S. Census Bureau 2024 cartographic boundary file, places, 1:500,000 (`cb_2024_<state FIPS>_place_500k`, https://www2.census.gov/geo/tiger/GENZ2024/shp/), simplified with mapshaper (interval 80 m) | Census 2024 Gazetteer internal point (https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip) |
| Polk County FL | The county outline from `war_map/geo/counties/fl.json` (Census `cb_2024_us_county_500k`) | Census 2024 Gazetteer county internal point |
| Cobb County GA | The county outline from `war_map/geo/counties/ga.json` (Census `cb_2024_us_county_500k`) | Census 2024 Gazetteer county internal point |
| Franklin County NC | The county outline from `war_map/geo/counties/nc.json` (Census `cb_2024_us_county_500k`) | Census 2024 Gazetteer county internal point |
| Wake County NC | The county outline from `war_map/geo/counties/nc.json` (Census `cb_2024_us_county_500k`) | Census 2024 Gazetteer county internal point |
| Harvey County KS | The county outline from `war_map/geo/counties/ks.json` (Census `cb_2024_us_county_500k`) | Census 2024 Gazetteer county internal point |
| Hampton Roads VA | The seven cities of Hampton Roads (Chesapeake, Hampton, Newport News, Norfolk, Portsmouth, Suffolk, Virginia Beach), dissolved from `war_map/geo/counties/va.json` | Norfolk's Census 2024 Gazetteer internal point |
| Vashon Island WA | Vashon CDP: U.S. Census Bureau 2024 cartographic boundary file, places, 1:500,000 (`cb_2024_53_place_500k`), simplified with mapshaper (interval 80 m) | Census 2024 Gazetteer internal point |
| Southern Shenandoah VA (Area chapter) | None: the chapter's X account names Lynchburg and "the surrounding counties" but gives no county list | Lynchburg city's Census 2024 Gazetteer internal point |
| Buckhead GA | None: Buckhead is an Atlanta neighborhood with no Census boundary | The published neighborhood center used by the NC site's `data/yp-chapters.json` (33.8487, -84.3733) |

Kansas City is Kansas City, Kansas (place GEOID 2036000), confirmed by the project owner on 2026-12-16.

Retrieved 2026-12-16; Wichita, Vashon Island and Southern Shenandoah added 2026-12-19; Cobb County added 2026-12-19; Raleigh NC added 2026-12-20; Youngsville NC added 2026-12-23; Franklin County NC added 2026-12-24; Wake County NC added 2026-12-30; Harvey County KS added 2026-12-30. Rebuild with `/workspace/ypa-geo-work/build_chapter_areas.py` (mapshaper). To add a city chapter, add its place GEOID to `PLACES` in that script and rerun it.
