import { qualityAt } from '../hub/quality';
import { checkInAt } from '../hub/dispatch';
import { replayTruck, slotCode } from '../replay/projection';
import { coldBoxId, coldTruckId } from '../hub/coldChain';
import { ColdInfo } from './ColdInfo';
import { IssueLink } from './IssueCenter';
import { useSlideTransition } from '../hooks/useSlideTransition';
import {
  ArrowLeft,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock3,
  Crosshair,
  Eye,
  Gauge,
  Layers,
  ListOrdered,
  Milestone,
  MapPin,
  Package,
  Route,
  Truck,
} from 'lucide-react';
import { TRUCK_INTERIOR_RECT } from '../data/mockData';
import { cargoPhase } from '../data/journey';
import type { CargoBox, TruckSlot, TruckUnit } from '../types';
import { DeliveryInfo, km, MapLink, roadTrip, UnloadReplay, type OpenTransport } from './DeliveryInfo';
import './truckYard.css';

interface TruckDetailViewProps {
  time?: number;
  onLocate?: () => void;
  onSeek?: (at: number) => void;
  onSite?: (area:'quality'|'gate',at:number)=>void;
  onYard?: (truckId: string, at?: number) => void;
  onTransport?: OpenTransport;
  boxes: CargoBox[];
  trucks: TruckUnit[];
  selectedTruckId: string;
  onSelectTruck: (truckId: string) => void;
  onBack: () => void;
  backTitle: string;
  selectedSlotId?: string;
  onSelectSlot: (id: string) => void;
  checkedTasks: Record<string, boolean>;
  onCheck: (id: string, checked: boolean) => void;
  showCutaway: boolean;
  onToggleCutaway: () => void;
  onTrace: (boxId: string) => void;
  onOpenBox: (boxId: string) => void;
}

const stageNames = { active: '进行中', done: '已完成', pending: '未开始' };
const gears = { P: '驻车', D: '前进', R: '倒车' };
const status = (s: TruckSlot) => ({ reserved: '待装', priority: '加急', loaded: '已装', empty: '空位' }[s.state]);
const kg = (n: number) => n.toLocaleString('en-US') + ' kg';

function YardProgress({ truck, jump }: { truck: TruckUnit; jump?: (key: string, at: number) => void }) {
  const { yard } = truck;
  if (!yard) return null;
  const trip = roadTrip(truck);
  const { queue, gear, departed } = yard;
  const steps = trip?.steps ?? yard.steps;
  const arrived = trip && trip.phase !== 'enroute';
  const completed = steps.filter(step => step.state === 'done').length;
  const reached = (key: string) => steps.some(step => step.key === key && step.state !== 'pending');
  const queueLabel = queue > 0 ? `第 ${queue} 位` : departed ? '已离场'
    : reached('start') ? '已放行' : yard.atDock ? '已靠泊' : reached('call') ? '已叫号' : '未排队';
  return (
    <section className="yard-progress" aria-label={trip ? '运输进度' : '园区作业进度'}>
      <div className="yard-readings">
        <div>
          <span><Gauge size={13} />当前车速</span>
          <strong className="tabular">
            {(trip?.speedKmh ?? yard.speedKmh).toFixed(1)} <small>km/h</small>
            {!trip && <em title={gears[gear]}>{gear}</em>}
          </strong>
        </div>
        <div>
          <span><MapPin size={13} />当前位置</span>
          <strong>{arrived ? truck.destination : trip?.road ?? yard.location}</strong>
        </div>
        <div>
          {trip ? <>
            <span><Milestone size={13} />已行驶</span>
            <strong className="tabular">{km(trip.distanceKm)}</strong>
          </> : <>
            <span><ListOrdered size={13} />排队叫号</span>
            <strong>{queueLabel}</strong>
          </>}
        </div>
        <div>
          {arrived ? <>
            <span><Clock3 size={13} />{trip.receipt ? '签收时间' : '到站时间'}</span>
            <strong>{trip.receipt?.time ?? trip.steps.find(s => s.key === 'arrive')?.time}</strong>
          </> : <>
            <span><Route size={13} />目的站点</span>
            <strong>{truck.destination}</strong>
          </>}
        </div>
      </div>
      <div className="yard-caption">
        <strong>{trip ? '运输节点' : '园区作业'}</strong>
        <span>{trip ? (arrived ? `已卸 ${trip.unloaded} / ${trip.manifest.length} 箱`
          : `剩余 ${km(trip.remainingKm)} · 预计 ${trip.eta} 到达`) : yard.detail}</span>
        <small className="tabular">已完成 {completed} / {steps.length} 个节点</small>
      </div>
      <div className="yard-steps">
        {steps.map(({ key, time, at, state, label }) => (
          <button key={key} type="button" className={state} disabled={!jump}
            aria-current={state === 'active' ? 'step' : undefined}
            aria-label={`${label} ${time} · ${stageNames[state]}${jump ? '，跳转至该节点' : ''}`}
            title={jump ? `跳转至 ${time} · ${label} 并暂停仿真` : label}
            onClick={() => jump?.(key, at)}>
            <i />
            <b>{label}</b>
            <time className="tabular">{trip&&key==='transit'?km(trip.totalKm):time}</time>
          </button>
        ))}
      </div>
    </section>
  );
}

