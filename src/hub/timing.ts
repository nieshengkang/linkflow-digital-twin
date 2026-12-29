export const clamp = (x: number) => Math.max(0, Math.min(x, 1));
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
// Short acceleration and braking ramps with a constant cruising speed.
export function move(t: number, start: number, end: number) {
  const x = clamp((t - start) / (end - start)), k = .16;
  return (x < k ? .5*x*x/k : x > 1-k ? 1-k-.5*(1-x)*(1-x)/k : x-k/2) / (1-k);
}

export const duration = 106;
export const intakeCount = 12;
export const spurSeconds=2.8;
export const loopLength=2*(14+Math.PI*1.48);
export const beltSpeed=loopLength/32;
export const spurs = [{x:-15.5,index:5}, {x:-6,index:1}].map(({x,index},i)=>({
  x, index, name:'P-0'+(i+1),
  turn:(loopLength/2-3.5-x)/beltSpeed-index*32/intakeCount,
}));
