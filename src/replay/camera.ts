import { clamp, type Frame } from './motion.ts';

// Lens, azimuth, height and target offsets are interpolated in shipment time.
// A long lens keeps the geometry outside the bay from blocking the label.
const shots = [
  // stage, azimuth, elevation, frame height, advance, aim height, lateral bias
  [0,    -32, 19, 3.41, .53, .60, 0],
  [.38,  -24, 16, 3.27, .29, .63, 0],
  [.66,   16, 22, 3.74, .12, .68, 0],
  [1,     28, 26, 4.78, .03, .82, -.55],
  [1.37,  23, 19, 4.94, 0, .42, -.48],
  [1.8,    8,  9, 4.04, 0, .36, .27],
  [2.06,   3,  9, 3.83, 0, .31, .28],
  [2.41,  26, 23, 4.58, .82, .68, .1],
  [2.73,  34, 30, 4.93, .86, .58, .56],
  [3.03,  33, 32, 4.39, .34, .40, -.27],
  [3.35,  47, 25, 3.54, .39, .25, 0],
  [3.68,  51, 20, 3.48, .39, .18, 0],
  [4,    -16, 20, 4.85, .65, .34, 0],
  [4.31, -25, 15, 5.12, .89, .46, 0],
  [4.58, -12, 12, 4.68, .42, .56, 0],
  [4.77,   1, 10, 4.55, .34, .44, 0],
  [5.09,  20, 14, 6.85, .60, .54, 0],
  [5.54,  30, 15, 7.41, .92, .42, 0],
  [6,     21, 22, 7.13, .30, .42, 0],
];

export function cameraPose(f: Frame, wide: boolean, aspect: number) {
  const i = Math.max(1, shots.findIndex(row => row[0] >= f.s));
  const from = shots[i-1], to = shots[i];
  const t = clamp((f.s-from[0]) / (to[0]-from[0]));
  const blend = t*t*(3-2*t);
  const [, horizontal, vertical, height, advance, aim, lateral] = from.map((v,j) => v+(to[j]-v)*blend);
  const truck = clamp((f.s-4.72)/.37);
  const tx = wide ? .1+f.truckTravel*.48 : f.x + advance;
  const ty = wide ? 1.86 : f.y + aim;
  const tz = wide ? -.32 : f.z + lateral;
  const az = (wide ? 7 : horizontal)*Math.PI/180;
  const el = (wide ? 34 : vertical)*Math.PI/180;
  const field = wide ? Math.max(13.6,(40.8+f.truckTravel)/aspect)
    : Math.max(height, (height*1.36+truck*2.45)/aspect);
  const fov = wide ? 16 : 26;
  const distance = .5*field / Math.tan(fov*Math.PI/360);
  return {
    eye: [tx+distance*Math.sin(az)*Math.cos(el), ty+distance*Math.sin(el), tz+distance*Math.cos(az)*Math.cos(el)] as const,
    aim: [tx,ty,tz] as const,
    fov, distance, field,
  };
}
