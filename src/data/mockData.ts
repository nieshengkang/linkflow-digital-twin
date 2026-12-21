import { departures, withJourney } from './journey.ts';
import type {
  ActivityEvent,
  AgvUnit,
  BayRect,
  CargoBox,
  RackZone,
  TruckUnit,
  TruckSlot,
} from '../types';

export const TRUCK_INTERIOR_RECT = { left: 28.516, top: 26.852, width: 65.934, height: 41.667 };

// Coordinates in the same reference frame as the cutout. Each bay scales with its image.
function rackRects(columns: number[][], rows: number[][], topOverrides: Record<number, number> = {}): BayRect[] {
  return rows.flatMap(([start, end], row) => columns.map(([left, right], col) => {
    const top = topOverrides[row * 4 + col] ?? start;
    return {
      row, col, left: left / 1672 * 100, width: (right - left) / 1672 * 100,
      top: top / 941 * 100, height: (end - top) / 941 * 100,
    };
  }));
}

export const RACK_BAY_RECTS: Record<string, BayRect[]> = {
  'rack-a': rackRects([[173, 450], [518, 801], [871, 1152], [1220, 1494]], [[84, 315], [376, 603], [652, 890]]),
  'rack-b': rackRects([[149, 448], [507, 795], [863, 1154], [1216, 1520]], [[83, 322], [384, 620], [670, 916]], { 2: 135 }),
  'rack-c': rackRects([[174, 449], [520, 802], [865, 1153], [1210, 1495]], [[84, 314], [375, 602], [650, 890]], { 2: 135, 3: 135, 10: 738 }),
};

export const INITIAL_HOURLY_SERIES = [
  { inbound: 148, outbound: 126 },
  { inbound: 176, outbound: 152 },
  { inbound: 210, outbound: 184 },
  { inbound: 238, outbound: 205 },
  { inbound: 162, outbound: 144 },
  { inbound: 224, outbound: 196 },
  { inbound: 248, outbound: 218 },
  { inbound: 206, outbound: 172 },
];

export const INITIAL_EVENTS: Omit<ActivityEvent, 'time'>[] = [
  {
    id: 'ev-1',
    kind: 'truck',
    title: 'TRK-01 首批 6 托盘装车完成',
    detail: '1号装卸口 → 上海嘉定分拨中心',
    targetView: 'truck',
    targetId: 'trk-01',
  },
  {
    id: 'ev-2',
    kind: 'inbound',
    title: 'BX-4092 扫码分拣通过',
    detail: 'AGV-01 → 1号装卸口',
    targetView: 'box',
    targetId: 'bx-4092',
  },
  {
    id: 'ev-3',
    kind: 'robot',
    title: 'AGV-01 已接收转运任务',
    detail: 'T-9021 · 接驳 BX-4092',
  },
  {
    id: 'ev-4',
    kind: 'inbound',
    title: 'C区货架余位更新',
    detail: '当前空库位 5 个 + 空托盘 1 个',
    targetView: 'rack',
    targetId: 'rack-c',
  },
  {
    id: 'ev-5',
    kind: 'outbound',
    title: 'WP-2108 缠绕膜复核完成',
    detail: 'A-2-01 · 待装 TRK-02',
    targetView: 'box',
    targetId: 'wp-2108',
  },
];

