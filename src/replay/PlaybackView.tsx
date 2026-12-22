import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bot, Box, Boxes, Check, ChevronLeft, ChevronRight, Expand, Focus, LayoutGrid, MapPin,
  LocateFixed, Maximize, Minus, Mouse, Orbit, Package, Pause, Plus, Play, RotateCcw, Route, Shrink, Truck, X,
} from 'lucide-react';
import { archive, stageNames } from '../data/journey';
import type { Destination } from '../data/operations';
import { duration, stageMs, stops, timeText, sortingGateX } from './motion';
import { bayCode, slotCode, type Projection } from './projection';
import type { Playback } from './usePlayback';
import { profileFor, type Selection, type SceneApi } from './inspection';
import './playback.css';

interface Props {
  player: Playback;
  onExit: () => void;
}

interface SceneProps {
  player: Playback;
  snapshot: Projection;
  onGo: (target: Destination) => void;
}

const kinds = {
  box: [Package, '货箱'], rack: [Boxes, '货架'], agv: [Bot, '机器人'], truck: [Truck, '车辆'], staging: [Box, '托盘'],
} as const;

function ObjectCard({ player, snapshot, onGo, locate }: SceneProps & { locate?: () => void }) {
  const item = player.selection;
  const data = item && profileFor(item,snapshot);
  if (!data || !item) return null;
  const { target, related } = data;
  const [Icon, label] = kinds[data.kind];
  return (
    <section className={'scene-profile on-'+item.side} aria-label={label+'数据'} data-node={item.node}>
      <header>
        <span><Icon size={18} /></span>
        <div><b>{data.title}</b><small>{data.status}</small></div>
        <button type="button" aria-label="关闭对象数据" title="关闭 (Esc)" onClick={() => player.interaction.select(null)}><X size={16}/></button>
      </header>
      <dl>
        {data.rows.map(([key,value]) => <div key={key}><dt>{key}</dt><dd title={value}>{value}</dd></div>)}
      </dl>
      <footer>
        {locate && <button type="button" aria-label="定位选中模型" title="定位选中模型" onClick={locate}><LocateFixed size={16}/></button>}
        {related && <button type="button" onClick={() => onGo(related.target)}>{related.label}<ArrowUpRight size={13}/></button>}
        {target && <button className="profile-go" type="button" onClick={() => onGo(target)}>查看{label}详情<ArrowUpRight size={14}/></button>}
      </footer>
    </section>
  );
}

const stationNames = ['收货口', bayCode, '分拣口 02', 'AGV-02', slotCode, '园区出口'];

