import { ArrowLeft, ArrowUpRight, Check, Clock3, Container, Factory, Forklift, MapPin, Package, Pause, Play, Route } from 'lucide-react';
import type { Hub } from './useHub';
import { duration } from './timing';
import { cueTime, elapsedText, handoffs, tasks, type WorkId } from './work';
import { stationRows } from './equipment';
import './work.css';

interface Props {
  hub:Hub; active:WorkId; select:(id:WorkId)=>void; locate:(id:WorkId,at?:number)=>void;
  orders:()=>void; onBack:()=>void; backTitle:string;
}
const icon={reserve:Container,intake:Package,staging:Forklift};
const ticks=Array.from({length:9},(_,i)=>Math.round(i*duration/8));
const percent=(s:number)=>100*s/duration+'%';
export function WorkTrace({hub,active,select,locate,orders,onBack,backTitle}:Props) {
  const {snapshot:{dashboard,work}}=hub;
  const time=Math.min(hub.time,duration);
  const row=work.find(w=>w.id===active)!;
  const task=tasks[active];
  const changes=handoffs.filter(h=>h.id===active);
  const done=work.filter(w=>w.done).length;
  return <section className="detail-page view-enter trace-page work-trace" aria-label="场内交接追踪">
    <header className="detail-header">
      <div className="detail-title-group">
        <button className="back-btn" type="button" onClick={onBack} title={backTitle}><ArrowLeft size={16}/></button>
        <h1 className="detail-title">场内交接追踪</h1>
        <span className="trace-date">{dashboard.dateStr} · 仿真批次</span>
      </div>
      <div className="journey-actions">
        <button className="btn-ghost" type="button" onClick={orders}><Route size={15}/>订单全链路</button>
        <button className="btn-primary" type="button" onClick={()=>locate(active)}><MapPin size={15}/>三维追踪 {active}</button>
      </div>
    </header>
    <div className="work-layout">
      <section className="glass-card work-board">
        <div className="work-heading">
          <h2><Clock3 size={17}/>作业时间轴</h2>
          <span>已完成 <b>{done} / {work.length}</b></span>
          <div className="work-key"><i/>待接取<i/>搬运与加工<i/>已完成</div>
          <button aria-label={hub.paused?'继续仿真':'暂停仿真'} onClick={()=>hub.time>=duration?hub.replayFrom(0):hub.toggle()}>
            {hub.paused?<Play size={14}/>:<Pause size={14}/>}{elapsedText(time)} / {elapsedText(duration)}</button>
        </div>
        <div className="work-grid work-scale">
          <span>作业对象</span>
          <div className="work-axis">
            {ticks.map(t=><span key={t}>{elapsedText(t)}</span>)}
            <input aria-label="交接时间" type="range" min={0} max={duration} step=".1" value={time} onChange={e=>hub.seek(+e.target.value)}/>
          </div>
          <span>当前承载方</span><span>作业状态</span>
        </div>
        {work.map(({id,name,holder,phase,done})=>{
          const entry=tasks[id], Icon=icon[entry.area];
          const marks=handoffs.filter(h=>h.id===id);
          const start=marks[0].at, end=marks.at(-1)!.at;
          return <button className="work-grid work-row" key={id} aria-pressed={active===id} onClick={()=>select(id)}>
            <span><Icon size={17}/><b>{id}</b>{name}</span>
            <span className="work-track">
              <span className="work-span" style={{left:percent(start),width:percent(end-start)}}/>
              <span className="work-end" style={{left:percent(end)}}/>
              <span className="work-future" style={{left:percent(time)}}/>
              {marks.map(e=><i key={e.at} className={e.at<=time?'reached':''}
                title={cueTime(e.at)+' · '+e.to} style={{left:percent(e.at)}}/>)}
              <span className="work-needle" style={{left:percent(time)}}/>
            </span>
            <span>{holder}</span><span className={done?'finished':'current'}>{phase}</span>
          </button>;
        })}
      </section>
      <div className="work-lower">
        <section className="glass-card work-record">
          <h2><Factory size={16}/>{row.device}<small>{row.source} → {row.destination}</small></h2>
          <div className="work-values">{stationRows(task.station,time).map(([key,value])=>
            <div key={key}><span>{key}</span><strong>{value}</strong></div>)}</div>
          <div className="work-cues">
            {task.cues.map(([label,at])=><button key={label} onClick={()=>locate(active,at)}
              title={'查看 '+cueTime(at)+' 的三维动作'}>{label}<ArrowUpRight size={12}/></button>)}
          </div>
          <p>场内货物单独追踪，交接不计入出库吞吐。</p>
        </section>
        <section className="glass-card work-record">
          <h2><Route size={16}/>{active} · 交接记录<small>仿真时间</small></h2>
          <div className="work-log">{changes.map(({at,from,to,phase,done})=>
            <button key={at} className={at<=time?'reached':''} onClick={()=>locate(active,at)}>
              <time>{cueTime(at)}</time><span>{from===to?to+' · '+phase:from+' → '+to}</span>
              <b>{at>time?'计划':done?'已完成':'已交接'}</b>{at<=time?<Check size={14}/>:<Clock3 size={14}/>}
            </button>)}</div>
        </section>
      </div>
    </div>
  </section>;
}