const featured = ([
  {
    id: 'bx-4092',
    code: 'BX-4092',
    name: '精密电子控制模块箱',
    orderNo: 'SO-20261221-0492',
    sku: 'SKU-ELC-8841',
    cargoType: 'brown-sealed',
    packagingState: '封箱完好',
    statusTone: 'transit',
    qty: 48,
    unit: '台',
    weightKg: 312.5,
    dimensionsCm: '120 × 80 × 76',
    locationLabel: 'AGV-01 · 前往 1 号装卸口',
    rackId: 'rack-a',
    bayCode: 'A-3-01',
    truckId: 'trk-01',
    truckSlotLabel: 'T1-B2',
    priority: '加急',
    image: '/assets/cutouts/box-brown-sealed.png',
    category: '工业电子组件',
    batchNo: 'LOT-2612A-09',
  },
  {
    id: 'wp-2108',
    code: 'WP-2108',
    name: '冷链医用标准周转托盘',
    orderNo: 'SO-20261221-0218',
    sku: 'SKU-MED-3105',
    cargoType: 'white-wrapped',
    packagingState: '缠绕膜加固',
    statusTone: 'normal',
    qty: 96,
    unit: '盒',
    weightKg: 486.0,
    dimensionsCm: '120 × 100 × 118',
    locationLabel: 'A区货架 · 2层 01位',
    rackId: 'rack-a',
    bayCode: 'A-2-01',
    truckId: 'trk-02',
    truckSlotLabel: 'T2-A3',
    priority: '加急',
    image: '/assets/cutouts/box-white-wrapped.png',
    category: '温控周转物资',
    batchNo: 'LOT-2612M-14',
  },
  {
    id: 'bx-3175',
    code: 'BX-3175',
    name: '伺服电机备件标准箱',
    orderNo: 'SO-20261221-0317',
    sku: 'SKU-MTR-5520',
    cargoType: 'brown-sealed',
    packagingState: '封箱完好',
    statusTone: 'normal',
    qty: 24,
    unit: '套',
    weightKg: 268.0,
    dimensionsCm: '100 × 80 × 70',
    locationLabel: 'B区货架 · 2层 03位',
    rackId: 'rack-b',
    bayCode: 'B-2-03',
    truckId: 'trk-01',
    truckSlotLabel: 'T1-C4',
    priority: '标准',
    image: '/assets/cutouts/box-brown-sealed.png',
    category: '机电传动备件',
    batchNo: 'LOT-2612B-22',
  },
  {
    id: 'bx-0084',
    code: 'BX-0084',
    name: '拆封待检回流空纸箱',
    orderNo: 'RET-20261221-0084',
    sku: 'SKU-PKG-0010',
    cargoType: 'brown-empty',
    packagingState: '空箱待装箱',
    statusTone: 'empty',
    qty: 0,
    unit: '件',
    weightKg: 2.4,
    dimensionsCm: '60 × 40 × 40',
    locationLabel: 'TRK-03 · 回收装载位 T3-C5',
    truckId: 'trk-03',
    truckSlotLabel: 'T3-C5',
    priority: '待检',
    image: '/assets/cutouts/box-brown-empty.png',
    category: '可循环包装箱',
    batchNo: 'PKG-2612-R03',
  },
] satisfies Omit<CargoBox, 'flow'>[]).map(withJourney);

// A box has one record. A storage bay, a planned truck position and the AGV may reference it.
const catalog = new Map(featured.map(box => [box.id, box]));

function createCargo(
  code: string, sku: string, qty: number, weightKg: number, locationLabel: string,
  link: Pick<CargoBox, 'rackId' | 'bayCode' | 'truckId' | 'truckSlotLabel'>,
  priority: CargoBox['priority'] = '标准',
): CargoBox {
  const white = sku.startsWith('SKU-MED-');
  const motor = sku.startsWith('SKU-MTR-');
  const inStorage = !!link.bayCode;
  const box = withJourney({
    id: code.toLowerCase(), code, sku, qty, weightKg, locationLabel, ...link,
    name: white ? '医用物料周转托盘' : motor ? '电机备件标准箱' : '电子元件标准箱',
    category: white ? '温控周转物资' : motor ? '机电传动备件' : '工业电子组件',
    orderNo: `SO-20261221-${code.slice(3)}`,
    batchNo: `LOT-2612-${code.slice(3)}`,
    cargoType: white ? 'white-wrapped' : 'brown-sealed',
    packagingState: white ? '缠绕膜加固' : '封箱完好',
    statusTone: inStorage ? 'normal' : 'transit',
    dimensionsCm: white ? '120 × 100 × 118' : '120 × 80 × 76',
    unit: white ? '盒' : motor ? '套' : '件',
    priority,
    image: white ? '/assets/cutouts/box-white-wrapped.png' : '/assets/cutouts/box-brown-sealed.png',
  });
  catalog.set(box.id, box);
  return box;
}

