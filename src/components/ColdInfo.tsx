import { ArrowUpRight, Thermometer, TriangleAlert } from 'lucide-react';
import { coldAt, coldBoxId, coldRange, coldSamplesAt, coldTimes } from '../hub/coldChain';
import './coldInfo.css';

interface Props {
  time: number;
  compact?: boolean;
  onSeek?: (at: number) => void;
  onTrace?: (id: string) => void;
}

function TemperatureCurve({ time }: { time: number }) {
  const samples = coldSamplesAt(time);
  const start = samples[0], end = samples.at(-1)!;
  const span = Math.max(1, end.seconds - start.seconds);
  const x = (seconds: number) => 220 * (seconds - start.seconds) / span;
  const y = (value: number) => (10 - value) * 5;
  const point = (s: typeof start) => x(s.seconds).toFixed(2) + ',' + y(s.temperature).toFixed(1);
  const excursion = samples.filter(s => s.at >= coldTimes.warning - 1 && s.at <= coldTimes.recovered);
  return (
    <div className="cold-plot" role="img" aria-label={`模拟温度曲线，从 ${start.time} 的 ${start.temperature} ℃ 到 ${end.time} 的 ${end.temperature} ℃`}>
      <div className="cold-graph">
        <svg viewBox="0 0 220 50" preserveAspectRatio="none" aria-hidden="true">
          <rect y={y(coldRange.high)} width="220" height={y(coldRange.low) - y(coldRange.high)} fill="#d6f3ec" />
          <path d="M0 10H220M0 40H220" stroke="#7eb7ac" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <polyline points={samples.map(point).join(' ')} stroke="#007e72" vectorEffect="non-scaling-stroke" />
          {excursion.length > 1 &&
            <polyline points={excursion.map(point).join(' ')} stroke="#d84a19" vectorEffect="non-scaling-stroke" />}
        </svg>
        <i style={{ top: y(end.temperature) * 2 + '%', left: samples.length === 1 ? '0%' : '100%' }} />
      </div>
      <div className="cold-axis"><span>{start.time}</span>{start.time !== end.time && <span>{end.time}</span>}</div>
    </div>
  );
}

export function ColdInfo({ time, compact, onSeek, onTrace }: Props) {
  const data = coldAt(time);
  const Icon = data.alert ? TriangleAlert : Thermometer;
  const box = coldBoxId.toUpperCase();
  const notice = data.alert ? '超温' : data.recovered ? '已恢复' : '正常';
  const label = <>{box} · 模拟测温</>;
  return (
    <section className={'cold-info' + (compact ? ' is-compact' : '')} data-state={data.status} aria-label={box + ' 随货温控'}>
      <div className="cold-top">
        <Icon size={15} />
        {onTrace ? <button type="button" title={'查看 ' + box + ' 全链路'} onClick={() => onTrace(coldBoxId)}>
          {label}<ArrowUpRight size={13} />
        </button> : <b>{label}</b>}
        <span>{coldRange.low}–{coldRange.high} ℃ · {notice}</span>
      </div>
      <div className="cold-values">
        <div><strong>{data.temperature.toFixed(1)} ℃</strong><span>{data.phase}</span></div>
        <TemperatureCurve time={time} />
      </div>
      <div className="cold-lot">
        <span>{data.batchNo}</span><span>有效至 {data.expiry}</span>
      </div>
      {(data.alert || data.recovered) && (
        <div className="cold-notice">
          <span>{data.alert
            ? time < coldTimes.response ? '超过上限，待复核' : '已通知承运方复核'
            : `超温 ${data.minutes} 分钟 · 峰值 ${data.peak.toFixed(1)} ℃`}</span>
          {onSeek && <button type="button" onClick={() => onSeek(data.recovered ? coldTimes.peak : coldTimes.warning)}>
            {data.recovered ? '回看峰值' : '定位报警'}
          </button>}
        </div>
      )}
    </section>
  );
}
