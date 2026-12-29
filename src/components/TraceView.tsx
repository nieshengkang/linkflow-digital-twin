import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bot, Boxes, Check, ChevronRight,
  ClipboardList, Clock3, MapPin, Package, Play, Route, Search, Snowflake, Truck, UserRound, X,
} from 'lucide-react';
import { TRUCK_INTERIOR_RECT } from '../data/mockData';
import type { Snapshot } from '../hub/snapshot';
import { jobFor } from '../hub/plan';
import { coldHistoryAt, coldTimes, coldTruckId, hasColdLogger } from '../hub/coldChain';
import { coldSource } from '../hub/coldTransfer';
import { ColdInfo } from './ColdInfo';
import { cargoPhase, stageNames, stepState, traceFilters, type TraceState } from '../data/journey';
import { search } from '../data/search';
import type { Destination } from '../data/operations';
import type { ActivityEvent, CargoBox, FlowStep, StageId } from '../types';
import { IssueContext, IssueLink } from './IssueCenter';
import { DeliveryStageArt } from './DeliveryStageArt';
import { MapLink, roadTrip, UnloadReplay, type OpenTransport } from './DeliveryInfo';
import './trace.css';

interface Props {
  time?: number;
  onCold?: (at: number) => void;
  snapshot: Snapshot;
  onTransport?: OpenTransport;
  onLocate: () => void;
  onWork: () => void;
  dateStr: string;
  boxId: string;
  state: TraceState;
  onStart: () => void;
  events: ActivityEvent[];
  onUpdate: (state: TraceState, boxId?: string) => void;
  onGo: (target: Destination) => void;
  backTitle: string;
  onBack: () => void;
}

function ShipmentList({ snapshot, boxId, state, onUpdate }: Pick<Props, 'snapshot' | 'boxId' | 'state' | 'onUpdate'>) {
  const { query, phase } = state;
  const container = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => {
    const ids = query.trim() ? new Set(search(query, 'box', snapshot).map(result => result.target.id)) : null;
    return snapshot.boxes.filter(box => (!ids || ids.has(box.id)) && (phase === '全部' || cargoPhase(box) === phase));
  }, [query, phase, snapshot]);
  useLayoutEffect(() => {
    const el = container.current!;
    const selected = el.querySelector('[aria-pressed="true"]');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
    else el.scrollTop = 0;
  }, [boxId, query, phase]);

  return (
    <aside className="glass-card trace-list-card">
      <div className="trace-list-title">
        <h2><Package size={16} />货物清单</h2>
        <span className="tabular">{matches.length} / {snapshot.boxes.length}</span>
      </div>
      <label className="trace-query">
        <Search size={15} />
        <input value={query} aria-label="筛选追踪货物" onKeyDown={event => {
          if (event.key === 'Enter' && matches.length && !event.nativeEvent.isComposing) onUpdate({ query, phase }, matches[0].id);
        }} placeholder="箱号、订单号或 SKU" onChange={event => onUpdate({ ...state, query: event.target.value })} />
        {query && <button type="button" aria-label="清空筛选" onClick={() => onUpdate({ ...state, query: '' })}><X size={14} /></button>}
      </label>
      <div className="trace-filters">
        {traceFilters.map(option => (
          <button type="button" key={option} aria-pressed={phase === option}
            onClick={() => onUpdate({ ...state, phase: option })}>{option}</button>
        ))}
      </div>
      <div className="trace-rows" ref={container}>
        {matches.map(box => {
          const status = cargoPhase(box);
          const released = box.flow.some(step => step.id === 'unload' && step.done);
          return (
            <button key={box.id} type="button" className="trace-row" aria-pressed={boxId === box.id}
              onClick={() => onUpdate({ query, phase }, box.id)}>
              <img src={box.image} alt="" />
              <span><strong>{box.code}</strong><small>{released ? '已卸' : box.bayCode ?? box.truckSlotLabel} · {box.weightKg} kg</small></span>
              <span className={'phase ' + (box.flow.some(s => s.current && !s.done) ? 'moving' : status === '已装车' ? 'loaded' : '')}>{status}</span>
            </button>
          );
        })}
        {!matches.length && <div className="ops-empty"><Search size={26} />没有匹配的货物
          <button type="button" className="btn-ghost" onClick={() => onUpdate({ ...state, query: '', phase: '全部' })}>清除筛选</button>
        </div>}
      </div>
    </aside>
  );
}