function makeBay(
  rackPrefix: string,
  row: number,
  col: number,
  status: 'occupied' | 'empty' | 'empty-pallet',
  cargoType?: 'brown-sealed' | 'white-wrapped',
  seq = 1
) {
  const tierNum = 3 - row; // row 0 => 3层
  const bayCode = `${rackPrefix}-${tierNum}-0${col + 1}`;
  if (status !== 'occupied') {
    return {
      id: `${rackPrefix}-${row}-${col}`,
      bayCode,
      row,
      col,
      status,
      updatedAt: '15:05',
    };
  }
  const white = cargoType === 'white-wrapped';
  const rackId = 'rack-' + rackPrefix.toLowerCase();
  const box = featured.find(item => item.bayCode === bayCode) ?? createCargo(
    `${white ? 'WP' : 'BX'}-${5100 + seq}`,
    white ? `SKU-MED-${3100 + seq}` : `SKU-ELC-${8800 + seq}`,
    white ? 80 + (seq % 4) * 16 : 36 + (seq % 5) * 12,
    white ? 420 + (seq % 4) * 35 : 240 + (seq % 5) * 28,
    `${rackPrefix}区货架 · ${tierNum}层 0${col + 1}位`, { rackId, bayCode },
  );
  return {
    id: bayCode, bayCode, row, col, status, cargoType: box.cargoType,
    boxId: box.id, sku: box.sku, qty: box.qty, unit: box.unit,
    weightKg: box.weightKg, orderNo: box.orderNo,
    updatedAt: box.flow.find(step => step.current)?.time ?? '14:02',
  };
}

export const RACK_ZONES: RackZone[] = [
  {
    id: 'rack-a',
    code: 'A-01',
    name: 'A区重型立体货架',
    subtitle: '高频快转区 · 满载运行',
    zoneTag: '高密存储',
    image: '/assets/cutouts/rack-zone-a.png',
    statusLabel: '满载 100%',
    temperature: '21.4 °C',
    humidity: '46%',
    aisle: '1号自动堆垛巷道',
    bays: [
      makeBay('A', 0, 0, 'occupied', 'brown-sealed', 1),
      makeBay('A', 0, 1, 'occupied', 'white-wrapped', 2),
      makeBay('A', 0, 2, 'occupied', 'brown-sealed', 3),
      makeBay('A', 0, 3, 'occupied', 'white-wrapped', 4),
      makeBay('A', 1, 0, 'occupied', 'white-wrapped', 5),
      makeBay('A', 1, 1, 'occupied', 'brown-sealed', 6),
      makeBay('A', 1, 2, 'occupied', 'white-wrapped', 7),
      makeBay('A', 1, 3, 'occupied', 'brown-sealed', 8),
      makeBay('A', 2, 0, 'occupied', 'brown-sealed', 9),
      makeBay('A', 2, 1, 'occupied', 'white-wrapped', 10),
      makeBay('A', 2, 2, 'occupied', 'brown-sealed', 11),
      makeBay('A', 2, 3, 'occupied', 'white-wrapped', 12),
    ],
  },
  {
    id: 'rack-b',
    code: 'B-02',
    name: 'B区波次分拣货架',
    subtitle: '含 3 个全空库位 · 调度正常',
    zoneTag: '弹性补位',
    image: '/assets/cutouts/rack-zone-b.png',
    statusLabel: '使用率 75%',
    temperature: '21.1 °C',
    humidity: '48%',
    aisle: '2号AGV接驳巷道',
    bays: [
      makeBay('B', 0, 0, 'occupied', 'white-wrapped', 13),
      makeBay('B', 0, 1, 'occupied', 'brown-sealed', 14),
      makeBay('B', 0, 2, 'empty'),
      makeBay('B', 0, 3, 'occupied', 'brown-sealed', 15),
      makeBay('B', 1, 0, 'occupied', 'brown-sealed', 16),
      makeBay('B', 1, 1, 'occupied', 'white-wrapped', 17),
      makeBay('B', 1, 2, 'occupied', 'brown-sealed', 18),
      makeBay('B', 1, 3, 'empty'),
      makeBay('B', 2, 0, 'occupied', 'white-wrapped', 19),
      makeBay('B', 2, 1, 'empty'),
      makeBay('B', 2, 2, 'occupied', 'white-wrapped', 20),
      makeBay('B', 2, 3, 'occupied', 'brown-sealed', 21),
    ],
  },
  {
    id: 'rack-c',
    code: 'C-03',
    name: 'C区补货缓冲货架',
    subtitle: '含 5 个空库位 + 1 个空托盘位',
    zoneTag: '补货待入',
    image: '/assets/cutouts/rack-zone-c.png',
    statusLabel: '使用率 50%',
    temperature: '20.8 °C',
    humidity: '50%',
    aisle: '3号循环包装巷道',
    bays: [
      makeBay('C', 0, 0, 'occupied', 'white-wrapped', 22),
      makeBay('C', 0, 1, 'occupied', 'brown-sealed', 23),
      makeBay('C', 0, 2, 'empty'),
      makeBay('C', 0, 3, 'empty'),
      makeBay('C', 1, 0, 'occupied', 'brown-sealed', 24),
      makeBay('C', 1, 1, 'empty'),
      makeBay('C', 1, 2, 'empty'),
      makeBay('C', 1, 3, 'empty-pallet'),
      makeBay('C', 2, 0, 'empty'),
      makeBay('C', 2, 1, 'occupied', 'white-wrapped', 25),
      makeBay('C', 2, 2, 'occupied', 'brown-sealed', 26),
      makeBay('C', 2, 3, 'occupied', 'brown-sealed', 27),
    ],
  },
];

