"""Build war_map/data/us-states.geojson from the Census cartographic boundary file (public domain).

Source: https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip (Census 2024, 1:20,000,000).
Needs pyshp and shapely. Usage: python scripts/build-war-map-states.py /path/to/cb_2024_us_state_20m.shp
Keeps the 50 states and DC, simplifies for display, rounds to 4 decimals, and adds a label point and bbox per state.
"""
import json, sys
import shapefile
from shapely.geometry import shape, mapping
from shapely.ops import polylabel

src = sys.argv[1]
# Alaska crosses the antimeridian; use a fixed view box for it.
BOX_OVERRIDE = {"AK": [-170.0, 51.0, -129.0, 71.6]}
r = shapefile.Reader(src)
fields = [f[0] for f in r.fields[1:]]
feats = []
for sr in r.shapeRecords():
    p = dict(zip(fields, sr.record))
    code = p["STUSPS"]
    if code in ("PR",):
        continue
    g = shape(sr.shape.__geo_interface__).buffer(0)
    g = g.simplify(0.008, preserve_topology=True)
    polys = list(g.geoms) if g.geom_type == "MultiPolygon" else [g]
    main = max(polys, key=lambda x: x.area)
    lp = polylabel(main, tolerance=0.05)
    box = BOX_OVERRIDE.get(code) or [round(v, 3) for v in g.bounds]
    def rnd(o):
        if isinstance(o, (list, tuple)):
            if o and isinstance(o[0], (int, float)):
                return [round(o[0], 4), round(o[1], 4)]
            return [rnd(x) for x in o]
        return o
    gm = mapping(g)
    feats.append({"type": "Feature", "properties": {"code": code, "name": p["NAME"], "label": [round(lp.x, 3), round(lp.y, 3)], "bbox": box},
                  "geometry": {"type": gm["type"], "coordinates": rnd(gm["coordinates"])}})
feats.sort(key=lambda f: f["properties"]["code"])
out = {"type": "FeatureCollection", "_source": "U.S. Census Bureau, cb_2024_us_state_20m (public domain), simplified for display", "features": feats}
json.dump(out, open("war_map/data/us-states.geojson", "w"), separators=(",", ":"))
print(len(feats), "states")
