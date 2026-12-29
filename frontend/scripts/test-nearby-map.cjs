// Checks the geometry behind the nearby-landmarks map: zoom choice, pin positions and tile coverage.
// Run from frontend/: npm run test:nearby-map
require('./ts-resolve.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../buyer/src/nearby-map.ts');
const place = { latitude: 16.50347, longitude: 80.45438 };
const metersPerDegreeLat = 111320;
const view = { width: 340, height: 280 };

test('the property sits in the middle of the map', async () => {
  const { mapView } = await load();
  for (const radius of [1000, 3000, 5000]) {
    const p = mapView({ ...place, radius, ...view }).point(place.latitude, place.longitude);
    assert.ok(Math.abs(p.x - view.width / 2) < 0.01 && Math.abs(p.y - view.height / 2) < 0.01, `centre for ${radius} m`);
  }
});

test('a landmark exactly one radius away lands on the ring', async () => {
  const { mapView } = await load();
  for (const radius of [1000, 3000, 5000]) {
    const m = mapView({ ...place, radius, ...view });
    const north = m.point(place.latitude + radius / metersPerDegreeLat, place.longitude);
    const east = m.point(place.latitude, place.longitude + radius / (metersPerDegreeLat * Math.cos((place.latitude * Math.PI) / 180)));
    // Pins are placed by latitude and longitude, so allow a small error from the sphere approximation.
    assert.ok(Math.abs(view.height / 2 - north.y - m.ringRadiusPx) < m.ringRadiusPx * 0.02, `north offset for ${radius} m`);
    assert.ok(Math.abs(east.x - view.width / 2 - m.ringRadiusPx) < m.ringRadiusPx * 0.02, `east offset for ${radius} m`);
    assert.ok(Math.abs(north.x - view.width / 2) < 1 && Math.abs(east.y - view.height / 2) < 1, `no sideways drift for ${radius} m`);
  }
});

test('the whole ring fits inside the map and the zoom stays in range', async () => {
  const { mapView } = await load();
  for (const radius of [1000, 3000, 5000]) for (const size of [{ width: 300, height: 280 }, { width: 420, height: 280 }, { width: 900, height: 280 }]) {
    const m = mapView({ ...place, radius, ...size });
    assert.ok(m.ringRadiusPx <= Math.min(size.width, size.height) / 2, `ring fits ${radius} m at ${size.width}px`);
    assert.ok(m.ringRadiusPx > 40, `ring is big enough to read (${Math.round(m.ringRadiusPx)} px)`);
    assert.ok(m.zoom >= 10 && m.zoom <= 18);
  }
  assert.ok((await load()).mapView({ ...place, radius: 5000, ...view }).zoom < (await load()).mapView({ ...place, radius: 1000, ...view }).zoom, 'a bigger radius uses a lower zoom');
});

test('the tiles cover every pixel of the map and use valid tile numbers', async () => {
  const { mapView, TILE } = await load();
  for (const radius of [1000, 3000, 5000]) {
    const m = mapView({ ...place, radius, ...view }), count = 2 ** m.zoom;
    for (const [x, y] of [[0, 0], [view.width - 1, 0], [0, view.height - 1], [view.width - 1, view.height - 1], [view.width / 2, view.height / 2]]) {
      assert.ok(m.tiles.some(t => x >= t.left && x < t.left + TILE && y >= t.top && y < t.top + TILE), `pixel ${x},${y} is covered at ${radius} m`);
    }
    for (const t of m.tiles) {
      const [z, tx, ty] = t.key.split('/').map(Number);
      assert.equal(z, m.zoom); assert.ok(tx >= 0 && tx < count && ty >= 0 && ty < count, `tile ${t.url}`);
    }
    assert.ok(m.tiles.length <= 9, `only ${m.tiles.length} tiles are requested`);
    assert.ok(m.tiles.every(t => /^https:\/\/.+\/\d+\/\d+\/\d+$/.test(t.url)));
  }
});

test('pins get a colour for each kind of place', async () => {
  const { pinColor } = await load();
  assert.notEqual(pinColor('hospital'), pinColor('school'));
  assert.equal(pinColor('pharmacy'), pinColor('hospital'));
  assert.equal(pinColor('bus_stop'), pinColor('railway_station'));
  assert.match(pinColor('x:historic'), /^#[0-9a-f]{6}$/i);
});

test('zooming and dragging keep every pin on its real spot', async () => {
  const { mapView } = await load();
  const near = { lat: place.latitude + 0.004, lon: place.longitude - 0.003 };
  const base = mapView({ ...place, radius: 3000, ...view });
  const zoomed = mapView({ ...place, radius: 3000, ...view, zoomBy: 2 });
  assert.equal(zoomed.zoom, base.zoom + 2);
  // One zoom step doubles every distance from the property, so pins spread apart instead of staying put.
  const a = base.point(near.lat, near.lon), b = zoomed.point(near.lat, near.lon);
  assert.ok(Math.abs((b.x - view.width / 2) - 4 * (a.x - view.width / 2)) < 0.5 && Math.abs((b.y - view.height / 2) - 4 * (a.y - view.height / 2)) < 0.5);
  assert.ok(Math.abs(zoomed.ringRadiusPx - base.ringRadiusPx * 4) < 0.01);
  // Dragging the map 50 px to the left moves the property, the ring centre and every pin by exactly the same 50 px.
  const dragged = mapView({ ...place, radius: 3000, ...view, panX: 50, panY: -20 });
  for (const [lat, lon] of [[place.latitude, place.longitude], [near.lat, near.lon]]) {
    const before = base.point(lat, lon), after = dragged.point(lat, lon);
    assert.ok(Math.abs(after.x - (before.x - 50)) < 0.01 && Math.abs(after.y - (before.y + 20)) < 0.01);
  }
  assert.ok(dragged.tiles.length > 0);
});

test('zoom is limited to the range OpenStreetMap serves', async () => {
  const { mapView } = await load();
  assert.equal(mapView({ ...place, radius: 1000, ...view, zoomBy: 99 }).zoom, 19);
  assert.equal(mapView({ ...place, radius: 1000, ...view, zoomBy: -99 }).zoom, 10);
});
