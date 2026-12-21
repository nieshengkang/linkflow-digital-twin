import { useContext } from 'react';
import { ArrowUpRight, Bell, Boxes, Bot, ChevronRight, ClipboardList, MousePointerClick, Package, Truck, X } from 'lucide-react';
import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from '../data/mockData';
import type { Destination } from '../data/operations';
import { IssueContext, IssueLink } from './IssueCenter';

import type { Projection } from '../replay/projection';
import { stageNames } from '../data/journey';

export function markersFor(snapshot?: Projection) {
  const truck = snapshot?.vehicle ?? TRUCK_UNITS[0];
  const rack = snapshot?.zone ?? RACK_ZONES[0];
  const agv = snapshot?.robot ?? AGV_UNITS.find(unit => unit.carrying)!;
  const box = snapshot?.box ?? BOX_CATALOG.find(item => item.id === agv.linkedBoxId)!;

  return [
    { view: 'rack', id: rack.id, title: '智能立体货架', label: 'STORAGE / ' + rack.code, status: snapshot ? rack.statusLabel : '运行中',
      icon: Boxes, name: rack.name, info: rack.statusLabel + ' · ' + rack.aisle + ' · ' + rack.temperature },
    { view: 'truck', id: truck.id, title: '运输物流卡车', label: 'TRANSPORT / ' + truck.code.slice(-2), status: snapshot ? truck.statusLabel : '装车中',
      icon: Truck, name: truck.code + ' · ' + truck.plate, info: truck.dockLabel + ' · 已装 ' + truck.palletCount + '/' + truck.maxPallets + ' 位 · ' + truck.loadedKg.toLocaleString('en-US') + ' kg' },
    { view: 'box', id: box.id, title: '转运货箱', label: 'CARGO / ' + box.code, status: snapshot ? (box.flow[5].done ? '已发运' : stageNames[box.flow.find(step => step.current)!.id]) : '转运中',
      icon: Package, name: box.code + ' · ' + box.name, info: snapshot ? box.locationLabel + ' · ' + box.weightKg + ' kg' : box.bayCode + ' → ' + agv.code + ' → ' + box.truckSlotLabel + ' · ' + box.weightKg + ' kg' },
    { view: 'agv', id: agv.id, title: '搬运机器人', label: 'ROBOT / ' + agv.code, status: snapshot ? agv.statusLabel : '搬运中',
      icon: Bot, name: agv.code + ' · ' + agv.name, info: agv.statusLabel + ' · ' + agv.loadKg + ' kg' },
  ] as const;
}

export type FocusMode = 'overview' | Destination['view'];
interface Props {
  markers: ReturnType<typeof markersFor>;
  focus: FocusMode;
  onFocus: (focus: FocusMode) => void;
  onGo: (target: Destination) => void;
  pendingTasks: number;
  pendingTruckId?: string;
  battery: number;
}

export function FocusDock({ markers, focus, onFocus, onGo, pendingTasks, pendingTruckId, battery }: Props) {
  const { items, open } = useContext(IssueContext);
  const count = items.filter(item => item.stage !== 'closed').length;
  const selected = markers.find(marker => marker.view === focus);
  return (
    <div className="focus-dock glass-card-strong">
      {selected ? (
        <div className="focus-inspector" aria-live="polite">
          <span className={'object-icon type-' + selected.view}><selected.icon size={21} /></span>
          <div className="focus-object">
            <strong>{selected.name}</strong>
            <span>{selected.info}{selected.view === 'agv' && ' · 剩余电量 ' + battery + '%'}</span>
          </div>
          <IssueLink objectId={selected.id} />
          <button type="button" className="btn-primary" onClick={() => onGo(selected)}>查看详情 <ArrowUpRight size={14} /></button>
          <button type="button" className="icon-btn" onClick={() => onFocus('overview')} aria-label="收起对象信息"><X size={16} /></button>
        </div>
      ) : (
        <span className="focus-hint"><MousePointerClick size={17} />选择场景标记查看详情</span>
      )}
      <div className="focus-totals">
        <button type="button" onClick={() => open()}><Bell size={15} />待跟进异常 <b>{count}</b><ChevronRight size={14} /></button>
        <button type="button" disabled={!pendingTruckId}
          onClick={() => pendingTruckId && onGo({ view: 'truck', id: pendingTruckId })}>
          <ClipboardList size={16} />装车待办 <b>{pendingTasks}</b><ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
