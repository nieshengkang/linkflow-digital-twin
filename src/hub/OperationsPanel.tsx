import { ArrowUpRight, ClipboardCheck, ScanLine, Play, Route, Snowflake, Truck, X } from 'lucide-react';
import { ColdInfo } from '../components/ColdInfo';
import type { Destination } from '../data/operations';
import { stamp } from '../transit/schedule';
import { coldBoxId, coldTimes, coldTruckId } from './coldChain';
import { coldTransferAt, coldTransferStart } from './coldTransfer';
import { berthAt, checkInAt, checkOutAt, waitingAt } from './dispatch';
import { qualityAt, qualitySteps } from './quality';
import type { Hub } from './useHub';
import { departures } from './yard';

type Props = {hub:Hub;onGo:(target:Destination)=>void;onTrace:(id:string)=>void;
  onTransport:(truckId:string,at:number,boxId:string)=>void};

function Rows({rows}:{rows:string[][]}) {
  return <>{rows.map(([key,value])=>
    <div className="hub-pair" key={key}><span>{key}</span><b>{value}</b></div>)}</>;
}

function Jumps({hub,steps}:{hub:Hub;steps:[string,number][]}) {
  return <div className="work-jumps" aria-label="定位作业时刻">
    {steps.map(([label,t])=><button key={label} title={stamp(t)+' · 定位并暂停'}
      aria-pressed={Math.abs(hub.time-t)<.1} onClick={()=>{hub.orbit.current=null;hub.inspect(null);hub.seek(t);}}>{label}</button>)}
  </div>;
}

function Exit({hub}:{hub:Hub}) {
  return <button onClick={()=>hub.showArea(hub.view==='cold'?'all':'park')} aria-label="关闭作业详情"><X size={15}/></button>;
}

function GatePanel({hub,onGo}:{hub:Hub;onGo:Props['onGo']}) {
  const t=hub.time, view=hub.view;
  const gate=checkInAt(t), exit=checkOutAt(t), queue=waitingAt(t);
  const dock=view==='shipping', waiting=view==='queue', out=view==='outbound';
  const lane=dock?hub.dockLane:out?exit.lane:waiting?(queue[0]?.lane??2):2;
  const {trucks}=hub.snapshot, truck=trucks[lane];
  const berth=berthAt(lane,t);
  const status=dock?berth.phase:waiting?queue.length+' 辆等候':out?exit.phase:gate.phase;
  const open=(i:number)=>hub.showArea('shipping',false,i);
  const title=dock?'月台调度':waiting?'候车区':'东门岗';
  const Icon=dock||waiting?Truck:ScanLine;
  const start=dock?(lane===0?21:Math.max(0,berth.start-4)):out?departures[0]+8:0;
  return <section className="hub-info site-panel" aria-label={title}>
    <header><Icon size={16}/><strong>{title}</strong><span>{status}</span><Exit hub={hub}/></header>
    <div className="hub-body">
      <div className="yard-switch" role="group" aria-label="调度区域">
        {([['gate','入园'],['outbound','出园'],['queue','候车'],['shipping','装卸口']] as const)
          .map(([key,name])=><button key={key} aria-pressed={view===key} onClick={()=>hub.showArea(key)}>{name}</button>)}
      </div>
      {dock?<><div className="yard-switch dock-choice" role="group" aria-label="装卸口">
        {trucks.map((v,i)=><button key={v.id} aria-pressed={i===lane} onClick={()=>open(i)}>
          D0{i+1}<small>{berthAt(i,t).phase}</small></button>)}
      </div>
        <Rows rows={[[berth.booked?'预约车辆':berth.occupied?'在台车辆':'上次作业',truck.plate+' · '+truck.code],
          ['任务',berth.detail],['靠台 / 预计空闲',stamp(berth.start)+' / '+stamp(berth.end)],
          ['本波交接',berth.done+' / '+berth.total+' 件 · '+Math.floor(berth.progress*100)+'%']]}/>
        <progress value={berth.progress} max="1" aria-label="装卸进度"/>
        <Jumps hub={hub} steps={[[lane?'靠台':'在台',berth.start],['交接',[28,42,65][lane]],['完成',berth.finish],['离台',berth.end+2]]}/>
        {lane===2&&<div className="hub-links"><button onClick={()=>hub.showArea('quality')}><ClipboardCheck size={13}/>退货质检中心</button></div>}
      </>:waiting?<><div className="lineup">
        {trucks.slice(1).map((v,index)=>{
          const i=index+1, item=queue.find(q=>q.lane===i);
          return <button key={v.id} onClick={()=>open(i)}>
            <b>{item?'#'+(queue.indexOf(item)+1)+' · '+item.bay:v.statusLabel}</b>
            <span>{v.plate} → D0{i+1}<small>{item?stamp(item.call)+' 叫号 · '+item.seconds+' 秒后':v.yard!.location}</small></span>
          </button>;
        })}
        </div>
        <Jumps hub={hub} steps={[[ '排队',9],['前移',15],['叫号',30],['倒车',46]]}/>
      </>:out?<><Rows rows={[
        ['当前车次',t<80?'等待车辆':truck.code+' · '+truck.plate],['出园道闸',exit.raised?'绿灯 · 已抬杆':'红灯 · 禁行'],
        ['发运去向',truck.destination],['已出园',trucks.filter(v=>v.yard?.departed).length+' / 3 辆']]}/>
        <Jumps hub={hub} steps={departures.map((at,i)=>['0'+(i+1)+' 过闸',at+13])}/>
      </>:<>
        <Rows rows={[[ '车牌识别',gate.plate??'识别中'],['预约核验',gate.reservation??'等待匹配'],
          ['入园道闸',gate.raised?'绿灯 · 已抬杆':'红灯 · 禁行']]}/>
        <div className="scale-ticket"><span>WB-01　入园磅单 · 模拟</span>
          <strong>{gate.grossKg?.toLocaleString()??'—'} kg</strong>
          <small>皮重 {gate.tareKg} kg　净重 {gate.netKg??'—'} kg</small>
          <small>含 RT-03 与退回件共 {gate.returnKg} kg</small>
        </div>
        <Jumps hub={hub} steps={[[ '识别',.8],['称重',2.1],['放行',3.4],['入园',8.4]]}/>
      </>}
      <div className="hub-links">
        <button onClick={()=>hub.followTruck(truck.id)}><Truck size={14}/>跟随 {truck.code}</button>
        <button onClick={()=>onGo({view:'truck',id:truck.id})}>运单车辆<ArrowUpRight size={13}/></button>
      </div>
    </div>
    <footer><button onClick={()=>hub.showArea('park')}>返回全景</button>
      <button onClick={()=>hub.replayFrom(start)}><Play size={14}/>{dock?lane?'演示靠台':'演示装车':waiting?'演示排队':out?'演示出园':'演示进场'}</button></footer>
  </section>;
}

