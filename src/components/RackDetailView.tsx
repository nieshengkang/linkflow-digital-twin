import { shipmentId } from '../replay/projection';
import { archive } from '../data/journey';
import { IssueLink, IssueProgress } from './IssueCenter';
import { useState } from 'react';
import { useSlideTransition } from '../hooks/useSlideTransition';
import { ArrowLeft, Boxes, Thermometer, Droplets, MapPin } from 'lucide-react';
import { isCarried, RACK_BAY_RECTS } from '../data/mockData';
import { RackBay, RackZone, RackFilter } from '../types';

function matches(bay: RackBay, filter: RackFilter) {
  if (filter === 'all') return true;
  return filter === 'empty' ? bay.status !== 'occupied' : bay.cargoType === filter;
}

interface RackDetailViewProps {
  onLocate?: () => void;
  racks: RackZone[];
  selectedRackId: string;
  onSelectRack: (rackId: string) => void;
  onBack: () => void;
  backTitle: string;
  filter: RackFilter;
  selectedBayCode?: string;
  onFilter: (filter: RackFilter) => void;
  onSelectBay: (code: string) => void;
  onOpenBox: (boxId: string) => void;
}

export function RackDetailView({
  racks,
  selectedRackId,
  onSelectRack,
  onBack, backTitle, onOpenBox, filter, selectedBayCode, onFilter, onSelectBay, onLocate,
}: RackDetailViewProps) {
  const [preview, setHovered] = useState<{ bay: RackBay; x: number; y: number } | null>(null);
  const [transition, setTransition] = useSlideTransition<RackZone>();

  const currentIdx = Math.max(0, racks.findIndex((r) => r.id === selectedRackId));
  const rack = racks[currentIdx];

  const handleSwitch = (targetId: string) => {
    if (targetId === rack.id) return;
    const nextIdx = racks.findIndex((r) => r.id === targetId);
    const dir = nextIdx > currentIdx ? 'next' : 'prev';
    setTransition({ prev: rack, dir });
    setHovered(null);
    onSelectRack(targetId);
  };

  const hovered = preview && { ...preview, bay: rack.bays.find(b => b.id === preview.bay.id) ?? preview.bay };
  const selected = rack.bays.find(b => b.bayCode === selectedBayCode);
  const selectedEmptyBay = selected?.status === 'occupied' ? undefined : selected;
  const matchCount = rack.bays.filter(b => matches(b, filter)).length;
  const occupiedCount = rack.bays.filter((b) => b.status === 'occupied').length;
  const emptyCount = rack.bays.filter((b) => b.status === 'empty').length;
  const emptyPalletCount = rack.bays.filter((b) => b.status === 'empty-pallet').length;
  const outgoing = (b:RackBay) => onLocate ? b.outgoing : isCarried(b.boxId);
  const totalWeight = rack.bays.reduce((kg, b) => kg + (outgoing(b) ? 0 : b.weightKg ?? 0), 0);
  const utilization = Math.round((occupiedCount / rack.bays.length) * 100);

  const renderRackFrame = (zone: RackZone, interactive: boolean) => {
    const rects = RACK_BAY_RECTS[zone.id] ?? RACK_BAY_RECTS['rack-a'];
    return (
      <div className={`rack-frame ${zone.id}`}>
        <img
          className="rack-img"
          src={zone.image}
          alt={zone.name}
          draggable={false}
        />
        {zone.bays.map((bay, idx) => {
          const rect = rects[idx];
          const matchesFilter = matches(bay, filter);
          const isSelected = interactive && selectedBayCode === bay.bayCode;
          const showPreview = (button: HTMLButtonElement) => {
            const frame = button.offsetParent;
            if (!frame || !interactive || !matchesFilter) return;
            const bounds = frame.getBoundingClientRect();
            const cell = button.getBoundingClientRect();
            const right = cell.right - bounds.left + 8;
            const left = cell.left - bounds.left - 196;
            setHovered({
              bay,
              x: right + 188 <= bounds.width ? right : Math.max(0, left),
              y: Math.max(0, Math.min(bounds.height - 138, cell.top - bounds.top)),
            });
          };

          return (
            <button
              key={bay.id}
              type="button"
              disabled={!interactive || !matchesFilter}
              aria-pressed={isSelected}
              className={`rack-bay-hotspot ${bay.status} ${!matchesFilter ? 'dimmed' : filter !== 'all' ? 'match' : ''} ${isSelected ? 'selected' : ''}`}
              style={{
                left: `${rect.left}%`, top: `${rect.top}%`,
                width: `${rect.width}%`, height: `${rect.height}%`,
              }}
              onMouseEnter={event => showPreview(event.currentTarget)}
              onMouseLeave={() => setHovered(null)}
              onFocus={event => showPreview(event.currentTarget)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                setHovered(null);
                onSelectBay(bay.bayCode);
                if (bay.status === 'occupied' && bay.boxId) onOpenBox(bay.boxId);
              }}
            >
              {(bay.released || outgoing(bay)) && <span className="vacated-bay">{outgoing(bay)?'出库中':''}</span>}
              {bay.boxId === shipmentId && <img className="replay-pallet" alt={archive.code} src={archive.image} />}
              <span className="bay-code-tag">{bay.bayCode}</span>
              {bay.status === 'empty' && <span className="bay-badge empty">空库位</span>}
              {bay.status === 'empty-pallet' && <span className="bay-badge empty-pallet">空托盘位</span>}
            </button>
          );
        })}

        {interactive && hovered && (
          <div className="rack-tooltip" style={{ left: hovered.x, top: hovered.y }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <strong>{hovered.bay.bayCode}</strong>
              <span
                className={`status-badge ${hovered.bay.status === 'occupied' ? 'active' : 'empty'}`}
                style={{ height: 19, fontSize: 10, padding: '0 6px' }}
              >
                {hovered.bay.status === 'occupied'
                  ? outgoing(hovered.bay) ? '出库中' : '在库'
                  : hovered.bay.status === 'empty-pallet'
                    ? '空托盘'
                    : '空库位'}
              </span>
            </div>
            {hovered.bay.status === 'occupied' ? (
              <div style={{ color: '#475569', lineHeight: 1.55, fontSize: 11 }}>
                <div>箱号：{hovered.bay.boxId?.toUpperCase()}</div>
                <div>SKU：{hovered.bay.sku}</div>
                <div>数量：{hovered.bay.qty} {hovered.bay.unit} · {hovered.bay.weightKg} kg</div>
                <div style={{ color: '#2563eb', fontWeight: 700, marginTop: 2 }}>点击查看货箱详情 ↗</div>
              </div>
            ) : (
              <div style={{ color: '#64748b', lineHeight: 1.5, fontSize: 11 }}>
                {hovered.bay.status === 'empty-pallet'
                  ? '仅存放空蓝色托盘，等待补货装箱。'
                  : '当前库位完全空置，可用于波次入库分配。'}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="detail-page view-enter" aria-label="仓储货架详情">
      <div className="detail-header stagger-in">
        <div className="detail-title-group">
          <button type="button" className="back-btn" onClick={onBack} title={backTitle}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 className="detail-title">{rack.name}</h1>
              <span className={`status-badge ${utilization === 100 ? 'loading' : 'active'}`}>
                {rack.statusLabel}
              </span>
              <IssueLink objectId={rack.id} />
            </div>
            <p className="detail-subtitle">
              编号 {rack.code} · {rack.aisle} · {rack.subtitle} · 演示数据
            </p>
          </div>
        </div>

        {onLocate && <button className="btn-ghost hub-locate" onClick={onLocate}><MapPin size={14}/>三维定位</button>}
        <div className="switcher-pills">
          {racks.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`switcher-pill ${r.id === rack.id ? 'active' : ''}`}
              onClick={() => handleSwitch(r.id)}
            >
              {r.code.split('-')[0]}区货架
            </button>
          ))}
        </div>
      </div>

      <div className="rack-body">
        <div className="rack-stage-card stagger-in" style={{ ['--delay' as string]: '70ms' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 12 }}>
            <div className="filter-chips">
              {(
                [
                  ['all', '全部库位'],
                  ['brown-sealed', '棕色纸箱'],
                  ['white-wrapped', '缠绕膜货'],
                  ['empty', '空库位 / 空托盘'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`filter-chip ${filter === id ? 'active' : ''}`}
                  aria-pressed={filter === id}
                  onClick={() => { setHovered(null); onFilter(id); }}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="card-tag">{selected ? '已定位 ' + selected.bayCode : filter === 'all' ? '悬停预览 · 点击查看货物' : '匹配 ' + matchCount + ' 个库位'}</span>
          </div>

          <div className="rack-canvas-wrap">
            <div className="slide-stage">
              {transition && (
                <div
                  key={`prev-${transition.prev.id}`}
                  className={`slide-item ${transition.dir === 'next' ? 'slide-out-left' : 'slide-out-right'}`}
                >
                  {renderRackFrame(transition.prev, false)}
                </div>
              )}
              <div
                key={`curr-${rack.id}`}
                className={`slide-item ${
                  transition ? (transition.dir === 'next' ? 'slide-in-right' : 'slide-in-left') : ''
                }`}
              >
                {renderRackFrame(rack, true)}
              </div>
            </div>
          </div>

          <div className="demo-footnote">
            <span>{filter !== 'all' ? (matchCount ? `已突出显示 ${matchCount} 个匹配库位` : '本区暂无匹配库位，请切换区域或筛选条件') : '橙色虚线为空库位，蓝色虚线为空托盘位。'}</span>
            <span>{occupiedCount} 位占用 · {emptyCount} 位空闲 · {emptyPalletCount} 个空托盘</span>
          </div>
        </div>

        <aside className="glass-card rack-side-panel stagger-in" style={{ ['--delay' as string]: '140ms' }}>
          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Boxes size={14} color="#2563eb" /> 库位使用率看板
              </span>
              <span className="trend-pill">{rack.zoneTag}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
              <span className="kpi-big tabular" style={{ fontSize: 32 }}>
                {utilization}
                <span className="kpi-unit">%</span>
              </span>
              <span style={{ fontSize: 11.5, color: '#64748b' }}>
                {occupiedCount} / {rack.bays.length} 位占用
              </span>
            </div>
            <div className="online-bar-track" style={{ height: 8, margin: '8px 0 4px' }}>
              <div className="online-bar-fill" style={{ width: `${utilization}%` }} />
            </div>
          </div>

          <div className="stat-grid-2">
            <div className="mini-stat">
              <div className="mini-stat-label">已占库位</div>
              <div className="mini-stat-val tabular" style={{ color: '#2563eb' }}>{occupiedCount}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">完全空库位</div>
              <div className="mini-stat-val tabular" style={{ color: '#d97706' }}>{emptyCount}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">空托盘待入</div>
              <div className="mini-stat-val tabular" style={{ color: '#0284c7' }}>{emptyPalletCount}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">在库重量 (kg)</div>
              <div className="mini-stat-val tabular">{totalWeight.toLocaleString('en-US')}</div>
            </div>
          </div>

          <div className="spec-grid">
            <div className="spec-item">
              <div className="spec-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Thermometer size={11} /> 巷道温度
              </div>
              <div className="spec-value tabular">{rack.temperature}</div>
            </div>
            <div className="spec-item">
              <div className="spec-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Droplets size={11} /> 环境湿度
              </div>
              <div className="spec-value tabular">{rack.humidity}</div>
            </div>
          </div>

          {selectedEmptyBay ? (
            <div
              className="spec-item"
              style={{ borderColor: 'rgba(217, 119, 6, 0.35)', background: 'rgba(255, 251, 235, 0.85)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 12.5 }}>{selectedEmptyBay.bayCode}</strong>
                <span className="bay-badge empty">
                  {selectedEmptyBay.status === 'empty-pallet' ? '空托盘位' : '空库位'}
                </span>
              </div>
              <p style={{ fontSize: 11, color: '#78350f', marginTop: 6, lineHeight: 1.5 }}>
                {selectedEmptyBay.status === 'empty-pallet'
                  ? '该库位仅存放空托盘，等待补货。'
                  : '当前无货物占用，可承接上游传送带分拣入库任务。'}
              </p>
              <IssueProgress objectId={rack.id} position={selectedEmptyBay.bayCode} />
            </div>
          ) : (
            <div className="spec-item">
              <div className="panel-section-title" style={{ marginBottom: 6 }}>
                <span>快捷切换对比</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {racks.map((r) => {
                  const occ = r.bays.filter((b) => b.status === 'occupied').length;
                  const pct = Math.round((occ / r.bays.length) * 100);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="task-row"
                      style={{
                        borderColor: r.id === rack.id ? '#2563eb' : undefined,
                        background: r.id === rack.id ? '#ffffff' : undefined,
                      }}
                      onClick={() => handleSwitch(r.id)}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                          <span>{r.name}</span>
                          <span className="tabular" style={{ color: '#2563eb' }}>{pct}%</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>{r.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
