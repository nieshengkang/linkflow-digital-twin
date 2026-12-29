import { useContext } from 'react';
import { HubStage } from '../hub/HubStage';
import type { Hub } from '../hub/useHub';
import type { Playback } from '../replay/usePlayback';
import { Warehouse } from '../replay/PlaybackView';
import type { Destination } from '../data/operations';
import { IssueContext } from './IssueCenter';
import { FocusDock } from './FocusDock';
import { jobs } from '../hub/plan';
import { cargoPhase } from '../data/journey';
import {
  Activity,
  Bell, ClipboardList,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Crosshair,
  Maximize2,
  Truck,
} from 'lucide-react';
import { ActivityEvent, HourlyThroughputPoint, ViewId } from '../types';
import { AnimatedNumber } from './AnimatedNumber';

import { duration as yardEnd } from '../hub/timing';
import { previewAt } from '../transit/schedule';
import { TransportOverview } from '../transit/TransportView';
import type { Projection } from '../replay/projection';

interface HomeViewProps {
  projection?: Projection;
  focus?: boolean;
  origin?: {onBack:()=>void; backTitle:string};
  onFocus: (next: boolean) => void;
  onGo: (target: Destination) => void;
  hub: Hub;
  player: Playback;
  paused: boolean;
  todayThroughput: number;
  onTimeRate: number;
  occupiedBays: number;
  totalBays: number;
  activeTrucks: number;
  pendingTasks: number;
  pendingTruckId?: string;
  onlineDevices: number;
  totalDevices: number;
  onlineRate: number;
  hourlySeries: HourlyThroughputPoint[];
  pastEightTotal: number;
  events: ActivityEvent[];
  sparkline: number[];
  onOpenTruck: (truckId?: string) => void;
  onTransport:(truckId:string,at?:number,boxId?:string)=>void;
  onOpenAgv: () => void;
  onNavigate: (view: ViewId, id?: string) => void;
}

