import type { CargoBox, FlowStep, StageId } from '../types';

export const stageNames: Record<StageId, string> = {
  receive: '入库', shelve: '上架', sort: '分拣', transfer: '搬运', load: '装车', dispatch: '发运',
  transit:'在途', unload:'到站卸货', sign:'签收',
};

export const departures: Record<string, { dock: string; driver: string; destination: string; depart: string }> = {
  'trk-01': { dock: '1号装卸口', driver: '陈建国', destination: '上海嘉定分拨中心', depart: '15:40' },
  'trk-02': { dock: '2号装卸口', driver: '王志远', destination: '苏州工业园区仓', depart: '16:00' },
  'trk-03': { dock: '3号装卸口', driver: '林海涛', destination: '杭州余杭枢纽站', depart: '16:35' },
};

type Shipment = Omit<CargoBox, 'flow'>;
type StageTimes = [receipt: string, storage: string, sorting: string, pickup: string, loading: string];
const sampleTimes: Record<string, StageTimes> = {
  'bx-4092': ['09:14', '11:32', '14:40', '14:46', '15:25'],
  'wp-2108': ['08:40', '12:08', '15:20', '15:28', '15:42'],
  'bx-3175': ['07:55', '09:42', '15:30', '15:32', '15:35'],
  'bx-0084': ['09:25', '09:48', '10:20', '15:06', '15:14'],
};

function stageTimes(box: Shipment): StageTimes {
  if (sampleTimes[box.id]) return sampleTimes[box.id];
  if (box.rackId) return ['09:18', '14:02', '', '', ''];
  const loadTime = box.truckId === 'trk-03' ? '15:10' : '14:42';
  return ['09:18', '10:23', '13:25', '13:52', loadTime];
}

export function stepState(step: FlowStep) {
  if (step.done) return '已完成';
  if (step.current) return '进行中';
  return step.time ? '已计划' : '待安排';
}

export function cargoPhase(box: CargoBox) {
  if (box.flow[8]?.done) return '已签收';
  if (box.flow[7]?.done) return '待签收';
  if (box.flow[7]?.current) return box.locationLabel.endsWith('卸货中')?'卸货中':'已到站';
  if (box.flow[6]?.current) return '运输中';
  if (box.flow[5].done) return '已发运';
  if (box.flow[4].done) return '已装车';
  if (box.flow[4].current) return '装车中';
  if (box.flow[2].current) return '分拣中';
  if (box.flow[3].current) return '搬运中';
  return '在库';
}

// Each box owns one six-step timeline, shared by its detail page and the trace view.
// A booked slot is not a loading scan. A confirmed task is not a gate departure.
export function withJourney(box: Shipment): CargoBox {
  const route = box.truckId && departures[box.truckId];
  const moving = !!box.rackId && box.statusTone === 'transit';
  const loaded = !!box.truckId && !box.rackId;
  const pickup = box.cargoType === 'brown-empty';
  const [receive, shelve, sort, transfer, load] = stageTimes(box);
  const dock = route ? route.dock : '待分配月台';
  const zone = box.bayCode ? box.bayCode[0] + ' 区 · ' + box.bayCode : '出库暂存区';
  const flow: FlowStep[] = [
    {
      id: 'receive', time: receive, done: true, place: '中心仓 · 收货区',
      node: pickup ? '回流包装到仓登记' : '到货签收，完成入库扫码与数量核验',
      operator: box.id === 'bx-4092' ? 'PDA-04 · 张工' : '收货岗 · 陈工',
    },
    {
      id: 'shelve', time: shelve, done: true, current: !moving && !loaded, place: zone,
      node: box.bayCode ? '完成上架，绑定库位 ' + box.bayCode : '暂存区上架并绑定出库批次',
      operator: box.bayCode ? '堆垛机 SC-01' : '上架岗',
    },
    {
      id: 'sort', time: sort, done: moving || loaded, place: pickup ? '包装回收线' : '分拣线 · 02 号口',
      node: pickup ? '拆箱分拣，空箱进入回收线' : moving || loaded ? '条码与订单匹配，分拣复核通过' : '按出库波次拣选并复核条码',
      operator: pickup ? '复核工位 W-03' : '分拣机 ST-02',
    },
    {
      id: 'transfer', time: transfer, done: loaded, current: moving, place: dock,
      node: moving ? '从 ' + box.bayCode + ' 取货，正前往' + dock : loaded ? '货物送达' + dock : route ? '从 ' + box.bayCode + ' 接驳至' + dock : '等待下发搬运任务',
      operator: moving ? 'AGV-01' : loaded ? '月台接驳岗' : '待调度',
    },
    {
      id: 'load', time: load, done: loaded, current: loaded, place: dock,
      node: box.truckSlotLabel ? (loaded ? '已装入 ' : '预留待装 ') + box.truckId!.toUpperCase() + ' · ' + box.truckSlotLabel : '等待分配车辆及装载位',
      operator: pickup ? '回收岗' : route ? '装车岗 · 李工' : '待分配',
    },
    {
      id: 'dispatch', time: route ? route.depart : '', done: false, place: route ? route.destination : '待分配路线',
      node: route ? '待复称放行，发往' + route.destination : '等待发运排期',
      operator: route ? box.truckId!.toUpperCase() + ' · ' + route.driver : '待分配',
    },
  ];
  return { ...box, flow };
}

// A completed, read-only example. Never include it in inventory, capacity, or live search.
export const archive = {
  code: 'BX-4028', name: '精密传感器标准箱', orderNo: 'SO-20261220-0428', weightKg: 245,
  image: '/assets/cutouts/box-brown-sealed.png',
  flow: [
    { id: 'receive', time: '08:12', place: '中心仓 · 收货区', operator: '收货岗 · 陈工', node: '扫码签收，40 件传感器完成入库', done: true },
    { id: 'shelve', time: '08:36', place: 'B 区 · B-1-02', operator: '堆垛机 SC-01', node: '完成上架，绑定库位 B-1-02', done: true },
    { id: 'sort', time: '10:05', place: '分拣线 · 02 号口', operator: '分拣机 ST-02', node: '波次拣选完成，扫码与订单匹配', done: true },
    { id: 'transfer', time: '10:18', place: '2号装卸口', operator: 'AGV-02', node: '从 B-1-02 取货，送达2号装卸口', done: true },
    { id: 'load', time: '10:34', place: '2号装卸口', operator: '装车岗 · 刘工', node: '已装入 TRK-06 · T6-A3，复称通过', done: true },
    { id: 'dispatch', time: '10:52', place: '苏州工业园区仓', operator: 'TRK-06 · 张师傅', node: '运单交接完成，车辆已驶出园区', done: true },
  ] as FlowStep[],
};

export const traceFilters = ['全部', '在库', '分拣中', '搬运中', '装车中', '已装车', '已发运', '运输中', '已到站', '卸货中', '待签收', '已签收'] as const;
export interface TraceState {
  query: string;
  phase: (typeof traceFilters)[number];
  stage?: StageId;
}
export const initialTrace: TraceState = { query: '', phase: '全部' };