// The ordered plan describes a 6×3 loading grid. null represents an unassigned position.
// A named box links to its existing record instead of generating another shipment.
type SlotPlan = null | string | [sku: string, kg: number, urgent?: boolean];

function buildTruckSlots(prefix: string, destination: string, plan: SlotPlan[]): TruckSlot[] {
  const number = Number(prefix.slice(1));
  const truckId = `trk-0${number}`;
  return plan.map((entry, idx) => {
    const row = Math.floor(idx / 6);
    const col = idx % 6;
    const label = `${prefix}-${'ABC'[row]}${col + 1}`;
    const base = { id: label, label, row, col };
    if (!entry) return { ...base, state: 'empty', weightKg: 0 };

    const box = typeof entry === 'string' ? catalog.get(entry) : createCargo(
      `${entry[0].startsWith('MED') ? 'WP' : 'BX'}-${6001 + number * 100 + idx}`,
      'SKU-' + entry[0], 40 + 4 * idx, entry[1],
      `${truckId.toUpperCase()} · 已装载 ${label}`, { truckId, truckSlotLabel: label },
      entry[2] ? '加急' : '标准',
    );
    if (!box || box.truckId !== truckId || box.truckSlotLabel !== label) {
      throw new Error(`货物与车位不匹配：${label}`);
    }
    return {
      ...base, state: box.rackId ? 'reserved' : box.priority === '加急' ? 'priority' : 'loaded',
      boxId: box.id, sku: box.sku, weightKg: box.weightKg, orderNo: box.orderNo,
      destination: box.cargoType === 'brown-empty' ? '回收空箱' : destination,
    };
  });
}

export function isLoaded(slot: TruckSlot) {
  return slot.state === 'loaded' || slot.state === 'priority';
}

export function truckWithTotals(truck: Omit<TruckUnit, 'loadedKg' | 'palletCount' | 'loadRate' | 'maxPallets'>): TruckUnit {
  const loaded = truck.slots.filter(isLoaded);
  const loadedKg = loaded.reduce((sum, slot) => sum + Math.round(slot.weightKg * 10), 0) / 10;
  return {
    ...truck, loadedKg, palletCount: loaded.length, maxPallets: truck.slots.length,
    loadRate: Math.round(loadedKg / truck.capacityKg * 100),
  };
}