const stageImages: Partial<Record<StageId, string>> = {
  receive: '/assets/cutouts/box-brown-sealed.png', shelve: '/assets/cutouts/rack-zone-a.png',
  sort: '/assets/tracking/sorter.png', transfer: '/assets/cutouts/agv-loaded.png',
  load: '/assets/cutouts/truck-cutaway.png', dispatch: '/assets/cutouts/truck-side.png',
};

function LoadingDiagram({ box, snapshot }: { box: CargoBox; snapshot:Snapshot }) {
  const truck = snapshot.trucks.find(item => item.id === box.truckId);
  const { left, top, width, height } = TRUCK_INTERIOR_RECT;
  return (
    <span className="mini-truck" aria-hidden="true">
      <img src={stageImages.load} alt="" draggable={false} />
      <span className="mini-grid" style={{ left: left + '%', top: top + '%', width: width + '%', height: height + '%' }}>
        {truck?.slots.map(slot =>
          <i key={slot.label} className={(slot.unloaded ? 'loaded' : slot.state) + (slot.boxId === box.id ? ' target' : '')} />)}
      </span>
    </span>
  );
}

function StageStrip({ snapshot, steps, selected, onSelect, parcel, rackImage, box }: {
  snapshot: Snapshot;
  box: CargoBox;
  steps: FlowStep[]; selected: number; onSelect: (index: number) => void;
  parcel: string; rackImage?: string;
}) {
  return (
    <div className="stage-strip" role="group" aria-label={`${steps.length} 个物流环节`}
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, i) => {
        const reached = step.done;
        const current = step.current && !step.done;
        const status = stepState(step);
        const image = step.id === 'receive' ? parcel : step.id === 'shelve' && rackImage ? rackImage : stageImages[step.id];
        const time = step.time ? (!step.done && !step.current ? '计划 ' : '') + step.time : '待安排';
        return (
          <button key={step.id} type="button" aria-pressed={selected === i} onClick={() => onSelect(i)}
            aria-label={stageNames[step.id] + '，' + status + '，' + time}
            className={'trace-stage ' + step.id + (reached ? ' reached' : '') + (current ? ' current' : '')}>
            <span className="stage-image">
              {step.id === 'load' ? <LoadingDiagram snapshot={snapshot} box={box} />
                : step.id === 'transit' || step.id === 'unload' || step.id === 'sign'
                  ? <DeliveryStageArt stage={step.id} /> : <img src={image} alt="" draggable={false} />}
            </span>
            <span className="stage-track">
              <span className="stage-marker">{reached ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
            </span>
            <strong>{stageNames[step.id]}</strong>
            <small className="tabular">{time}</small>
          </button>
        );
      })}
    </div>
  );
}

function LinkedObjects({ box, onGo, snapshot, time, onCold }: { box: CargoBox } & Pick<Props, 'onGo' | 'snapshot' | 'time' | 'onCold'>) {
  const unit = snapshot.units.find(item => item.linkedBoxId === box.id);
  const truck = snapshot.trucks.find(item => item.id === box.truckId);
  const unloaded = truck?.slots.find(slot => slot.boxId === box.id)?.unloaded;
  const source = jobFor(box.id)?.box ?? box;
  const rack = snapshot.racks.find(item => item.id === source.rackId);
  const leftBay = !box.bayCode || rack?.bays.find(bay => bay.bayCode === box.bayCode)?.outgoing;
  const cold = time !== undefined && hasColdLogger(box.id, truck?.id);
  return (
    <div className="trace-links">
      {cold && onCold && <button type="button" onClick={() => onCold(coldTimes.start)}>
        <Snowflake size={14} />冷库 {coldSource}<ArrowUpRight size={12} />
      </button>}
      {rack && <button type="button" onClick={() => onGo({ view: 'rack', id: rack.id, position: source.bayCode })}>
        <Boxes size={14} />{cold && time < coldTimes.staged ? '预定' : leftBay ? '来源' : '库位'} {source.bayCode}<ArrowUpRight size={12} />
      </button>}
      {unit && <button type="button" onClick={() => onGo({ view: 'agv', id: unit.id })}>
        <Bot size={14} />{unit.code}<ArrowUpRight size={12} />
      </button>}
      {truck && <button type="button" onClick={() => onGo({ view: 'truck', id: truck.id, position: box.truckSlotLabel })}>
        <Truck size={14} />{truck.code} · {unloaded ? '原位 ' : ''}{box.truckSlotLabel} · {truck.statusLabel}<ArrowUpRight size={12} />
      </button>}
    </div>
  );
}

