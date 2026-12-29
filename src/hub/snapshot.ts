import { AGV_UNITS, BOX_CATALOG, INITIAL_HOURLY_SERIES, RACK_ZONES, TRUCK_UNITS, truckWithTotals } from '../data/mockData.ts';
import type { ActivityEvent, CargoBox, FlowStep, TruckUnit } from '../types';
import { coldTransferAt, coldSource, coldPickup, coldApproved, coldStaged } from './coldTransfer.ts';
import { coldBoxId, coldEventsAt } from './coldChain.ts';
import { carrier, departures, duration, exitTime, jobFor, jobs, truckLane, type Job } from './plan.ts';
import { timeText } from '../replay/motion.ts';
import { arrivals, calls, reverseAt } from './yard.ts';
import { yardAt, serviceAt, enteredAt, inYard } from './yardStatus.ts';
import { qualityAt, qualitySteps } from './quality.ts';
import { inboundGrossKg, weighAt } from './dispatch.ts';
import { workAt } from './work.ts';

import { clockAt, routes, stamp, transportAt } from '../transit/schedule.ts';
export {clockAt} from '../transit/schedule.ts';

const agvFor = (j:Job) => AGV_UNITS[j.agent].code;

function shipment(box:CargoBox,t:number,trucks:TruckUnit[]): CargoBox {
  if (!box.truckId) return box;
  const i=truckLane(box.truckId), truck=trucks[i], job=jobFor(box.id);
  const gone=t>=exitTime(i), leaving=t>=departures[i];
  const loaded=!job || t>=job.loaded;
  const loading=job && t>=job.handoff && !loaded;
  const moving=job && t>=job.lift && !loaded;
  const sorting=job && t>=job.pick && t<job.lift;
  const route=truck.transport!;
  const {arrivalAt,unloadAt,departureAt,signAt,receipt}=route;
  const slot=route.manifest.indexOf(box.id);
  const offAt=unloadAt+slot+1, off=t>=offAt;
  const received=off && !!receipt;
  const current=off?8:t>=arrivalAt?7:t>departureAt?6:leaving ? 5 : loaded || loading ? 4 : moving ? 3 : sorting ? 2 : 1;
  const status = gone ? route.status : leaving || t<arrivals[i] ? truck.statusLabel : '已装车';
  const locationLabel = off ? truck.destination+' · '+(received?'已签收':'已卸货待签收')
    : t>=arrivalAt ? truck.destination+' · '+(route.currentBoxId===box.id?'卸货中':'待卸货')
    : t>departureAt ? truck.code+' · '+route.road+' · '+status
    : loaded ? truck.code+' · '+box.truckSlotLabel+' · '+status
    : loading ? truck.dockLabel+' · 吊装至 '+box.truckSlotLabel
    : moving ? agvFor(job!)+' · 转运至'+truck.dockLabel
    : box.bayCode+' · '+(sorting?'出库复核':'在库');
  const flow:FlowStep[] = box.flow.map((step,k) => {
    const entry = { ...step, current:k===current, done:k<=1 };
    if (k===1 && box.id===coldBoxId) return {...entry,place:coldSource,node:'冷链库上架 · '+coldSource};
    if (k===2 && job) return { ...entry, done:t>=job.lift, time:stamp(job.pick),
      node:'出库扫码复核 · '+box.bayCode, place:box.bayCode!, operator:agvFor(job)+' · 读码器' };
    if (k===3 && job) return { ...entry, done:t>=job.handoff, time:stamp(job.lift), operator:agvFor(job),
      node:box.bayCode+' 取货 → '+truck.dockLabel, place:truck.dockLabel };
    if (k===4) return { ...entry, done:loaded, time:job?stamp(loading?job.handoff:job.loaded):step.time,
      node:(loaded?'已装入 ':loading?'正在吊装 ':'预留待装 ')+truck.code+' · '+box.truckSlotLabel };
    if (k===5) return { ...entry, done:gone, time:stamp(leaving&&!gone?departures[i]:exitTime(i)),
      node:(gone?'已发运至':leaving?truck.statusLabel+'，前往':t<arrivals[i] && loaded?status+'，计划发往':'计划发往')+truck.destination };
    return { ...entry,done:true };
  });
  flow.push(
    {id:'transit',place:t>=arrivalAt?truck.destination:gone?route.road:'浦东中心仓',operator:truck.code+' · '+truck.driver,
      node:t>=arrivalAt?'已到达'+truck.destination:gone?route.road+' · 剩余 '+route.remainingKm.toFixed(1)+' km':'计划发往'+truck.destination,
      current:current===6,done:t>=arrivalAt,time:stamp(t>=arrivalAt?arrivalAt:departureAt)},
    {id:'unload',place:truck.destination,operator:'到站收货岗',current:current===7,done:off,
      node:box.code+(off?' 已卸货入站':t>=offAt-1?' 正在卸货':' 等待卸货')+' · '+box.truckSlotLabel,
      time:stamp(t>=arrivalAt && !off?arrivalAt:offAt)},
    {id:'sign',place:truck.destination,operator:receipt?.receiver??'目的站收货岗',current:current===8,done:received,
      time:stamp(off && !receipt?offAt:signAt),node:receipt?'签收回单 '+receipt.id:off?'已卸货 · 等待整车交接确认':'待卸货复核'},
  );
  return { ...box, locationLabel, flow, statusTone:box.cargoType==='brown-empty' ? 'empty' : moving || loaded ? 'transit':'normal',
    ...(loaded ? { bayCode:undefined,rackId:undefined } : {}) };
}

