import {geoAlbersUsa, geoPath} from 'd3-geo';
import * as topojson from 'topojson-client';
import fs from 'fs';
import {presimplify, simplify, quantile} from 'topojson-simplify';
let topo = JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json')); topo = presimplify(topo); topo = simplify(topo, quantile(topo, 0.12));
const FIPS={"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
const feats = topojson.feature(topo, topo.objects.states).features.filter(f=>FIPS[String(f.id).padStart(2,'0')]);
const proj = geoAlbersUsa().fitSize([960,590],{type:'FeatureCollection',features:feats});
const path = geoPath(proj).digits?geoPath(proj).digits(1):geoPath(proj);
const out={};
for(const f of feats){ out[FIPS[String(f.id).padStart(2,'0')]] = {d: geoPath(proj).digits(1)(f), c: geoPath(proj).digits(1).centroid(f).map(n=>Math.round(n))}; }
fs.writeFileSync('us-map-paths.json', JSON.stringify(out));
console.log(Object.keys(out).length, fs.statSync('us-map-paths.json').size);
