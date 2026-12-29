import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from './mockData.ts';
import type { ActivityEvent } from '../types';

export type Destination = {
  view: 'rack' | 'truck' | 'box' | 'agv';
  id: string;
  position?: string;
};

export type IssueStage = 'pending' | 'working' | 'closed';
export const stageLabels = { pending: '待处理', working: '处理中', closed: '已处理' };

interface IssueDefinition {
  id: string;
  title: string;
  urgent: boolean;
  ageMinutes: number;
  description: string;
  action: string;
  result: string;
  task?: string;
  targets: (Destination & { label: string })[];
}

const firstTruck = TRUCK_UNITS[0];
const carrier = AGV_UNITS.find(unit => unit.carrying)!;
const cargo = BOX_CATALOG.find(box => box.id === carrier.linkedBoxId)!;
const buffer = RACK_ZONES.find(rack => rack.id === 'rack-c')!;
const pallet = buffer.bays.find(bay => bay.status === 'empty-pallet')!;
const reserved = firstTruck.slots.filter(slot => slot.state === 'reserved');
const empty = firstTruck.slots.filter(slot => slot.state === 'empty');

// These are dispatch decisions. Confirming an arrangement does not move inventory.
export const ISSUE_DEFINITIONS: IssueDefinition[] = [
  {
    id: 'dock', title: '装车接驳延迟', urgent: true, ageMinutes: 18,
    description: firstTruck.code + ' 还有 ' + empty.length + ' 个空位、' + reserved.length + ' 个预留位。请核对装车缺口，确认接驳安排。',
    task: firstTruck.id + '/tk3', action: '确认接驳安排', result: '已确认接驳安排',
    targets: [
      { view: 'truck', id: firstTruck.id, position: reserved[0].label, label: firstTruck.code + ' · ' + reserved[0].label },
      ...reserved.map(slot => ({ view: 'box' as const, id: slot.boxId!, label: slot.boxId!.toUpperCase() })),
    ],
  },
  {
    id: 'route', title: '转运路径待复核', urgent: true, ageMinutes: 9,
    description: carrier.code + ' 正在转运 ' + cargo.code + '。请复核 1 号装卸口和预留位 ' + cargo.truckSlotLabel + ' 是否匹配。',
    action: '确认转运路线', result: '已复核转运路线',
    targets: [
      { view: 'agv', id: carrier.id, label: carrier.code },
      { view: 'box', id: cargo.id, label: cargo.code },
      { view: 'truck', id: cargo.truckId!, position: cargo.truckSlotLabel, label: cargo.truckSlotLabel! },
    ],
  },
  {
    id: 'waybill', title: '电子运单交接超时', urgent: false, ageMinutes: 32,
    description: TRUCK_UNITS[1].plate + ' 的电子运单尚未交接。请核实司机和目的地，确认交接。',
    task: 'trk-02/tk3', action: '确认运单交接', result: '已完成运单交接',
    targets: [{ view: 'truck', id: 'trk-02', label: 'TRK-02 · 2号装卸口' }],
  },
  {
    id: 'replenish', title: '空托盘待安排补货', urgent: false, ageMinutes: 21,
    description: buffer.name + ' ' + pallet.bayCode + ' 仅有空托盘。请确认下一波补货安排，供 TRK-03 装车。',
    task: 'trk-03/tk3', action: '确认补货安排', result: '已安排下一波补货',
    targets: [
      { view: 'rack', id: buffer.id, position: pallet.bayCode, label: 'C 区 · ' + pallet.bayCode },
      { view: 'truck', id: 'trk-03', label: 'TRK-03' },
    ],
  },
];

export const coldAlert: IssueDefinition = {
  id:'cold-excursion',title:'WP-2108 在途超温',urgent:true,ageMinutes:0,
  description:'随货探头记录的温度超过 8 ℃。请复核承运方的温控与交接记录。',
  action:'确认温控记录',result:'已核对温控记录',
  targets:[{view:'box',id:'wp-2108',label:'WP-2108'},{view:'truck',id:'trk-02',label:'TRK-02 · 温控运输'}],
};