export function Warehouse({ player, snapshot, onGo, onExpand }: SceneProps & { onExpand?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const api = useRef<SceneApi | undefined>(undefined);
  const [hovered, setHovered] = useState<Selection | null>(null);
  const info = hovered && profileFor(hovered, snapshot);
  const [status, setStatus] = useState<'loading' | 'ready' | 'flat'>('loading');
  const { head, frame, buffering, interaction, selection, manual, expanded, setExpanded, showRoute, setShowRoute } = player;
  const ready = status === 'ready';
  const panorama = ready && player.wide && !manual;
  const tracing = panorama && !selection && showRoute;
  const select = (node:string) => interaction.select({node,side:'right'});
  useEffect(() => {
    if (status === 'loading') return;
    api.current?.highlight(selection);
    if (selection && interaction.pendingFocus.current) api.current?.locate(selection.node);
    interaction.pendingFocus.current = false;
  }, [status,selection,interaction]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    buffering.current = true;
    async function init() {
      if (!canvas.current?.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })) {
        setStatus('flat');
        return;
      }
      const { mountWarehouse } = await import('./renderer');
      if (signal.aborted) return;
      api.current = await mountWarehouse(canvas.current!, label.current!, layer.current!, head, signal, {
        interaction, tooltip:tooltip.current!, hover:setHovered,
      });
      if (!signal.aborted) setStatus('ready');
    }
    init().catch(error => {
      if (signal.aborted) return;
      console.warn('无法加载仓储三维模型，切换到侧视图', error);
      setStatus('flat');
    }).finally(() => { if (!signal.aborted) buffering.current = false; });
    return () => { controller.abort(); buffering.current = false; api.current = undefined; };
  }, [head, buffering, interaction]);

  return (
    <div className="warehouse" data-state={status} aria-label="仓内作业演示">
      <canvas ref={canvas} aria-label="物流全链路三维场景" tabIndex={ready ? 0 : -1}
        aria-description="左键拖动旋转，右键拖动平移，滚轮缩放。方向键旋转，加减键缩放，点选对象查看数据。" />
      <div ref={layer} className="route-layer" role="group" aria-label="作业轨迹" hidden={!tracing}>
        <svg width="100%" height="100%" aria-hidden="true">
          <path className="route-guides" />
          <path className="route-plan" />
          <path className="route-done" />
          <circle className="route-head" r="5" />
        </svg>
        {archive.flow.map(({id},i) => {
          const title = '定位'+stageNames[id]+' · '+stationNames[i];
          return <button key={id} type="button" title={title} aria-label={title}
            className={i < frame.completed ? 'passed' : ''} aria-current={frame.index === i ? 'step' : undefined}
            onClick={() => player.seek(stops[i]*stageMs)}>
            <span>{i < frame.completed ? <Check size={12} strokeWidth={3}/> : i+1}</span>
            <b>{stationNames[i]}</b>
          </button>;
        })}
      </div>
      <button type="button" ref={label} className="parcel-tag" hidden={!panorama}
        onClick={() => select('Parcel')}>{archive.code}</button>
      <div ref={tooltip} className="scene-hover" aria-hidden="true" hidden={!info}>{info?.title}{info?.kind === 'rack' && hovered?.bay ? ' · '+hovered.bay : ''}</div>
      {status === 'loading' && <span className="scene-warming">正在载入仓库场景…</span>}
      {status === 'flat' && <SideElevation player={player} select={select} />}
      <div className="scene-caption">
        <span>0{frame.index + 1}</span>
        <div><b>{frame.index === 3 ? 'AGV 搬运' : frame.stage}</b><p>{frame.detail}</p></div>
      </div>
      <div className="camera-switch" aria-label="回放视角">
        <button type="button" aria-pressed={!manual && !player.wide} onClick={() => player.camera(false)}><Focus size={15} />跟随货物</button>
        <button type="button" aria-pressed={!manual && player.wide} onClick={() => player.camera(true)}><Maximize size={14} />全景</button>
        {ready && <button type="button" aria-pressed={manual} title="拖动旋转，右键平移，滚轮缩放"
          onClick={() => api.current?.free()}><Orbit size={15} />自由</button>}
        <button type="button" className="scene-expand" onClick={() => onExpand ? onExpand() : setExpanded(v => !v)} aria-expanded={expanded}
          title={expanded ? '恢复布局 (Esc)' : '放大画面'} aria-label={expanded ? '恢复布局' : '放大画面'}>
          {expanded ? <Shrink size={16} /> : <Expand size={16} />}
        </button>
      </div>
      {ready && !selection && <div className="scene-help"><Mouse size={14}/>拖动旋转<i/>右键平移<i/>滚轮缩放<i/>{tracing ? '点击站点跳转' : '点击查看数据'}</div>}
      {ready && <div className={'scene-tools'+(selection?.side === 'right' ? ' on-left' : '')} aria-label="缩放与复位">
        {panorama && !selection && <button type="button" className="route-toggle" aria-pressed={showRoute}
          title={showRoute ? '隐藏作业轨迹' : '显示作业轨迹'} onClick={() => setShowRoute(v => !v)}>
          <Route size={15}/>轨迹
        </button>}
        <button type="button" aria-label="拉近视角" title="拉近 (+)" onClick={() => api.current?.zoom(.8)}><Plus size={16}/></button>
        <button type="button" aria-label="拉远视角" title="拉远 (-)" onClick={() => api.current?.zoom(1.25)}><Minus size={16}/></button>
        <button type="button" aria-label="重置视角" title="重置视角" onClick={() => player.camera(player.wide)}><RotateCcw size={15}/></button>
      </div>}
      <ObjectCard player={player} snapshot={snapshot} onGo={onGo}
        locate={ready && selection ? () => api.current?.locate(selection.node) : undefined} />
    </div>
  );
}