export function TruckDetailView({
  trucks,
  selectedTruckId,
  onSelectTruck,
  onBack, backTitle, selectedSlotId, onSelectSlot, checkedTasks, onCheck,
  showCutaway, onToggleCutaway, onOpenBox, onTrace, onLocate,
  onYard, onSeek, onSite, boxes, onTransport, time,
}: TruckDetailViewProps) {
  const [transition, setTransition] = useSlideTransition<TruckUnit>();

  const currentIdx = Math.max(0, trucks.findIndex((t) => t.id === selectedTruckId));
  const truck = trucks[currentIdx];
  const historical = truck.id === replayTruck;

  const handleSwitch = (targetId: string) => {
    if (targetId === truck.id) return;
    const nextIdx = trucks.findIndex((t) => t.id === targetId);
    const dir = nextIdx > currentIdx ? 'next' : 'prev';
    setTransition({ prev: truck, dir });
    onSelectTruck(targetId);
  };

  const { yard } = truck;
  const trip = roadTrip(truck);
  const start = yard?.steps.find(s => s.key === 'start');
  const returns = yard?.returnLoad;
  const qc=returns && time!==undefined ? qualityAt(time):undefined;
  const gate=returns && time!==undefined ? checkInAt(time):undefined;
  const selectedSlot = truck.slots.find((s) => s.id === selectedSlotId);
  const reservedCount = truck.slots.filter(slot => slot.state === 'reserved').length;
  // Returnable equipment occupies physical space, but has no outbound box or weight.
  const occupiedReturn = returns && !returns.unloaded ? returns.slot : undefined;
  const vacant = truck.slots.filter(s => s.state === 'empty' && s.id !== occupiedReturn).length;
  const transfers = yard?.steps.flatMap(step => {
    const returning = step.key === 'rt-03';
    const slot = truck.slots.find(s => returning ? s.id === returns?.slot : s.boxId === step.key);
    return slot ? [{ step, slot, box: boxes.find(b => b.id === slot.boxId) }] : [];
  }) ?? [];
  const defaultSlot = historical ? slotCode : trip
    ? trip.currentBoxId && truck.slots.find(s => s.boxId === trip.currentBoxId)?.id : returns?.slot;
  const activeSlot = selectedSlot ?? truck.slots.find(s => s.id === defaultSlot)
    ?? truck.slots.find(s => s.state === 'reserved')
    ?? truck.slots.find(s => s.state === 'priority')
    ?? truck.slots.find(s => s.boxId) ?? truck.slots[0];
  const activeBox = boxes.find(b => b.id === activeSlot.boxId);
  const activeReturn = activeSlot.id === returns?.slot ? returns : undefined;
  const selectTransfer = (slot: TruckSlot) => {
    onSelectSlot(slot.id);
    if (!showCutaway) onToggleCutaway();
  };
  const jump = onSeek && ((key: string, at: number) => {
    const transfer = transfers.find(item => item.step.key === key);
    if (transfer) selectTransfer(transfer.slot);
    onSeek(at);
  });

  const renderTruckFrame = (unit: TruckUnit, interactive: boolean) => (
    <div className={`truck-frame ${showCutaway ? '' : 'exterior'}`}>
      <img
        className="truck-img"
        src={showCutaway ? unit.cutoutImage : unit.sideImage}
        alt={`${unit.code} ${showCutaway ? '集装箱剖面图' : '卡车外观侧面图'}`}
        draggable={false}
      />
      {showCutaway && (
        <div
          className="cargo-grid-overlay"
          style={{
            left: `${TRUCK_INTERIOR_RECT.left}%`,
            top: `${TRUCK_INTERIOR_RECT.top}%`,
            width: `${TRUCK_INTERIOR_RECT.width}%`,
            height: `${TRUCK_INTERIOR_RECT.height}%`,
          }}
        >
          {unit.slots.map((slot) => {
            const load = unit.yard?.returnLoad;
            const returning = load?.slot === slot.id && !load.unloaded;
            const unloading = slot.boxId && slot.boxId === unit.transport?.currentBoxId;
            const description = returning ? 'RT-03 · 返空器具 · 不计入出库'
              : slot.unloaded ? `空位 · ${slot.boxId?.toUpperCase()} 已卸货，可查看原运单`
              : slot.state === 'empty' ? '空位' : `${status(slot)} · ${slot.sku} · ${kg(slot.weightKg)}`;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={!interactive}
                aria-pressed={interactive && activeSlot.id === slot.id}
                aria-label={`${slot.label} · ${description}`}
                className={`cargo-cell ${returning ? 'returning' : slot.state} ${slot.unloaded ? 'released' : unloading ? 'unloading' : ''} ${
                  interactive && activeSlot.id === slot.id ? 'selected' : ''
                }`}
                onClick={() => onSelectSlot(slot.id)}
                title={`${slot.label} · ${description}`}
              >
                <span className="cell-top">
                  <span>{slot.label.split('-')[1]}</span>
                  {returning && <span>返空</span>}
                  {slot.unloaded ? <span>已卸</span> : unloading ? <span>卸货</span>
                    : slot.state !== 'empty' && <span className="tabular">{slot.state === 'reserved' ? '待装' : slot.weightKg + 'kg'}</span>}
                </span>
                <span className="cell-main">
                  {returning ? 'RT-03' : slot.state === 'empty' ? '空位' : slot.sku?.replace('SKU-', '')}
                </span>
                <span className="cell-sub">
                  {returning ? '返空器具' : slot.unloaded ? slot.boxId?.toUpperCase()
                    : slot.state === 'priority' ? '加急 · ' + slot.destination : slot.destination}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <section className="detail-page view-enter truck-detail" aria-label="运输车辆详情">
      <div className="detail-header stagger-in">
        <div className="detail-title-group">
          <button type="button" className="back-btn" onClick={onBack} title={backTitle} aria-label={backTitle}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="yard-heading">
              <h1 className="detail-title">
                {truck.code} · {truck.plate}
              </h1>
              <span className={`status-badge ${truck.statusTone}`}>{truck.statusLabel}</span>
              <IssueLink objectId={truck.id} />
            </div>
            <p className="detail-subtitle">
              {trip ? truck.destination : truck.dockLabel} · {truck.vehicleModel} · 驾驶员 {truck.driver} · {historical ? '历史回放' : '演示数据'}
            </p>
          </div>
        </div>

        <div className="yard-controls">
          <div className="switcher-pills">
            {trucks.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`switcher-pill ${t.id === truck.id ? 'active' : ''}`}
                aria-pressed={t.id === truck.id}
                onClick={() => handleSwitch(t.id)}
              >
                {t.code}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`btn-ghost ${showCutaway ? 'active' : ''}`}
            onClick={onToggleCutaway}
          >
            {showCutaway ? <Layers size={13} /> : <Eye size={13} />}
            {showCutaway ? '切换外观图' : '切换剖面装载图'}
          </button>
          {yard && onYard ? (
            <button type="button" className={trip ? 'btn-ghost' : 'btn-primary'}
              onClick={() => trip && start ? onYard(truck.id, start.at) : onYard(truck.id)}>
              <Box size={15} />{trip ? '回看发车' : '园区 3D'}
            </button>
          ) : onLocate && (
            <button type="button" className="btn-ghost" onClick={onLocate}><MapPin size={14}/>三维定位</button>
          )}
          <MapLink truck={truck} boxId={selectedSlot?.boxId} open={onTransport} primary={!!trip} />
        </div>
      </div>

      <div className="truck-body">
        {/* Main Subject Stage (always below side panel z-index) */}
        <div className="truck-stage-card stagger-in" style={{ ['--delay' as string]: '70ms' }}>
          {yard ? <YardProgress truck={truck} jump={jump} /> : (
            <div className="truck-kpi-inline">
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">已装重量</span>
                <span className="truck-kpi-val tabular">{kg(truck.loadedKg)}</span>
              </div>
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">已装 / 总位</span>
                <span className="truck-kpi-val tabular">{truck.palletCount} / {truck.maxPallets} 位</span>
              </div>
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">目的站点</span>
                <span className="truck-kpi-val">{truck.destination}</span>
              </div>
            </div>
          )}
          <div className="truck-canvas-wrap">
            <div className="slide-stage">
              {transition && (
                <div
                  key={`prev-${transition.prev.id}`}
                  className={`slide-item ${transition.dir === 'next' ? 'slide-out-left' : 'slide-out-right'}`}
                >
                  {renderTruckFrame(transition.prev, false)}
                </div>
              )}
              <div
                key={`curr-${truck.id}`}
                className={`slide-item ${
                  transition ? (transition.dir === 'next' ? 'slide-in-right' : 'slide-in-left') : ''
                }`}
              >
                {renderTruckFrame(truck, true)}
              </div>
            </div>
          </div>

          <div className="glass-card-strong selected-slot">
            <strong>{activeSlot.unloaded ? '原位 ' : ''}{activeSlot.label}</strong>
            <div className="yard-item">
              {activeReturn ? (
                <>
                  <b>RT-03 · 返空器具 · {activeReturn.unloaded ? '已卸下' : '在车'}</b>
                  <span>{activeReturn.holder} · {activeReturn.phase} · 不计入出库</span>
                </>
              ) : activeBox ? (
                <>
                  <b>{activeBox.code} · {cargoPhase(activeBox)} · {kg(activeBox.weightKg)}</b>
                  <span>{activeBox.sku} · {activeBox.orderNo}</span>
                </>
              ) : <b>空位</b>}
            </div>
            {selectedSlot && onLocate && !trip && (
              <button type="button" className="btn-ghost" onClick={onLocate}
                title={`三维定位 ${selectedSlot.label}`} aria-label={`三维定位 ${selectedSlot.label}`}>
                <Crosshair size={14} />定位车位
              </button>
            )}
            {activeSlot.unloaded && trip && onSeek && (
              <button type="button" className="btn-ghost" onClick={() => {
                selectTransfer(activeSlot);
                onSeek(trip.departureAt);
              }}>回看装载</button>
            )}
            {activeBox && (
              <>
                <UnloadReplay truck={truck} boxId={activeBox.id} open={onTransport} />
                <button type="button" className="btn-primary" onClick={() => onOpenBox(activeBox.id)}>
                  货箱详情 <ArrowUpRight size={12} />
                </button>
                <button type="button" className="btn-ghost" onClick={() => onTrace(activeBox.id)}>全链路</button>
              </>
            )}
          </div>
          <div className="demo-footnote">
            <span>{!showCutaway ? '切换到剖面图可查看每个装载位。' : trip?.unloaded
              ? '已卸货位保留原运单，点击可查看货箱和签收记录。' : '蓝框为选中位，橙色为加急。待装货物不计入已装重量。'}</span>
            <span>{trip ? `已卸 ${trip.unloaded}` : `待装 ${reservedCount}`} 位 · 空余 {vacant} 位 · {truck.fuelOrRange}</span>
          </div>
        </div>

        <div className="truck-selector-strip stagger-in" style={{ ['--delay' as string]: '130ms' }}>
          {trucks.map(t => (
            <button key={t.id} type="button" className={`truck-mini-card ${t.id === truck.id ? 'active' : ''}`}
              aria-pressed={t.id === truck.id} onClick={() => handleSwitch(t.id)}>
              <img className="truck-mini-thumb" src={t.sideImage} alt="" />
              <div className="yard-mini">
                <div><strong>{t.code}</strong><span>{t.yard?.phase ?? t.statusLabel}</span></div>
                <div><span>{roadTrip(t) ? t.destination : t.plate + ' · ' + t.dockLabel}</span><b>{t.loadRate}%</b></div>
                <div className="online-bar-track">
                  <div className="online-bar-fill" style={{ width: `${t.loadRate}%` }} />
                </div>
              </div>
            </button>
          ))}
        </div>

        <aside className="glass-card truck-side-panel stagger-in" style={{ ['--delay' as string]: '160ms' }}>
          <section>
            <div className="panel-section-title">
              <span><Truck size={15} />{trip ? '当前载重' : '出库装载'}</span>
              <span className="yard-weight tabular">{kg(truck.loadedKg)} / {truck.capacityKg / 1000} t <b>{truck.loadRate}%</b></span>
            </div>
            <div className="online-bar-track" role="meter" aria-label="核载使用率" aria-valuenow={truck.loadRate}
              aria-valuemin={0} aria-valuemax={100}>
              <div className="online-bar-fill" style={{ width: `${truck.loadRate}%` }} />
            </div>
            <div className="yard-specs tabular">
              <div>{trip ? '在车 / 总位' : '已装 / 总位'}<b>{truck.palletCount} / {truck.maxPallets}</b></div>
              <div>路线里程<b>{km(truck.transport?.totalKm ?? truck.mileageKm)}</b></div>
              {trip ? <div>发运箱数<b>{trip.manifest.length} 箱</b></div>
                : <div>预计到达<b>{truck.eta.replace('预计 ', '').replace(' 抵达', '')}</b></div>}
            </div>
          </section>

          {time !== undefined && truck.id === coldTruckId && truck.transport?.manifest.includes(coldBoxId) &&
            <ColdInfo time={time} onSeek={jump && (at => jump(coldBoxId, at))} onTrace={onTrace} compact />}
          {qc && gate && onSite && time!==undefined && <section>
            <div className="panel-section-title"><span><Package size={14}/>退货交接</span>
              <span className="card-tag">独立于出库</span></div>
            <div className="yard-transfer">
              <button type="button" onClick={()=>onSite('gate',2.1)}>
                <b>东门 · WB-01</b><strong>{gate.grossKg?kg(gate.grossKg):gate.phase}</strong>
                <span>入园模拟磅单 · 回看称重</span>
              </button>
            </div>
            <div className="yard-transfer">
              <button type="button" onClick={()=>onSite('quality',Math.min(104,Math.max(time,76)))}>
                <b>退货质检中心</b><strong>{qc.phase}</strong>
                <span>已接收 {qc.received} 件 · 回库 {qc.restocked} 件 · 隔离 {qc.isolated} 件</span>
              </button>
            </div>
          </section>}
          {trip && <DeliveryInfo truck={truck} />}
          {transfers.length > 0 && (
            <section>
              <div className="panel-section-title">
                <span><Package size={14} />{trip ? '园区作业回看' : '本次装卸'}</span>
                <span className="card-tag">{returns ? '返空器具不计入出库' : '装车 ' + transfers.length + ' 箱'}</span>
              </div>
              {transfers.map(({ step, slot, box }) => (
                <div className="yard-transfer" key={step.key}>
                  <button type="button" aria-pressed={slot.id === activeSlot.id}
                    onClick={() => selectTransfer(slot)}>
                    <b>{box?.code ?? 'RT-03'} · {slot.label}</b>
                    <strong>{box ? cargoPhase(box) : returns?.phase}</strong>
                    <span>{box ? (slot.state === 'reserved' ? box.locationLabel : box.orderNo + ' · ' + kg(box.weightKg))
                      : '返空器具 · ' + returns?.holder}</span>
                  </button>
                  {onYard && (
                    <button type="button" className="yard-watch"
                      aria-label={`三维查看 ${step.key.toUpperCase()} ${box ? '装车' : '卸货'}`}
                      title={`${step.time} · 三维查看${box ? '装车' : '卸货'}`}
                      onClick={() => onYard(truck.id, step.at)}>
                      <Box size={14} /> 3D
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}

          <section>
            <div className="panel-section-title">
              <span><Route size={14} />运输路线</span>
            </div>
            <div className="route-stepper">
              {truck.route.map(stop => (
                <div key={stop.id} className={`route-step ${stop.status}`}
                  aria-current={stop.status === 'active' ? 'step' : undefined}>
                  <span className={`route-dot ${stop.status}`} />
                  <span>{stop.place}</span>
                  <time className="tabular">{stop.time}</time>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="panel-section-title">
              <span><ClipboardCheck size={14} />作业核对清单</span>
              <span className="card-tag">{historical ? '跟随回放' : '人工确认'}</span>
            </div>
            <div className="yard-tasks">
              {truck.tasks.map((tk) => {
                const taskId = truck.id + '/' + tk.id;
                const isDone = checkedTasks[taskId] ?? tk.done;
                return (
                  <button
                    key={tk.id}
                    type="button"
                    className="task-row"
                    disabled={historical}
                    aria-pressed={isDone}
                    onClick={() => onCheck(taskId, !isDone)}
                  >
                    {isDone ? <CheckCircle2 size={15} color="#059669" /> : <Circle size={15} color="#94a3b8" />}
                    <span><b>{tk.title}</b>
                      <small>{tk.time} · {isDone && !tk.done ? '已确认' : tk.note}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
