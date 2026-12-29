export type ViewId = 'home' | 'truck' | 'rack' | 'box' | 'trace';

export type CargoType = 'brown-sealed' | 'white-wrapped' | 'brown-empty';

export interface BayRect {
  row: number;
  col: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ActivityEvent {
  id: string;
  time: string;
  at?: number;
  issueId?: string;
  kind: 'issue' | 'inbound' | 'outbound' | 'truck' | 'alert' | 'robot';
  title: string;
  detail: string;
  targetView?: ViewId;
  targetId?: string;
  handoff?: {id:import('./hub/work').WorkId;at:number};
}

export interface HourlyThroughputPoint {
  hour: string;
  inbound: number;
  outbound: number;
}

export interface TruckSlot {
  id: string;
  label: string;
  row: number; // 0 top, 1 middle, 2 bottom
  col: number; // 0..5
  colSpan?: number;
  rowSpan?: number;
  state: 'loaded' | 'priority' | 'reserved' | 'empty';
  boxId?: string;
  sku?: string;
  weightKg: number;
  orderNo?: string;
  destination?: string;
}

export interface TruckTask {
  id: string;
  time: string;
  title: string;
  done: boolean;
  note: string;
}

export interface RouteStop {
  id: string;
  time: string;
  place: string;
  status: 'done' | 'active' | 'pending';
}

export interface YardState {
  phase: string;
  location: string;
  speedKmh: number;
  queue: number;
  gear: 'D' | 'R' | 'P';
  atDock: boolean;
  departed: boolean;
  detail: string;
  steps: {key:string; label:string; at:number; time:string; state:'done'|'active'|'pending'}[];
  returnLoad?: {slot:string; phase:string; holder:string; unloaded:boolean; received:boolean};
}

export interface TruckUnit {
  yard?: YardState;
  id: string;
  code: string;
  plate: string;
  dockLabel: string;
  driver: string;
  statusLabel: string;
  statusTone: 'active' | 'loading' | 'ready';
  vehicleModel: string;
  origin: string;
  destination: string;
  eta: string;
  capacityKg: number;
  loadedKg: number;
  loadRate: number;
  palletCount: number;
  maxPallets: number;
  mileageKm: number;
  fuelOrRange: string;
  route: RouteStop[];
  tasks: TruckTask[];
  slots: TruckSlot[];
  cutoutImage: string;
  sideImage: string;
}

export interface RackBay {
  outgoing?: boolean;
  released?: boolean;
  id: string;
  bayCode: string;
  row: number;
  col: number;
  status: 'occupied' | 'empty' | 'empty-pallet';
  cargoType?: CargoType;
  boxId?: string;
  sku?: string;
  qty?: number;
  unit?: string;
  weightKg?: number;
  orderNo?: string;
  updatedAt: string;
}

export interface RackZone {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  zoneTag: string;
  image: string;
  statusLabel: string;
  temperature: string;
  humidity: string;
  aisle: string;
  bays: RackBay[];
}

export type StageId = 'receive' | 'shelve' | 'sort' | 'transfer' | 'load' | 'dispatch';

export interface FlowStep {
  id: StageId;
  place: string;
  time: string;
  node: string;
  operator: string;
  done: boolean;
  current?: boolean;
}

export interface CargoBox {
  id: string;
  code: string;
  name: string;
  orderNo: string;
  sku: string;
  cargoType: CargoType;
  packagingState: '封箱完好' | '缠绕膜加固' | '空箱待装箱';
  statusTone: 'normal' | 'transit' | 'empty';
  qty: number;
  unit: string;
  weightKg: number;
  dimensionsCm: string;
  locationLabel: string;
  rackId?: string;
  bayCode?: string;
  truckId?: string;
  truckSlotLabel?: string;
  priority: '标准' | '加急' | '待检';
  image: string;
  category: string;
  batchNo: string;
  flow: FlowStep[];
}

export interface AgvUnit {
  id: string;
  code: string;
  name: string;
  model: string;
  status: 'running' | 'idle' | 'charging';
  statusLabel: string;
  batteryPct: number;
  carrying: boolean;
  image: string;
  currentTask: string;
  targetZone: string;
  speedMs: number;
  todayTrips: number;
  todayDistanceKm: number;
  loadKg: number;
  maxLoadKg: number;
  healthScore: number;
  uptimeHours: number;
  temperatureC: number;
  sensorStatus: string;
  wheelWearPct: number;
  firmware: string;
  linkedBoxId?: string;
}

export type RackFilter = 'all' | 'brown-sealed' | 'white-wrapped' | 'empty';