// A side view uses the same poses on kiosks without GPU acceleration.
function SideElevation({ player, select }: Pick<Props, 'player'> & { select: (name:string) => void }) {
  const { frame: f, wide } = player;
  const x = (n: number) => 405 + n * 23;
  const y = (n: number) => 222 - n * 31;
  const width = wide ? 1120 : 460;
  const left = wide ? 0 : x(f.x) - 196;
  return (
    <svg className="elevation" viewBox={[left, 120-width*.2, width, width*.4].join(' ')} aria-label="兼容模式 · 物流作业侧视图">
      <path d="M-300 222H1500" stroke="#93a8c1" strokeWidth="4"/>
      <rect x="0" y="190" width="405" height="12" rx="4" fill="#6a839f"/>
      {[-11.62,sortingGateX].map(n => <path key={n} d={'M'+x(n)+' 190v-68h25v68'} fill="none" stroke="#10bba4" strokeWidth="5" />)}
      <rect x="180" y="120" width="96" height="102" fill="transparent" onClick={() => select('BayB')}/>
      <path pointerEvents="none" d="M180 222V85h96v137M180 120h96M180 164h96" stroke="#7290b6" strokeWidth="5" fill="none"/>
      <rect x="201" y={y(1.05 + f.hoist*.83)} width="40" height="6" fill="#f19c38"/>
      <rect x={x(-1.87)-22} y={165+f.diverter*13} width="44" height="6" rx="2" fill="#df8629" />
      <g onClick={() => select('Robot')} transform={'translate('+x(f.agvX)+' 0)'}>
        <rect x="-23" y="204" width="46" height="18" rx="6" fill="#1457cc"/>
        <rect x="-20" y={y(f.deck)} width="40" height={210-y(f.deck)} rx="3" fill="#219bff"/>
      </g>
      <g onClick={() => select('Lorry')} transform={'translate('+x(8+f.truckTravel)+' 0)'}>
        <rect y="92" width="165" height="91" rx="4" fill="#96adcc"/>
        <path d="M165 123h38l19 36v44H0v-22h165z" fill="#2166d7"/>
        {[20,56,193].map(n => <circle key={n} cx={n} cy="207" r="15" fill="#293c55" />)}
        <rect y="92" width="165" height={90*f.shutter} fill="#547cab"/>
      </g>
      <g onClick={() => select('Parcel')} transform={'translate('+x(f.x)+' '+(y(f.y) - (f.z < 0 ? -f.z * 2 : 0))+' )'}>
        <rect x="-16" y="-29" width="32" height="29" rx="2" fill="#d88936" stroke="#995522"/>
        <rect x="-3" y="-29" width="6" height="29" fill="#ffdb99"/>
        <text y="-39" fontSize="12" fill="#104495" textAnchor="middle">{archive.code}</text>
      </g>
    </svg>
  );
}

const mmss = (ms: number) => timeText(Math.floor(ms / 1000)).slice(3);