function ReturnsPanel({hub,onGo}:{hub:Hub;onGo:Props['onGo']}) {
  const qc=qualityAt(hub.time);
  return <section className="hub-info site-panel" aria-label="退货质检中心">
    <header><ClipboardCheck size={16}/><strong>退货质检中心</strong><span>{qc.phase}</span><Exit hub={hub}/></header>
    <div className="hub-body">
      <Rows rows={[[ '接收来源','D03 · TRK-03 · RT-03'],['已接收 / 待入位',qc.received+' 件 / '+qc.pending+' 件']]}/>
      <div className="qc-numbers">{[['已扫码',qc.scanned],['已回库',qc.restocked],['已隔离',qc.isolated]].map(([name,n])=>
        <span key={name}><b>{n}</b>{name}</span>)}</div>
      <div className="lineup">
        {qc.items.map(item=><button key={item.id} data-result={item.result} title={item.inspected?'查看入位结果':'查看扫码质检'} onClick={()=>hub.seek(item.inspected?104:95)}>
          <b>{item.id}<small>{item.result}</small></b><span>{item.phase}<small>{item.inspected?item.destination:item.holder}</small></span>
        </button>)}
      </div>
      <Jumps hub={hub} steps={qualitySteps}/>
      <div className="hub-links"><button onClick={()=>hub.followTruck('trk-03',65,false,'RT-03')}>回看卸笼</button>
        <button onClick={()=>onGo({view:'truck',id:'trk-03'})}>关联运单<ArrowUpRight size={13}/></button></div>
    </div>
    <footer><button onClick={()=>hub.showArea('shipping',false,2)}>3 号月台</button>
      <button onClick={()=>{hub.orbit.current=null;hub.replayFrom(76);}}><Play size={14}/>演示质检</button></footer>
  </section>;
}

function ColdPanel({hub,onTrace,onTransport}:Props) {
  const t=hub.time, load=coldTransferAt(t);
  return <section className="hub-info site-panel" aria-label="冷链库调度">
    <header><Snowflake size={16}/><strong>冷链库</strong><span>2–8 ℃ · 模拟</span><Exit hub={hub}/></header>
    <div className="hub-body">
      {t<0?<Rows rows={[[ '承载位置',load.holder],['C2 温控复核',load.checked?'通过':'待核验']]}/>:
        <Rows rows={[[ '示例托位','71 / 90 · 6 排'],['冷风机','3 台运行 · 双风扇']]}/>}
      <ColdInfo time={t} compact onTrace={onTrace}/>
      <Jumps hub={hub} steps={[[ '取托',-38],['测温',-30],['转运',-17],['暂存',-3]]}/>
      <div className="hub-links">
        <button onClick={()=>{hub.seek(42);hub.pick({view:'box',id:coldBoxId},true);}}>查看装车</button>
        <button onClick={()=>onTransport(coldTruckId,coldTimes.peak,coldBoxId)}><Route size={13}/>在途超温</button>
      </div>
    </div>
    <footer><button onClick={()=>onTrace(coldBoxId)}>全链路</button>
      <button onClick={()=>{hub.showArea('cold');hub.replayFrom(coldTransferStart);}}><Play size={14}/>演示温控出库</button></footer>
  </section>;
}

export default function OperationsPanel(props:Props) {
  const area=props.hub.view;
  if(area==='quality') return <ReturnsPanel {...props}/>;
  if(area==='cold') return <ColdPanel {...props}/>;
  if(['gate','outbound','queue','shipping'].includes(area)) return <GatePanel {...props}/>;
  return null;
}
