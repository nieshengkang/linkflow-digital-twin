import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bot, Boxes, Check, ChevronLeft, ChevronRight, Expand, Focus, LayoutGrid, MapPin,
  Maximize, Package, Pause, Play, RotateCcw, Route, Shrink, Truck, X,
} from 'lucide-react';
import { archive, stageNames } from '../data/journey';
import type { Destination } from '../data/operations';
import { duration, stageMs, timeText, sortingGateX } from './motion';
import { bayCode, slotCode, type Projection } from './projection';
import type { Playback } from './usePlayback';
import './playback.css';

interface Props {
  player: Playback;
  onExit: () => void;
}

function Warehouse({ player, expanded, onExpand }: {
  player: Playback;
  expanded: boolean;
  onExpand: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'flat'>('loading');
  const { head, frame, buffering } = player;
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
      await mountWarehouse(canvas.current!, label.current!, head, signal);
      if (!signal.aborted) setStatus('ready');
    }
    init().catch(error => {
      if (signal.aborted) return;
      console.warn('无法加载仓储三维模型，切换到侧视图', error);
      setStatus('flat');
    }).finally(() => { if (!signal.aborted) buffering.current = false; });
    return () => { controller.abort(); buffering.current = false; };
  }, [head, buffering]);

  return (
    <div className="warehouse" data-state={status} aria-label="仓内作业演示">
      <canvas ref={canvas} aria-label="物流全链路三维场景" />
      <div ref={label} className="parcel-tag" hidden={status !== 'ready'}>{archive.code}</div>
      {status === 'loading' && <span className="scene-warming">正在载入仓库场景…</span>}
      {status === 'flat' && <SideElevation player={player} />}
      <div className="scene-caption">
        <span>0{frame.index + 1}</span>
        <div><b>{frame.index === 3 ? 'AGV 搬运' : frame.stage}</b><p>{frame.detail}</p></div>
      </div>
      <div className="camera-switch" aria-label="回放视角">
        <button type="button" aria-pressed={!player.wide} onClick={() => player.wide && player.camera()}><Focus size={15} />跟随货物</button>
        <button type="button" aria-pressed={player.wide} onClick={() => !player.wide && player.camera()}><Maximize size={14} />全景</button>
        <button type="button" className="scene-expand" onClick={onExpand} aria-expanded={expanded}
          title={expanded ? '恢复布局 (Esc)' : '放大画面'} aria-label={expanded ? '恢复布局' : '放大画面'}>
          {expanded ? <Shrink size={16} /> : <Expand size={16} />}
        </button>
      </div>
    </div>
  );
}

// A side view uses the same poses on kiosks without GPU acceleration.
function SideElevation({ player }: Pick<Props, 'player'>) {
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
      <path d="M180 222V85h96v137M180 120h96M180 164h96" stroke="#7290b6" strokeWidth="5" fill="none"/>
      <rect x="201" y={y(1.05 + f.hoist*.83)} width="40" height="6" fill="#f19c38"/>
      <rect x={x(-1.87)-22} y={165+f.diverter*13} width="44" height="6" rx="2" fill="#df8629" />
      <g transform={'translate('+x(f.agvX)+' 0)'}>
        <rect x="-23" y="204" width="46" height="18" rx="6" fill="#1457cc"/>
        <rect x="-20" y={y(f.deck)} width="40" height={210-y(f.deck)} rx="3" fill="#219bff"/>
      </g>
      <g transform={'translate('+x(8+f.truckTravel)+' 0)'}>
        <rect y="92" width="165" height="91" rx="4" fill="#96adcc"/>
        <path d="M165 123h38l19 36v44H0v-22h165z" fill="#2166d7"/>
        {[20,56,193].map(n => <circle key={n} cx={n} cy="207" r="15" fill="#293c55" />)}
        <rect y="92" width="165" height={90*f.shutter} fill="#547cab"/>
      </g>
      <g transform={'translate('+x(f.x)+' '+(y(f.y) - (f.z < 0 ? -f.z * 2 : 0))+' )'}>
        <rect x="-16" y="-29" width="32" height="29" rx="2" fill="#d88936" stroke="#995522"/>
        <rect x="-3" y="-29" width="6" height="29" fill="#ffdb99"/>
        <text y="-39" fontSize="12" fill="#104495" textAnchor="middle">{archive.code}</text>
      </g>
    </svg>
  );
}

const stops = [.5, 1.9, 2.88, 3.5, 4.85, 5.66];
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
      <input type="range" min={0} max={duration} step={50} value={time} aria-label="回放进度" aria-valuetext={mmss(time) + ' ' + frame.stage}
        onChange={event => player.seek(+event.currentTarget.value)} />
      <select aria-label="回放速度" value={speed} onChange={event => player.rate(+event.currentTarget.value)}>
        {[.5, 1, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
    </div>
  );
}

export function ReplayBar({ player, onExit, onReturn }: Props & { onReturn: () => void }) {
  return (
    <div className="replay-bar">
      <strong><Route size={16} />回放 · {archive.code}</strong><span>{player.frame.stage} · {player.frame.detail}</span>
      <Controls player={player} mini />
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
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    function restore(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open], [aria-modal="true"]')) {
        setExpanded(false);
      }
    }
    window.addEventListener('keydown', restore);
    return () => window.removeEventListener('keydown', restore);
  }, [expanded]);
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
        <Warehouse player={player} expanded={expanded} onExpand={() => setExpanded(on => !on)} />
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
