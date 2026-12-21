import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bell, Boxes, Bot, CheckCircle2, Clock3, Package, RotateCcw, Truck, X } from 'lucide-react';
import { stageLabels, type Destination, type Issue, type IssueStage, type IssueTab } from '../data/operations';
import { Modal } from './Modal';

export const IssueContext = createContext<{ items: Issue[]; open: (id?: string) => void }>({
  items: [], open: () => {},
});

export function IssueLink({ objectId }: { objectId: string }) {
  const { items, open } = useContext(IssueContext);
  const related = items.filter(item => item.targets.some(target => target.id === objectId));
  const active = related.filter(item => item.stage !== 'closed');
  const first = active[0] ?? related[0];
  if (!first) return null;
  const closed = !active.length;
  return (
    <button type="button" className={'issue-link ' + (closed ? 'closed' : first.stage)}
      onClick={() => open(first.id)} title={related.map(item => item.title + ' · ' + stageLabels[item.stage]).join('\n')}>
      {closed ? <CheckCircle2 size={13} /> : <Bell size={13} />}
      {closed ? '异常已处理' : active.length > 1 ? active.length + ' 项异常' : '异常' + stageLabels[first.stage]}
      <ArrowUpRight size={12} />
    </button>
  );
}

export function IssueProgress({ objectId, position }: { objectId: string; position?: string }) {
  const { items, open } = useContext(IssueContext);
  const issue = items.find(item => item.targets.some(target => target.id === objectId && target.position === position));
  if (!issue) return null;
  return <button type="button" className={'issue-progress ' + issue.stage} onClick={() => open(issue.id)}>
    {issue.stage === 'closed' ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}
    {issue.stage === 'closed' ? issue.result + ' · ' + time(issue.updated) : issue.title + ' · ' + stageLabels[issue.stage]}
    <ArrowUpRight size={13} />
  </button>;
}

interface Props {
  items: Issue[];
  now: number;
  tab: IssueTab;
  anchor?: string;
  onSelect: (tab: IssueTab, anchor?: string) => void;
  onStage: (id: string, stage: IssueStage) => void;
  onGo: (target: Destination) => void;
  onClose: () => void;
}

const icons = { truck: Truck, rack: Boxes, agv: Bot, box: Package };
const time = (at: number) => new Date(at).toTimeString().slice(0, 8);

export function IssueCenter({ items, now, tab, anchor, onSelect, onStage, onGo, onClose }: Props) {
  const active = items.filter(item => item.stage !== 'closed');
  const urgent = active.filter(item => item.urgent).length;
  const closed = items.filter(item => item.stage === 'closed').sort((a, b) => b.updated - a.updated);
  const rows = tab === 'active' ? active : closed;
  const list = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<{ text: string; id: string; previous: IssueStage }>();
  useLayoutEffect(() => {
    if (anchor) list.current?.querySelector('.anchored')?.scrollIntoView({ block: 'nearest' });
    else if (list.current) list.current.scrollTop = 0;
  }, [tab, anchor]);
  const act = (issue: Issue, next: IssueStage) => {
    onStage(issue.id, next);
    if (next === 'working') {
      onSelect(tab, issue.id);
      setNotice(undefined);
    } else {
      onSelect(tab);
      setNotice({ id: issue.id, previous: issue.stage, text: issue.targets[0].label + ' · ' + (next === 'closed' ? issue.result : '已重新打开') });
    }
  };
  return (
    <Modal className="ops-modal issue-center" label="异常中心" onClose={onClose}>
      <div className="issue-header">
        <div className="issue-heading"><span className="object-icon"><Bell size={19} /></span>
          <div><h2>异常中心</h2><p>{active.length ? '未完成 ' + active.length + ' 项，其中紧急 ' + urgent + ' 项' : '全部异常已处理'}</p></div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭异常中心"><X size={16} /></button>
      </div>
      <div className="issue-controls">
        <div className="switcher-pills">
          {(['active', 'closed'] as const).map(key => (
            <button key={key} type="button" className={'switcher-pill' + (key === tab ? ' active' : '')}
              aria-pressed={key === tab} onClick={() => { setNotice(undefined); onSelect(key); }}>
              {key === 'active' ? '待跟进 ' + active.length : '已处理 ' + closed.length}
            </button>
          ))}
        </div>
        <span>{tab === 'active' ? '紧急优先 · 等待最久在前' : '最近处理在前'}</span>
      </div>
      {notice && <div className="issue-notice" role="status"><CheckCircle2 size={15} /> {notice.text}
        <button type="button" onClick={() => {
          onStage(notice.id, notice.previous);
          onSelect(tab, notice.id);
          setNotice(undefined);
        }}>撤销</button>
      </div>}
      <div ref={list} className="issue-list">
        {rows.map(item => {
          const done = item.stage === 'closed';
          const working = item.stage === 'working';
          const minutes = Math.max(0, Math.floor(((done ? item.updated : now) - item.since) / 60000));
          return (
            <article key={item.id} className={'issue-record' + (item.id === anchor ? ' anchored' : '')}>
              <div className="record-meta">
                <span className={'severity ' + (done ? 'resolved' : item.urgent ? 'urgent' : 'normal')}>
                  {done ? '已处理' : item.urgent ? '紧急' : '一般'}
                </span>
                <span className="record-time"><Clock3 size={12} />{done ? time(item.updated) + ' 完成' : '已等待 ' + minutes + ' 分钟'}</span>
                {!done && <span className={'stage-label ' + item.stage}>{stageLabels[item.stage]}</span>}
              </div>
              <h3>{item.title}</h3>
              <p>{done ? item.result + '，用时 ' + minutes + ' 分钟。' : item.description}</p>
              <div className="issue-targets">
                {item.targets.map(target => {
                  const Icon = icons[target.view];
                  return <button type="button" key={target.label}
                    onClick={() => { onSelect(tab, item.id); onGo(target); }}>
                    <Icon size={13} />{target.label}<ArrowUpRight size={12} />
                  </button>;
                })}
              </div>
              <div className="issue-actions">
                <span>{item.task ? '与车辆任务同步' : '与机器人、货箱同步'}</span>
                {done ? <button type="button" className="btn-ghost" onClick={() => act(item, 'pending')}><RotateCcw size={13} />重新打开</button>
                  : <button type="button" className={working ? 'btn-primary' : 'btn-ghost'}
                    onClick={() => act(item, working ? 'closed' : 'working')}>
                    {working ? item.action : '开始处理'}
                  </button>}
              </div>
            </article>
          );
        })}
        {!rows.length && <div className="ops-empty">
          <CheckCircle2 size={34} /><strong>{tab === 'active' ? '当前没有待跟进异常' : '暂无处理记录'}</strong>
          <p>{tab === 'active' ? '已处理的记录可以查看或重新打开。' : '完成处理后，确认结果会显示在这里。'}</p>
          <button type="button" className="btn-ghost" onClick={() => { setNotice(undefined); onSelect(tab === 'active' ? 'closed' : 'active'); }}>
            {tab === 'active' ? '查看已处理记录' : '查看待跟进异常'}
          </button>
        </div>}
      </div>
      <div className="issue-foot">演示数据 · 确认调度安排后，库存和载重仍按实际货位统计。</div>
    </Modal>
  );
}
