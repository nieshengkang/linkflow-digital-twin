import { useEffect, useState } from 'react';
import { ActivityEvent } from '../types';
import { AGV_UNITS, INITIAL_EVENTS, INITIAL_HOURLY_SERIES, RACK_ZONES, TRUCK_UNITS } from '../data/mockData';

const LIVE_TEMPLATES: Omit<ActivityEvent, 'id' | 'time'>[] = [
  { kind: 'inbound', title: 'BX-3175 完成称重复核', detail: 'B区货架 2层 03位 → 误差 ±0.1kg', targetView: 'box', targetId: 'bx-3175' },
  { kind: 'truck', title: 'TRK-02 温度监控正常', detail: '2号装卸口 · 货厢稳态 21.3°C', targetView: 'truck', targetId: 'trk-02' },
  { kind: 'robot', title: 'AGV-01 正在转运 BX-4092', detail: '1 号装卸口 · 预计装入 T1-B2' },
  { kind: 'outbound', title: 'WP-2108 出库波次就绪', detail: 'A-2-01 · 预留车位 T2-A3', targetView: 'box', targetId: 'wp-2108' },
  { kind: 'inbound', title: 'C区空库位可分配入库', detail: '当前剩余 5 个空位 · 1 个空托盘', targetView: 'rack', targetId: 'rack-c' },
];

function formatTime(d: Date) {
  return d.toTimeString().slice(0, 8);
}

const bays = RACK_ZONES.flatMap(rack => rack.bays);
const occupiedBays = bays.filter(bay => bay.status === 'occupied').length;
const onlineDevices = 54;
const totalDevices = 55;
const hourMs = 3600000;
const hourLabel = (ms: number) => String(new Date(ms).getHours()).padStart(2, '0') + '时';

function initialState(now: Date) {
  const hour = new Date(now).setMinutes(0, 0, 0);
  const series = INITIAL_HOURLY_SERIES.map((sample, i) => ({
    ...sample, hour: hourLabel(hour - (7 - i) * hourMs),
  }));
  // Count only the part of the rolling window that falls on this business day.
  const currentDay = series.slice(-now.getHours() - 1);
  const completedBeforeWindow = Math.max(0, now.getHours() - 7) * 360;
  const today = currentDay.reduce((sum, p) => sum + p.inbound + p.outbound, completedBeforeWindow);
  const events = INITIAL_EVENTS.map((ev, i) => {
    const at = now.getTime() - 1000 * (i * 65 + 1);
    return { ...ev, at, time: formatTime(new Date(at)) };
  });
  return { now, hour, series, today, events, tick: 0, battery: AGV_UNITS[0].batteryPct };
}

function advance(prev: ReturnType<typeof initialState>, now: Date) {
  const hour = new Date(now).setMinutes(0, 0, 0);
  const elapsed = Math.round((hour - prev.hour) / hourMs);
  if (elapsed < 0 || elapsed >= 8) return initialState(now);
  const series = prev.series.slice(elapsed);
  for (let i = 1; i <= elapsed; i++) {
    series.push({ hour: hourLabel(prev.hour + i * hourMs), inbound: 0, outbound: 0 });
  }
  const tick = prev.tick + 1;
  const add = tick % 3 === 0;
  const inbound = add ? 4 + tick % 5 : 0;
  const outbound = add ? 3 + tick % 4 : 0;
  const last = series[series.length - 1];
  series[series.length - 1] = {
    ...last, inbound: last.inbound + inbound, outbound: last.outbound + outbound,
  };
  const today = (now.toDateString() === prev.now.toDateString() ? prev.today : 0) + inbound + outbound;
  const template = LIVE_TEMPLATES[(Math.floor(tick / 6) - 1 + LIVE_TEMPLATES.length) % LIVE_TEMPLATES.length];
  const events = tick % 6 ? prev.events : [
    { ...template, id: 'ev-live-' + tick, at: now.getTime(), time: formatTime(now) },
    ...prev.events.slice(0, 7),
  ];
  const battery = tick % 45 === 0 ? Math.max(20, prev.battery - 1) : prev.battery;
  return { now, hour, series, today, events, tick, battery };
}

export function useSimulatedMetrics(paused: boolean) {
  const [state, setState] = useState(() => initialState(new Date()));
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      const now = new Date();
      setState(prev => advance(prev, now));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const { now, series, today, events, battery } = state;
  const sparkline = series.map(p => p.inbound + p.outbound);
  return {
    nowMs: now.getTime(), dateStr: `${now.getMonth() + 1}月${now.getDate()}日`, timeStr: formatTime(now),
    todayThroughput: today, onTimeRate: 96.8,
    occupiedBays, totalBays: bays.length, activeTrucks: TRUCK_UNITS.length,
    onlineDevices, totalDevices, onlineRate: 100 * onlineDevices / totalDevices,
    hourlySeries: series, pastEightTotal: sparkline.reduce((sum, n) => sum + n, 0),
    events, sparkline, agvBattery: battery,
  };
}