export type Issue = IssueDefinition & { stage: IssueStage; since: number; updated: number };
export type IssueTab = 'active' | 'closed';
type Decision = { issueId: string; stage: IssueStage } | { task: string; done: boolean };
interface RecordedDecision {
  seq: number;
  event: ActivityEvent & { at: number };
  decision: Decision;
}
export interface Operations {
  started: number;
  checks: Record<string, boolean>;
  updates: Record<string, { stage: IssueStage; at: number }>;
  events: ActivityEvent[];
  seq: number;
  history?: readonly RecordedDecision[];
}
export const initialOperations = (now: number): Operations =>
  ({ started: now, checks: {}, updates: {}, events: [], seq: 0, history: [] });

// History is newest first. A seek changes the visible state, never the underlying
// decisions or their sequence numbers, so editing in the past preserves later work.
export function operationsAt(state: Operations, at: number): Operations {
  if (!state.history?.length) return state;
  const checks: Operations['checks'] = {};
  const updates: Operations['updates'] = {};
  const events: ActivityEvent[] = [];
  for (const { decision, event } of state.history) {
    if (event.at > at) continue;
    if ('issueId' in decision) {
      updates[decision.issueId] ??= { stage: decision.stage, at: event.at };
    } else {
      checks[decision.task] ??= decision.done;
    }
    events.push(event);
  }
  return { ...state, checks, updates, events };
}

export function issuesFor(state: Operations,coldSince?:number): Issue[] {
  const definitions=coldSince===undefined?ISSUE_DEFINITIONS:[coldAlert,...ISSUE_DEFINITIONS];
  return definitions.map(issue => {
    const update = state.updates[issue.id];
    const since = issue===coldAlert && coldSince!==undefined?coldSince:state.started - issue.ageMinutes * 60000;
    return { ...issue, stage: update?.stage ?? 'pending', since, updated: update?.at ?? since };
  }).sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.since - b.since);
}

export function taskChecks(state: Operations) {
  const checks = { ...state.checks };
  for (const issue of ISSUE_DEFINITIONS) {
    if (issue.task) checks[issue.task] = state.updates[issue.id]?.stage === 'closed';
  }
  return checks;
}

function record(state: Operations, at: number, decision: Decision,
  event: Pick<ActivityEvent, 'title' | 'detail' | 'targetId' | 'targetView'>): Operations {
  const entry: RecordedDecision['event'] = {
    ...event, id: 'operation-' + state.seq, at,
    ...('issueId' in decision ? { kind: 'issue', issueId: decision.issueId } : { kind: 'truck' }),
    time: new Date(at).toTimeString().slice(0, 8),
  };
  const history = [...(state.history ?? []), { seq: state.seq, event: entry, decision }];
  history.sort((a, b) => b.event.at - a.event.at || b.seq - a.seq);
  // The original API exposes the last twelve edits in input order. The projected
  // history above is complete, even when unrelated edits have displaced this one.
  return { ...state, history, seq: state.seq + 1, events: [entry, ...state.events].slice(0, 12) };
}

export function setIssue(state: Operations, id: string, stage: IssueStage, at: number): Operations {
  const issue = id===coldAlert.id?coldAlert:ISSUE_DEFINITIONS.find(item => item.id === id);
  if (!issue || (operationsAt(state, at).updates[id]?.stage ?? 'pending') === stage) return state;
  const status = stage === 'closed' ? issue.result : stage === 'working' ? '开始处理' : '重新打开';
  return record({ ...state, updates: { ...state.updates, [id]: { stage, at } } }, at, { issueId: id, stage }, {
    title: issue.targets[0].label.split(' · ')[0] + ' · ' + status, detail: issue.title,
  });
}

export function checkTask(state: Operations, key: string, done: boolean, at: number): Operations {
  const issue = ISSUE_DEFINITIONS.find(item => item.task === key);
  if (issue) return setIssue(state, issue.id, done ? 'closed' : 'pending', at);
  const [truckId, taskId] = key.split('/');
  const truck = TRUCK_UNITS.find(t => t.id === truckId);
  const task = truck?.tasks.find(t => t.id === taskId);
  if (!truck || !task || (operationsAt(state, at).checks[key] ?? task.done) === done) return state;
  return record({ ...state, checks: { ...state.checks, [key]: done } }, at, { task: key, done }, {
    targetId: truckId, targetView: 'truck', title: truck.code + (done ? ' · 任务已完成' : ' · 任务已恢复'), detail: task.title,
  });
}
