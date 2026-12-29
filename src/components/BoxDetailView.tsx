import { stageNames, stepState } from '../data/journey';
import { jobFor } from '../hub/plan';
import { IssueLink } from './IssueCenter';
import { useSlideTransition } from '../hooks/useSlideTransition';
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  MapPin,
  Package, Route,
  Truck,
} from 'lucide-react';
import type { AgvUnit, CargoBox, TruckUnit } from '../types';
import { FEATURED_IDS } from '../data/mockData';

interface BoxDetailViewProps {
  onLocate?: () => void;
  onTrace: (id: string) => void;
  boxes: CargoBox[];
  trucks: TruckUnit[];
  units: AgvUnit[];
  selectedBoxId: string;
  onSelectBox: (boxId: string) => void;
  onBack: () => void;
  backTitle: string;
  onOpenAgv: (id: string) => void;
  onOpenRack: (rackId: string, bay: string) => void;
  onOpenTruck: (truckId: string, slot: string) => void;
}

export function BoxDetailView({
  boxes, units, trucks,
  selectedBoxId,
  onSelectBox,
  onBack,
  backTitle,
  onTrace, onOpenAgv, onOpenRack, onLocate,
  onOpenTruck,
}: BoxDetailViewProps) {
  const [transition, setTransition] = useSlideTransition<CargoBox>();

  const currentIdx = Math.max(0, boxes.findIndex((b) => b.id === selectedBoxId));
  const box = boxes[currentIdx];
  const carrier = units.find(unit => unit.linkedBoxId === box.id);
  const { truckId, truckSlotLabel } = box;
  const yard=trucks.find(t=>t.id===truckId)?.yard;
  const { rackId, bayCode } = (onLocate && jobFor(box.id)?.box) || box;
  const featured = boxes.filter(b => FEATURED_IDS.includes(b.id));
  const thumbnails = FEATURED_IDS.includes(box.id) ? featured : [...featured.slice(0, 3), box];

  const handleSwitch = (targetId: string) => {
    if (targetId === box.id) return;
    const nextIdx = boxes.findIndex((b) => b.id === targetId);
    const dir = nextIdx > currentIdx ? 'next' : 'prev';
    setTransition({ prev: box, dir });
    onSelectBox(targetId);
  };

  return (
    <section className="detail-page view-enter" aria-label="货箱详情">
      <div className="detail-header stagger-in">
        <div className="detail-title-group">
          <button type="button" className="back-btn" onClick={onBack} title={backTitle}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 className="detail-title">
                {box.code} · {box.name}
              </h1>
              <span
                className={`status-badge ${
                  box.statusTone === 'empty'
                    ? 'empty'
                    : box.statusTone === 'transit'
                      ? 'loading'
                      : 'active'
                }`}
              >
                {box.packagingState}
              </span>
              <IssueLink objectId={box.id} />
            </div>
            <p className="detail-subtitle">
              订单 {box.orderNo} · {box.category} · 批次 {box.batchNo} · 演示数据
            </p>
          </div>
        </div>

        <div className="box-trace-actions">
          {onLocate && <button className="btn-ghost hub-locate" onClick={onLocate}><MapPin size={14}/>三维定位</button>}
          <button className="btn-primary" type="button" onClick={() => onTrace(box.id)}><Route size={14} />查看全链路</button>
          <label className="box-picker">
          <span>切换货箱</span>
          <select value={box.id} onChange={e => handleSwitch(e.target.value)} aria-label="切换货箱">
            {boxes.map(item => (
              <option key={item.id} value={item.id}>{item.code} · {item.sku}</option>
            ))}
          </select>
          </label>
        </div>
      </div>

      <div className="box-body">
        {/* Left Hero Subject Stage */}
        <div className="box-hero-card stagger-in" style={{ ['--delay' as string]: '70ms' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 12 }}>
            <span className="status-badge ready" style={{ fontSize: 11 }}>
              {box.cargoType === 'white-wrapped'
                ? '白色缠绕膜托盘货'
                : box.cargoType === 'brown-empty'
                  ? '空箱 · 敞开待检'
                  : '标准瓦楞封箱货'}
            </span>
            <span className="status-badge loading">{box.priority}</span>
          </div>

          <div className="box-visual-wrap">
            <div className="slide-stage">
              {transition && (
                <div
                  key={`prev-${transition.prev.id}`}
                  className={`slide-item ${transition.dir === 'next' ? 'slide-out-left' : 'slide-out-right'}`}
                >
                  <div className={`object-art ${transition.prev.cargoType}`}>
                    <img className="box-hero-img" src={transition.prev.image} alt={transition.prev.name} />
                  </div>
                </div>
              )}
              <div
                key={`curr-${box.id}`}
                className={`slide-item ${
                  transition ? (transition.dir === 'next' ? 'slide-in-right' : 'slide-in-left') : ''
                }`}
              >
                <div className={`object-art ${box.cargoType}`}>
                  <img className="box-hero-img" src={box.image} alt={box.name} draggable={false} />
                </div>
              </div>
            </div>
          </div>

          <div className="box-thumb-strip">
            {thumbnails.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`box-thumb-btn ${b.id === box.id ? 'active' : ''}`}
                onClick={() => handleSwitch(b.id)}
              >
                <img src={b.image} alt={b.code} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {b.code}
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {b.packagingState}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Info Panel */}
        <aside className="glass-card box-info-panel stagger-in" style={{ ['--delay' as string]: '140ms' }}>
          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Package size={14} color="#2563eb" /> 货箱核心信息
              </span>
              <span className="card-tag">SKU · {box.sku}</span>
            </div>
            <div className="spec-grid">
              <div className="spec-item">
                <div className="spec-label">关联订单编号</div>
                <div className="spec-value tabular" style={{ fontSize: 12.5 }}>{box.orderNo}</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">SKU 编码</div>
                <div className="spec-value tabular" style={{ fontSize: 12.5 }}>{box.sku}</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">装载数量</div>
                <div className="spec-value tabular">
                  {box.qty} {box.unit}
                </div>
              </div>
              <div className="spec-item">
                <div className="spec-label">单箱重量</div>
                <div className="spec-value tabular">{box.weightKg} kg</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">外廓尺寸 (L×W×H)</div>
                <div className="spec-value tabular">{box.dimensionsCm} cm</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">包装状态</div>
                <div className="spec-value">{box.packagingState}</div>
              </div>
            </div>
          </div>

          <div className="spec-item">
            <div className="spec-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <MapPin size={11} /> 当前存放位置
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 3 }}>
              {carrier && <button type="button" className="link-btn carrier-link" onClick={() => onOpenAgv(carrier.id)}>查看机器人 <ArrowUpRight size={13} /></button>}
              {box.locationLabel}
            </div>
          </div>

          <div>
            <div className="panel-section-title">
              <span>关联对象跳转</span>
            </div>
            <div className="link-cards-row">
              {truckId && truckSlotLabel && (
                <button type="button" className="relation-btn" onClick={() => onOpenTruck(truckId, truckSlotLabel)}>
                  <span>
                    <span className="relation-label"><Truck size={13} /> 关联车辆 · {yard?.phase ?? (box.flow[5].done ? '已发运' : box.flow[4].done ? '已装车' : '预留待装')}</span>
                    {truckId.toUpperCase()} · {truckSlotLabel}
                  </span>
                  <ArrowUpRight size={15} />
                </button>
              )}
              {rackId && bayCode && (
                <button type="button" className="relation-btn" onClick={() => onOpenRack(rackId, bayCode)}>
                  <span>
                    <span className="relation-label"><Boxes size={13} /> 关联货架 · {carrier || box.flow[4].current || !box.bayCode ? '出库来源' : '当前库位'}</span>
                    {rackId.slice(-1).toUpperCase()}区 · {bayCode}
                  </span>
                  <ArrowUpRight size={15} />
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="panel-section-title">
              <span>流转轨迹</span>
              <span className="card-tag">演示数据</span>
            </div>
            <div className="route-stepper">
              {box.flow.map((step) => (
                <div key={step.id} className="route-step">
                  <span className={`route-dot ${step.current ? 'active' : step.done ? 'done' : ''}`} />
                  <div style={{ lineHeight: 1.35 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: step.done ? '#0f172a' : '#64748b' }}>
                      {stageNames[step.id]} · {step.node}
                    </div>
                    <div className="tabular" style={{ fontSize: 10.5, color: '#64748b' }}>
                      {stepState(step)}{step.time && ' ' + step.time} · {step.operator}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
