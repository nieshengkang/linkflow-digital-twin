import { Vector3, type PerspectiveCamera } from 'three';
import { motionAt, stageMs, stops, type Frame } from './motion.ts';

// Only the AGV bend needs subdivision. The lift and fork traverse the same
// line twice, which must also work when a seek goes backwards.
const keyTimes = [
  .02, .93, 1.36, 1.78, 2.26, 2.44, 2.78, 2.96, 3.1, 3.18,
  ...Array.from({ length: 19 }, (_, i) => 3.18 + (i+1)*.04),
  4.27, 4.79, 5.93,
];
const samples = keyTimes.map(s => motionAt(s*stageMs));
export const stations = stops.map(s => motionAt(s*stageMs));

export function warehouseRoute(layer: HTMLElement, camera: PerspectiveCamera) {
  const buttons = Array.from(layer.querySelectorAll('button'));
  const line = layer.querySelector<SVGPathElement>('.route-plan')!;
  const travelled = layer.querySelector<SVGPathElement>('.route-done')!;
  const leaders = layer.querySelector<SVGPathElement>('.route-guides')!;
  const head = layer.querySelector<SVGCircleElement>('.route-head')!;
  const point = new Vector3();
  let layout = '';
  let points: string[] = [];

  return (frame: Frame, w: number, h: number) => {
    const project = ({x,y,z}: Frame) => {
      point.set(x,y,z).project(camera);
      return [Math.round((point.x+1)*w*.5),Math.round((1-point.y)*h*.5)];
    };
    // The panorama changes only when the lorry departs or the canvas resizes.
    const key = [w,h,frame.truckTravel].join('/');
    if (layout !== key) {
      layout = key;
      points = samples.map(f => project(f).join(','));
      line.setAttribute('d','M'+points.join('L'));
      const guides: string[] = [];
      const margin = w > 690 ? 49 : 24;
      const gap = Math.min(w > 690 ? 94 : 40,(w-2*margin)/(buttons.length-1));
      let prev = margin-gap;
      buttons.forEach((button,i) => {
        const [x,y] = project(stations[i]);
        const left = Math.max(prev+gap,Math.min(w-margin-gap*(buttons.length-i-1),x));
        const top = Math.min(h-85,Math.max(y+36,h*.737+(x-w/2)*.055));
        button.style.transform = 'translate('+left+'px,'+top+'px) translate(-50%,-50%)';
        guides.push('M'+x+','+(y+7)+'L'+left+','+(top-14));
        prev = left;
      });
      leaders.setAttribute('d',guides.join(''));
    }
    const [x,y] = project(frame);
    const n = keyTimes.findIndex(s => s >= frame.s);
    const path = points.slice(0,n < 0 ? points.length : n);
    path.push(x+','+y);
    travelled.setAttribute('d','M'+path.join('L'));
    head.setAttribute('cx',String(x));
    head.setAttribute('cy',String(y));
  };
}
