import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, ChevronLeft, Snowflake, Building2, Bot, Boxes, Focus, Grid3X3, Layers, MapPin, Minus, Package, Pause, Play, Plus,
  RotateCcw, Route, ScanLine, Tags, Truck, Warehouse, X, Forklift, Container, Factory } from 'lucide-react';
import type { Destination } from '../data/operations';
import { cargoPhase } from '../data/journey';
import { IssueLink } from '../components/IssueCenter';
import { beltSpeed, arrivals, exitTime, duration, intakeIndex, intakeScan, jobFor, jobs, truckLane } from './plan';
import type { Hub, HubTarget, HubView } from './useHub';
import { equipment, stationRows } from './equipment';
import { cueTime, elapsedText as formatTime, isWorkId, taskOf, tasks, type WorkId } from './work';
import type { mountHub } from './scene';
import { YardPanel, YardFleet } from './YardPanel';
import { coldTransferStart } from './coldTransfer';
import { roomProbe, panelView, exterior } from './site';
import { qualityAt } from './quality';
import './hub.css';

const OperationsPanel=lazy(()=>import('./OperationsPanel'));
const outsideModes=new Set<HubView>(['park','all','cold','yard','gate','quality','shipping']);
const modes = [['park','园区全景',Building2],['all','全仓',Warehouse],['yard','车辆作业',Truck],['gate','门岗',ScanLine],['quality','质检中心',Factory],['reserve','立体库',Container],['storage','货架',Boxes],
  ['intake','分拣包装',ScanLine],['staging','集货',Forklift],['shipping','月台',Truck],['cold','冷链库',Snowflake]] as const;
const icons={box:Package,rack:Boxes,agv:Bot,truck:Truck,equipment:Factory,intake:Package,work:Package};
const names={box:'货物',rack:'货架',agv:'机器人',truck:'车辆'};
interface Props {
  hub: Hub;
  launchMap?:()=>void;
  onTransport:(truckId:string,at:number,boxId:string)=>void;
  onGo:(target:Destination)=>void;
  onTrace:(id:string)=>void;
}

function WorkOptions({hub,current}:{hub:Hub;current?:string}) {
  return <optgroup label="场内交接 · 单独统计">
    {hub.snapshot.work.map(w=><option key={w.id} value={w.id}
      disabled={!!current && current!==w.id && hub.group.includes(w.id)}>{w.id} · {w.phase}</option>)}
  </optgroup>;
}

function WorkCues({id,hub}:{id:WorkId;hub:Hub}) {
  const task=tasks[id];
  return <div className="work-jumps" aria-label="作业关键帧">
    {task.cues.map(([name,at])=>{
      return <button key={name} title={cueTime(at)+' · 定位并暂停'} aria-pressed={Math.abs(hub.time-at)<.25}
        onClick={()=>hub.followWork(id,at)}>{name}</button>;
    })}
  </div>;
}

function WorkInfo({hub,id,close,onTrace}:{hub:Hub;id:WorkId;close:()=>void;onTrace:Props['onTrace']}) {
  const task=tasks[id], w=hub.snapshot.work.find(line=>line.id===id)!;
  const latest=w.events.at(-1);
  return <section className="hub-info" aria-label="场内货物追踪">
    <header><Package size={18}/><strong>{id}</strong><span>{w.phase}</span>
      <button onClick={close} aria-label="关闭三维数据"><X size={15}/></button></header>
    <div className="hub-body">
      <div className="hub-pair"><span>路径</span><b>{w.source} → {w.destination}</b></div>
      <div className="hub-pair"><span>当前承载</span><b>{w.holder}</b></div>
      <div className="hub-pair"><span>货底高度</span><b>{w.p[1].toFixed(2)} m</b></div>
      {latest && <div className="hub-pair"><span>最近节点</span><b>{cueTime(latest.at)} · {latest.phase}</b></div>}
      <WorkCues id={id} hub={hub}/>
      <div className="hub-links">
        <button onClick={()=>hub.pick({view:'equipment',id:task.station},true)}><Factory size={14}/>{w.device}</button>
        <button onClick={()=>onTrace(id)}><Route size={14}/>交接记录</button>
      </div>
    </div>
    <footer>
      <button onClick={()=>hub.pick({view:'work',id},!hub.following)} aria-pressed={hub.following}>
        <Focus size={14}/>{hub.following?'取消跟随':'定位跟随'}</button>
      <button onClick={()=>hub.followWork(id,Math.max(0,task.cues[0][1]-3.5),true)}><Play size={14}/>演示作业</button>
    </footer>
  </section>;
}