export function TraceView({ snapshot, onLocate, onWork, onTransport, onCold, time, dateStr, boxId, state, onStart, events, onUpdate, onGo, backTitle, onBack }: Props) {
  const { items, open } = useContext(IssueContext);
  const box = snapshot.boxes.find(item => item.id === boxId) ?? snapshot.boxes[0];
  const truck = snapshot.trucks.find(t => t.id === box.truckId);
  const trip = roadTrip(truck);
  const steps = box.flow;
  const current = steps.findIndex(step => step.current);
  const latest = current >= 0 ? current : Math.max(0, steps.filter(step => step.done).length - 1);
  const requested = steps.findIndex(step => step.id === state.stage);
  const index = requested < 0 ? latest : requested;
  const step = steps[index];
  const finished = steps.filter(s => s.done).length;
  const rackImage = snapshot.racks.find(r => r.id === (jobFor(box.id)?.box ?? box).rackId)?.image;
  const related = items.filter(issue => issue.targets.some(target => target.id === box.id));
  const changes = events.filter(event => related.some(issue => issue.id === event.issueId));
  const cold = time !== undefined && hasColdLogger(box.id, truck?.id);
  const measurements = cold ? coldHistoryAt(time) : [];
  const openMeasurement = onTransport && ((at: number) => onTransport(coldTruckId, at, box.id));
  // Both clocks are on the same business day. Stable sorting keeps same-second
  // edits in descending sequence order and equal-minute stages in reverse flow order.
  const history = [...changes, ...measurements, ...steps.slice(0, latest + 1).reverse()]
    .sort((a, b) => b.time.localeCompare(a.time));
  const pending = !step.done && !step.current;
  const select = (i: number) => onUpdate({ ...state, stage: steps[i].id });

  return (
    <section className="detail-page view-enter trace-page shipment-page" aria-label="物流全链路追踪">
      <header className="detail-header">
        <div className="detail-title-group">
          <button className="back-btn" type="button" onClick={onBack} title={backTitle}><ArrowLeft size={16} /></button>
          <h1 className="detail-title">物流全链路追踪</h1>
          <span className="trace-date">{dateStr} · 演示数据</span>
        </div>
        <div className="journey-actions">
          <button type="button" className="btn-ghost" onClick={onWork}><Boxes size={14}/>场内交接 {snapshot.work.filter(w=>w.done).length}/{snapshot.work.length}</button>
          {!trip && <button type="button" className="btn-primary" onClick={onLocate}><MapPin size={14}/>三维追踪 {box.code}</button>}
          <MapLink truck={truck} boxId={box.id} open={onTransport} primary={!!trip} />
          <button type="button" className="btn-ghost trace-play" onClick={onStart}>
          <Play size={14} fill="currentColor" />回放已发运样例
          </button>
        </div>
      </header>
      <div className="trace-layout">
        <ShipmentList snapshot={snapshot} boxId={box.id} state={state} onUpdate={onUpdate} />
        <div className="trace-main">
          <section className="glass-card journey-card">
            <div className="journey-meta">
              <div>
                <div className="journey-identity">
                  <h2>{box.code} · {box.name}</h2>
                  <span className={`status-badge ${trip?.receipt ? 'active' : 'loading'}`}>{cargoPhase(box)}</span>
                </div>
                <p>订单 {box.orderNo}　·　{box.weightKg} kg{trip && <>　·　{box.locationLabel}</>}</p>
              </div>
              <div className="journey-actions">
                <IssueLink objectId={box.id} />
                <button className="btn-ghost" type="button" onClick={() => onGo({ view: 'box', id: box.id })}>货箱详情 <ArrowUpRight size={14} /></button>

              </div>
            </div>
            <StageStrip snapshot={snapshot} box={box} steps={steps} selected={index} onSelect={select} parcel={box.image} rackImage={rackImage} />
            <div className="stage-legend">
              <span className="trace-progress">已完成 <strong>{finished} / {steps.length}</strong> 个环节</span>
              <div><span>已完成</span><span>进行中</span><span>未完成</span></div>
              {state.stage && <button type="button" onClick={() => onUpdate({ ...state, stage: undefined })}>回到当前环节</button>}
            </div>
          </section>

          <div className="trace-bottom">
            <section className="glass-card trace-info" aria-live="polite">
              <div className="trace-panel-head">
                <h2><Route size={16} />环节详情</h2>
                <span className="trace-position tabular">{String(index + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}</span>
              </div>
              <div className="trace-headline">
                <strong>{stageNames[step.id]}</strong>
                <span className={'status-badge ' + (step.done ? 'active' : pending ? 'ready' : 'loading')}>{stepState(step)}</span>
              </div>
              {step.id === 'sign' && trip?.receipt ? (
                <p className="trace-receipt">电子回单 <b>{trip.receipt.id}</b> · 整车实收 {trip.receipt.count} 箱</p>
              ) : <p className="trace-description">{step.node}</p>}
              {cold && <ColdInfo time={time} compact onSeek={openMeasurement} />}
              <div className="stage-details">
                <div><span><Clock3 size={13} />{pending ? '计划时间' : step.done ? '完成时间' : '开始时间'}</span><b>{step.time || '待安排'}</b></div>
                <div><span><MapPin size={13} />{step.id === 'dispatch' ? '目的地' : '作业位置'}</span><b>{step.place}</b></div>
                <div><span><UserRound size={13} />{step.id === 'sign' ? '签收人' : '执行人 / 设备'}</span><b>{step.operator}</b></div>
              </div>
              {truck && step.id === 'unload' && <UnloadReplay truck={truck} boxId={box.id} open={onTransport} />}
              <LinkedObjects snapshot={snapshot} box={box} onGo={onGo} time={time} onCold={onCold} />
            </section>
            <section className="glass-card trace-log">
              <div className="trace-panel-head">
                <h2><ClipboardList size={16} />作业记录</h2>
                <span>最新在前</span>
              </div>
              <div className="trace-events" key={box.code + '-' + latest + '-' + (changes[0]?.id ?? '') + '-' + measurements.length}>
                {history.map(event => 'temperature' in event ? (
                  <button key={event.id} type="button" disabled={event.at < 0 ? !onCold : !openMeasurement}
                    onClick={() => (event.at < 0 ? onCold : openMeasurement)?.(event.at)}
                    title={event.title + (event.at < 0 ? ' · 三维回看' : ' · 在地图中回看')}
                    className={'trace-event temperature' + (event.at < 0 || event.id === 'cold-clear' ? ' cleared' : '')}>
                    <time>{event.time}</time><b>{event.at < 0 ? '冷库' : '温控'}</b>
                    <span>{event.temperature.toFixed(1)} ℃ · {event.title}</span><ArrowUpRight size={13} />
                  </button>
                ) : 'kind' in event ? (
                  <button key={event.id} type="button" onClick={() => open(event.issueId)} className="trace-event operation">
                    <time>{event.time.slice(0, 5)}</time><b>调度</b><span>{event.title}</span><ArrowUpRight size={13} />
                  </button>
                ) : (
                  <button key={event.id} type="button" onClick={() => onUpdate({ ...state, stage: event.id })}
                    className={'trace-event' + (event === step ? ' selected' : '')}>
                    <time>{event.time}</time><b>{stageNames[event.id]}</b><span>{event.node}</span><ChevronRight size={14} />
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}
