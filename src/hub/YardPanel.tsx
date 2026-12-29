import { ArrowUpRight, Focus, Package, Play, Truck, X } from 'lucide-react';
import type { Destination } from '../data/operations';
import type { Hub } from './useHub';
import { arrivals, departures, reverseAt } from './yard';
import { cueTime } from './work';
import { jobs, truckLane } from './plan';
import { returnSlot } from './returnLoad';

type Props={hub:Hub; onGo:(target:Destination)=>void; close:()=>void};

export function YardFleet({hub}:{hub:Hub}) {
  return <div className="yard-fleet" role="group" aria-label="园区车辆调度">
    {hub.snapshot.trucks.map(truck=><button key={truck.id} onClick={()=>hub.followTruck(truck.id)}
      aria-label={'跟随 '+truck.code} className={truck.yard?.departed?'is-gone':''}>
      <Truck size={16}/><span><b>{truck.code}</b><small>{truck.plate}</small></span>
      <strong>{truck.statusLabel}</strong>
    </button>)}
    <button className="yard-play" onClick={()=>hub.followTruck('trk-03',0,true)}>
      <Play size={14} fill="currentColor"/>演示进出园</button>
  </div>;
}

export function YardPanel({hub,onGo,close}:Props) {
  const {id,position}=hub.selection!;
  const lane=truckLane(id);
  const truck=hub.snapshot.trucks[lane], data=truck.yard!;
  const rt=position==='RT-03', cage=data.returnLoad;
  const target=rt?returnSlot:position;
  const slot=truck.slots.find(s=>s.id===target);
  const related=slot?.boxId;
  const box=hub.snapshot.boxes.find(b=>b.id===related);
  const follow=(at?:number)=>hub.followTruck(id,at,false,rt?'RT-03':undefined);
  const cues=rt ? [['靠台',arrivals[2]],['起吊',61],['横移',65],['落托',70],['回仓',74],['接收',76]] as const : undefined;
  const job=jobs.find(j=>j.lane===lane && hub.time<j.loaded) ?? jobs.filter(j=>j.lane===lane).at(-1);
  const rows=[
    ['位置',rt?cage!.holder:data.location],
    ['车速',data.gear+' · '+data.speedKmh.toFixed(1)+' km/h'],
    ['出库装载',truck.palletCount+' / '+truck.maxPallets+' 位 · '+truck.loadedKg.toLocaleString()+' kg'],
    [rt?'关联车次':target??'作业',rt?truck.code:box?.code??(target===returnSlot&&!cage?.unloaded?'RT-03 · 返空器具':target?'空位':data.detail)],
  ];
  return <section className="hub-info yard-panel" aria-label="车辆三维数据">
    <header><Truck size={17}/><strong>{rt?'RT-03':truck.code}</strong><span>{rt?cage!.phase:data.phase}</span>
      <button onClick={close} aria-label="关闭三维数据"><X size={15}/></button></header>
    <div className="hub-body">
      <div className="yard-switch" role="group" aria-label="切换跟随车辆">
        {hub.snapshot.trucks.map(v=><button key={v.id} aria-pressed={id===v.id&&!rt}
          onClick={()=>hub.followTruck(v.id)}>{v.plate}</button>)}
      </div>
      {rows.map(([name,text])=><div className="hub-pair" key={name}><span>{name}</span><b>{text}</b></div>)}
      <div className="work-jumps" data-return={rt} aria-label="园区关键帧">
        {cues?cues.map(([name,at])=><button key={name} aria-pressed={Math.abs(hub.time-at)<.2}
          onClick={()=>follow(at)}>{name}</button>):data.steps.map(({key,label,at,state})=>{
          const frame=key==='reverse'?(reverseAt[lane]+arrivals[lane])/2:key==='start'?departures[lane]+3:at;
          return <button key={key} title={cueTime(frame)+' · 定位并暂停'} aria-pressed={state==='active'}
            onClick={()=>follow(frame)}>{label}</button>;
        })}
      </div>
      <div className="hub-links">
        {lane===2?<button onClick={()=>hub.showArea('quality')}>质检中心</button>:
          <button onClick={()=>hub.showArea('shipping',false,lane)}>月台</button>}
        <button onClick={()=>hub.followTruck(id,0,true)}><Play size={13}/>演示车次</button>
        {cage ? <button onClick={()=>rt?hub.followTruck(id):hub.followTruck(id,undefined,false,'RT-03')}>
          <Package size={13}/>{rt?'跟随车辆':'追踪 RT-03'}</button>:
          <button onClick={()=>hub.pick({view:'box',id:related??job!.id},true)}>
            <Package size={13}/>{(related??job!.id).toUpperCase()}</button>}
      </div>
    </div>
    <footer>
      <button onClick={()=>hub.pick(hub.selection,!hub.following)} aria-pressed={hub.following}>
        <Focus size={14}/>{hub.following?'取消跟随':'定位跟随'}</button>
      <button onClick={()=>onGo({view:'truck',id,position:target})}>运单车辆<ArrowUpRight size={14}/></button>
    </footer>
  </section>;
}