function Comparison({hub,close}:{hub:Hub;close:()=>void}) {
  const {group,setGroup,snapshot:{boxes}}=hub;
  return <section className="hub-info hub-comparison" aria-label="多货追踪">
    <header><Layers size={17}/><strong>多货追踪</strong><span>3 件同屏</span>
      <button aria-label="关闭多货追踪" onClick={close}><X size={15}/></button></header>
    {group.map((id,index)=>{
      const work=hub.snapshot.work.find(w=>w.id===id);
      const box=boxes.find(b=>b.id===id);
      const label=work?.id ?? box!.code;
      return <div className="hub-watch" key={index} data-marker={index}>
        <div>
          <select aria-label={'追踪货物 '+(index+1)} value={id}
            onChange={e=>{
              const next = e.target.value;
              hub.orbit.current=null;
              setGroup(group.map((v,i)=>i===index?next:v));
            }}>
            <WorkOptions hub={hub} current={id}/>
            {boxes.map(b=><option key={b.id} value={b.id} disabled={id!==b.id && group.includes(b.id)}>
              {b.code} · {cargoPhase(b)}</option>)}
          </select>
          <button onClick={()=>hub.pick(isWorkId(id)?{view:'work',id}:{view:'box',id},true)} aria-label={'跟随 '+label}>
            <Focus size={14}/>跟随</button>
        </div>
        <small>{work ? work.holder+' · '+work.phase : box!.locationLabel}</small>
      </div>;
    })}
    <footer><button onClick={()=>{hub.orbit.current=null;setGroup(['RS-01','IN-06','PL-03']);}}>对比场内交接</button>
      <button onClick={()=>{hub.orbit.current=null;setGroup(jobs.map(j=>j.id));}}>恢复本批出库</button></footer>
  </section>;
}