export const TRUCK_UNITS: TruckUnit[] = [
  truckWithTotals({
    id: 'trk-01',
    code: 'TRK-01',
    plate: '沪A·83921',
    dockLabel: departures['trk-01'].dock,
    driver: departures['trk-01'].driver,
    statusLabel: '装车作业中',
    statusTone: 'loading',
    vehicleModel: '4轴集装箱重卡（13.6m）',
    origin: '智能中心仓 · 1号月台',
    destination: departures['trk-01'].destination,
    eta: '预计 16:45 抵达',
    capacityKg: 14000,
    mileageKm: 186,
    fuelOrRange: '续航 420 km',
    cutoutImage: '/assets/cutouts/truck-cutaway.png',
    sideImage: '/assets/cutouts/truck-side.png',
    route: [
      { id: 'r1', time: '14:20', place: '智能中心仓 · 1号装卸口靠泊', status: 'done' },
      { id: 'r2', time: '15:10', place: '装车校验 · 等待 2 个预留位接驳', status: 'active' },
      { id: 'r3', time: departures['trk-01'].depart, place: '驶出园区 · S5 沪嘉高速通道', status: 'pending' },
      { id: 'r4', time: '16:45', place: '上海嘉定分拨中心卸货', status: 'pending' },
    ],
    tasks: [
      { id: 'tk1', time: '14:32', title: '核验铅封编号 #LF-90841', done: true, note: '已拍照归档' },
      { id: 'tk2', time: '14:58', title: '核对加急货箱 BX-4092 预留位', done: true, note: '槽位 T1-B2' },
      { id: 'tk3', time: '15:15', title: '补齐 4 个空位的分配计划并确认接驳', done: false, note: '等待 AGV-01 接驳' },
      { id: 'tk4', time: '15:35', title: '整车地磅复称与发车放行', done: false, note: '待装车完成' },
    ],
    slots: buildTruckSlots('T1', '嘉定', [
      ['ELC-8801', 780], ['MED-3102', 840], ['MTR-5504', 720], ['ELC-8809', 760], null, null,
      ['MTR-5511', 820], 'bx-4092', ['MED-3108', 850], ['ELC-8820', 740], ['MTR-5518', 790], null,
      ['MED-3112', 810], ['MED-3129', 890, true], ['ELC-8814', 680], 'bx-3175', ['ELC-8833', 680], null,
    ]),
  }),
  truckWithTotals({
    id: 'trk-02',
    code: 'TRK-02',
    plate: '沪A·61047',
    dockLabel: departures['trk-02'].dock,
    driver: departures['trk-02'].driver,
    statusLabel: '等待接驳',
    statusTone: 'active',
    vehicleModel: '4轴集装箱重卡（13.6m）',
    origin: '智能中心仓 · 2号月台',
    destination: departures['trk-02'].destination,
    eta: '预计 17:20 抵达',
    capacityKg: 14000,
    mileageKm: 112,
    fuelOrRange: '续航 510 km',
    cutoutImage: '/assets/cutouts/truck-cutaway.png',
    sideImage: '/assets/cutouts/truck-side.png',
    route: [
      { id: 'r1', time: '13:45', place: '智能中心仓 · 2号装卸口靠泊', status: 'done' },
      { id: 'r2', time: '14:50', place: '首批托盘称重复核完成', status: 'done' },
      { id: 'r3', time: '15:18', place: '等待温控托盘接驳', status: 'active' },
      { id: 'r4', time: '17:20', place: '苏州工业园区仓签收', status: 'pending' },
    ],
    tasks: [
      { id: 'tk1', time: '14:40', title: '核对温控托盘 WP-2108 预约', done: true, note: '槽位 T2-A3' },
      { id: 'tk2', time: '14:55', title: '完成温感标签激活', done: true, note: '正常' },
      { id: 'tk3', time: '15:16', title: '驾驶室交接电子运单', done: false, note: '等待发车许可' },
    ],
    slots: buildTruckSlots('T2', '苏州', [
      ['MED-3101', 780], ['ELC-8812', 720], 'wp-2108', ['MTR-5501', 760], ['MED-3109', 800], null,
      ['ELC-8824', 740], ['MTR-5508', 730], ['MED-3115', 790], ['ELC-8830', 750], ['ELC-8852', 820, true], ['MED-3120', 760],
      ['MTR-5519', 740], ['ELC-8839', 720], ['MED-3128', 780], ['MTR-5525', 590], ['ELC-8840', 540], ['MED-3132', 680],
    ]),
  }),
  truckWithTotals({
    id: 'trk-03',
    code: 'TRK-03',
    plate: '浙B·45209',
    dockLabel: departures['trk-03'].dock,
    driver: departures['trk-03'].driver,
    statusLabel: '待装补货',
    statusTone: 'ready',
    vehicleModel: '4轴集装箱重卡（13.6m）',
    origin: '智能中心仓 · 3号月台',
    destination: departures['trk-03'].destination,
    eta: '预计 19:05 抵达',
    capacityKg: 14000,
    mileageKm: 204,
    fuelOrRange: '续航 480 km',
    cutoutImage: '/assets/cutouts/truck-cutaway.png',
    sideImage: '/assets/cutouts/truck-side.png',
    route: [
      { id: 'r1', time: '14:55', place: '3号装卸口完成靠泊对位', status: 'done' },
      { id: 'r2', time: '15:12', place: '首批 10 托盘已装车', status: 'active' },
      { id: 'r3', time: '16:15', place: '剩余空位待波次出库补齐', status: 'pending' },
      { id: 'r4', time: '19:05', place: '杭州余杭枢纽站交接', status: 'pending' },
    ],
    tasks: [
      { id: 'tk1', time: '15:02', title: '确认车厢地板防滑垫就位', done: true, note: '检查正常' },
      { id: 'tk2', time: '15:14', title: '回收空纸箱 BX-0084 待回仓', done: true, note: '槽位 T3-C5' },
      { id: 'tk3', time: '15:50', title: '确认 C 区货架波次补货安排', done: false, note: '尚缺 8 托盘' },
    ],
    slots: buildTruckSlots('T3', '杭州', [
      ['MTR-5502', 780], ['ELC-8806', 760], null, null, null, null,
      ['MED-3104', 810], ['MTR-5514', 740], ['ELC-8829', 890, true], null, null, null,
      ['MED-3111', 820], ['ELC-8818', 770], ['MTR-5521', 760], ['ELC-8826', 710], 'bx-0084', null,
    ]),
  }),
];

