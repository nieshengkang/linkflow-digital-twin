import { businessSeconds, clockAt, routes, stamp } from '../transit/schedule.ts';
import { coldApproved, coldPickup, coldSource, coldStaged, coldTransferAt, coldTransferStart } from './coldTransfer.ts';
import { jobFor } from './plan.ts';
import { mix } from './timing.ts';

// One simulated logger travels with this consignment, including after it
// leaves the truck. Neither the room nor other goods inherit its readings.
export const coldBoxId = 'wp-2108';
const job = jobFor(coldBoxId)!;
const route = routes[job.lane];
export const coldTruckId = route.truckId;
export function hasColdLogger(boxId: string, truckId?: string) {
  return boxId === coldBoxId && truckId === coldTruckId;
}
export const coldRange = { low: 2, high: 8 };
export const coldTimes = {
  start: coldTransferStart, checked: coldApproved, staged: coldStaged,
  loaded: job.loaded, departure: route.departureAt,
  warning: 120, response: 122, peak: 123, recovered: 126,
  arrival: route.arrivalAt, unloaded: route.unloadAt + route.manifest.indexOf(coldBoxId) + 1,
  sign: route.signAt,
};

function location(t: number) {
  if (t < 0) {
    const transfer = coldTransferAt(t);
    return { stage: transfer.staged ? 'staged' : 'cold', phase: transfer.phase };
  }
  if (t < job.pick) return { stage: 'staged', phase: job.box.bayCode + ' 待取货' };
  if (t < job.lift) return { stage: 'check', phase: '出库复核' };
  if (t < job.handoff) return { stage: 'transfer', phase: 'AGV 转运' };
  if (t < job.loaded) return { stage: 'load', phase: '月台装车' };
  if (t < route.departureAt) return { stage: 'loaded', phase: '已装车' };
  if (t < route.arrivalAt) return { stage: 'transit', phase: '在途' };
  if (t < coldTimes.unloaded - 1) return { stage: 'arrived', phase: '到站待卸' };
  if (t < coldTimes.unloaded) return { stage: 'unload', phase: '卸货中' };
  if (t < route.signAt) return { stage: 'received', phase: '已卸待签收' };
  return { stage: 'signed', phase: '签收归档' };
}

// Sample once per simulation second and at fractional handovers. Use
// business time for the chart and the duration of an excursion, since the
// simulation clock runs faster on the road than inside the warehouse.
const profile: [number, number][] = [
  [coldTimes.start, 4.2], [coldPickup, 4.1], [coldTimes.checked, 4.6], [0, 5.2], [job.pick, 5.3],
  [job.handoff, 6.1], [job.loaded, 5.9], [66, 4.7], [route.departureAt, 4.4],
  [107, 4.8], [113, 5.9], [119, 8], [coldTimes.warning, 8.2],
  [coldTimes.response, 8.9], [coldTimes.peak, 9.3], [125, 8.5], [coldTimes.recovered, 7.9],
  [131, 5.8], [143, 4.7], [route.arrivalAt, 4.9], [coldTimes.unloaded, 5.7], [route.signAt, 4.8],
];
function reading(at: number) {
  const i = profile.findIndex(([t], n) => n > 0 && t >= at);
  const [start, from] = profile[i - 1], [end, to] = profile[i];
  const temperature = Math.round(mix(from, to, (at - start) / (end - start)) * 10) / 10;
  return { at, seconds: clockAt(at), time: stamp(at), temperature };
}
const ticks = Array.from({ length: Math.ceil(coldTimes.sign - coldTimes.start) },
  (_, i) => coldTimes.start + i);
const readings = [...new Set([...ticks, ...profile.map(([at]) => at)])]
  .sort((a, b) => a - b).map(reading);

export function coldSamplesAt(t: number) {
  const next = readings.findIndex(sample => sample.at > t);
  return readings.slice(0, next < 0 ? readings.length : Math.max(1, next));
}

export function coldAt(t: number) {
  const samples = coldSamplesAt(t);
  const latest = samples.at(-1)!;
  const alert = latest.temperature > coldRange.high;
  const recovered = latest.at >= coldTimes.recovered;
  const status: 'warning' | 'recovered' | 'normal' = alert ? 'warning' : recovered ? 'recovered' : 'normal';
  const elapsed = Math.min(t, coldTimes.recovered);
  return {
    ...latest, ...location(Math.max(coldTimes.start, t)), status, alert, recovered,
    peak: samples.reduce((value, sample) => Math.max(value, sample.temperature), -Infinity),
    minutes: Math.max(0, Math.floor((businessSeconds(elapsed) - businessSeconds(coldTimes.warning)) / 60)),
    batchNo: job.box.batchNo, expiry: '2028-12-15', source: coldSource,
  };
}

const events = [
  { id: 'cold-clear', at: coldTimes.recovered, title: '温度恢复至允许范围' },
  { id: 'cold-sample', at: coldTimes.peak, title: '随货探头复测仍超温' },
  { id: 'cold-notify', at: coldTimes.response, title: '调度已通知承运方复核保温措施' },
  { id: 'cold-alert', at: coldTimes.warning, title: '随货温度超过上限' },
].map(event => ({ ...event, time: stamp(event.at), temperature: reading(event.at).temperature }));

export function coldEventsAt(t: number) {
  return events.filter(event => event.at <= t);
}

const transfers = [
  { id: 'cold-staged', at: coldTimes.staged, title: '转入 ' + job.box.bayCode + ' 待取货' },
  { id: 'cold-check', at: coldTimes.checked, title: coldSource + ' 出库 · C2 复核完成' },
].map(event => ({ ...event, time: stamp(event.at), temperature: reading(event.at).temperature }));

export function coldHistoryAt(t: number) {
  return [...coldEventsAt(t), ...transfers.filter(event => event.at <= t)];
}