function Inspector({hub,onGo,onTrace,close}:Omit<Props,'onTransport'> & {close:()=>void}) {
  const target=hub.selection!;
  if(target.view==='truck') return <YardPanel hub={hub} onGo={onGo} close={close}/>;
  if(target.view==='work') return <WorkInfo id={target.id} hub={hub} close={close} onTrace={onTrace}/>;
  if(target.view==='equipment') {
    const id=target.id;
    const work=taskOf(target);
    return <section className="hub-info" aria-label="作业区三维数据">
      <header><Factory size={18}/><strong>{equipment[id].name}</strong><span>仿真</span>
        <button onClick={close} aria-label="关闭三维数据"><X size={15}/></button></header>
      <div className="hub-body">
        {stationRows(id,hub.time).map(([key,value])=>
          <div key={key} className="hub-pair"><span>{key}</span><b>{value}</b></div>)}
        {work && <><WorkCues hub={hub} id={work}/><div className="hub-links">
          <button onClick={()=>hub.followWork(work)}><Package size={13}/>追踪 {work}</button>
          <button onClick={()=>onTrace(work)}><Route size={13}/>交接记录</button>
        </div></>}
        {id==='buffer' && <div className="hub-links"><button onClick={()=>hub.followWork('PL-03')}>追踪 PL-03</button></div>}
        {id==='as-rs' && <div className="hub-stops">{(['sc-01','sc-02'] as const).map(crane=>
          <button key={crane} onClick={()=>hub.pick({view:'equipment',id:crane},true)}>{equipment[crane].name}</button>)}</div>}
      </div>
      <footer>
        <button onClick={()=>hub.pick(target,!hub.following)} aria-pressed={hub.following}>
          <Focus size={14}/>{hub.following?'取消跟随':'定位跟随'}</button>
        {work?<button onClick={()=>hub.followWork(work,Math.max(0,tasks[work].cues[0][1]-3.5),true)}>
          <Play size={14}/>演示作业</button>:<button onClick={close}>返回场景</button>}
      </footer>
    </section>;
  }
  if(target.view==='intake') {
    const i=intakeIndex(target.id);
    const {active,next,seconds}=intakeScan(i,hub.time);
    const scanAt=seconds===null ? null : hub.time+seconds;
    return <section className="hub-info" aria-label="入库预检数据">
      <header><ScanLine size={18}/><strong>{target.id}</strong>
        <span>{active<0?'分拣输送中':'0'+(active+1)+' 号读码中'}</span>
        <button onClick={close} aria-label="关闭三维数据"><X size={15}/></button></header>
      <div className="hub-body">
        <div className="hub-pair"><span>预检件</span><b>{i%3?'封装纸箱':'缠膜托盘'} · 未入账</b></div>
        <div className="hub-pair"><span>环线线速</span><b>{beltSpeed.toFixed(2)} m/s</b></div>
        {next!==null && <div className="hub-pair"><span>下个读码器</span><b>0{next+1} 号 · {seconds.toFixed(1)} 秒后</b></div>}
      </div>
      <footer>
        <button onClick={()=>hub.pick(target,!hub.following)}><Focus size={14}/>{hub.following?'取消跟随':'定位跟随'}</button>
        {scanAt!==null && <button onClick={()=>{hub.pick(target,true);hub.seek(scanAt>duration?scanAt-32:scanAt);}}>查看扫码帧</button>}
      </footer>
    </section>;
  }
  const {id,view,position}=target;
  const {boxes,units,racks}=hub.snapshot;
  const unit=units.find(u=>u.id===id);
  const rack=racks.find(r=>r.id===id);
  const bay=rack?.bays.find(b=>b.bayCode===position);
  const box=boxes.find(b=>b.id===id);
  const related=unit?.linkedBoxId ?? bay?.boxId;
  const job=jobFor(id);
  const Icon=icons[view];
  const title=box?.code ?? unit?.code ?? bay?.bayCode ?? rack?.name;
  const status=box ? cargoPhase(box) : unit?.statusLabel ?? rack?.statusLabel;
  const rows=box ? [['当前',box.locationLabel],['重量',box.weightKg+' kg · '+box.qty+' '+box.unit],
      ['去向',box.truckId ? box.truckId.toUpperCase()+' · '+box.truckSlotLabel : '待分配车辆']]
    :unit ? [['任务',unit.currentTask],['载重',unit.loadKg+' / '+unit.maxLoadKg+' kg'],['速度',unit.speedMs.toFixed(1)+' m/s · 电量 '+unit.batteryPct+'%']]
    :[['库位',bay ? (bay.outgoing?'出库中 · ':'')+(bay.boxId?.toUpperCase() ?? (bay.status==='empty-pallet'?'空托盘':'空库位')) : rack!.subtitle],
      ['环境',rack!.temperature+' · 湿度 '+rack!.humidity],['分区',rack!.name]];
  const stages:[string,number][]=job ? [['取货',job.pick+3],['搬运',job.dock-4],['装车',job.dock+5],['出园',exitTime(job.lane)]]
    : box?.truckId ? [['查看装载位',arrivals[truckLane(box.truckId)]+3],['出园',exitTime(truckLane(box.truckId))]] : [];
  return <section className="hub-info" aria-label={names[view]+'三维数据'}>
    <header><Icon size={18}/><strong>{title}</strong><span>{status}</span>
      <button onClick={close} aria-label="关闭三维数据"><X size={15}/></button></header>
    <div className="hub-body">
      {box && <div className="hub-cargo"><img src={box.image} alt=""/><span>{box.name}<small>{box.orderNo}</small></span></div>}
      {rows.map(([key,value])=><div className="hub-pair" key={key}><span>{key}</span><b>{value}</b></div>)}
      {stages.length>0 && <div className="hub-stops">{stages.map(([name,at])=>
        <button key={name} onClick={()=>{hub.seek(at);hub.pick(target,true);}}>{name}</button>)}</div>}
      <div className="hub-links">
        <IssueLink objectId={id}/>
        {box && <button onClick={()=>onTrace(id)}><Route size={13}/>全链路</button>}
        {box?.truckId && <button onClick={()=>hub.followTruck(box.truckId!)}>
          <Truck size={13}/>{box.truckId.toUpperCase()}</button>}
        {related && <button onClick={()=>hub.pick({view:'box',id:related},true)}><Package size={13}/>{related.toUpperCase()}</button>}
      </div>
    </div>
    <footer>
      <button onClick={()=>hub.pick(target,!hub.following)} aria-pressed={hub.following}>
        <Focus size={14}/>{hub.following?'取消跟随':'定位跟随'}</button>
      <button onClick={()=>onGo(target)}>查看{names[view]}详情<ArrowUpRight size={14}/></button>
    </footer>
  </section>;
}