export const BOX_CATALOG = [...catalog.values()];
export const FEATURED_IDS = featured.map(box => box.id);

export const AGV_UNITS: AgvUnit[] = [
  {
    id: 'agv-01',
    code: 'AGV-01',
    name: '自主顶升搬运机器人',
    model: 'LF-AMR 600S',
    status: 'running',
    statusLabel: '载货运行中',
    batteryPct: 84,
    carrying: true,
    image: '/assets/cutouts/agv-loaded.png',
    currentTask: 'T-9021 · 转运 BX-4092 至 1号装卸口',
    targetZone: '主通道 ↔ 1号装卸口',
    speedMs: 1.4,
    todayTrips: 126,
    todayDistanceKm: 18.6,
    loadKg: catalog.get('bx-4092')!.weightKg,
    maxLoadKg: 600,
    healthScore: 98,
    uptimeHours: 342,
    temperatureC: 36.2,
    sensorStatus: '双目 + 激光雷达正常',
    wheelWearPct: 12,
    firmware: 'v4.2.8',
    linkedBoxId: 'bx-4092',
  },
  {
    id: 'agv-02',
    code: 'AGV-02',
    name: '自主顶升搬运机器人',
    model: 'LF-AMR 600S',
    status: 'idle',
    statusLabel: '空载待命中',
    batteryPct: 93,
    carrying: false,
    image: '/assets/cutouts/agv-idle.png',
    currentTask: '待命 · 等待 B区货架波次下发',
    targetZone: '南侧待命泊位 #02',
    speedMs: 0.0,
    todayTrips: 109,
    todayDistanceKm: 15.1,
    loadKg: 0,
    maxLoadKg: 600,
    healthScore: 99,
    uptimeHours: 298,
    temperatureC: 31.8,
    sensorStatus: '全传感器在线就绪',
    wheelWearPct: 8,
    firmware: 'v4.2.8',
  },
  {
    id: 'agv-03',
    code: 'AGV-03',
    name: '自主顶升搬运机器人',
    model: 'LF-AMR 600S',
    status: 'charging',
    statusLabel: '自动回充中',
    batteryPct: 47,
    carrying: false,
    image: '/assets/cutouts/agv-idle.png',
    currentTask: '快充补能 · 预计 22 分钟满电',
    targetZone: '自动充电桩 #01',
    speedMs: 0.0,
    todayTrips: 94,
    todayDistanceKm: 13.4,
    loadKg: 0,
    maxLoadKg: 600,
    healthScore: 95,
    uptimeHours: 416,
    temperatureC: 38.5,
    sensorStatus: '雷达自检通过',
    wheelWearPct: 19,
    firmware: 'v4.2.6',
  },
];

// Outbound bays remain allocated while their cargo travels to the dock.
export function isCarried(boxId?: string) {
  return !!boxId && AGV_UNITS.some(unit => unit.carrying && unit.linkedBoxId === boxId);
}
