import { AGV_UNITS, BOX_CATALOG, INITIAL_HOURLY_SERIES, RACK_ZONES, TRUCK_UNITS, truckWithTotals } from '../data/mockData.ts';
import type { ActivityEvent, CargoBox, FlowStep, TruckUnit } from '../types';
import { carrier, departures, duration, exitTime, jobFor, jobs, truckLane, type Job } from './plan.ts';
import { timeText } from '../replay/motion.ts';
import { workAt } from './work.ts';

// Simulation time advances faster between dock departures. The day is supplied
// once by the UI, so a backward seek cannot change the date or duplicate a load.
const anchors = [[0,914],[31,925],[66,935],[exitTime(0),940],[exitTime(1),960],[exitTime(2),995],[duration,996]];
export function clockAt(t: number) {
  const end = anchors.findIndex(([at],i) => i>0 && t<=at);
  if (end<1) return 996*60;
  const [a,start]=anchors[end-1], [b,finish]=anchors[end];
  return Math.round(60*(start+(finish-start)*(t-a)/(b-a)));
}
const stamp = (t:number) => timeText(clockAt(t)).slice(0,5);
const agvFor = (j:Job) => AGV_UNITS[j.agent].code;

function shipment(box:CargoBox,t:number): CargoBox {
  if (!box.truckId) return box;
  const i=truckLane(box.truckId), truck=TRUCK_UNITS[i], job=jobFor(box.id);
  const gone=t>=exitTime(i), leaving=t>=departures[i];
  const loaded=!job || t>=job.loaded;
  const loading=job && t>=job.handoff && !loaded;
  const moving=job && t>=job.lift && !loaded;
  const sorting=job && t>=job.pick && t<job.lift;
  const current=leaving ? 5 : loaded || loading ? 4 : moving ? 3 : sorting ? 2 : 1;
  const status = gone ? '已发运' : leaving ? '驶出园区' : loaded ? '已装车' : '预留待装';
  const locationLabel = loaded ? truck.code+' · '+box.truckSlotLabel+' · '+status
    : loading ? truck.dockLabel+' · 吊装至 '+box.truckSlotLabel
    : moving ? agvFor(job!)+' · 转运至'+truck.dockLabel
    : box.bayCode+' · '+(sorting?'出库复核':'在库');
  const flow:FlowStep[] = box.flow.map((step,k) => {
    const entry = { ...step, current:k===current, done:k<=1 };
    if (k===2 && job) return { ...entry, done:t>=job.lift, time:stamp(job.pick),
      node:'出库扫码复核 · '+box.bayCode, place:box.bayCode!, operator:agvFor(job)+' · 读码器' };
    if (k===3 && job) return { ...entry, done:t>=job.handoff, time:stamp(job.lift), operator:agvFor(job),
      node:box.bayCode+' 取货 → '+truck.dockLabel, place:truck.dockLabel };
    if (k===4) return { ...entry, done:loaded, time:job?stamp(job.loaded):step.time,
      node:(loaded?'已装入 ':loading?'正在吊装 ':'预留待装 ')+truck.code+' · '+box.truckSlotLabel };
    if (k===5) return { ...entry, done:gone, time:stamp(exitTime(i)),
      node:(gone?'已发运至':leaving?'驶出园区，前往':'计划发往')+truck.destination };
    return { ...entry,done:true };
  });
  return { ...box, locationLabel, flow, statusTone:box.cargoType==='brown-empty' ? 'empty' : moving || loaded ? 'transit':'normal',
    ...(loaded ? { bayCode:undefined,rackId:undefined } : {}) };
}

function vehicle(truck:TruckUnit,i:number,t:number): TruckUnit {
  const assigned=jobs.filter(j=>j.lane===i);
  const open=assigned.filter(j=>t<j.loaded);
  const gone=t>=exitTime(i), leaving=t>=departures[i], arriving=i===2 && t<15;
  const reviewAt=assigned.at(-1)?.loaded ?? 18;
  const reviewing=t<reviewAt && !open.length;
  const statusLabel=gone?'已发运':leaving?'驶出园区':arriving?'倒车靠泊':reviewing?'装车复核':open.some(j=>t>=j.handoff)?'装车中'
    :open.length?'等待接驳':t>=departures[i]-3.5?'封厢中':'待发运';
  return truckWithTotals({
    ...truck, statusLabel,statusTone:gone?'active':open.length?'loading':'ready',
    slots:truck.slots.map(slot=>{
      const job=slot.boxId && jobFor(slot.boxId);
      return job && t>=job.loaded ? {...slot,state:job.box.priority==='加急'?'priority':'loaded'} : slot;
    }),
    route:[
      {id:'dock',time:i===2 ? stamp(15) : truck.route[0].time,place:truck.dockLabel+'靠泊',status:arriving?'active':'done'},
      {id:'load',time:stamp(reviewAt),place:open.length?'等待 '+open.length+' 个预留位接驳'
        :arriving?'到站复核预装货物':reviewing?'预装货物复核中':'装车复核完成',
        status:arriving?'pending':t<reviewAt?'active':'done'},
      {id:'gate',time:stamp(exitTime(i)),place:'发往'+truck.destination,status:gone?'done':t<reviewAt?'pending':'active'},
      {id:'delivery',time:truck.route.at(-1)!.time,place:truck.destination+'签收',status:'pending'},
    ],
  });
}