export function HubStage({hub,onGo,onTrace,onTransport,launchMap}:Props) {
  const ref=useRef(hub);
  const canvas=useRef<HTMLCanvasElement>(null),layer=useRef<HTMLDivElement>(null),tip=useRef<HTMLDivElement>(null);
  const api=useRef<Awaited<ReturnType<typeof mountHub>>>(undefined);
  const [status,setStatus]=useState<'loading'|'ready'|'flat'>('loading');
  const [retry,setRetry]=useState(0);
  const {snapshot,selection}=hub;
  useLayoutEffect(()=>{ref.current=hub;});
  useEffect(()=>{
    const control=new AbortController();
    const signal=control.signal;
    const el=canvas.current!;
    function fail() {
      if(signal.aborted) return;
      setStatus('flat');
      control.abort();
    }
    el.addEventListener('webglcontextlost',fail,{signal});
    async function init() {
      if(!el.getContext('webgl2',{antialias:true,powerPreference:'high-performance'})) return fail();
      const {mountHub}=await import('./scene');
      if(signal.aborted) return;
      const result=await mountHub(el,layer.current!,tip.current!,ref,signal);
      if(!signal.aborted) {
        api.current=result;
        setStatus('ready');
      }
    }
    init().catch(e=>{if(!signal.aborted) {console.warn('全仓模型未就绪',e);fail();}});
    return ()=>{control.abort();api.current=undefined;};
  },[retry]);
  const change=hub.showArea;
  const outside=hub.view==='park'||hub.view==='yard';
  const panel=panelView(hub.view);
  const portal=outside?'all':hub.view==='all'?'cold':null;
  const compare = hub.comparing && !selection;
  const localTags:Partial<Record<HubView,HubTarget[]>>={
    park:snapshot.trucks.filter(t=>!t.yard?.departed).map(truck=>({view:'truck',id:truck.id})),
    cold:[], quality:[], gate:[], outbound:[], queue:[],
    reserve:[{view:'equipment',id:'sc-01'},{view:'equipment',id:'sc-02'}],
    intake:[{view:'equipment',id:'p-01'},{view:'equipment',id:'p-02'},
      {view:'work',id:'IN-06'},{view:'work',id:'IN-02'}],
    staging:[{view:'equipment',id:'fl-01'},{view:'equipment',id:'buffer'},{view:'equipment',id:'pt-01'}],
    yard:snapshot.trucks.map(truck=>({view:'truck',id:truck.id})),
    shipping:[],
  };
  const tags:HubTarget[]=compare ? hub.group.map((id):HubTarget=>isWorkId(id)?{view:'work',id}:{view:'box',id}) : localTags[hub.view] ?? [
    ...jobs.map(j=>({view:'box' as const,id:j.id})),
    {view:'agv',id:'agv-03'},{view:'rack',id:'rack-c'},{view:'truck',id:'trk-02'},
    {view:'agv',id:'agv-01'},{view:'truck',id:'trk-03'},
  ];
  return <div className="hub-field" data-state={status} data-area={hub.view}>
    <canvas ref={canvas} key={retry} tabIndex={status==='ready'?0:-1} aria-label="全仓三维仿真"
      aria-description="拖动旋转，右键平移，滚轮缩放。点击厂房进入全仓，选择东门岗、装卸口、冷链库或退货质检中心查看作业。按 Esc 返回上一级。点击货物或设备查看数据，方向键和加减键控制视角。" />
    {status==='loading' && <div className="hub-warm"><span/>正在载入三维仓库…</div>}
    {status==='flat' && <>
      <div className="hub-flat">
        <strong>平面模式</strong>
        <button onClick={()=>{setStatus('loading');setRetry(n=>n+1);}}>重试三维场景</button>
        {[...snapshot.racks,...snapshot.units,...snapshot.trucks].map(obj=>
          <button key={obj.id} onClick={()=>hub.pick({id:obj.id,view:obj.id.startsWith('rack')?'rack':obj.id.startsWith('trk')?'truck':'agv'})}>
            {obj.code} · {obj.statusLabel}</button>)}
      </div>
    </>}
    <div className="hub-hud" ref={layer} hidden={status!=='ready'}>
      <span className="hub-beacon" hidden>{selection?.position ?? selection?.id.toUpperCase()}</span>
      {portal&&!compare&&<button className="hub-portal" data-view="entrance" data-id={portal}
        aria-label={outside?'进入中心仓':'进入冷链库'} hidden onClick={()=>change(portal)}>
        {outside?<Warehouse size={16}/>:<Snowflake size={15}/>}
        <strong>{outside?'浦东中心仓':'冷链库'}</strong><span>进入<ChevronRight size={13}/></span>
      </button>}
      {outside&&!compare&&<>
        <button className="hub-portal" data-view="entrance" data-id="quality" aria-label="进入退货质检中心"
          hidden onClick={()=>change('quality')}><Factory size={15}/>退货质检中心<ChevronRight size={14}/></button>
        <button className="hub-portal" data-view="entrance" data-id="gate" aria-label="进入东门岗"
          hidden onClick={()=>change('gate')}><ScanLine size={15}/>东门岗<ChevronRight size={14}/></button>
      </>}
      {hub.view==='shipping'&&[0,1,2].map(i=><button key={i} className="hub-pin" data-view="berth"
        data-id={i} hidden aria-pressed={hub.dockLane===i} onClick={()=>change('shipping',false,i)}>D0{i+1}</button>)}
      {hub.view==='quality'&&hub.time>=91&&qualityAt(hub.time).items.map(item=><button key={item.id} className="hub-pin"
        data-view="qc" data-id={item.id} hidden onClick={()=>hub.seek(item.inspected?104:95)}>{item.id} · {item.result}</button>)}
      {hub.view==='cold'&&hub.time>=0&&[1,2,3].map(n=><button key={n} className="hub-pin" data-view="sensor"
        data-id={n} hidden onClick={()=>hub.inspect({view:'fixture',id:'ColdAir'+n,label:'冷风机 EV-0'+n+' · 双风扇运行'})}>
        <Snowflake size={13}/>{roomProbe(n,hub.time)} ℃</button>)}
      {tags.map((d,i)=>{
        const Icon=icons[d.view];
        const cargo=snapshot.boxes.find(b=>b.id===d.id);
        const rack=snapshot.racks.find(r=>r.id===d.id);
        return <button key={d.id} data-view={d.view} data-id={d.id} data-marker={compare?i:undefined} className={'hub-pin pin-'+d.view}
          onClick={()=>outside&&d.view==='truck'?hub.followTruck(d.id):hub.pick(d)}><Icon size={13}/>{d.view==='equipment'?equipment[d.id].name:rack?'C 区货架':d.id.toUpperCase()}{outside && d.view==='truck' && <small>{snapshot.trucks[truckLane(d.id)].statusLabel}</small>}{cargo&&<small>{cargoPhase(cargo)}</small>}</button>;
      })}
    </div>
    <div className="hub-tip" hidden ref={tip}/>
    {status==='ready' && <div className="hub-cameras" role="group" aria-label="仓库视角">
      {modes.filter(([id])=>outside||panel?outsideModes.has(id):!['gate','yard','quality'].includes(id)).map(([id,title,Icon])=>{
        const back=id==='all'&&hub.view==='cold'?'返回全仓':id==='park'&&hub.view!=='park'?'返回园区':null;
        return <button className="hub-mode" key={id} aria-pressed={(hub.view===id||id==='gate'&&exterior(hub.view)&&!outside)&&!hub.following&&!compare}
          onClick={()=>change(id)}>{back?<ChevronLeft size={14}/>:<Icon size={14}/>}{back??title}</button>;
      })}
      <button className="hub-mode hub-trip-button" title="跳至出园后，查看运输地图" onClick={launchMap}><Route size={14}/>在途运输</button>
      <button aria-pressed={compare} onClick={()=>change('all',!compare)}><Layers size={14}/>多货追踪</button>
      <i/>
      <button title="显示或隐藏标注" aria-label="场景标注" aria-pressed={hub.labels} onClick={()=>hub.setLabels(v=>!v)}><Tags size={15}/></button>
      <button title="库位占用分布" aria-label="库位占用分布" aria-pressed={hub.heat} onClick={()=>{
        if(hub.heat) hub.setHeat(false);
        else {change('storage');hub.setHeat(true);}
      }}><Grid3X3 size={15}/></button>
    </div>}
    {hub.heat && <div className="hub-key"><i/>在库<i/>出库中<i/>空位或空托盘</div>}
    <div className="hub-foot">
      <div className="hub-time">
        <button title={hub.time===duration?'继续进入在途运输':hub.paused?'继续作业':'暂停作业'} aria-label={hub.paused?'继续仿真':'暂停仿真'} onClick={hub.toggle}>
          {hub.paused?<Play size={13} fill="currentColor"/>:<Pause size={13} fill="currentColor"/>}</button>
        <span className="tabular">{hub.time<0?'−'+formatTime(-hub.time):formatTime(hub.time)} <small>/ {formatTime(duration)}</small></span>
        <input type="range" min={hub.view==='cold'?coldTransferStart:0} max={duration} step=".1" value={hub.time} aria-label="全仓仿真进度"
          onChange={e=>hub.seek(Number(e.target.value))}/>
        <select aria-label="仿真速度" value={hub.speed} onChange={e=>hub.setSpeed(Number(e.target.value))}>
          {[.25,.5,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select>
      </div>
      <label className="hub-select"><MapPin size={14}/>
        <select aria-label="三维追踪货物" value={selection?.view==='box'||selection?.view==='work'?selection.id:''}
          onChange={e=>isWorkId(e.target.value)?hub.followWork(e.target.value):e.target.value?hub.pick({view:'box',id:e.target.value},true):change('all')}>
          <option value="">追踪货物</option>
          <WorkOptions hub={hub}/>
          {snapshot.boxes.map(b=><option key={b.id} value={b.id}>{b.code} · {cargoPhase(b)}</option>)}
        </select>
      </label>
      <button type="button" className="hub-select work-link" onClick={()=>onTrace(taskOf(selection) ?? 'PL-03')}>
        <Route size={14}/>场内交接 <b>{snapshot.work.filter(w=>w.done).length}/{snapshot.work.length}</b>
      </button>
      {status==='ready' && <div className="hub-zoom">
        <button title="拉近" aria-label="拉近全仓" onClick={()=>api.current?.zoom(.78)}><Plus size={16}/></button>
        <button title="拉远" aria-label="拉远全仓" onClick={()=>api.current?.zoom(1.26)}><Minus size={16}/></button>
        <button title="重置视角" aria-label="重置全仓视角" onClick={()=>change(hub.view)}><RotateCcw size={15}/></button>
      </div>}
    </div>
    {panel && !selection && !compare && status==='ready' &&
      <Suspense fallback={null}><OperationsPanel hub={hub} onGo={onGo} onTrace={onTrace} onTransport={onTransport}/></Suspense>}
    {hub.view==='cold' && !selection && status==='ready' && hub.fixture &&
      <div className="cold-summary"><Snowflake size={16}/><strong>冷链库</strong>
        <span>{hub.fixture.label}</span>
        {hub.fixture&&<button aria-label="取消选中冷库设施" onClick={()=>hub.inspect(null)}><X size={14}/></button>}</div>}
    {(hub.view==='yard' || hub.view==='park' && hub.yardTour) && !selection && !compare && status==='ready' && <YardFleet hub={hub}/>}
    {compare && status==='ready' && <Comparison hub={hub} close={()=>change('all')}/>}
    {selection && <Inspector hub={hub} onGo={onGo} onTrace={onTrace} close={()=>change(hub.view,hub.comparing)}/>}
  </div>;
}
