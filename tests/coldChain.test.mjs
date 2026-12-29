import assert from 'node:assert/strict';
import test from 'node:test';
import { BOX_CATALOG } from '../src/data/mockData.ts';
import { coldAt, coldBoxId, coldEventsAt, coldHistoryAt, coldRange, coldSamplesAt,
  coldTimes, coldTruckId, hasColdLogger } from '../src/hub/coldChain.ts';
import { coldSource, coldTransferAt } from '../src/hub/coldTransfer.ts';
import { jobFor } from '../src/hub/plan.ts';
import { clockAt, journeyEnd, routes, stamp, transportAt } from '../src/transit/schedule.ts';

const job = jobFor(coldBoxId);
const route = routes[job.lane];
const day = new Date(2026, 11, 22).getTime();

test('随货探头只关联 WP-2108 与 TRK-02，按原批次记录效期', () => {
  assert.equal(coldTruckId, 'trk-02');
  assert.equal(coldBoxId, 'wp-2108');
  assert.equal(job.box.truckId, coldTruckId);
  const tagged = BOX_CATALOG.filter(box => hasColdLogger(box.id, box.truckId));
  assert.deepEqual(tagged.map(box => box.id), [coldBoxId]);
  assert.deepEqual(route.manifest.filter(id => hasColdLogger(id, route.truckId)), [coldBoxId]);
  assert.equal(hasColdLogger(coldBoxId, 'trk-03'), false);
  assert.equal(hasColdLogger(coldBoxId), false);
  assert.equal(coldAt(0).batchNo, job.box.batchNo);
  assert.equal(coldAt(coldTimes.sign).expiry, '2028-12-15');
});

test('冷库复核与暂存记录只在实际交接后可见，回溯不残留', () => {
  const { start, checked, staged } = coldTimes;
  assert.equal(coldAt(start).source, coldSource);
  assert.equal(coldTransferAt(start).holder, coldSource);
  for (const t of [0, staged, staged - .01, checked, checked - .01, start]) {
    const state = coldTransferAt(t);
    assert.equal(coldAt(t).phase, state.phase);
    assert.equal(coldHistoryAt(t).length, Number(state.checked) + Number(state.staged));
    assert.equal(coldEventsAt(t).length, 0);
  }
  assert.deepEqual(coldHistoryAt(0).map(e => e.at), [staged, checked]);
  for (const [at, stage] of [[job.pick, 'check'], [job.lift, 'transfer'],
    [job.handoff, 'load'], [job.loaded, 'loaded'], [route.departureAt, 'transit']]) {
    assert.equal(coldAt(at).stage, stage);
    assert.notEqual(coldAt(at - .001).stage, stage);
  }
});

test('在途超温持续 12 个业务分钟，边界采样、通知、复测、恢复与回拖一致', () => {
  const { warning, response, peak, recovered } = coldTimes;
  assert.ok(route.departureAt < warning && recovered < route.arrivalAt);
  assert.equal(clockAt(recovered) - clockAt(warning), 12 * 60);
  assert.equal(coldAt(warning - .01).temperature, coldRange.high);
  for (const [t, status, count] of [
    [recovered, 'recovered', 4], [recovered - .001, 'warning', 3],
    [peak, 'warning', 3], [response, 'warning', 2], [warning, 'warning', 1],
    [warning - .001, 'normal', 0], [peak, 'warning', 3], [journeyEnd, 'recovered', 4],
  ]) {
    const data = coldAt(t);
    assert.equal(data.status, status);
    assert.equal(data.alert, status === 'warning');
    assert.equal(data.recovered, status === 'recovered');
    assert.equal(data.alert, data.temperature > coldRange.high);
    assert.equal(coldEventsAt(t).length, count);
    assert.ok(coldHistoryAt(t).every(e => e.at <= t));
  }
  assert.equal(coldAt(recovered).minutes, 12);
  assert.equal(coldAt(peak).peak, 9.3);
  assert.ok(coldAt(peak - .01).peak < 9.3);
  assert.deepEqual(coldEventsAt(recovered).map(e => e.at), [recovered, peak, response, warning]);
  for (const event of coldHistoryAt(recovered)) {
    assert.equal(event.temperature, coldAt(event.at).temperature);
    assert.equal(event.time, stamp(event.at));
  }
});

test('单托卸货以本车清单顺序为准，签收后冻结测温，重播只保留已发生的读数', () => {
  const { arrival, unloaded, sign } = coldTimes;
  const trip = t => transportAt(job.lane, t, day);
  assert.equal(coldAt(arrival).stage, 'arrived');
  assert.equal(coldAt(arrival).time, trip(arrival).eta);
  assert.equal(trip(unloaded - .5).currentBoxId, coldBoxId);
  assert.equal(coldAt(unloaded - .5).stage, 'unload');
  assert.equal(coldAt(unloaded).stage, 'received');
  assert.equal(trip(unloaded).unloaded, route.manifest.indexOf(coldBoxId) + 1);
  assert.equal(coldAt(sign - .01).stage, 'received');
  assert.equal(coldAt(sign).stage, 'signed');
  assert.equal(coldAt(sign).time, trip(sign).receipt.time);
  assert.deepEqual(coldAt(journeyEnd), coldAt(sign));
  const samples = coldSamplesAt(journeyEnd);
  assert.equal(samples.at(-1).at, sign);
  for (const [i, sample] of samples.entries()) {
    if (i) assert.ok(sample.seconds > samples[i - 1].seconds);
    assert.equal(sample.seconds, clockAt(sample.at));
    assert.equal(sample.temperature > coldRange.high,
      sample.at >= coldTimes.warning && sample.at < coldTimes.recovered);
    assert.ok(sample.temperature >= coldRange.low);
  }
  for (const t of [journeyEnd, sign - .001, 126, 115.5, 10, -3, coldTimes.start]) {
    assert.deepEqual(coldSamplesAt(t), samples.filter(s => s.at <= t));
  }
});