export function Controls({ player, mini = false }: { player: Playback; mini?: boolean }) {
  const { time, frame, speed, playing } = player;
  const ended = time >= duration;
  const Icon = ended ? RotateCcw : playing ? Pause : Play;
  const jump = (index: number) => player.seek(stops[index] * stageMs);
  return (
    <div className="transport">
      {!mini && <button type="button" className="icon-btn" aria-label="上一环节" disabled={!frame.index}
        onClick={() => jump(frame.index - 1)}><ChevronLeft size={17} /></button>}
      <button type="button" className="transport-toggle" aria-label={ended ? '重播' : playing ? '暂停回放' : '继续回放'}
        onClick={player.toggle}><Icon size={15} fill={ended ? 'none' : 'currentColor'} /></button>
      {!mini && <button type="button" className="icon-btn" aria-label="下一环节" disabled={frame.index === 5}
        onClick={() => jump(frame.index + 1)}><ChevronRight size={17} /></button>}
      <span className="transport-time tabular"><b>{mmss(time)}</b> / {mmss(duration)}</span>
      <input type="range" min={0} max={duration} step={10} value={time} aria-label="回放进度" aria-valuetext={mmss(time) + ' ' + frame.stage}
        onChange={event => player.seek(+event.currentTarget.value)} />
      <select aria-label="回放速度" value={speed} onChange={event => player.rate(+event.currentTarget.value)}>
        {[.5, 1, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
    </div>
  );
}

export function ReplayBar({ player, onExit, onReturn, onLocate }: Props & { onReturn: () => void; onLocate?: () => void }) {
  return (
    <div className="replay-bar">
      <strong><Route size={16} />回放 · {archive.code}</strong><span>{player.frame.stage} · {player.frame.detail}</span>
      <Controls player={player} mini />
      {onLocate && <button type="button" className="locate-model" onClick={onLocate}><LocateFixed size={15}/>三维定位</button>}
      <button type="button" onClick={onReturn}>返回回放 <ArrowUpRight size={14}/></button>
      <button type="button" onClick={onExit}><X size={14}/>退出回放</button>
    </div>
  );
}

export function PlaybackView({ player, snapshot, onExit, onBack, backTitle, onGo, onHome }: Props & {
  snapshot: Projection;
  onBack: () => void;
  backTitle: string;
  onGo: (target: Destination) => void;
  onHome: () => void;
}) {
  const { expanded, setExpanded, selection, interaction } = player;
  useEffect(() => {
    if (!expanded && !selection) return;
    function restore(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (selection) interaction.select(null);
      else setExpanded(false);
    }
    window.addEventListener('keydown', restore);
    return () => window.removeEventListener('keydown', restore);
  }, [expanded, setExpanded, selection, interaction]);
  const { box, zone, robot, vehicle } = snapshot;
  const { frame: f } = player;
  const links = [
    { Icon: Boxes, name: bayCode, value: f.onRack ? '占用 · 40 件' : '空库位', active: f.onRack,
      target: { view: 'rack', id: zone.id, position: bayCode } },
    { Icon: Bot, name: robot.code, value: robot.carrying ? '载重 ' + robot.loadKg + ' kg' : robot.statusLabel, active: robot.carrying,
      target: { view: 'agv', id: robot.id } },
    { Icon: Truck, name: vehicle.code, value: f.loaded ? vehicle.statusLabel : slotCode + ' 待装', active: f.loaded,
      target: { view: 'truck', id: vehicle.id, position: slotCode } },
  ] as const;
  return (
    <section className={`detail-page view-enter playback-page${expanded ? ' is-expanded' : ''}`} aria-label="物流全链路追踪">
      <div className="detail-header">
        <div className="detail-title-group">
          <button type="button" className="back-btn" onClick={onBack} title={backTitle}><ArrowLeft size={16} /></button>
          <h1 className="detail-title">物流全链路追踪</h1><span className="trace-date">12 月 20 日 · 历史回放</span>
        </div>
        <button className="btn-ghost" type="button" onClick={onExit}><X size={14} />退出回放</button>
      </div>
      <div className="replay-layout">
        <Warehouse player={player} snapshot={snapshot} onGo={onGo} />
        <aside className="glass-card replay-inspector">
          <div className="replay-clock"><span>{f.departed ? '已发运' : player.playing ? '回放中' : '已暂停'}</span><time>{f.time}</time></div>
          <button className="replay-identity" type="button" onClick={() => onGo({ view: 'box', id: box.id })}>
            <Package size={19}/>{box.code}<ArrowUpRight size={16}/>
          </button>
          <p>{box.name} · {box.qty} 件 · {box.weightKg} kg</p>
          <p>{box.orderNo}</p>
          <div className="replay-position"><MapPin size={15}/>{f.location}</div>
          <div className="replay-relations">
            <h2>关联对象</h2>
            {links.map(({ name, value, Icon, target, active }) =>
              <button type="button" key={name} className={active ? 'is-active' : ''} onClick={() => onGo(target)}>
                <Icon size={17} /><b>{name}</b><span>{value}</span><ArrowUpRight size={14} />
              </button>)}
          </div>
          <button type="button" className="btn-ghost replay-overview" onClick={onHome}><LayoutGrid size={14} />查看运营总览</button>
        </aside>
      </div>
      <div className="glass-card playback-dock">
        <div className="playback-stages" role="group" aria-label="六个物流环节">
          {archive.flow.map((step, i) => (
            <button key={step.id} type="button" aria-pressed={f.index === i} className={i < f.completed ? 'passed' : ''}
              onClick={() => player.seek((player.playing ? i : stops[i]) * stageMs, player.playing)}>
              <span>{i < f.completed ? <Check size={15} strokeWidth={3}/> : i+1}</span>
              <b>{i === 3 ? 'AGV 搬运' : stageNames[step.id]}</b>
              <time>{step.time}</time>
            </button>
          ))}
        </div>
        <Controls player={player} />
      </div>
    </section>
  );
}
