import { useContext } from 'react';
import { Bell, ChevronRight, ClipboardList, MousePointerClick } from 'lucide-react';
import type { Destination } from '../data/operations';
import { IssueContext } from './IssueCenter';

interface Props {
  road?:boolean;
  park?:boolean;
  onGo: (target: Destination) => void;
  pendingTasks: number;
  pendingTruckId?: string;
}

export function FocusDock({park,road,onGo, pendingTasks, pendingTruckId}: Props) {
  const { items, open } = useContext(IssueContext);
  const count = items.filter(item => item.stage !== 'closed').length;
  return (
    <div className="focus-dock glass-card-strong">
      <span className="focus-hint"><MousePointerClick size={17} />{road?'拖动地图 · 滚轮缩放 · 点击车辆查看运输详情':park?'点击厂房进入全仓 · 拖动旋转 · 滚轮缩放':'拖动旋转 · 右键平移 · 滚轮缩放 · 点选查看详情'}</span>
      <div className="focus-totals">
        <button type="button" onClick={() => open()}><Bell size={15} />待跟进异常 <b>{count}</b><ChevronRight size={14} /></button>
        <button type="button" disabled={!pendingTruckId}
          onClick={() => pendingTruckId && onGo({ view: 'truck', id: pendingTruckId })}>
          <ClipboardList size={16} />{road?'记录待核':'装车待办'} <b>{pendingTasks}</b><ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
