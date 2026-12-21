import test from 'node:test';
import assert from 'node:assert/strict';
import { archive } from '../src/data/journey.ts';
import { search } from '../src/data/search.ts';
import { motionAt, duration, laneOffset, stageMs } from '../src/replay/motion.ts';
import { liveData, project, bayCode, slotCode, shipmentId } from '../src/replay/projection.ts';

const scene = ms => project(motionAt(ms));
const bay = data => data.zone.bays.find(item => item.bayCode === bayCode);
const slot = data => data.vehicle.slots.find(item => item.label === slotCode);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);

test('六段回放轨迹连续，各段有实际位移，入库至发运时间单调且能精确定位', () => {
  assert.equal(duration, 36000);
  assert.deepEqual(motionAt(-1), motionAt(0));
  assert.deepEqual(motionAt(duration + 500), motionAt(duration));
  const travelled = Array(6).fill(0);
  let last = motionAt(0);
  for (let ms = 10; ms <= duration; ms += 10) {
    const f = motionAt(ms);
    const d = Math.hypot(f.x - last.x, f.y - last.y, f.z - last.z);
    assert.ok(d < .08, '跳帧 ' + ms);
    travelled[f.index] += d;
    assert.ok(f.seconds >= last.seconds);
    assert.ok(f.completed >= last.completed);
    if (f.completed !== last.completed) {
      assert.equal(f.time, archive.flow[f.completed - 1].time + ':00');
    }
    assert.ok(Number(f.onRack) + Number(f.onAgv) + Number(f.loaded) <= 1);
    if (f.onAgv && f.s <= 4.27) {
      close(f.x, f.agvX);
      close(f.y, f.deck);
      close(f.z, f.agvZ);
      close(f.yaw, f.agvYaw);
    }
    if (f.truckTravel > 0) {
      assert.ok(f.loaded);
      close(f.shutter, 1);
      close(f.x - f.truckTravel, 11.97);
    }
    last = f;
  }
  assert.equal(last.completed, 6);
  assert.equal(last.time, '10:52:00');
  assert.ok(travelled.every(d => d > 2));
  assert.equal(motionAt(5 * stageMs).index, 5);
});

test('上架、取货、分流与 AGV 装卸同步更新货物、库位、负载和搜索结果', () => {
  const before = scene(5000);
  const stored = scene(11400);
  const sorted = scene(17800);
  const moving = scene(21500);
  assert.equal(bay(before).status, 'empty');
  assert.equal(bay(stored).boxId, shipmentId);
  assert.equal(stored.box.bayCode, bayCode);
  assert.equal(stored.dashboard.occupiedBays, before.dashboard.occupiedBays + 1);
  assert.equal(bay(sorted).status, 'empty');
  assert.equal(sorted.dashboard.occupiedBays, before.dashboard.occupiedBays);
  close(motionAt(17800).z, laneOffset);
  close(motionAt(17200).z, motionAt(17200).diverter);
  assert.equal(moving.robot.loadKg, archive.weightKg);
  assert.equal(moving.robot.linkedBoxId, shipmentId);
  assert.equal(moving.box.rackId, undefined);
  assert.equal(moving.vehicle.loadedKg, 0);
  assert.equal(search('B-1-02', 'rack', stored)[0].title, 'B-1-02 · 在库');
  assert.equal(search('B-1-02', 'rack', moving)[0].title, 'B-1-02 · 空库位');
  assert.equal(search(archive.orderNo, 'box', moving)[0].location, moving.box.locationLabel);
  assert.equal(search('AGV-02', 'agv', moving)[0].location, moving.robot.statusLabel);
});

test('车位从预留到已装，任务、发车、车辆数量与吞吐量同时变化', () => {
  const initial = scene(0);
  const incoming = scene(5800);
  const dock = scene(24000);
  const loading = scene(27600);
  const loaded = scene(29500);
  const end = scene(duration);
  assert.equal(incoming.dashboard.todayThroughput - initial.dashboard.todayThroughput, 40);
  assert.equal(slot(dock).state, 'reserved');
  assert.equal(dock.robot.loadKg, 245);
  assert.equal(dock.vehicle.tasks.filter(t => t.done).length, 1);
  assert.equal(loading.robot.loadKg, 0);
  assert.equal(loading.vehicle.loadedKg, 0);
  assert.equal(slot(loaded).state, 'loaded');
  assert.equal(loaded.vehicle.loadedKg, 245);
  assert.equal(loaded.vehicle.palletCount, 1);
  assert.equal(loaded.vehicle.tasks.filter(t => t.done).length, 2);
  assert.equal(search(slotCode, 'slot', loaded)[0].title, 'T6-A3 · 已装车');
  assert.equal(end.vehicle.statusLabel, '已发运');
  assert.ok(end.vehicle.tasks.every(t => t.done));
  assert.equal(end.dashboard.activeTrucks, loaded.dashboard.activeTrucks - 1);
  assert.equal(end.dashboard.todayThroughput - loaded.dashboard.todayThroughput, 40);
  assert.equal(end.dashboard.pastEightTotal, end.dashboard.sparkline.reduce((a, b) => a + b));
  assert.equal(end.events.length, 6);
  assert.equal(end.events[0].time, '10:52:00');
});

test('多次重播和倒拖不重复记账，退出后原有货物、任务、搜索和库存不受影响', () => {
  const original = structuredClone(liveData);
  const shelf = scene(11400);
  const end = scene(duration);
  for (const t of [0, 21000, 35000, 1000, 23000, duration]) scene(t);
  assert.deepEqual(scene(11400), shelf);
  assert.deepEqual(scene(duration), end);
  assert.deepEqual(liveData, original);
  assert.deepEqual(search(archive.code), []);
  assert.deepEqual(search(slotCode), []);
  assert.equal(search(bayCode, 'rack')[0].title, 'B-1-02 · 空库位');
});
