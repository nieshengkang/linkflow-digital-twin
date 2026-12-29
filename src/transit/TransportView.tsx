import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Box, Check, CircleCheck, LocateFixed, Map as MapIcon,
  PackageCheck, Pause, Play, RotateCcw, ScanLine, Truck, Warehouse } from 'lucide-react';
import type { Hub } from '../hub/useHub';
import { hasColdLogger } from '../hub/coldChain';
import { ColdInfo } from '../components/ColdInfo';
import { duration as yardEnd } from '../hub/timing';
import { cities, colors, journeyEnd, originName, routes, stamp } from './schedule';
import { Receipt } from './Receipt';
import { RouteMap } from './RouteMap';
import './transport.css';

const ArrivalStage=lazy(()=>import('./ArrivalStage'));
const style=(lane:number)=>({'--ink':colors[lane]} as CSSProperties);
interface Props {
  hub:Hub;
  truckId:string;
  boxId:string;
  select:(truckId:string,boxId?:string)=>void;
  onTruck:(truckId:string,slot?:string)=>void;
  onTrace:(boxId:string)=>void;
  onYard:(truckId:string,at:number)=>void;
  onBack:()=>void;
  backTitle:string;
}

function Clock({hub,home=false}:{hub:Hub;home?:boolean}) {
  const atEnd=hub.time>=journeyEnd;
  const [first]=useState(()=>home?yardEnd+.01:hub.time<routes[0].departureAt?0:routes[0].departureAt);
  const label=atEnd?'重新播放运输':hub.paused?'播放运输':'暂停运输';
  const Icon=atEnd?RotateCcw:hub.paused?Play:Pause;
  return <div className="rt-clock">
    <button title={label} aria-label={label} onClick={()=>atEnd?hub.replayFrom(home?yardEnd+.1:first):hub.toggle()}><Icon size={16} fill={atEnd?'none':'currentColor'}/></button>
    <time>{hub.snapshot.dashboard.timeStr}</time>
    <input type="range" aria-label="运输仿真进度" min={first} max={journeyEnd} step=".01" value={hub.time}
      onChange={e=>hub.seek(e.target.valueAsNumber)} style={{'--pct':(hub.time-first)*100/(journeyEnd-first)+'%'} as CSSProperties}/>
    <small>{stamp(journeyEnd)}</small>
    <select aria-label="运输播放速度" value={hub.speed} onChange={e=>hub.setSpeed(+e.target.value)}>
      {[.25,.5,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
    </select>
  </div>;
}

export function TransportOverview({hub,truckId,onTransport}:{hub:Hub;truckId:string;onTransport:(id:string,at?:number,box?:string)=>void}) {
  const lane=Math.max(0,routes.findIndex(r=>r.truckId===truckId));
  const fleet=hub.snapshot.trucks;
  const open=(id:string)=>onTransport(id,undefined,hub.selection?.id);
  return <div className="hub-field rt-overview">
    <RouteMap hub={hub} lane={lane} onSelect={open} compact/>
    <div className="rt-home-actions">
      <button onClick={()=>hub.followTruck(truckId,routes[lane].departureAt-5)}><Warehouse size={15}/>回看园区</button>
      <button onClick={()=>open(truckId)}>在途运输<ArrowUpRight size={15}/></button>
    </div>
    <div className="rt-home-footer">
      <div>{fleet.map((t,i)=><button key={t.id} onClick={()=>open(t.id)} style={style(i)}>
        <Truck size={15}/>{t.code}<span>{cities[i]}</span><b>{t.transport!.status}</b>
      </button>)}</div>
      <Clock hub={hub} home/>
    </div>
  </div>;
}

export function TransportView({hub,truckId,boxId,select,onTruck,onTrace,onYard,onBack,backTitle}:Props) {
  const {trucks,boxes}=hub.snapshot;
  const lane=trucks.findIndex(t=>t.id===truckId);
  const truck=trucks[lane],trip=truck.transport!;
  const {manifest,receipt,unloaded,phase,arrivalAt,unloadAt,currentBoxId}=trip;
  const [stayOnMap,setMap]=useState(false);
  const arrived=hub.time>=arrivalAt;
  const dock=arrived&&!stayOnMap;
  const chosen=manifest.includes(boxId)?boxId:manifest[0];
  const box=boxes.find(b=>b.id===chosen)!;
  const index=manifest.indexOf(chosen);
  const signed=!!receipt;
  const pct=Math.floor(100*(arrived?unloaded/manifest.length:trip.progress));
  const detail=phase==='scheduled'?'园区作业中':!arrived?trip.road:phase==='arrived'?'车辆就位 · 准备接驳':
    phase==='unloading'?'正在卸货 · '+currentBoxId?.toUpperCase():signed?'收货确认完成':'整车复核 · 等待签收';
  function change(id:string) {
    setMap(false);
    if(id!==truckId) select(id);
  }
  function jump(t:number) {
    setMap(false);
    hub.seek(t);
  }
  return <section className="rt-view view-enter" aria-label="在途运输" style={style(lane)}>
    <header className="rt-title">
      <button title={backTitle} aria-label={backTitle} onClick={onBack}><ArrowLeft size={18}/></button>
      <h1>在途运输</h1>
      <div className="rt-fleet">{trucks.map((v,i)=>
        <button key={v.id} style={style(i)} aria-pressed={i===lane} onClick={()=>change(v.id)}>
          <Truck size={18}/><strong>{v.code}</strong><span>{cities[i]}</span><b>{v.transport!.status}</b>
        </button>)}</div>
    </header>
    <div className="rt-scene">
      {dock?<Suspense fallback={<div className="rt-loading">正在加载收货月台…</div>}>
        <ArrivalStage truck={truck} progress={trip.unloadProgress} selectedBoxId={chosen}
          head={hub.stopped?undefined:hub.head} onSelect={id=>select(truckId,id)}/>
      </Suspense>:<RouteMap hub={hub} lane={lane} onSelect={change}/>}
      <div className="rt-modes">
        <button aria-pressed={!dock} onClick={()=>setMap(arrived)}><MapIcon size={15}/>运输地图</button>
        <button aria-pressed={dock} title={arrived?'查看收货月台':'跳至到站时刻'} onClick={()=>arrived?setMap(false):jump(arrivalAt)}>
          <Box size={15}/>到站 3D</button>
      </div>
      {dock&&<div className="rt-dock-hint"><ScanLine size={15}/>{truck.destination} · 点击货物查看运单</div>}
    </div>
    <aside className="rt-panel">
      <div className="rt-identity">
        <div><strong>{truck.plate}</strong><span>{truck.driver} · {truck.vehicleModel}</span></div>
        <img src={truck.cutoutImage} alt=""/>
      </div>
      <div className="rt-direction"><i/>{originName}<ArrowRight size={16}/><i/>{truck.destination}</div>
      <div className="rt-readout">
        <div><span>{arrived?'到站时间':'预计到站'}</span><strong>{trip.eta}</strong></div>
        <div><span>{arrived?'全程里程':'剩余里程'}</span><strong>{arrived?trip.totalKm:trip.remainingKm}<small> km</small></strong></div>
        <div><span>{arrived?'待卸货物':'当前车速'}</span><strong>{arrived?manifest.length-unloaded:trip.speedKmh}<small>{arrived?' 箱':' km/h'}</small></strong></div>
      </div>
      <div className="rt-progress">
        <div><strong>{arrived?'卸货进度':'运输进度'}</strong><span>{arrived?unloaded+' / '+manifest.length+' 箱':trip.distanceKm+' / '+trip.totalKm+' km'}</span><b>{pct}%</b></div>
        <div><i style={{width:pct+'%'}}/></div>
        <p>{arrived?<PackageCheck size={15}/>:<LocateFixed size={15}/>} {detail}
          {!arrived&&phase!=='scheduled'&&trip.roadRef&&<b>{trip.roadRef}</b>}</p>
      </div>
      {hasColdLogger(chosen,truckId) &&
        <ColdInfo time={hub.time} compact onSeek={jump} onTrace={onTrace}/>}
      {receipt?<Receipt truck={truck} boxes={boxes} chosen={chosen} onTrace={onTrace}/>:<div className="rt-geo">
        <div><span>定位坐标</span>{trip.location.map(v=>v.toFixed(5)).join(' , ')}</div>
        <div><span>运输批次</span>{truck.code} · {manifest.length} 箱 · {routes[lane].weightKg} kg</div>
      </div>}
      <div className="rt-goods">
        <div><label htmlFor="rt-box">关联货物</label>
          <button onClick={()=>jump(unloadAt+index+.5)}><ScanLine size={14}/>{index<unloaded?'回看卸货':'定位卸货'}</button>
        </div>
        <select id="rt-box" value={chosen} onChange={e=>select(truckId,e.target.value)}>
          {manifest.map((id,j)=>{
            const cargo=boxes.find(b=>b.id===id)!;
            return <option value={id} key={id}>{cargo.code}　{cargo.name}{j<unloaded?' · 已卸':''}</option>;
          })}
        </select>
        <p>{box.orderNo} <span>{signed?'已签收':index<unloaded?'已卸货':chosen===currentBoxId?'交接中':box.truckSlotLabel??'待装车'}</span></p>
      </div>
      <footer>
        <button onClick={()=>onTruck(truckId,box.truckSlotLabel)}><Truck size={15}/>运单车辆</button>
        <button onClick={()=>onTrace(chosen)}>全链路追踪<ArrowUpRight size={15}/></button>
      </footer>
    </aside>
    <div className="rt-timeline">
      <div className="rt-steps">
        <button onClick={()=>onYard(truckId,trip.departureAt-5)}><Warehouse size={16}/>回看园区</button>
        {trip.steps.map(({key,label,at,time,state})=>
          <button key={key} data-state={state} onClick={()=>jump(key==='unload'?at+.5:at)}>
            <i>{state==='done'&&<Check size={11} strokeWidth={3}/>}</i>
            <b>{label}</b><span>{key==='transit'?trip.totalKm+' km':time}</span>
          </button>
        )}
      </div>
      <div className="rt-player"><Clock hub={hub}/><span><CircleCheck size={14}/>仿真回放 · {trucks.filter(t=>t.transport?.receipt).length} / {trucks.length} 车已签收</span></div>
    </div>
  </section>;
}
