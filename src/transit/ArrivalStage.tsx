import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arrivalFrame, arrivalManifest } from './arrivalMotion';
import { mountArrival, type ArrivalProps } from './arrivalView';
import './arrival.css';

function Plan({ truck, progress, selectedBoxId, onSelect }: ArrivalProps) {
  const items = arrivalManifest(truck);
  const { positions } = arrivalFrame(items,progress);
  return <div className="lf-arrival-plan">
    <strong>{truck.destination} · {truck.plate}</strong>
    <p>三维视图不可用，已切换为收货平面图</p>
    <div className="lf-arrival-grid">
      <span>收货位</span><span>车厢</span>
      {items.map((item,i) => <button key={item.id} type="button" title={item.id.toUpperCase()}
        onClick={() => onSelect?.(item.id)} aria-pressed={selectedBoxId === item.id}
        aria-label={item.id.toUpperCase()+' '+item.label}
        style={{left: (positions[i]+9.5)/18*100+'%', top:(item.row+.5)*100/3+'%'}}>
        {item.label.split('-').at(-1)}
      </button>)}
    </div>
  </div>;
}

function Station(props: ArrivalProps) {
  const canvas = useRef<HTMLCanvasElement>(null), tip = useRef<HTMLSpanElement>(null);
  const latest = useRef(props), redraw = useRef<(() => void) | undefined>(undefined);
  const [status,setStatus] = useState<'loading'|'ready'|'offline'>('loading');
  useLayoutEffect(() => {
    latest.current = props;
    redraw.current?.();
  });
  useEffect(() => {
    const ctl = new AbortController();
    const { signal } = ctl;
    const fallback = () => {
      if (signal.aborted) return;
      ctl.abort();
      redraw.current = undefined;
      setStatus('offline');
    };
    canvas.current!.addEventListener('webglcontextlost',fallback,{signal});
    mountArrival(canvas.current!,tip.current!,() => latest.current,signal).then(paint => {
      if (signal.aborted || !paint) return;
      redraw.current = paint;
      setStatus('ready');
    }).catch(fallback);
    return () => {
      ctl.abort();
      redraw.current = undefined;
    };
  },[]);
  return <div className="lf-arrival">
    <canvas ref={canvas} hidden={status==='offline'} aria-label={props.truck.destination+'卸货月台，可拖动旋转、滚轮缩放、双击复位'} />
    <span ref={tip} hidden className="lf-arrival-tip" />
    {status==='loading' && <span className="lf-arrival-wait" role="status">正在加载收货月台…</span>}
    {status==='offline' && <Plan {...props} />}
  </div>;
}

export default function ArrivalStage(props: ArrivalProps) {
  // A different vehicle/manifest gets its own canvas. Changing only custody,
  // time or selection preserves the camera and all resident GPU resources.
  const key = props.truck.id + ':' + props.truck.slots.map(s => s.boxId).join(',');
  return <Station key={key} {...props} />;
}
