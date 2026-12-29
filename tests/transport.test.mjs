import assert from 'node:assert/strict';
import test from 'node:test';
import { BOX_CATALOG, TRUCK_UNITS, isLoaded } from '../src/data/mockData.ts';
import { search } from '../src/data/search.ts';
import { snapshotAt } from '../src/hub/snapshot.ts';
import { exitTime } from '../src/hub/yard.ts';
import { arrivalFrame, arrivalManifest } from '../src/transit/arrivalMotion.ts';
import { roadsData } from '../src/transit/routes.generated.ts';
import { edgeTime, businessSeconds, journeyEnd, roadPosition, routes, stamp, transportAt } from '../src/transit/schedule.ts';

const day = new Date(2027, 0, 3).getTime();
const snapshot = t => snapshotAt(t, day);
const near = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, a + ' != ' + b);
const kg = rows => rows.reduce((total, row) => total + Math.round(row.weightKg * 10), 0) / 10;
const boxes = new Map(BOX_CATALOG.map(b => [b.id, b]));
const current = box => box.flow.filter(step => step.current).map(step => step.id);
const times = [
  ['15:40', '16:45', '17:25'],
  ['15:42', '17:20', '18:06'],
  ['15:44', '19:05', '19:37'],
];

// The yard and the road use different clock rates. Invert the business
// clock instead of assuming that a simulation second has a fixed duration.
function timeAt(seconds) {
  let lo = 0, hi = journeyEnd;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (businessSeconds(mid) < seconds) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

test('路网每段的里程、车速、路名和位置与班次业务时间一致，抵达后不再移动', () => {
  assert.equal(routes.length, 3);
  for (const { lane, points, departureAt, arrivalAt, signAt, totalM } of routes) {
    const { vertices, roads } = roadsData[lane];
    assert.deepEqual([departureAt, arrivalAt, signAt].map(stamp), times[lane]);
    assert.equal(departureAt, exitTime(lane));
    assert.equal(points.length, vertices.length);
    assert.deepEqual(points[0].p, routes[0].points[0].p);
    const start = roadPosition(lane, departureAt), finish = roadPosition(lane, arrivalAt);
    assert.deepEqual(roadPosition(lane, 0), start);
    assert.deepEqual(roadPosition(lane, journeyEnd), finish);
    assert.deepEqual([start.progress, start.speedKmh, finish.speedKmh, finish.remainingKm], [0, 0, 0, 0]);
    near(finish.progress, 1);
    near(points.at(-1).seconds, businessSeconds(arrivalAt) - businessSeconds(departureAt));
    let metres = 0, segment = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const length = vertices[i][2] / 10, seconds = b.seconds - a.seconds;
      assert.ok(length > 0 && seconds > 0);
      assert.ok(a.speed > 0 && a.speed <= 90);
      near(a.speed, 3.6 * length / seconds);
      near(a.metres, metres);
      assert.deepEqual(a.p, vertices[i].slice(0, 2));
      while (roads[segment + 1]?.[0] <= i) segment++;
      const t = timeAt(businessSeconds(departureAt) + a.seconds + seconds / 2);
      near(edgeTime(lane, i, .5), t, .000001);
      const pos = roadPosition(lane, t);
      assert.equal(pos.edge, i);
      assert.deepEqual([pos.road, pos.roadRef], roads[segment].slice(1));
      for (const axis of [0, 1]) near(pos.location[axis], (a.p[axis] + b.p[axis]) / 2);
      assert.ok(pos.heading >= 0 && pos.heading < 360);
      near(pos.speedKmh, a.speed, .051);
      near(pos.progress * totalM, metres + length / 2, .0001);
      near(pos.distanceKm + pos.remainingKm, pos.totalKm);
      metres += length;
    }
    near(totalM, metres);
    near(finish.distanceKm, metres / 1000, .051);
    assert.deepEqual(finish.location, vertices.at(-1).slice(0, 2));
  }
});

test('出园、在途、到站、卸货、复核、签收的边界同步投影到车辆和货物', () => {
  for (const { lane, departureAt, arrivalAt, unloadAt, completeAt, signAt, manifest } of routes) {
    assert.equal(transportAt(lane, departureAt - .01, day).phase, 'scheduled');
    for (const [at, phase, status, step] of [
      [departureAt, 'enroute', '已发运', 'dispatch'],
      [arrivalAt - .01, 'enroute', '运输中', 'transit'],
      [arrivalAt, 'arrived', '已到站', 'unload'],
      [unloadAt, 'unloading', '卸货中', 'unload'],
      [completeAt, 'checking', '待签收', 'sign'],
      [signAt, 'signed', '已签收', 'sign'],
    ]) {
      const { trucks, boxes } = snapshot(at);
      const truck = trucks[lane], trip = truck.transport;
      assert.equal(trip.phase, phase);
      assert.equal(trip.status, status);
      assert.equal(truck.statusLabel, status);
      assert.equal(truck.yard.departed, true);
      if (at > departureAt) assert.equal(truck.yard.location, at < arrivalAt ? trip.road : truck.destination);
      assert.equal(!!trip.receipt, at >= signAt);
      for (const id of manifest) {
        const box = boxes.find(b => b.id === id);
        assert.deepEqual(current(box), [step]);
        assert.equal(box.flow.find(f => f.id === 'transit').done, at >= arrivalAt);
        assert.equal(box.flow.at(-1).done, at >= signAt);
      }
    }
  }
});

