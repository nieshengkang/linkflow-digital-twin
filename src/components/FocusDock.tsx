import { useContext } from 'react';
import { Bell, ChevronRight, ClipboardList, MousePointerClick } from 'lucide-react';
import type { Destination } from '../data/operations';
import { IssueContext } from './IssueCenter';

interface Props {
  onGo: (target: Destination) => void;
  pendingTasks: number;
  pendingTruckId?: string;
}

export function FocusDock({onGo, pendingTasks, pendingTruckId}: Props) {
  const { items, open } = useContext(IssueContext);
  const count = items.filter(item => item.stage !== 'closed').length;
  return (
    <div className="focus-dock glass-card-strong">
      <span className="focus-hint"><MousePointerClick size={17} />拖动旋转 · 右键平移 · 滚轮缩放 · 点选查看详情</span>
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
