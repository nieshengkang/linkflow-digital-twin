import type { Destination } from '../data/operations.ts';
import { isCarried, RACK_ZONES } from '../data/mockData.ts';
import { bayCode, slotCode, type Projection } from './projection.ts';

// Persist identifiers only. The selected object's measurements are resolved
// from the same snapshot as the dashboard, including after a backwards seek.
export type Selection = { node: string; bay?: string; side: 'left' | 'right' };
export type OrbitView = {
  eye: [number, number, number];
  aim: [number, number, number];
  fov: number;
  follow?: string;
};
export type SceneApi = {
  free: () => void;
  zoom: (scale: number) => void;
  locate: (name: string) => void;
  highlight: (item: Selection | null) => void;
};

const rackIds: Record<string, string> = { AisleA:'rack-a', BayB:'rack-b', AisleC:'rack-c' };
export const isRack = (name: string) => Object.hasOwn(rackIds, name);
export const selectable = (name: string) => isRack(name) || /^(Parcel|Lorry|Robot|Staged\d+|(?:Stock|Tray)_[ABC]-[123]-0[1-4])$/.test(name);

// Front plates measured in Blender. The three assemblies share one mesh,
// so these coordinates are local to each rack, including the raised B aisle.
export function rackSlots(name: string) {
  const zone = RACK_ZONES.find(r => r.id === rackIds[name]);
  return zone?.bays.map(bay => ({
    code: bay.bayCode, status: bay.status, x: (bay.col - 1) * 2.16,
    y: [3.515, 1.795, .075][bay.row], z: .892,
  })) ?? [];
}

// Intersections are relative to the rack, including the raised transfer aisle under B.
export function nearestBay(name: string, x: number, y: number) {
  if (!isRack(name)) return undefined;
  const col = Math.min(4, Math.max(1, Math.round(x / 2.16) + 2));
  const level = y < 1.65 ? 1 : y < 3.37 ? 2 : 3;
  return rackIds[name].slice(-1).toUpperCase() + '-' + level + '-0' + col;
}

type Profile = {
  kind: 'box' | 'rack' | 'agv' | 'truck' | 'staging';
  title: string;
  status: string;
  rows: [string, string][];
  target?: Destination;
  related?: { label: string; target: Destination };
};

export function profileFor(selection: Selection, snapshot: Projection): Profile | undefined {
  const { node } = selection;
  const { box, robot, vehicle, racks, boxes } = snapshot;
  if (node === 'Robot') return {
    kind:'agv', title:robot.code, status:robot.statusLabel,
    rows:[['载重', robot.loadKg+' / '+robot.maxLoadKg+' kg'], ['速度', robot.speedMs.toFixed(1)+' m/s'],
      ['电量', robot.batteryPct+'%'], ['今日趟次', robot.todayTrips+' 趟']],
    target:{ view:'agv', id:robot.id },
    related:robot.carrying ? { label:box.code, target:{ view:'box', id:box.id } } : undefined,
  };
  if (node === 'Lorry') {
    const slot = vehicle.slots.find(s => s.label === slotCode)!;
    return {
      kind:'truck', title:vehicle.code, status:vehicle.statusLabel,
      rows:[['车牌',vehicle.plate],['装载',vehicle.loadedKg+' kg · '+vehicle.loadRate+'%'],
        [slot.label,slot.state === 'loaded' ? '已装车' : '已预留'],['目的地',vehicle.destination]],
      target:{ view:'truck', id:vehicle.id, position:slot.label },
      related:{ label:box.code, target:{ view:'box',id:box.id } },
    };
  }
  if (node.startsWith('Staged')) {
    const i = Number(node.slice(6));
    return {
      kind:'staging', title:'暂存托盘 '+String(i+1).padStart(2,'0'), status:'未绑定运单',
      rows:[['区域','地面暂存区'],['外包装', i%2 ? '白色缠绕膜' : '牛皮纸箱'],['库存统计','场景陈设，不计入库存']],
    };
  }
  const position = node.startsWith('Stock_') || node.startsWith('Tray_') ? node.split('_')[1] : selection.bay;
  const zone = racks.find(r => r.id === rackIds[node] || (position && r.bays.some(b => b.bayCode === position)));
  const bay = zone?.bays.find(b => b.bayCode === (position ?? bayCode));
  if (node === 'Parcel' || node.startsWith('Stock_')) {
    const item = node === 'Parcel' ? box : boxes.find(b => b.id === bay?.boxId);
    if (!item) return;
    const { frame } = snapshot;
    const status = item.id === box.id
      ? (frame.departed ? '已发运' : frame.onRack ? '已上架' : frame.loaded ? '已装车' : frame.stage)
      : isCarried(item.id) ? '转运中' : '在库';
    return {
      kind:'box',title:item.code,status,
      rows:[['货物',item.name],['数量 / 重量',item.qty+' '+item.unit+' · '+item.weightKg+' kg'],
        ['订单',item.orderNo],['位置',item.locationLabel]],
      target:{view:'box',id:item.id},
      related:item.rackId && item.bayCode ? {label:item.bayCode, target:{view:'rack',id:item.rackId,position:item.bayCode}}
        : robot.carrying ? {label:robot.code,target:{view:'agv',id:robot.id}}
        : vehicle.palletCount ? {label:vehicle.code,target:{view:'truck',id:vehicle.id,position:slotCode}} : undefined,
    };
  }
  if (!zone) return;
  const occupied = zone.bays.filter(b => b.status === 'occupied');
  const weight = occupied.reduce((sum,b) => sum + (isCarried(b.boxId) ? 0 : b.weightKg ?? 0), 0);
  const contents = bay && boxes.find(b => b.id === bay.boxId);
  const state = contents && isCarried(contents.id) ? contents.code+' · 转运中' : contents?.code ?? (bay?.status === 'empty-pallet' ? '空托盘位' : '空库位');
  return {
    kind:'rack',title:zone.name,status:Math.round(100*occupied.length/zone.bays.length)+'% 占用',
    rows:[['库位',occupied.length+' / '+zone.bays.length],['在库重量',Number(weight.toFixed(1))+' kg'],
      ['温湿度',zone.temperature+' · '+zone.humidity], ...(bay ? [[bay.bayCode,state] as [string,string]] : [])],
    target:{view:'rack',id:zone.id,position:bay?.bayCode},
    related:contents ? {label:contents.code,target:{view:'box',id:contents.id}} : undefined,
  };
}

// Only offer reverse navigation when this projection has a real mesh for the record.
export function sceneSelection(target: Destination, snapshot: Projection): Selection | undefined {
  const side = 'right';
  switch (target.view) {
    case 'truck':
      return target.id === snapshot.vehicle.id ? { node:'Lorry', side } : undefined;
    case 'agv':
      return target.id === snapshot.robot.id ? { node:'Robot', side } : undefined;
    case 'box': {
      if (target.id === snapshot.box.id) return { node:'Parcel', side };
      if (isCarried(target.id)) return;
      const bay = snapshot.racks.flatMap(zone => zone.bays).find(b => b.boxId === target.id);
      return bay && { node:'Stock_'+bay.bayCode, side };
    }
    case 'rack': {
      const node = Object.keys(rackIds).find(name => rackIds[name] === target.id);
      return node ? { node, side, bay:target.position } : undefined;
    }
  }
}