test('41 件按车尾起逐列卸货，保留原槽位关联，13 个原空位不参与卸货', () => {
  assert.deepEqual(routes.map(r => r.manifest.length), [14, 17, 10]);
  assert.equal(new Set(routes.flatMap(r => r.manifest)).size, 41);
  let emptyCount = 0;
  for (const { lane, manifest, unloadAt, weightKg } of routes) {
    const source = TRUCK_UNITS[lane].slots;
    const ordered = source.filter(s => s.boxId).sort((a, b) => a.col - b.col || a.row - b.row);
    assert.deepEqual(manifest, ordered.map(s => s.boxId));
    assert.equal(weightKg, kg(manifest.map(id => boxes.get(id))));
    emptyCount += source.length - ordered.length;
    for (let n = 0; n <= manifest.length; n++) {
      const state = snapshot(unloadAt + n);
      const truck = state.trucks[lane];
      assert.equal(truck.transport.currentBoxId, manifest[n]);
      assert.equal(truck.transport.unloaded, n);
      assert.equal(truck.palletCount, manifest.length - n);
      assert.equal(truck.loadedKg, kg(ordered.slice(n)));
      assert.deepEqual(arrivalManifest(truck).map(item => item.id), manifest);
      for (const slot of truck.slots) {
        const original = source.find(s => s.label === slot.label);
        assert.equal(slot.boxId, original.boxId);
        if (!original.boxId) {
          assert.equal(slot.state, 'empty');
          assert.ok(!slot.unloaded);
          continue;
        }
        const i = manifest.indexOf(slot.boxId);
        const box = state.boxes.find(b => b.id === slot.boxId);
        assert.equal(!!slot.unloaded, i < n);
        assert.equal(isLoaded(slot), i >= n);
        assert.equal(box.flow.find(s => s.id === 'unload').done, i < n);
        assert.deepEqual(current(box), [i < n ? 'sign' : 'unload']);
        assert.ok(box.locationLabel.includes(i < n ? '已卸货待签收' : i === n ? '卸货中' : '待卸货'));
      }
    }
  }
  assert.equal(emptyCount, 13);
});

test('卷帘打开后搭板才能伸出，每件货物只经过一次读码门，停稳后保持收货位', () => {
  for (const { lane, manifest } of routes) {
    const items = arrivalManifest(TRUCK_UNITS[lane]), n = items.length;
    const scans = [];
    let previous = -1;
    for (let i = -100; i <= (n + 1) * 100; i++) {
      const t = i / 100, f = arrivalFrame(items, t);
      if (f.bridge > .018) near(f.curtain, .04);
      if (t >= 0 && t <= n) near(f.bridge, 1);
      if (f.scan !== -1 && previous !== f.active) {
        assert.equal(f.scan, items[f.active].row);
        scans.push(items[f.active].id);
      }
      previous = f.scan === -1 ? -1 : f.active;
      for (let j = 0; j < n; j++) {
        const item = items[j], x = f.positions[j];
        if (t <= j) near(x, item.start);
        else if (t >= j + 1) near(x, item.end);
        else assert.ok(x < item.start && x > item.end);
        for (let k = 0; k < j; k++) {
          if (items[k].row === item.row) assert.ok(x - f.positions[k] > 1.12);
        }
      }
    }
    assert.deepEqual(scans, manifest);
    const final = arrivalFrame(items, n + 1);
    near(final.curtain, 1);
    near(final.bridge, .018);
  }
});

test('未发运的 24 件仍在原库位，运输、签收不重复计算出库量', () => {
  const start = snapshot(0), finish = snapshot(journeyEnd);
  const stock = start.boxes.filter(box => !box.truckId);
  assert.equal(stock.length, 24);
  assert.deepEqual(finish.boxes.filter(box => !box.truckId), stock);
  const bays = finish.racks.flatMap(r => r.bays).filter(b => b.status === 'occupied');
  assert.deepEqual(new Set(bays.map(b => b.boxId)), new Set(stock.map(b => b.id)));
  const dispatched = BOX_CATALOG.filter(box => box.truckId).reduce((n, b) => n + b.qty, 0);
  assert.equal(finish.dashboard.todayThroughput - start.dashboard.todayThroughput, dispatched);
  assert.equal(finish.dashboard.activeTrucks, 0);
});

test('签收回单按本地日期和车次生成，回拖隐藏回单并恢复货物和车位', () => {
  for (const { lane, truckId, manifest, unloadAt, signAt, weightKg } of routes) {
    const pending = snapshot(unloadAt + 1.5);
    const signed = snapshot(signAt), truck = signed.trucks[lane];
    const receipt = truck.transport.receipt;
    assert.equal(receipt.id, 'POD-20270103-0' + (lane + 1));
    assert.equal(receipt.time, stamp(signAt));
    assert.equal(receipt.count, manifest.length);
    assert.equal(receipt.weightKg, weightKg);
    assert.equal(truck.loadedKg, 0);
    assert.ok(truck.transport.steps.every(s => s.state === 'done'));
    for (const id of manifest) {
      const box = signed.boxes.find(b => b.id === id);
      assert.ok(box.flow.every(s => s.done));
      assert.ok(box.flow.at(-1).node.includes(receipt.id));
      assert.equal(box.flow.at(-1).operator, receipt.receiver);
    }
    const target = { view: 'truck', id: truckId };
    assert.deepEqual(search(receipt.id.toLowerCase(), 'all', signed).map(x => x.target), [target]);
    assert.deepEqual(search(receipt.receiver, 'truck', signed).map(x => x.target), [target]);
    assert.deepEqual(search(receipt.id, 'all', snapshot(signAt - .01)), []);
    assert.deepEqual(snapshot(unloadAt + 1.5), pending);
    assert.deepEqual(snapshot(signAt), signed);
  }
});
