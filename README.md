# Young Patriots of America: national website

A fast, static, no-build site for the Young Patriots national organization. It replaces the current site at <https://youngpatriotsofamerica.org/>. Look and feel (navy and gold palette, Georgia headings, header/footer flow) follow the Young Patriots of North Carolina site.

Plain HTML, CSS and JavaScript. No framework, no build step, no backend. Vercel serves it as-is with zero config.

## Pages

| Path | What it is |
| --- | --- |
| `/` | National hero, mission, Find / Start / Join calls to action, chapter map, "Coming soon: War Map" teaser |
| `/chapters/` | Chapter directory: US map, state panel, search, filter by state and type, list of states with no chapter |
| `/start-a-chapter/` | Plain-English guide plus an application-email builder (mailto and Gmail links) |
| `/join/` | Pick a state, see who to contact; national contact options |
| `/about/` | About, how the network is organized, regional and special accounts |

## Preview locally

```bash
python3 -m http.server 8000     # from the repo root
# open http://localhost:8000
```

Any static server works. The site uses root-relative paths (`/assets/...`), so serve the repo root, not a subfolder.

## Deploy on Vercel

1. In Vercel choose **Add New → Project** and import this GitHub repo.
2. Framework preset: **Other**. Leave Build Command and Output Directory empty. Root Directory is the repo root.
3. Deploy. Every push to `main` redeploys.
4. Project **Settings → Domains**: add `youngpatriotsofamerica.org` (and `www`), then point the DNS records at Vercel as it instructs.

The canonical URL and Open Graph image URLs in each page's `<head>` already use `https://youngpatriotsofamerica.org`.

## Contact details (edit in one place)

`assets/site-config.js` holds the national X handle and the contact emails.

- `applicationsEmail`: where chapter applications go. Set to `ypapplications@gmail.com`, the applications inbox the current site uses.
- `generalEmail`: **TODO.** The current site publishes no general national email. Fill this in and it replaces the applications address on the Join page, the footer and the "Email the national team" buttons.
- `xHandle` / `xId`: the national X account `@YPsOfAmerica`, used for follow and DM links.

## How to add a chapter

Everything on the map, directory, counts and Join page comes from **`data/chapters.json`**. Add one object to the `chapters` array:

```json
{
  "id": "tennessee-state",
  "name": "Young Patriots of Tennessee",
  "level": "state",
  "state": "TN",
  "area": "",
  "x": "YPsOfTennessee",
  "x_id": "1234567890",
  "email": "",
  "website": "",
  "source": "where you verified it"
}
```

- `level`: `state`, `state-region` (a part of a state, e.g. Northeast Ohio), `city`, `regional` (multi-state), or `special`.
- `state`: two-letter code. Leave empty for regional and special accounts, which appear in the directory but not on the map.
- `area`: the city or area name for `city` and `state-region` chapters.
- `x`: the X handle without the @. `x_id` is the numeric X user id, used for the "DM on X" button. Leave it empty and the DM button is hidden. Look it up with any "X user id" tool.
- `email` and `website` are optional. Only add contact details the chapter has made public.
- Only list chapters you have verified. Keep `_verified_through` and `source` current.

Save, commit, push. A state with a `state` chapter shows in navy on the map; a state that has only city or area chapters shows lighter; a state with none shows "No chapter yet — start one".

## Files

```
index.html, chapters/, start-a-chapter/, join/, about/, 404.html
assets/styles.css      all styles (palette variables at the top)
assets/app.js          map, directory, forms, nav (no dependencies)
assets/site-config.js  national contact details
assets/us-map.js       generated US map paths (see scripts/build-map.mjs)
assets/yp-badge.svg    badge / logo, favicon, OG image, flag.png (from the current site)
data/chapters.json     the chapter list
scripts/build-map.mjs  how us-map.js was generated (needs d3-geo, topojson-client, topojson-simplify, us-atlas)
```

## Later adds

The War Map is a placeholder teaser on the home page. North Carolina's version lives at <https://youngpatriotsnc.com/war_map/>.
