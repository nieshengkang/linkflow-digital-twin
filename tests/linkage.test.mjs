import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  AGV_UNITS, BOX_CATALOG, RACK_BAY_RECTS, RACK_ZONES, TRUCK_INTERIOR_RECT,
  TRUCK_UNITS, isCarried, isLoaded,
} from '../src/data/mockData.ts';

const boxes = new Map(BOX_CATALOG.map(box => [box.id, box]));
const bays = RACK_ZONES.flatMap(zone => zone.bays);
const slots = TRUCK_UNITS.flatMap(truck => truck.slots);

test('各区库位与箱号、货物明细一一对应，空位没有关联货物', () => {
  assert.equal(bays.length, 36);
  assert.equal(new Set(bays.map(b => b.bayCode)).size, bays.length);
  assert.equal(bays.filter(b => b.status === 'occupied').length, 27);
  for (const zone of RACK_ZONES) {
    assert.equal(zone.bays.length, 12);
    for (const bay of zone.bays) {
      if (bay.status !== 'occupied') {
        assert.equal(bay.boxId, undefined, bay.bayCode);
        continue;
      }
      const box = boxes.get(bay.boxId);
      assert.ok(box, bay.bayCode);
      assert.equal(box.rackId, zone.id);
      assert.equal(box.bayCode, bay.bayCode);
      for (const key of ['sku', 'qty', 'unit', 'weightKg', 'orderNo', 'cargoType']) {
        assert.equal(bay[key], box[key], bay.bayCode + ' ' + key);
      }
    }
  }
});

test('车辆与货物双向定位，已装量和载重排除预留位', () => {
  assert.equal(slots.length, 54);
  assert.equal(new Set(slots.map(s => s.label)).size, slots.length);
  assert.equal(slots.filter(s => s.state === 'reserved').length, 3);
  assert.equal(slots.filter(isLoaded).length, 38);
  for (const truck of TRUCK_UNITS) {
    assert.equal(truck.slots.length, 18);
    let palletCount = 0;
    let kg = 0;
    for (const slot of truck.slots) {
      if (slot.state === 'empty') {
        assert.equal(slot.boxId, undefined, slot.label);
        assert.equal(slot.weightKg, 0);
        continue;
      }
      const box = boxes.get(slot.boxId);
      assert.ok(box, slot.label);
      assert.equal(box.truckId, truck.id);
      assert.equal(box.truckSlotLabel, slot.label);
      for (const key of ['sku', 'orderNo', 'weightKg']) assert.equal(slot[key], box[key], slot.label);
      assert.equal(slot.state === 'reserved', !!box.rackId);
      if (box.rackId) continue;
      kg += box.weightKg;
      palletCount++;
    }
    assert.equal(truck.palletCount, palletCount);
    assert.equal(truck.loadedKg, Math.round(kg * 10) / 10);
    assert.equal(truck.loadRate, Math.round(100 * kg / truck.capacityKg));
    assert.equal(truck.maxPallets, truck.slots.length);
  }
});

test('全部货物可追溯，AGV 实际负载与当前转运箱一致', () => {
  assert.equal(boxes.size, BOX_CATALOG.length);
  assert.equal(boxes.size, 65);
  for (const box of boxes.values()) {
    assert.ok(box.rackId || box.truckId, box.id);
    assert.equal(bays.filter(b => b.boxId === box.id).length, Number(!!box.rackId), box.id);
    assert.equal(slots.filter(s => s.boxId === box.id).length, Number(!!box.truckId), box.id);
    assert.equal(box.flow.filter(step => step.current).length, 1, box.id);
  }
  for (const unit of AGV_UNITS) {
    const box = boxes.get(unit.linkedBoxId);
    assert.equal(unit.carrying, !!box);
    assert.equal(unit.carrying, isCarried(unit.linkedBoxId));
    assert.equal(unit.loadKg, box?.weightKg ?? 0);
    assert.ok(unit.loadKg <= unit.maxLoadKg);
  }
});

test('透明图保留 RGBA 格式，尺寸和热区坐标与清单一致', () => {
  const asset = path => readFileSync(new URL('../public' + path, import.meta.url));
  const { files, geometry } = JSON.parse(asset('/assets/asset-manifest.json'));
  assert.equal(Object.keys(files).length, 10);
  for (const file of Object.values(files)) {
    const png = asset(file.cutout);
    assert.equal(png.readUInt32BE(16), file.cutoutWidth, file.cutout);
    assert.equal(png.readUInt32BE(20), file.cutoutHeight, file.cutout);
    assert.equal(png[25], 6, file.cutout);
  }
  assert.deepEqual(TRUCK_INTERIOR_RECT, geometry.truckInterior);
  for (const zone of RACK_ZONES) {
    const key = Object.keys(files).find(k => files[k].cutout === zone.image);
    const rects = RACK_BAY_RECTS[zone.id];
    assert.equal(rects.length, zone.bays.length);
    for (const [i, rect] of rects.entries()) {
      const bay = zone.bays[i];
      assert.deepEqual([rect.row, rect.col], [bay.row, bay.col]);
      for (const field of Object.keys(rect)) {
        assert.ok(Math.abs(rect[field] - geometry.rackBays[key][i][field]) < 0.001, bay.bayCode);
      }
    }
  }
});
