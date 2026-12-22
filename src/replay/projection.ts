import { archive } from '../data/journey.ts';
import { AGV_UNITS, BOX_CATALOG, INITIAL_HOURLY_SERIES, RACK_ZONES, TRUCK_UNITS, truckWithTotals } from '../data/mockData.ts';
import type { ActivityEvent, AgvUnit, CargoBox, RackZone, TruckSlot } from '../types';
import type { Frame } from './motion.ts';

export const shipmentId = archive.code.toLowerCase();
export const replayTruck = 'trk-06';
export const replayAgv = 'agv-02';
export const replayRack = 'rack-b';
export const slotCode = 'T6-A3';
export const bayCode = 'B-1-02';
export const liveData = { boxes: BOX_CATALOG, trucks: TRUCK_UNITS, racks: RACK_ZONES, units: AGV_UNITS };

// Only the replay snapshot receives the historical shipment. Deriving everything
// from the pose also makes rewinding reversible while an object panel is open.
export function project(f: Frame) {
  const rack = RACK_ZONES.find(r => r.id === replayRack)!;
  const truck = TRUCK_UNITS.find(t => t.id === 'trk-02')!;
  const empty = AGV_UNITS.find(u => u.id === replayAgv)!;
  const planned = ['收货区扫码签收', '存入 B-1-02', '02 号口分拣复核', 'AGV-02 转运至 2 号装卸口', '预留 TRK-06 · T6-A3', '发往苏州工业园区仓'];
  const box: CargoBox = {
    ...archive, id: shipmentId, category: '工业电子组件', cargoType: 'brown-sealed',
    sku: 'SKU-SEN-4028', batchNo: 'LOT-1220-04', packagingState: '封箱完好',
    statusTone: f.onRack ? 'normal' : 'transit', unit: '件', qty: 40, priority: '标准', dimensionsCm: '100 × 80 × 70',
    locationLabel: f.location, truckId: replayTruck, truckSlotLabel: slotCode,
    ...(f.onRack ? { rackId: replayRack, bayCode } : {}),
    flow: archive.flow.map((step, i) => ({
      ...step, current: i === f.index, done: i < f.completed,
      node: i < f.completed ? step.node : i === f.index ? f.detail : planned[i],
    })),
  };
  const zone: RackZone = f.onRack ? {
    ...rack, subtitle: '回放占用 B-1-02 · 余 2 个库位', statusLabel: '使用率 83%',
    bays: rack.bays.map(bay => bay.bayCode !== bayCode ? bay : {
      ...bay, status: 'occupied', boxId: box.id, cargoType: box.cargoType, qty: box.qty,
      weightKg: box.weightKg, unit: box.unit, sku: box.sku, orderNo: box.orderNo, updatedAt: archive.flow[1].time,
    }),
  } : rack;

  const robot: AgvUnit = {
    ...empty, status: f.onAgv || (f.unloaded && f.s < 5.81) ? 'running' : 'idle',
    carrying: f.onAgv, linkedBoxId: f.onAgv ? box.id : undefined,
    statusLabel: f.onAgv ? (f.completed >= 4 ? '载货交接中' : '载货运行中') : f.s >= 5.81 ? '空载待命中' : f.unloaded ? '空载返回' : '等待接驳',
    image: f.onAgv ? AGV_UNITS[0].image : empty.image, loadKg: f.onAgv ? box.weightKg : 0,
    speedMs: (f.s > 3.18 && f.s < 3.94) || (f.s > 4.68 && f.s < 5.81) ? 1.4 : 0,
    currentTask: f.s >= 5.81 ? '已返回 02 号分拣线，等待调度' : f.onAgv ? '转运 BX-4028 至 2 号装卸口' : f.unloaded ? 'BX-4028 已交接 · 返回待命点' : '等待分拣线送出 BX-4028',
    targetZone: '02 号分拣线 ↔ 2 号装卸口', todayTrips: empty.todayTrips + Number(f.unloaded),
  };

  const slots: TruckSlot[] = truck.slots.map((_, i) => {
    const row = Math.floor(i / 6), col = i % 6;
    const label = 'T6-' + 'ABC'[row] + (col + 1);
    const base = { row, col, id: label, label };
    return label === slotCode ? {
      ...base, boxId: box.id, sku: box.sku, orderNo: box.orderNo, weightKg: box.weightKg,
      state: f.loaded ? 'loaded' : 'reserved', destination: '苏州',
    } : { ...base, state: 'empty', weightKg: 0 };
  });
  const vehicle = truckWithTotals({
    ...truck, id: replayTruck, code: 'TRK-06', plate: '苏E·61028', driver: '张师傅',
    statusTone: f.departed ? 'active' : 'loading',
    statusLabel: f.departed ? '已发运' : f.s >= 5.13 ? '驶出园区' : f.loaded ? '复称放行' : f.index === 4 ? '装车中' : '待接驳',
    eta: '预计 12:45 抵达', slots,
    route: [
      { id: 'dock', time: '10:18', place: '2 号装卸口接驳', status: f.completed < 4 ? 'active' : 'done' },
      { id: 'load', time: '10:34', place: 'T6-A3 · 装车复称', status: f.loaded ? 'done' : f.index === 4 ? 'active' : 'pending' },
      { id: 'leave', time: '10:52', place: '驶出园区 · 前往苏州工业园区仓', status: f.departed ? 'done' : f.index === 5 ? 'active' : 'pending' },
    ],
    tasks: [
      { id: 'handoff', title: 'AGV-02 交接', time: '10:18', note: '2 号装卸口', done: f.completed >= 4 },
      { id: 'load', title: '装入 BX-4028', time: '10:34', note: slotCode, done: f.loaded },
      { id: 'send', title: '复称与发车', time: '10:52', note: '电子运单', done: f.departed },
    ],
  });
  const events: ActivityEvent[] = box.flow.slice(0, f.index + 1).map<ActivityEvent>((step, i) => ({
    id: 'replay-' + step.id, time: step.done ? step.time + ':00' : f.time,
    kind: i === 3 ? 'robot' : i >= 4 ? 'truck' : 'inbound',
    title: box.code + ' · ' + step.node, detail: step.operator + ' · ' + step.place,
    targetView: 'trace', targetId: box.id,
  })).reverse();
  // Roll the demonstration window forward in warehouse time. The replay
  // contributes 40 inbound and 40 outbound pieces exactly once, even after a seek.
  const hour = Math.floor(f.seconds / 3600);
  const samples = Array.from({ length: hour + 1 }, (_, h) => {
    const baseline = INITIAL_HOURLY_SERIES[(h + 7) % 8];
    return {
      hour: String(h).padStart(2, '0') + '时',
      inbound: baseline.inbound + (h === 8 && f.completed >= 1 ? box.qty : 0),
      outbound: baseline.outbound + (h === 10 && f.departed ? box.qty : 0),
    };
  });
  const hourlySeries = samples.slice(-8);
  const sparkline = hourlySeries.map(p => p.inbound + p.outbound);
  const dashboard = {
    dateStr: '12月20日', timeStr: f.time, events, hourlySeries, sparkline,
    todayThroughput: samples.reduce((sum, p) => sum + p.inbound + p.outbound, 0),
    pastEightTotal: sparkline.reduce((sum, n) => sum + n, 0),
    occupiedBays: RACK_ZONES.flatMap(r => r.bays).filter(b => b.status === 'occupied').length + Number(f.onRack),
    activeTrucks: TRUCK_UNITS.length + Number(!f.departed),
    agvBattery: robot.batteryPct,
  };
  return {
    dashboard, frame: f, boxes: [box, ...BOX_CATALOG], trucks: [vehicle, ...TRUCK_UNITS],
    racks: RACK_ZONES.map(item => item.id === rack.id ? zone : item),
    units: AGV_UNITS.map(unit => unit.id === empty.id ? robot : unit), events, box, robot, zone, vehicle,
  };
}
export type Projection = ReturnType<typeof project>;
