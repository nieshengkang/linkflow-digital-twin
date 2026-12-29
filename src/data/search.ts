import { liveData, type Projection } from '../replay/projection.ts';
import type { Snapshot } from '../hub/snapshot.ts';
import { isCarried } from './mockData.ts';
import type { Destination } from './operations.ts';
import type { WorkTarget } from '../hub/work.ts';

export const groups = { all: '全部', box: '货物', truck: '车辆', rack: '货架与库位', slot: '装载位', agv: '机器人', work:'场内交接' };
export type Group = keyof typeof groups;
export interface SearchState {
  query: string;
  group: Group;
  index: number;
}

export interface SearchItem {
  group: Exclude<Group, 'all'>;
  title: string;
  subtitle: string;
  location: string;
  target: Destination | WorkTarget;
  keys: string[];
}

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function buildIndex(snapshot?: Projection | Snapshot) {
  const { trucks: TRUCK_UNITS, boxes: BOX_CATALOG, racks: RACK_ZONES, units: AGV_UNITS } = snapshot ?? liveData;
  const items: SearchItem[] = [];
  for (const box of BOX_CATALOG) {
    const carrier = AGV_UNITS.find(unit => unit.linkedBoxId === box.id);
    const path = [box.bayCode, carrier?.code, box.truckId && box.truckId.toUpperCase() + ' · ' + box.truckSlotLabel].filter(Boolean);
    items.push({
      group: 'box', title: box.code + ' · ' + box.name, subtitle: box.orderNo + '　' + box.sku,
      location: snapshot && (!('box' in snapshot) || box.id === snapshot.box.id) ? box.locationLabel : path.join(' → '), target: { view: 'box', id: box.id },
      keys: [box.code, box.orderNo, box.sku, box.batchNo, box.category, box.packagingState, ...path.map(part=>part!)],
    });
  }
  for (const truck of TRUCK_UNITS) {
    const yard=truck.yard, cage=yard?.returnLoad, trip=truck.transport;
    items.push({
      group: 'truck', title: truck.code + ' · ' + truck.plate,
      subtitle: truck.driver + ' · ' + truck.dockLabel + ' → ' + truck.destination,
      location: (yard ? yard.location+' · ' : '') + truck.statusLabel + ' · 已装 ' + truck.palletCount + '/' + truck.maxPallets,
      target: { view: 'truck', id: truck.id }, keys: [truck.code, truck.plate, truck.driver, truck.destination, yard?.location ?? '',yard?.phase ?? '',trip?.receipt?.id??'',trip?.receipt?.receiver??'',cage?'RT-03 返空器具':''],
    });
    for (const slot of truck.slots) {
      const returning=cage?.slot===slot.label && !cage.unloaded;
      const cargo = slot.boxId?.toUpperCase();
      items.push({
        group: 'slot', title: slot.label + ' · ' + (returning?'返空待卸':slot.unloaded?'已卸货':({ empty: '空位', reserved: '预留待装', loaded: '已装车', priority: '加急已装' })[slot.state]),
        subtitle: returning?'RT-03 · 返空器具':cargo ? cargo + ' · ' + slot.sku : '尚未分配货物', location: truck.code + ' · ' + truck.plate,
        target: { view: 'truck', id: truck.id, position: slot.label }, keys: [slot.label, slot.orderNo ?? ''],
      });
    }
  }
  for (const rack of RACK_ZONES) {
    items.push({
      group: 'rack', title: rack.code + ' · ' + rack.name, subtitle: rack.aisle, location: rack.statusLabel,
      target: { view: 'rack', id: rack.id }, keys: [rack.code, rack.name.slice(0, 2) + '货架', rack.id],
    });
    for (const bay of rack.bays) {
      const outgoing = snapshot && !('box' in snapshot) ? bay.outgoing : isCarried(bay.boxId);
      const state = bay.status === 'empty-pallet' ? '空托盘' : bay.status === 'empty' ? '空库位' : outgoing ? '出库中' : '在库';
      items.push({
        group: 'rack', title: bay.bayCode + ' · ' + state,
        subtitle: bay.boxId ? bay.boxId.toUpperCase() + ' · ' + bay.sku : rack.aisle,
        location: rack.name, target: { view: 'rack', id: rack.id, position: bay.bayCode },
        keys: [bay.bayCode, bay.orderNo ?? ''],
      });
    }
  }
  for (const unit of AGV_UNITS) {
    items.push({
      group: 'agv', title: unit.code + ' · ' + unit.name, subtitle: unit.currentTask, location: unit.statusLabel,
      target: { view: 'agv', id: unit.id }, keys: [unit.code, unit.model, unit.targetZone, '机器人'],
    });
  }

  if(snapshot && 'work' in snapshot) for(const task of snapshot.work) {
    const {id,name,device,source,destination,holder,phase}=task;
    items.push({group:'work',title:id+' · '+name,subtitle:device+'　'+source+' → '+destination,
      location:holder+' · '+phase,target:{view:'work',id},
      keys:[id,source,destination,device,holder,id.replace('RS-','SC-')]});
  }
  // Exact identifiers win over related positions containing the same reference.
  const index = items.map(item => ({
    item, keys: item.keys.map(normalize),
    text: [item.title, item.subtitle, item.location, ...item.keys].map(normalize).join(' '),
  }));
  return { items, index };
}

const liveIndex = buildIndex();
export function search(query: string, group: Group = 'all', snapshot?: Projection | Snapshot) {
  const { items, index } = snapshot ? buildIndex(snapshot) : liveIndex;
  const quick = snapshot && 'box' in snapshot ? [snapshot.box.id, snapshot.vehicle.id, snapshot.zone.id, snapshot.robot.id]
    : ['bx-3175', 'trk-01', 'rack-c', 'agv-01', 'wp-2108'];
  if (!query.trim() && group === 'all') {
    return quick.map(id => items.find(item => item.target.id === id && !item.target.position)!);
  }
  const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (query.trim() && !terms.length) return [];
  const full = normalize(query);
  const matches: { item: SearchItem; score: number }[] = [];
  for (const { item, text, keys } of index) {
    if (group !== 'all' && group !== item.group) continue;
    const exact = keys.indexOf(full);
    if (!text.includes(full) && !terms.every(term => text.includes(term))) continue;
    const score = !full ? 0 : exact === 0 ? 5 : exact >= 1 ? 4 : keys[0].startsWith(full) ? 3 : text.includes(full) ? 2 : 1;
    matches.push({ item, score });
  }
  return matches.sort((a, b) => b.score - a.score).map(match => match.item);
}