function robot(job:Job,t:number) {
  const unit=AGV_UNITS[job.agent];
  const a=carrier(job,t), b=carrier(job,Math.min(t+.05,duration));
  const speed=Math.round(Math.hypot(b.x-a.x,b.z-a.z)*200)/10;
  const charging=job.agent===2 && t<18;
  const used=t>=job.handoff;
  const statusLabel = a.carrying ? (t>=job.dock?'载货交接中':speed?'载货运行中':'取货升降中')
    : charging ? '自动回充中' : speed ? (used?'空载返回':'前往取货') : used?'空载待命中':t>=job.pick?'扫码取货':'等待取货';
  const dock=TRUCK_UNITS[job.lane].dockLabel;
  return { ...unit, carrying:a.carrying, linkedBoxId:a.carrying?job.id:undefined,
    image:AGV_UNITS[a.carrying?0:1].image, loadKg:a.carrying?job.box.weightKg:0,
    status:charging?'charging' as const:speed || a.carrying?'running' as const:'idle' as const,
    speedMs:speed, todayTrips:unit.todayTrips+Number(used), statusLabel,
    currentTask:used ? job.box.code+' 已交接 · '+statusLabel : (a.carrying?'转运 ':'待接驳 ')+job.box.code+' 至 '+dock,
    targetZone:job.box.bayCode+' → '+dock,
    batteryPct:unit.batteryPct+Number(job.agent===2 && t>=18)-Number(used) };
}

const milestones = [
  ...jobs.flatMap(j=>[
    { at:j.pick, kind:'inbound', title:j.box.code+' 出库复核',detail:j.box.bayCode+' · '+agvFor(j),id:j.id },
    { at:j.lift, kind:'robot', title:agvFor(j)+' 接取 '+j.box.code, detail:j.box.bayCode+' → '+j.box.truckSlotLabel,id:j.id },
    { at:j.handoff, kind:'robot', title:j.box.code+' 月台交接', detail:agvFor(j)+' · 吊具接货',id:j.id },
    { at:j.loaded, kind:'truck', title:j.box.code+' 装车完成', detail:j.box.truckSlotLabel+' · '+j.box.weightKg+' kg',id:j.id },
  ]),
  ...TRUCK_UNITS.map((truck,i)=>({at:exitTime(i),kind:'outbound',title:truck.code+' 已发运',detail:truck.destination,id:truck.id})),
].sort((a,b)=>b.at-a.at);

export function snapshotAt(t:number,day:number) {
  const work=workAt(t);
  const trucks=TRUCK_UNITS.map((truck,i)=>vehicle(truck,i,t));
  const units=jobs.map(job=>robot(job,t));
  const boxes=BOX_CATALOG.map(box=>shipment(box,t));
  const racks=RACK_ZONES.map(rack=>{
    const bays=rack.bays.map(bay=>{
      const job=bay.boxId ? jobFor(bay.boxId) : undefined;
      if (!job || t<job.lift) return bay;
      if (t<job.loaded) return {...bay,outgoing:true};
      const {id,row,col,bayCode}=bay;
      return {id,row,col,bayCode,status:'empty' as const,updatedAt:stamp(job.loaded),released:true};
    });
    const count=bays.filter(b=>b.status==='occupied').length;
    return {...rack,bays,subtitle:count+' 个已分配 · '+(12-count)+' 个未分配',
      statusLabel:'使用率 '+Math.round(100*count/bays.length)+'%'};
  });
  const seconds=clockAt(t), hour=Math.floor(seconds/3600);
  const events:ActivityEvent[]=milestones.filter(event=>event.at<=t).map(e=>({
    id:'wave-'+e.id+e.at, kind:e.kind as ActivityEvent['kind'], time:timeText(clockAt(e.at)), at:day+clockAt(e.at)*1000,
    title:e.title,detail:e.detail,targetId:e.id, targetView:e.id.startsWith('trk')?'truck':'box',
  }));
  for(const task of work) for(const event of task.events) {
    const {id,at,done,phase,from,to}=event;
    events.push({id:'handoff-'+id+'-'+at,kind:'robot',time:timeText(clockAt(at)),at:day+clockAt(at)*1000,
      title:id+' · '+(done?'作业完成':phase),detail:from===to?to+' · '+phase:from+' → '+to,handoff:{id,at}});
  }
  events.sort((a,b)=>b.at!-a.at!);
  // The seed covers the eight hours ending at the start of this wave. Count
  // earlier activity once, and only add manifested quantities at the gate.
  const startHour=Math.floor(clockAt(0)/3600)+1-INITIAL_HOURLY_SERIES.length;
  const samples=Array.from({length:hour-startHour+1},(_,i)=>({
    hour:String(startHour+i).padStart(2,'0')+'时',
    ...(INITIAL_HOURLY_SERIES[i] ?? {inbound:0,outbound:0}),
  }));
  trucks.forEach((truck,i)=>{
    if(t<exitTime(i)) return;
    const at=Math.floor(clockAt(exitTime(i))/3600)-startHour;
    samples[at].outbound+=boxes.reduce((n,b)=>b.truckId===truck.id ? n+b.qty : n,0);
  });
  const hourlySeries=samples.slice(-8),sparkline=hourlySeries.map(h=>h.inbound+h.outbound);
  const date=new Date(day);
  const dashboard={
    nowMs:day+seconds*1000, dateStr:(date.getMonth()+1)+'月'+date.getDate()+'日',timeStr:timeText(seconds),
    events,hourlySeries,sparkline, todayThroughput:samples.reduce((s,h)=>s+h.inbound+h.outbound,startHour*360),
    pastEightTotal:sparkline.reduce((s,n)=>s+n,0), agvBattery:units[0].batteryPct, onTimeRate:96.8,
    occupiedBays:racks.flatMap(r=>r.bays).filter(b=>b.status==='occupied').length,
    totalBays:36, activeTrucks:trucks.filter((_,i)=>t<exitTime(i)).length,
    onlineDevices:54,totalDevices:55,onlineRate:5400/55,
  };
  return {trucks,racks,boxes,units,dashboard,work};
}
export type Snapshot=ReturnType<typeof snapshotAt>;
