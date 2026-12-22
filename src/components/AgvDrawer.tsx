import type { ReactNode } from 'react';
import { Modal } from './Modal';
import { IssueLink, IssueProgress } from './IssueCenter';
import { useSlideTransition } from '../hooks/useSlideTransition';
import {
  Activity,
  ArrowUpRight,
  BatteryCharging,
  Cpu,
  Gauge,
  HeartPulse, LocateFixed, Search,
  X,
} from 'lucide-react';
import { AgvUnit } from '../types';

interface AgvDrawerProps {
  replayControls?: ReactNode;
  onLocate?: () => void;
  selectedId: string;
  onSelect: (id: string) => void;
  units: AgvUnit[];
  liveBattery: number;
  onClose: () => void;
  onSearch: () => void;
  onTrace: (boxId: string) => void;
  onOpenBox: (boxId: string) => void;
}

export function AgvDrawer({
  selectedId, onSelect, replayControls, onLocate,
  units,
  liveBattery,
  onClose,
  onTrace, onSearch, onOpenBox,
}: AgvDrawerProps) {
  const [transition, setTransition] = useSlideTransition<AgvUnit>();

  const currentIdx = Math.max(0, units.findIndex((u) => u.id === selectedId));
  const unit = units[currentIdx];
  const battery = unit.id === 'agv-01' ? liveBattery : unit.batteryPct;

  const handleSwitch = (targetId: string) => {
    if (targetId === unit.id) return;
    const nextIdx = units.findIndex((u) => u.id === targetId);
    setTransition({ prev: unit, dir: nextIdx > currentIdx ? 'next' : 'prev' });
    onSelect(targetId);
  };

  const batteryColor =
    battery >= 65
      ? 'linear-gradient(90deg, #10b981 0%, #34d399 100%)'
      : battery >= 40
        ? 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)'
        : 'linear-gradient(90deg, #ef4444 0%, #f87171 100%)';

  return (
    <Modal className="agv-drawer" label="搬运机器人详情" onClose={onClose}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ fontSize: 16, fontWeight: 800 }}>
                {unit.code} · {unit.name}
              </h2>
              <span
                className={`status-badge ${
                  unit.status === 'running'
                    ? 'active'
                    : unit.status === 'charging'
                      ? 'empty'
                      : 'loading'
                }`}
              >
                {unit.statusLabel}
              </span>
            </div>
            <p style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
              型号 {unit.model} · 固件 {unit.firmware} · 演示数据
            </p>
          </div>
          <button type="button" className="icon-btn drawer-search" aria-label="全局搜索" onClick={onSearch}><Search size={15} /></button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭抽屉">
            <X size={16} />
          </button>
        </div>

        {/* Unit Switcher */}
        <div className="drawer-switches">
        <div className="switcher-pills" style={{ width: 'fit-content' }}>
          {units.map((u) => (
            <button
              key={u.id}
              type="button"
              className={`switcher-pill ${u.id === unit.id ? 'active' : ''}`}
              onClick={() => handleSwitch(u.id)}
            >
              {u.code}
            </button>
          ))}
        </div>

        {onLocate && <button type="button" className="locate-model" onClick={onLocate}><LocateFixed size={15}/>三维定位</button>}
        <IssueLink objectId={unit.id} />
        </div>

        {replayControls}
        {/* Visual Stage (loaded vs idle transparent cutout!) */}
        <div className="drawer-visual-box">
          <div className="slide-stage">
            {transition && (
              <div
                key={`prev-${transition.prev.id}`}
                className={`slide-item ${transition.dir === 'next' ? 'slide-out-left' : 'slide-out-right'}`}
              >
                <div className="object-art">
                  <img src={transition.prev.image} alt={transition.prev.code} />
                </div>
              </div>
            )}
            <div
              key={`curr-${unit.id}`}
              className={`slide-item ${
                transition ? (transition.dir === 'next' ? 'slide-in-right' : 'slide-in-left') : ''
              }`}
            >
              <div className="object-art">
                <img src={unit.image} alt={`${unit.code} ${unit.carrying ? '载货态' : '空载态'}`} draggable={false} />
              </div>
            </div>
          </div>
        </div>

        <div className="drawer-scroll">
          {/* Battery */}
          <div className="spec-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="spec-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <BatteryCharging size={14} color="#2563eb" /> 剩余电量
              </span>
              <strong className="tabular" style={{ fontSize: 18 }}>
                {battery}%
              </strong>
            </div>
            <div className="battery-track">
              <div className="battery-fill" style={{ width: `${battery}%`, background: batteryColor }} />
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 5 }}>
              {unit.status === 'charging' ? '快充桩连接正常 · 功率 4.2 kW' : '磷酸铁锂电池组 · 温度稳定'}
            </div>
          </div>

          {/* Current Task */}
          <div className="spec-item">
            <div className="panel-section-title" style={{ marginBottom: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Activity size={13} color="#2563eb" /> 当前任务
              </span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{unit.currentTask}</div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>路径区间：{unit.targetZone}</div>
            <IssueProgress objectId={unit.id} />
            {unit.linkedBoxId && (
              <div className="carrier-actions">
              <button
                type="button"
                className="link-btn"
                style={{ marginTop: 8 }}
                onClick={() => onOpenBox(unit.linkedBoxId!)}
              >
                查看所载货箱 {unit.linkedBoxId.toUpperCase()} <ArrowUpRight size={13} />
              </button>
              <button type="button" className="link-btn" onClick={() => onTrace(unit.linkedBoxId!)}>
                查看全链路 <ArrowUpRight size={13} />
              </button>
              </div>
            )}
          </div>

          {/* Workload */}
          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Gauge size={13} color="#2563eb" /> 今日工作量
              </span>
            </div>
            <div className="spec-grid">
              <div className="spec-item">
                <div className="spec-label">完成搬运趟次</div>
                <div className="spec-value tabular">{unit.todayTrips} 趟</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">累计行驶里程</div>
                <div className="spec-value tabular">{unit.todayDistanceKm} km</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">当前行驶速度</div>
                <div className="spec-value tabular">{unit.speedMs.toFixed(1)} m/s</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">当前负载 / 额定</div>
                <div className="spec-value tabular">
                  {unit.loadKg} / {unit.maxLoadKg} kg
                </div>
              </div>
            </div>
          </div>

          {/* Health Diagnostics */}
          <div>
            <div className="panel-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <HeartPulse size={13} color="#059669" /> 设备健康信息
              </span>
              <span className="trend-pill tabular">健康度 {unit.healthScore} 分</span>
            </div>
            <div className="spec-grid">
              <div className="spec-item">
                <div className="spec-label">驱动轮磨损率</div>
                <div className="spec-value tabular">{unit.wheelWearPct}%</div>
              </div>
              <div className="spec-item">
                <div className="spec-label">电机腔体温度</div>
                <div className="spec-value tabular">{unit.temperatureC} °C</div>
              </div>
              <div className="spec-item" style={{ gridColumn: '1 / -1' }}>
                <div className="spec-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Cpu size={11} /> 感知与定位状态
                </div>
                <div className="spec-value" style={{ fontSize: 12.5 }}>
                  {unit.sensorStatus} · 连续在线 {unit.uptimeHours} h
                </div>
              </div>
            </div>
          </div>
        </div>
    </Modal>
  );
}
