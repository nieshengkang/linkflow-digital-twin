import { replayTruck, slotCode } from '../replay/projection';
import { IssueLink } from './IssueCenter';
import { useSlideTransition } from '../hooks/useSlideTransition';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Eye,
  Layers,
  MapPin,
  Package,
  Truck,
} from 'lucide-react';
import { TRUCK_INTERIOR_RECT } from '../data/mockData';
import { TruckSlot, TruckUnit } from '../types';

interface TruckDetailViewProps {
  onLocate?: () => void;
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

export function TruckDetailView({
  trucks,
  selectedTruckId,
  onSelectTruck,
  onBack, backTitle, selectedSlotId, onSelectSlot, checkedTasks, onCheck,
  showCutaway, onToggleCutaway, onOpenBox, onTrace, onLocate,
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

  const selectedSlot: TruckSlot | undefined = truck.slots.find((s) => s.id === selectedSlotId);
  const reservedCount = truck.slots.filter(slot => slot.state === 'reserved').length;
  const activeSlot = selectedSlot ?? (historical ? truck.slots.find(s => s.id === slotCode) : undefined)
    ?? truck.slots.find(s => s.state === 'reserved')
    ?? truck.slots.find(s => s.state === 'priority') ?? truck.slots[0];
  const status = (s: TruckSlot) => ({ reserved: '待装', priority: '加急', loaded: '已装', empty: '空位' }[s.state]);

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
          {unit.slots.map((slot) => (
            <button
              key={slot.id}
              type="button"
              disabled={!interactive}
              aria-pressed={interactive && activeSlot.id === slot.id}
              aria-label={`${slot.label} ${status(slot)} ${slot.sku ?? ''}`}
              className={`cargo-cell ${slot.state} ${
                interactive && activeSlot?.id === slot.id ? 'selected' : ''
              }`}
              onClick={() => {
                onSelectSlot(slot.id);
              }}
              title={
                slot.state === 'empty'
                  ? `${slot.label} · 空载位`
                  : `${slot.label} · ${status(slot)} · ${slot.sku} · ${slot.weightKg} kg`
              }
            >
              <span className="cell-top">
                <span>{slot.label.split('-')[1]}</span>
                {slot.state !== 'empty' && <span className="tabular">{slot.state === 'reserved' ? '待装' : slot.weightKg + 'kg'}</span>}
              </span>
              <span className="cell-main">
                {slot.state === 'empty' ? '空位' : slot.sku?.replace('SKU-', '')}
              </span>
              <span className="cell-sub">
                {slot.state === 'empty' ? '可分配' : slot.state === 'priority' ? '加急 · ' + slot.destination : slot.destination}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <section className="detail-page view-enter" aria-label="运输车辆详情">
      <div className="detail-header stagger-in">
        <div className="detail-title-group">
          <button type="button" className="back-btn" onClick={onBack} title={backTitle}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 className="detail-title">
                {truck.code} · {truck.plate}
              </h1>
              <span className={`status-badge ${truck.statusTone}`}>{truck.statusLabel}</span>
              <IssueLink objectId={truck.id} />
            </div>
            <p className="detail-subtitle">
              {truck.dockLabel} · {truck.vehicleModel} · 驾驶员 {truck.driver} · 演示数据
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {onLocate && <button className="btn-ghost hub-locate" onClick={onLocate}><MapPin size={14}/>三维定位</button>}
          <div className="switcher-pills">
            {trucks.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`switcher-pill ${t.id === truck.id ? 'active' : ''}`}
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
        </div>
      </div>

      <div className="truck-body">
        {/* Main Subject Stage (always below side panel z-index) */}
        <div className="truck-stage-card stagger-in" style={{ ['--delay' as string]: '70ms' }}>
          <div className="truck-stage-metrics">
            <div className="truck-kpi-inline">
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">已装重量</span>
                <span className="truck-kpi-val tabular">
                  {truck.loadedKg.toLocaleString('en-US')} kg
                  <span className="trend-pill">{truck.loadRate}%</span>
                </span>
              </div>
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">已装 / 总位</span>
                <span className="truck-kpi-val tabular">
                  {truck.palletCount} / {truck.maxPallets} 位
                </span>
              </div>
              <div className="truck-kpi-item">
                <span className="truck-kpi-label">目的站点</span>
                <span className="truck-kpi-val" style={{ fontSize: 16 }}>
                  {truck.destination}
                </span>
              </div>
            </div>

            {activeSlot && (
              <div
                className="glass-card-strong selected-slot"
                style={{ padding: '7px 12px', display: 'flex', alignItems: 'center', gap: 10, borderRadius: 12 }}
              >
                <div style={{ fontSize: 11.5, lineHeight: 1.3 }}>
                  <strong>{activeSlot.label}</strong> ·{' '}
                  {activeSlot.state === 'empty' ? '可分配' : (
                    <>
                      <strong>{activeSlot.boxId?.toUpperCase()} · {status(activeSlot)}</strong>
                      <div className="slot-meta">{activeSlot.sku} · {activeSlot.weightKg} kg</div>
                    </>
                  )}
                </div>
                {activeSlot.boxId && (
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ height: 26, padding: '0 10px', fontSize: 11 }}
                    onClick={() => onOpenBox(activeSlot.boxId!)}
                  >
                    货箱详情 <ArrowUpRight size={12} />
                  </button>
                )}
                {activeSlot.boxId && (
                  <button type="button" className="btn-ghost slot-trace" onClick={() => onTrace(activeSlot.boxId!)}>全链路</button>
                )}
              </div>
            )}
          </div>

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

          <div className="demo-footnote">
            <span>{showCutaway ? '蓝框为选中位，橙色为加急。待装货物不计入已装重量。' : '切换到剖面图可查看每个装载位。'}</span>
            <span>待装 {reservedCount} 位 · 空余 {truck.maxPallets - truck.palletCount - reservedCount} 位 · {truck.fuelOrRange}</span>
          </div>
        </div>

        {/* Bottom Truck Switcher Cards */}
        <div className="truck-selector-strip stagger-in" style={{ ['--delay' as string]: '130ms' }}>
          {trucks.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`truck-mini-card ${t.id === truck.id ? 'active' : ''}`}
              onClick={() => handleSwitch(t.id)}
            >
              <img className="truck-mini-thumb" src={t.sideImage} alt={t.code} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>{t.code}<span className="truck-mini-dock"> · {t.dockLabel}</span></strong>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#2563eb' }}>{t.loadRate}%</span>
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t.plate} → {t.destination}
                </div>
                <div className="online-bar-track" style={{ height: 4, margin: '6px 0 0' }}>
                  <div className="online-bar-fill" style={{ width: `${t.loadRate}%` }} />
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Right Info Panel (always above slide stage) */}
        <aside className="glass-card truck-side-panel stagger-in" style={{ ['--delay' as string]: '160ms' }}>
          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Truck size={14} color="#2563eb" /> 装载进度与规格
              </span>
              <span className="card-tag tabular">{truck.loadRate}%</span>
            </div>
            <div className="online-bar-track" style={{ height: 8, margin: '4px 0 8px' }}>
              <div className="online-bar-fill" style={{ width: `${truck.loadRate}%` }} />
            </div>
            <div className="spec-grid">
              <div className="spec-item">
                <div className="spec-label">载重 / 核载</div>
                <div className="spec-value tabular">
                  {historical ? truck.loadedKg + ' kg' : (truck.loadedKg / 1000).toFixed(1) + 't'} / {(truck.capacityKg / 1000).toFixed(0)}t
                </div>
              </div>
              <div className="spec-item">
                <div className="spec-label">预计里程</div>
                <div className="spec-value tabular">{truck.mileageKm} km</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">已装 / 总位</div>
                <div className="spec-value tabular">
                  {truck.palletCount} / {truck.maxPallets}
                </div>
              </div>
              <div className="spec-item">
                <div className="spec-label">预计到达</div>
                <div className="spec-value" style={{ fontSize: 12 }}>{truck.eta.replace('预计 ', '')}</div>
              </div>
            </div>
          </div>

          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={14} color="#2563eb" /> 运输路线
              </span>
            </div>
            <div className="route-stepper">
              {truck.route.map((stop) => (
                <div key={stop.id} className="route-step">
                  <span className={`route-dot ${stop.status}`} />
                  <div style={{ lineHeight: 1.35 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: stop.status === 'pending' ? '#64748b' : '#0f172a' }}>
                      {stop.place}
                    </div>
                    <div className="tabular" style={{ fontSize: 10.5, color: '#64748b' }}>{stop.time}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Package size={14} color="#2563eb" /> 装车任务清单
              </span>
              <span className="card-tag">{historical ? '跟随回放' : '点击可勾选'}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                    {isDone ? (
                      <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <Circle size={15} color="#94a3b8" style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          color: isDone ? '#64748b' : '#0f172a',
                          textDecoration: isDone ? 'line-through' : 'none',
                        }}
                      >
                        {tk.title}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748b' }}>
                        {tk.time} · {isDone && !tk.done ? '已确认' : tk.note}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
