import type { TruckUnit, YardState } from '../types';
import { jobs } from './plan.ts';
import { returnAt, returnSlot } from './returnLoad.ts';
import { arrivals, barrierX, curtainDepth, calls, departures, drive, exitTime, reverseAt, truckPose } from './yard.ts';

// Presence uses the trailing edge of the vehicle. A booking, a green
// signal or even a cab crossing the barrier is not a completed movement.
function entrySensor() {
  let low=3.2,high=9;
  for(let i=0;i<32;i++) {
    const mid=(low+high)/2;
    if(truckPose(2,mid).p[0]+curtainDepth>barrierX) low=mid;
    else high=mid;
  }
  return high;
}
export const enteredAt=entrySensor();
export function inYard(lane:number,t:number) {
  return (lane!==2 || t>=enteredAt) && t<exitTime(lane);
}

export function serviceAt(lane:number) {
  return lane===2 ? 76 : Math.max(...jobs.filter(j=>j.lane===lane).map(j=>j.loaded));
}

type Cue=[string,string,number];
function schedule(i:number):Cue[] {
  const cues:Cue[]=[];
  if(i===2) cues.push(['entry','入园',2.1],['queue','排队',9],['advance','移位',12]);
  if(i===1) cues.push(['queue','排队',0]);
  if(i>0) cues.push(['call','叫号',calls[i]],['turn','调头',calls[i]+6.5],['reverse','倒车',reverseAt[i]]);
  cues.push(['dock',i?'靠台':'在台',arrivals[i]]);
  for(const job of jobs.filter(j=>j.lane===i)) {
    cues.push([job.id,cues.some(c=>c[1]==='装车')?'补装':'装车',job.dock+5]);
  }
  if(i===2) cues.push(['rt-03','卸货',64],['receive','回仓',73]);
  cues.push(['seal','封厢',departures[i]-3.5],['start','发车',departures[i]],['exit','出园',exitTime(i)]);
  return cues;
}
const schedules=[0,1,2].map(schedule);

export function yardAt(truck:TruckUnit,i:number,t:number,stamp:(s:number)=>string):YardState {
  const start=departures[i], exit=exitTime(i), dock=arrivals[i];
  const atDock=t>=dock && t<start, departed=t>=exit;
  const load=i===2?{slot:returnSlot,...returnAt(t)}:undefined;
  const open=jobs.find(j=>j.lane===i && t<j.loaded);
  const motion=drive(i,t);
  const cues=schedules[i];
  const activation=(key:string,at:number)=>jobs.find(j=>j.id===key)?.handoff ??
    (key==='rt-03'?55:key==='receive'?70:key==='turn'?calls[i]+2:at);
  const steps:YardState['steps']=cues.map(([key,label,at],n)=>{
    const job=jobs.find(j=>j.id===key);
    const next=cues[n+1];
    const end=job?.loaded ?? (key==='receive'?76:next?activation(next[0],next[2]):exit);
    return {key,label,at,time:stamp(at),state:t>=end?'done':t<activation(key,at)?'pending':'active'};
  });
  let queue=0,location=truck.dockLabel,phase='待发运',detail='复核完成 · 等待发车';
  if(t<dock) {
    if(i===2 && t<9) {
      location=t<enteredAt?'东门入口':'候车区入口';
      phase=t<2.1?'进场减速':t<3.2?'门禁核验':'进场引导';
      detail='车牌识别 · 预约 '+truck.dockLabel;
    } else if(t<calls[i]) {
      queue=i===2 && t<calls[1] ? 2 : 1;
      const advancing=i===2 && t>=12 && t<18;
      location=advancing?'Q-02 → Q-01':(i===2 && t<12?'Q-02':'Q-01')+' · 候车区';
      phase=advancing?'顺位前移':'排队等候';
      detail='第 '+queue+' 位 · '+stamp(calls[i])+' 叫号';
    } else {
      location=t<reverseAt[i]?'回转区':truck.dockLabel+'引道';
      phase=t<calls[i]+2?'叫号进场':t<reverseAt[i]-.7?'转弯对位':t<reverseAt[i]?'停车换挡':'倒车靠台';
      detail=truck.dockLabel+' · '+(i===2?'返空卸货':'温控接驳');
    }
  } else if(t>=start) {
    location=departed?'园外干道':t<start+10?'出场通道':'东门出口';
    phase=departed?'已发运':t>=start+10?'出闸核验':'驶出园区';
    detail='发往 '+truck.destination;
  } else if(t>=start-3.5) {
    phase=t<start-.6?'封厢中':'放行就绪';
    detail='车篷闭合 · '+stamp(start)+' 发车';
  } else if(load && !load.received) {
    phase=load.phase;
    detail='RT-03 · '+load.holder;
  } else if(open) {
    phase=t>=open.handoff?'装车中':t>=open.lift?'等待接驳':'等待拣货';
    detail=open.box.code+' → '+open.box.truckSlotLabel;
  } else if(load) detail='RT-03 · 返空已接收';
  return {phase,location,detail,steps,atDock,departed,queue,...motion,returnLoad:load};
}
