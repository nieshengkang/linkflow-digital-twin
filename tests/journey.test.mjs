import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archive, cargoPhase, departures, stepState } from '../src/data/journey.ts';
import { AGV_UNITS, BOX_CATALOG, TRUCK_UNITS, isCarried, isLoaded } from '../src/data/mockData.ts';
import { search } from '../src/data/search.ts';

const ids = ['receive', 'shelve', 'sort', 'transfer', 'load', 'dispatch'];

test('当前货物和历史样例均按六个环节排列，时间有序，完成记录不能跳步', () => {
  for (const shipment of [...BOX_CATALOG, archive]) {
    const steps = shipment.flow;
    assert.deepEqual(steps.map(step => step.id), ids, shipment.code);
    const times = steps.map(step => step.time).filter(Boolean);
    assert.deepEqual(times, [...times].sort(), shipment.code);
    for (const [i, step] of steps.entries()) {
      assert.ok(step.place && step.operator && step.node);
      if (step.done || step.current) {
        assert.match(step.time, /^([01]\d|2[0-3]):[0-5]\d$/);
        assert.ok(steps.slice(0, i).every(previous => previous.done), shipment.code);
      }
    }
  }
});

test('装载、预约、在库、搬运状态与追踪页的时间线和车位一致', () => {
  const totals = {};
  for (const box of BOX_CATALOG) {
    const phase = cargoPhase(box);
    totals[phase] = (totals[phase] ?? 0) + 1;
    const [, storage,, transfer, load, dispatch] = box.flow;
    assert.equal(!!transfer.current, isCarried(box.id));
    if (box.bayCode) assert.ok(storage.place.includes(box.bayCode));
    if (isCarried(box.id)) {
      const unit = AGV_UNITS.find(item => item.linkedBoxId === box.id);
      assert.equal(transfer.operator, unit.code);
      assert.equal(stepState(transfer), '进行中');
    }
    if (!box.truckId) {
      assert.ok(box.flow.slice(2).every(step => stepState(step) === '待安排'));
      continue;
    }
    const truck = TRUCK_UNITS.find(item => item.id === box.truckId);
    const slot = truck.slots.find(item => item.boxId === box.id);
    assert.equal(load.done, isLoaded(slot));
    assert.equal(load.place, truck.dockLabel);
    assert.ok(load.node.includes(slot.label));
    assert.equal(dispatch.time, departures[truck.id].depart);
    assert.equal(dispatch.place, truck.destination);
    assert.equal(stepState(dispatch), '已计划');
    assert.ok(dispatch.operator.includes(truck.driver));
  }
  assert.deepEqual(totals, { '在库': 26, '搬运中': 1, '已装车': 38 });
});

test('完整回放使用独立历史运单，库存、车位与实时搜索不包含样例', () => {
  assert.ok(archive.flow.every(step => step.done));
  assert.equal(search(archive.code).length, 0);
  assert.equal(BOX_CATALOG.some(box => box.code === archive.code), false);
  assert.equal(TRUCK_UNITS.flatMap(t => t.slots).some(s => s.boxId === archive.code.toLowerCase()), false);
  const sorter = readFileSync(new URL('../public/assets/tracking/sorter.png', import.meta.url));
  assert.equal(sorter[25], 6);
});
