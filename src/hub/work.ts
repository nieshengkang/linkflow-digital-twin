import { intakeScan, tote, type Point } from './plan.ts';
import { spurs, spurSeconds } from './timing.ts';
import { reserveAt, reserveSteps, reserveTasks, reserveTransfers } from './reserve.ts';
import { forkliftSteps, palletAt, palletTransfers } from './forklift.ts';
import { packAt, packSteps, packTransfers } from './packing.ts';

// Separate handling units: these are internal transfers or intake checks,
// never extra outbound order lines. Each ID follows one physical object.
export const workIds = ['RS-01','RS-02','IN-06','IN-02','PL-03'] as const;
export type WorkId = typeof workIds[number];
export type WorkTarget = {view:'work';id:WorkId;position?:undefined};
export const isWorkId = (id?:string):id is WorkId => workIds.some(code=>code===id);
export type WorkState = {p:Point;holder:string;phase:string;done:boolean};
export type Cue = [string,number];
interface Task {
  name:string; node:string; area:'reserve'|'intake'|'staging'; lane:number;
  source:string; destination:string; station:'sc-01'|'sc-02'|'p-01'|'p-02'|'fl-01';
  device:string; cues:Cue[]; transfers:number[];
  at:(t:number)=>WorkState;
}

function reserve(lane:number):Task {
  const {source,station}=reserveTasks[lane];
  return {
    area:'reserve',lane,source,destination:station,name:lane?'缠膜托盘':'整托纸箱',
    node:'ReserveLoad'+(lane+1),station:lane?'sc-02':'sc-01',device:'堆垛机 0'+(lane+1),
    transfers:reserveTransfers(lane),cues:reserveSteps(lane),at:t=>reserveAt(lane,t),
  };
}
function packing(lane:number):Task {
  const {turn,index,name}=spurs[lane];
  const scan=intakeScan(index,0).seconds!;
  return {
    area:'intake',lane,source:'预检环线',destination:name,name:lane?'封箱贴标':'扫码复核',
    node:'Tote'+index,station:lane?'p-02':'p-01',device:'包装工位 0'+(lane+1),
    transfers:packTransfers(lane),cues:[['读码',scan],...packSteps(lane)],
    at:t=>{
      if(t>=turn+spurSeconds) return packAt(lane,t);
      const p=tote(index,t).p;
      if(t>=turn) return {p,holder:name+' · 移载机',phase:'转入支线',done:false};
      const reader=intakeScan(index,t).active;
      return {p,holder:'预检环线',phase:reader>=0?'0'+(reader+1)+' 号读码中':t<scan?'输送待检':'等待分流',done:false};
    },
  };
}

export const tasks:Record<WorkId,Task>={
  'RS-01':reserve(0),'RS-02':reserve(1),
  'IN-06':packing(0),'IN-02':packing(1),
  'PL-03':{area:'staging',lane:0,node:'BufferLoadF',station:'fl-01',device:'叉车 FL-01',
    source:'PT-01',destination:'S-03',name:'集货托盘',transfers:palletTransfers,cues:forkliftSteps,at:palletAt},
};

export function taskOf(target:{view:string;id:string}|null) {
  if(!target) return;
  if(target.view==='work' && isWorkId(target.id)) return target.id;
  if(target.view==='equipment') {
    if(target.id==='pt-01') return 'PL-03' as const;
    return workIds.find(id=>tasks[id].station===target.id);
  }
}

export type Handoff={id:WorkId;at:number;from:string;to:string;phase:string;done:boolean};
// Record actual holder changes and the terminal stop of each load. Rewinding
// only changes the visible prefix of this ledger, never appends new entries.
function history(id:WorkId):Handoff[] {
  const task=tasks[id];
  let previous=task.at(0).holder;
  return task.transfers.map(at=>{
    const {holder,phase,done}=task.at(at);
    const event={id,at,from:previous,to:holder,phase,done};
    previous=holder;
    return event;
  });
}
export const handoffs=workIds.flatMap(history).sort((a,b)=>a.at-b.at);
export function workAt(t:number) {
  return workIds.map(id=>{
    const task=tasks[id];
    const {p,phase,holder,done}=task.at(t);
    return {id,name:task.name,device:task.device,source:task.source,destination:task.destination,
      p,phase,holder,done,events:handoffs.filter(e=>e.id===id && e.at<=t)};
  });
}
export const elapsedText=(s:number)=>'0'+Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
export const cueTime=(s:number)=>{
  const tenths=Math.round(s*10);
  return elapsedText(tenths/10)+'.'+tenths%10;
};
