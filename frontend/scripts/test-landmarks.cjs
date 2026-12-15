// Checks the landmark logic shared by the app and the server. Run from frontend/: npm run test:landmarks
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../shared/landmarks.ts');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6">
 <bounds minlat="16.5" minlon="80.5" maxlat="16.6" maxlon="80.6"/>
 <node id="1" lat="16.5100" lon="80.5100" version="1">
  <tag k="amenity" v="hospital"/>
  <tag k="name" v="Sri Rama &amp; Sons Hospital"/>
 </node>
 <node id="2" lat="16.5200" lon="80.5200"/>
 <node id="3" lat="16.5300" lon="80.5300" version="2">
  <tag k="highway" v="bus_stop"/>
 </node>
 <node id="4" lat="16.5400" lon="80.5400"><tag k="building" v="yes"/></node>
 <node id="10" lat="16.5000" lon="80.5000"/><node id="11" lat="16.5000" lon="80.5200"/><node id="12" lat="16.5200" lon="80.5200"/><node id="13" lat="16.5200" lon="80.5000"/>
 <way id="20" version="1">
  <nd ref="10"/><nd ref="11"/><nd ref="12"/><nd ref="13"/><nd ref="10"/>
  <tag k="amenity" v="school"/>
  <tag k="name" v="Govt &quot;Model&quot; School"/>
 </way>
 <way id="21"><nd ref="10"/><nd ref="11"/><tag k="highway" v="residential"/></way>
 <relation id="30"><member type="way" ref="20" role="outer"/><tag k="amenity" v="college"/></relation>
 <node id="5" lat="16.5500" lon="80.5500"><tag k="shop" v="bakery"/><tag k="name" v="Tea &#38; Bakes &#x41;"/></node>
</osm>`;

test('reads nodes and ways that look like landmarks, decodes entities, and ignores the rest', async () => {
  const { parseOsmXml } = await load();
  const found = parseOsmXml(xml);
  const byId = Object.fromEntries(found.map(e => [`${e.type}/${e.id}`, e]));
  assert.deepEqual(Object.keys(byId).sort(), ['node/1', 'node/3', 'node/5', 'way/20']);
  assert.equal(byId['node/1'].tags.name, 'Sri Rama & Sons Hospital');
  assert.equal(byId['node/5'].tags.name, 'Tea & Bakes A');
  assert.equal(byId['way/20'].tags.name, 'Govt "Model" School');
  assert.equal(byId['node/3'].tags.highway, 'bus_stop');
  assert.equal(byId['node/1'].lat, 16.51); assert.equal(byId['node/1'].lon, 80.51);
});

test('a way is placed at the average of its nodes', async () => {
  const { parseOsmXml } = await load();
  const way = parseOsmXml(xml).find(e => e.type === 'way');
  // corners (16.5,80.5) (16.5,80.52) (16.52,80.52) (16.52,80.5) and the closing repeat of the first corner
  assert.ok(Math.abs(way.center.lat - 16.508) < 0.001 && Math.abs(way.center.lon - 80.508) < 0.001, JSON.stringify(way.center));
});

test('places are classified, limited to the radius, de-duplicated and sorted nearest first', async () => {
  const { landmarkPlaces } = await load();
  const el = (id, lat, lon, tags, type = 'node') => ({ type, id, lat, lon, tags });
  const places = landmarkPlaces([
    el(1, 16.5100, 80.5100, { amenity: 'hospital', name: 'Far hospital' }),
    el(2, 16.5005, 80.5005, { amenity: 'school', name: 'Near school' }),
    el(3, 16.5005, 80.5005, { amenity: 'school', name: 'Near school' }),            // same place twice
    el(4, 16.5006, 80.5004, { amenity: 'pharmacy' }),                                 // known kind, no name: kept
    el(5, 16.5007, 80.5003, { amenity: 'bench' }),                                    // unknown kind, no name: dropped
    el(6, 16.5008, 80.5002, { amenity: 'restaurant', name: 'Mess' }),                 // food heading
    el(7, 16.5009, 80.5001, { tourism: 'hotel', name: 'Lodge' }),
    el(8, 16.5200, 80.5200, { amenity: 'school', name: 'Outside radius' }),
    { type: 'way', id: 9, center: { lat: 16.5010, lon: 80.5000 }, tags: { leisure: 'park', name: 'Town park' } },
  ], 16.5, 80.5, 1500);
  // "Far hospital" is about 1.5 km away and "Outside radius" about 3 km, so both fall outside the 1,500 m search.
  assert.deepEqual(places.map(p => p.name), ['Near school', '', 'Mess']);
  assert.deepEqual(places.map(p => p.category), ['school', 'pharmacy', 'restaurant']);
  assert.ok(places.every((p, i) => i === 0 || places[i - 1].distanceM <= p.distanceM), 'sorted by distance');
  assert.ok(places.every(p => p.distanceM <= 1500));
  assert.ok(!places.some(p => p.id === 'way/9'), 'parks are excluded');
});

test('large areas are split into four boxes that together cover the single box', async () => {
  const { osmApiBoxes } = await load();
  const one = osmApiBoxes(16.5062, 80.515, 5000, 1)[0].split(',').map(Number), four = osmApiBoxes(16.5062, 80.515, 5000, 4).map(b => b.split(',').map(Number));
  assert.equal(four.length, 4);
  assert.ok(Math.abs(Math.min(...four.map(b => b[0])) - one[0]) < 1e-5 && Math.abs(Math.min(...four.map(b => b[1])) - one[1]) < 1e-5);
  assert.ok(Math.abs(Math.max(...four.map(b => b[2])) - one[2]) < 1e-5 && Math.abs(Math.max(...four.map(b => b[3])) - one[3]) < 1e-5);
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  assert.ok(Math.abs(four.reduce((sum, b) => sum + area(b), 0) - area(one)) < 1e-6, 'the four boxes do not overlap or leave gaps');
  assert.ok(area(four[0]) < 0.25 && area(one) < 0.25, 'below the service area limit');
});

test('the Overpass search names the radius and the position', async () => {
  const { overpassQuery, landmarkRadii, overpassServers } = await load();
  assert.match(overpassQuery(16.5, 80.5, 3000), /\(around:3000,16\.5,80\.5\)/);
  assert.deepEqual([...landmarkRadii], [1000, 3000, 5000]);
  assert.ok(overpassServers.every(url => url.startsWith('https://')));
});


test('only the six requested types are displayed, including theaters', async () => {
  const { landmarkPlaces, isLandmarkCategory, overpassQuery } = await load();
  const allowed = ['school', 'college', 'hospital', 'pharmacy', 'restaurant', 'cinema'];
  const excluded = ['bank', 'clinic', 'university', 'kindergarten', 'cafe', 'bar', 'bus_station', 'library', 'fuel', 'place_of_worship', 'bench'];
  const elements = [...allowed, 'theatre', ...excluded].map((amenity, id) => ({ type: 'node', id, lat: 16.5, lon: 80.5, tags: { amenity, name: amenity } }));
  assert.deepEqual(landmarkPlaces(elements, 16.5, 80.5, 1000).map(p => p.category), [...allowed, 'cinema']);
  for (const category of [...excluded, 'x:food', 'x:shop', 'x:tourism']) assert.equal(isLandmarkCategory(category), false);
  const query = overpassQuery(16.5, 80.5, 1000);
  assert.ok(query.includes('school|college|hospital|pharmacy|restaurant|cinema|theatre'));
  assert.doesNotMatch(query, /bank|clinic|tourism/);
});