export function HomeView({
  focus, origin, onFocus, onGo, hub, player, projection, onTransport,
  paused,
  todayThroughput,
  onTimeRate,
  occupiedBays, totalBays,
  activeTrucks,
  pendingTasks, pendingTruckId, onlineDevices, totalDevices,
  onlineRate,
  hourlySeries,
  pastEightTotal,
  events,
  sparkline,
  onOpenTruck,
  onOpenAgv,
  onNavigate,
}: HomeViewProps) {
  const focused = !!focus;
  const road=!projection && hub.time>yardEnd;
  const trips=hub.snapshot.trucks.filter(truck=>truck.yard?.departed && !truck.transport?.receipt);
  const selectedTruck=hub.selection?.view==='truck'?hub.selection.id:
    hub.snapshot.boxes.find(b=>b.id===hub.selection?.id)?.truckId ?? trips[0]?.id ?? 'trk-03';
  const { items, open: openIssues } = useContext(IssueContext);
  const activeIssues = items.filter(item => item.stage !== 'closed');
  const urgent = activeIssues.filter(item => item.urgent).length;
  const working = activeIssues.filter(item => item.stage === 'working').length;
  const issueLabel = !activeIssues.length ? '异常已清零'
    : (urgent ? '紧急异常 ' + urgent : '待跟进异常 ' + activeIssues.length) + (working ? ' · 处理中 ' + working : '');

  const maxBar = Math.max(
    260,
    ...hourlySeries.flatMap((p) => [p.inbound, p.outbound])
  );

  // Build smooth SVG sparkline polyline
  const sw = 238;
  const sh = 42;
  const sMin = Math.min(...sparkline) - 6;
  const sMax = Math.max(...sparkline) + 6;
  const pts = sparkline.map((v, i) => {
    const x = (i / (sparkline.length - 1)) * sw;
    const y = sh - ((v - sMin) / Math.max(1, sMax - sMin)) * (sh - 6) - 3;
    return [x, y] as const;
  });
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${sw},${sh} L0,${sh} Z`;

  return (
    <section className={`home-view view-enter${focused ? ' focus-mode' : ''}`} aria-label="运营总览">
      <div className={'home-overlay'+(projection?' archive-home':' live-home')}>
        {projection ? <Warehouse player={player} snapshot={projection} onGo={onGo} onExpand={()=>{
          player.setExpanded(true);
          onNavigate('trace',projection.box.id);
        }}/> :
          road?<TransportOverview hub={hub} onTransport={onTransport} truckId={selectedTruck}/>:
          <HubStage hub={hub} onTransport={onTransport} launchMap={()=>{
            if(!trips.length) hub.replayFrom(previewAt);
            onTransport(selectedTruck,undefined,hub.selection?.id);
          }} onGo={onGo} onTrace={id=>onNavigate('trace',id)}/>}

        <div className="hero-heading stagger-in" style={{ ['--delay' as string]: '60ms' }}>
          <div className="hero-kicker">LINKFLOW   /   DC 01</div>
          <h1 className="hero-title">{road?'中心仓 · 运输总览':focused ? '中心仓 · 场景聚焦' : '中心仓 · 作业总览'}</h1>
          {road?<p className="hero-desc">3 辆已发运 · {trips.length} 辆待签收 · {hub.snapshot.trucks.reduce((n,t)=>n+t.transport!.unloaded,0)} 箱已卸货</p>:<p className="hero-desc">{activeTrucks} 辆车在场 · {totalBays - occupiedBays} 个未分配库位 · {pendingTasks} 项装车待办</p>}
        </div>

        {!projection && <div className="home-top-right stagger-in" style={{ ['--delay' as string]: '100ms' }}>
          {origin && <button type="button" className="ctrl-chip" onClick={origin.onBack}>← {origin.backTitle}</button>}
          <button
            type="button"
            className={`ctrl-chip ${focused ? 'active' : ''}`}
            aria-pressed={focused} onClick={() => onFocus(!focused)}
          >
            {focused ? <Maximize2 size={13} /> : <Crosshair size={13} />}
            {focused ? '退出聚焦' : road?'聚焦运输地图':hub.view==='park'?'聚焦园区全景':'聚焦核心作业区'}
          </button>
          {!focused && <button type="button" className={'ctrl-chip alert-chip' + (activeIssues.length ? ' pending' : '')}
            onClick={() => openIssues()}>
            <Bell size={14} />{issueLabel} <ArrowUpRight size={12} />
          </button>}
        </div>}

        {focus ? <FocusDock park={hub.view==='park'} road={road} onGo={onGo}
          pendingTasks={pendingTasks} pendingTruckId={pendingTruckId} /> : <>
        <aside className="left-rail">
          <div className="glass-card kpi-hero-card stagger-in" style={{ ['--delay' as string]: '120ms' }}>
            <div className="card-head">
              <span className="card-title">今日作业吞吐</span>
              <span className="card-tag">{paused ? '已暂停' : projection ? '回放累计' : '仿真累计'}</span>
            </div>
            <div className="kpi-big-row">
              <div className="kpi-big">
                <AnimatedNumber value={todayThroughput} />
                <span className="kpi-unit">件</span>
              </div>
              <span className="trend-pill">本小时 {sparkline[sparkline.length - 1]} 件</span>
            </div>
            <svg className="sparkline-svg" viewBox={`0 0 ${sw} ${sh}`} preserveAspectRatio="none">
              <defs>
                <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#sparkFill)" />
              <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b', marginTop: 2 }}>
              <span>{hourlySeries[0].hour}</span>
              <span>小时吞吐量</span>
              <span>{hourlySeries[hourlySeries.length - 1].hour}</span>
            </div>
          </div>

          <div className="glass-card metric-list-card stagger-in" style={{ ['--delay' as string]: '190ms' }}>
            <div className="card-head">
              <span className="card-title">关键指标</span>
              <span className="card-tag">仓储与运输</span>
            </div>
            <div className="metric-row">
              <div className="metric-row-left">
                <span className="metric-icon blue"><CheckCircle2 size={14} /></span>
                <span>准时发运率</span>
              </div>
              <div className="metric-val">
                <AnimatedNumber value={onTimeRate} decimals={1} formatComma={false} />
                <small>%</small>
              </div>
            </div>
            <div className="metric-row">
              <div className="metric-row-left">
                <span className="metric-icon cyan"><Box size={14} /></span>
                <span>已占库位</span>
              </div>
              <div className="metric-val">
                {occupiedBays}<small> / {totalBays} 位</small>
              </div>
            </div>
            <div className="metric-row">
              <div className="metric-row-left">
                <span className="metric-icon sky"><Truck size={14} /></span>
                <span>{projection?'月台车辆':road?'运输未签收':'在园车辆'}</span>
              </div>
              <div className="metric-val">
                <AnimatedNumber value={road?trips.length:activeTrucks} formatComma={false} />
                <small>辆</small>
              </div>
            </div>
            <button type="button" className="metric-row task-entry" disabled={!pendingTruckId}
              onClick={() => onOpenTruck(pendingTruckId)} title={pendingTruckId ? '查看下一辆待办车辆' : '所有装车任务均已勾选'}>
              <span className="metric-row-left">
                <span className="metric-icon amber"><ClipboardList size={14} /></span>
                {road?'记录待核':'装车待办'} {pendingTruckId && <ArrowUpRight size={12} />}
              </span>
              <span className="metric-val">{pendingTasks}<small>项</small></span>
            </button>
          </div>
          {!projection && <div className="glass-card wave-card">
            <div className="card-head"><span className="card-title">本批出库</span><span className="card-tag">点击跟随</span></div>
            {jobs.map(job=>{
              const b=hub.snapshot.boxes.find(box=>box.id===job.id)!;
              return <button type="button" key={b.id} onClick={()=>road?onTransport(b.truckId!,undefined,b.id):hub.pick({view:'box',id:b.id},true)}
                aria-pressed={hub.selection?.id===b.id} title={'三维追踪 '+b.code}>
                <img src={b.image} alt=""/><strong>{b.code}</strong><span>{b.truckSlotLabel}</span>
                <b>{cargoPhase(b)}</b><ArrowUpRight size={13}/>
              </button>;
            })}
          </div>}
        </aside>
        <div className="bottom-dock">
          <div className="glass-card online-card stagger-in" style={{ ['--delay' as string]: '240ms' }}>
            <div className="card-head" style={{ marginBottom: 2 }}>
              <span className="card-title">设备在线率</span>
              <span className="trend-pill">运行良好</span>
            </div>
            <div>
              <div className="kpi-big" style={{ fontSize: 30 }}>
                <AnimatedNumber value={onlineRate} decimals={1} formatComma={false} />
                <span className="kpi-unit">%</span>
              </div>
              <div className="online-bar-track">
                <div className="online-bar-fill" style={{ width: `${onlineRate}%` }} />
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>在线设备 {onlineDevices} / {totalDevices} 台 · AGV 集群正常</div>
            </div>
            <button type="button" className="link-btn" onClick={onOpenAgv}>
              查看机器人状态 <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="glass-card chart-card stagger-in" style={{ ['--delay' as string]: '290ms' }}>
            <div className="card-head" style={{ marginBottom: 2 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span className="card-title">小时吞吐趋势</span>
                <span style={{ fontSize: 16, fontWeight: 800 }}>
                  <AnimatedNumber value={pastEightTotal} />
                  <span style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b', marginLeft: 3 }}>
                    件 / 近 8 个时段
                  </span>
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 10.5, color: '#64748b' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 2, background: '#2563eb', display: 'inline-block' }} />
                  入库
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <i style={{ width: 8, height: 8, borderRadius: 2, background: '#0ea5a4', display: 'inline-block' }} />
                  出库
                </span>
              </div>
            </div>
            <div className="bar-chart">
              {hourlySeries.map((pt) => (
                <div key={pt.hour} className="bar-col" title={`${pt.hour} · 入库 ${pt.inbound} / 出库 ${pt.outbound}`}>
                  <div className="bar-pair">
                    <div
                      className="bar-stick in"
                      style={{ height: `${Math.round((pt.inbound / maxBar) * 100)}%` }}
                    />
                    <div
                      className="bar-stick out"
                      style={{ height: `${Math.round((pt.outbound / maxBar) * 100)}%` }}
                    />
                  </div>
                  <span className="bar-label tabular">{pt.hour.replace('时', '')}h</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card feed-card stagger-in" style={{ ['--delay' as string]: '340ms' }}>
            <div className="card-head" style={{ marginBottom: 6 }}>
              <span className="card-title">作业动态</span>
              <span className="card-tag tabular">最近事件 {events[0]?.time}</span>
            </div>
            <div className="feed-list" key={events[0]?.id}>
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className="feed-item"
                  onClick={() => {
                    if (ev.scene) {hub.showArea(ev.scene.area);hub.seek(ev.scene.at);}
                    else if (ev.handoff) hub.followWork(ev.handoff.id,ev.handoff.at);
                    else if (ev.issueId) openIssues(ev.issueId);
                    else if (ev.targetView) onNavigate(ev.targetView, ev.targetId);
                    else if (ev.kind === 'robot') onOpenAgv();
                  }}
                >
                  <span className="feed-time tabular">{ev.time}</span>
                  <span
                    className={`feed-dot ${
                      ev.kind === 'issue'
                        ? 'metric-icon amber'
                        : ev.kind === 'robot'
                          ? 'metric-icon cyan'
                          : 'metric-icon blue'
                    }`}
                  >
                    {ev.kind === 'issue' ? (
                      <Bell size={12} />
                    ) : ev.kind === 'truck' ? (
                      <Truck size={12} />
                    ) : ev.kind === 'robot' ? (
                      <Activity size={12} />
                    ) : (
                      <Box size={12} />
                    )}
                  </span>
                  <span className="feed-body">
                    <div className="feed-title">{ev.title}</div>
                    <div className="feed-sub">{ev.detail}</div>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
        </>}
      </div>
    </section>
  );
}