function vehicle(truck:TruckUnit,i:number,t:number,day:number): TruckUnit {
  const assigned=jobs.filter(j=>j.lane===i);
  const open=assigned.filter(j=>t<j.loaded);
  const transport=transportAt(i,t,day);
  const {departureAt,arrivalAt,completeAt,signAt,speedKmh}=transport;
  const yard=yardAt(truck,i,Math.min(duration,t),stamp);
  if(t>departureAt) {
    yard.phase=transport.status;
    yard.location=t<arrivalAt?transport.road:truck.destination;
    yard.speedKmh=speedKmh;
    yard.gear=speedKmh?'D':'P';
    yard.detail=t<arrivalAt?'剩余 '+transport.remainingKm+' km':'已卸 '+transport.unloaded+' / '+transport.manifest.length;
  }
  const arriving=t<arrivals[i], gone=yard.departed;
  const reviewAt=serviceAt(i);
  const statusLabel=yard.phase;
  return truckWithTotals({
    ...truck, transport, mileageKm:transport.totalKm, yard, statusLabel,statusTone:gone?'active':yard.atDock && t<reviewAt?'loading':'ready',
    tasks:truck.tasks.map(task=>{
      if(i===0 && task.id==='tk3') return {...task,note:open.length?'待接驳 '+open.length+' 箱':'装车完成 · 待核对记录'};
      if(i===0 && task.id==='tk4' && !open.length) return {...task,note:'复称记录待核对'};
      if(i===1 && task.id==='tk3') return {...task,note:truck.plate+' · '+truck.driver};
      if(i===2 && task.id==='tk3') return {...task,note:'下一波补货 · 不占本车次',time:stamp(serviceAt(i))};
      return task;
    }),
    slots:truck.slots.map(slot=>{
      if(slot.boxId && transport.manifest.indexOf(slot.boxId)<transport.unloaded)
        return {...slot,state:'empty' as const,unloaded:true};
      const job=slot.boxId && jobFor(slot.boxId);
      return job && t>=job.loaded ? {...slot,state:job.box.priority==='加急'?'priority':'loaded'} : slot;
    }),
    route:[
      {id:'dock',time:i ? stamp(arrivals[i]) : truck.route[0].time,place:arriving?yard.location+' · '+yard.phase:truck.dockLabel+'靠泊',status:arriving?'active':'done'},
      {id:'load',time:stamp(reviewAt),place:open.length?'等待 '+open.length+' 个预留位接驳'
        :yard.returnLoad ? 'RT-03 · '+yard.returnLoad.phase : '装车复核完成',
        status:arriving?'pending':t<reviewAt?'active':'done'},
      {id:'gate',time:stamp(exitTime(i)),place:'发往'+truck.destination,status:gone?'done':t<reviewAt?'pending':'active'},
      {id:'arrive',time:stamp(arrivalAt),place:truck.destination+'到站',status:t>=arrivalAt?'done':t>departureAt?'active':'pending'},
      {id:'unload',time:stamp(completeAt),place:'卸货交接',status:t>=completeAt?'done':t>=arrivalAt?'active':'pending'},
      {id:'delivery',time:stamp(signAt),place:'签收确认',status:t>=signAt?'done':t>=completeAt?'active':'pending'},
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
  {at:coldPickup,kind:'robot',title:'WP-2108 冷库取货',detail:coldSource+' → CT-01',id:coldBoxId},
  {at:coldApproved,kind:'inbound',title:'WP-2108 温控复核',detail:'C2 门 · 随货探头复核通过',id:coldBoxId},
  {at:coldStaged,kind:'robot',title:'WP-2108 到达暂存位',detail:'CT-01 → A-2-01',id:coldBoxId},
  ...jobs.flatMap(j=>[
    { at:j.pick, kind:'inbound', title:j.box.code+' 出库复核',detail:j.box.bayCode+' · '+agvFor(j),id:j.id },
    { at:j.lift, kind:'robot', title:agvFor(j)+' 接取 '+j.box.code, detail:j.box.bayCode+' → '+j.box.truckSlotLabel,id:j.id },
    { at:j.handoff, kind:'robot', title:j.box.code+' 月台交接', detail:agvFor(j)+' · 吊具接货',id:j.id },
    { at:j.loaded, kind:'truck', title:j.box.code+' 装车完成', detail:j.box.truckSlotLabel+' · '+j.box.weightKg+' kg',id:j.id },
  ]),
  ...TRUCK_UNITS.flatMap((truck,i)=>{
    const event=(at:number,stage:string,detail=truck.dockLabel)=>({
      at,kind:at===exitTime(i)?'outbound':'truck',title:truck.code+' '+stage,detail,id:truck.id,
    });
    return [
      ...(i===2?[event(enteredAt,'入园','东门核验通过'),event(9,'排队','Q-02 · 顺位等候'),
        event(60,'卸货','RT-03 · 吊离 T3-A3'),event(70,'返空交接','RT-03 → RC-03'),event(76,'回仓','RT-03 · 返空接收位')]:[]),
      ...(i>0?[event(calls[i],'叫号'),event(reverseAt[i],'倒车对位'),event(arrivals[i],'靠台完成')]:[]),
      event(routes[i].arrivalAt,'到站',truck.destination),
      event(routes[i].unloadAt,'开始卸货',truck.destination),
      event(routes[i].completeAt,'卸货完成',routes[i].manifest.length+' 箱 · 待复核'),
      event(routes[i].signAt,'已签收',truck.destination+' · 电子回单'),
      event(departures[i],'发车',truck.destination),event(exitTime(i),'已发运',truck.destination),
    ];
  }),
].sort((a,b)=>b.at-a.at);

export function snapshotAt(t:number,day:number) {
  const wave=Math.max(0,t);
  const transfer=t<0 ? coldTransferAt(t):undefined;
  const work=workAt(Math.min(wave,duration));
  const trucks=TRUCK_UNITS.map((truck,i)=>vehicle(truck,i,wave,day));
  const units=jobs.map(job=>robot(job,Math.min(wave,duration)));
  const boxes=BOX_CATALOG.map(box=>{
    const row=shipment(box,wave,trucks);
    if(!transfer || box.id!==coldBoxId || transfer.staged) return row;
    return {...row,locationLabel:transfer.holder+' · '+transfer.phase,bayCode:undefined,rackId:undefined};
  });
  const racks=RACK_ZONES.map(rack=>{
    const bays=rack.bays.map(bay=>{
      const job=bay.boxId ? jobFor(bay.boxId) : undefined;
      if (transfer && !transfer.staged && bay.boxId===coldBoxId) {
        const {id,row,col,bayCode}=bay;
        return {id,row,col,bayCode,status:'empty' as const,updatedAt:stamp(t)};
      }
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
    ...(e.at<0?{scene:{area:'cold' as const,at:e.at}}:{}),
  }));
  for(const task of work) for(const event of task.events) {
    const {id,at,done,phase,from,to}=event;
    events.push({id:'handoff-'+id+'-'+at,kind:'robot',time:timeText(clockAt(at)),at:day+clockAt(at)*1000,
      title:id+' · '+(done?'作业完成':phase),detail:from===to?to+' · '+phase:from+' → '+to,handoff:{id,at}});
  }
  if(t>=weighAt) {
    events.push({id:'wb-01',kind:'truck',time:timeText(clockAt(weighAt)),at:day+clockAt(weighAt)*1000,
      title:'TRK-03 入园过磅',detail:'东门岗 · '+inboundGrossKg+' kg',scene:{area:'gate',at:weighAt}});
  }
  for(const [name,at] of qualitySteps) {
    if(t<at || !['扫码质检','判定','入位'].includes(name)) continue;
    const qc=qualityAt(at);
    events.push({id:'qc-'+at,kind:'inbound',time:timeText(clockAt(at)),at:day+clockAt(at)*1000,
      title:'退货质检 · '+name,detail:qc.done?'回库 '+qc.restocked+' 件 · 隔离 '+qc.isolated+' 件':qc.phase,
      scene:{area:'quality',at}});
  }
  for(const event of coldEventsAt(t)) {
    events.push({id:event.id,at:day+clockAt(event.at)*1000,time:event.time,kind:'truck',
      targetView:'box',targetId:coldBoxId,title:'WP-2108 · '+event.title,detail:event.temperature.toFixed(1)+' ℃ · TRK-02'});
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
    totalBays:36, activeTrucks:trucks.filter((_,i)=>inYard(i,t)).length,
    onlineDevices:54,totalDevices:55,onlineRate:5400/55,
  };
  return {trucks,racks,boxes,units,dashboard,work};
}
export type Snapshot=ReturnType<typeof snapshotAt>;
