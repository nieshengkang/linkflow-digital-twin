import type { Point, Pose } from './plan.ts';
import { mix, move, spurs, spurSeconds } from './timing.ts';

// Metres. Each worker and the transverse deck are children of PackingLineN.
// The two cartons stay on the original, world-space Tote nodes all the way.
export const packScale = .39;
const bench = 1.95, deck = 1.05, track = 12.08;
const halfWidth = .742 * packScale;
const top = deck + 1.057 * packScale;
const palmOffset = halfWidth + .04;
const labelY = top + .002;
const origin = (lane:number) => spurs[lane].turn + spurSeconds;
const sign = (lane:number) => lane === 0 ? -1 : 1;
const receive=5.2, release=15.36, finished=16.8;
export const packTransfers=(lane:number)=>[spurs[lane].turn,origin(lane),
  ...[receive,release,finished].map(s=>origin(lane)+s)];

// Powered input -> manual centring, inspection and release -> powered output.
function offset(s:number) {
  return 1.80 * move(s,2.45,4.65) + .15 * move(s,5.38,6.38)
    + .17 * move(s,14.4,release) + .59 * move(s,release,finished);
}

export function packAt(lane:number, t:number) {
  // Resolve exact handoff times consistently after subtracting a fractional
  // spur turn (e.g. at +16.8 s the subtraction can yield 16.799999999999997).
  const s = Math.round((t - origin(lane))*1e9)/1e9;
  const {name,x} = spurs[lane];
  const p:Point = [x + sign(lane)*offset(s), deck, mix(10.52,track,move(s,0,2.05))];
  const phase = s < 2.45 ? '支线上料' : s < receive ? '横向移载' : s < 6.65 ? '双手接件'
    : s < 10 ? lane === 0 ? '扫码复核' : '封签定位'
    : s < 13.45 ? lane === 0 ? '贴标确认' : '压封校验'
    : s < release ? '推送交接' : s < finished ? '成品输送' : '包装完成';
  const holder = name + (s < receive ? ' · 上料辊道' : s < release ? ' · 包装员' : ' · 成品辊道');
  return {p, yaw:Math.PI, phase, holder, done:s >= finished};
}

export function packSteps(lane:number):[string,number][] {
  const at = origin(lane);
  return [['分流',spurs[lane].turn+1.4], ['移载',at+3.8], ['接件',at+5.9],
    [lane === 0 ? '扫码' : '定位',at+9.18], [lane === 0 ? '贴标' : '压封',at+10.7], ['完成',at+17.2]];
}

const add = (a:Point,b:Point):Point => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul = (a:Point,k:number):Point => [a[0]*k,a[1]*k,a[2]*k];
const sub = (a:Point,b:Point) => add(a,mul(b,-1));
const dot = (a:Point,b:Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const blend = (a:Point,b:Point,f:number) => add(a,mul(sub(b,a),f));
const span = (t:number,a:number,b:number,c:number,d:number) => move(t,a,b)-move(t,c,d);

// Both sleeves are modelled along local -Z. A two-link IK solution keeps the
// gloved palm on its target without stretching the upper arm or forearm.
const upper = .321, lower = .347;
function solveElbow(shoulder:Point, hand:Point, side:number) {
  const path = sub(hand,shoulder);
  const d = Math.hypot(...path);
  const axis = mul(path,1/d);
  const along = (d*d+upper*upper-lower*lower)/(2*d);
  const across = Math.sqrt(Math.max(0,upper*upper-along*along));
  const high = move(hand[1],1.28,1.553);
  const pole:Point = [side,mix(-.95,.31,high),mix(1,-.56,high)];
  const bend = sub(pole,mul(axis,dot(axis,pole)));
  return add(shoulder,add(mul(axis,along),mul(bend,across/Math.hypot(...bend))));
}

function bone(p:Point, end:Point):Pose {
  const [x,y,z] = sub(end,p);
  return {p,yaw:Math.atan2(-x,-z),pitch:Math.atan2(y,Math.hypot(x,z))};
}

function rotate(p:Point, yaw:number, pitch:number):Point {
  const [x,y,z] = p;
  const depth = y*Math.sin(pitch)+z*Math.cos(pitch);
  return [x*Math.cos(yaw)+depth*Math.sin(yaw), y*Math.cos(pitch)-z*Math.sin(pitch),
    -x*Math.sin(yaw)+depth*Math.cos(yaw)];
}

// Grip centre of the combined scanner/applicator (lane 0) or the pressure
// roller (lane 1). The handheld tool stays seated in its cradle until picked.
const rest:Point = [.566,1.142,12.518];
const pressed = labelY + .1;
function toolAt(lane:number,s:number):Point {
  const raised:Point = [.46,1.643,12.284];
  const scan = lane === 0;
  const incoming:Point = [scan ? .135 : -.155,1.665,12.305];
  const initial:Point = [scan ? -.088 : -.155,pressed,12.265];
  const final:Point = [scan ? -.088 : .167,pressed,12.265];
  if (s < 8.1) return blend(rest,raised,move(s,7.42,8.1));
  if (s < 8.85) return blend(raised,incoming,move(s,8.1,8.85));
  if (s < 9.68) return blend(incoming,[initial[0],scan ? 1.665 : 1.61,12.265],move(s,8.85,9.68));
  if (s < 10.28) return [initial[0],mix(scan ? 1.665 : 1.61,pressed,move(s,9.68,10.28)),12.265];
  if (s < 11.32) return blend(initial,final,move(s,10.28,11.32));
  if (s < 11.80) return blend(final,[final[0],1.665,12.305],move(s,11.32,11.80));
  if (s < 12.55) return blend([final[0],1.665,12.305],raised,move(s,11.8,12.55));
  return blend(raised,rest,move(s,12.55,13.25));
}

function palmAt(lane:number,s:number,side:number,tool:Point):Point {
  const dir = sign(lane);
  const lead = dir === side;
  const idle:Point = [side*(.294+.032*Math.sin(.91*s)),1.217+.024*Math.cos(s*.73+side),12.446];
  const holdX = (centre:number) => dir*(centre-bench)+side*palmOffset;
  const grip:Point = [holdX(offset(s)),1.274,12.236];
  const approach:Point = [holdX(1.80),1.303,12.427];
  if (s < 4.66) return blend(idle,approach,move(s,3.75,4.66));
  if (s < 5.2) return blend(approach,grip,move(s,4.66,5.2));
  if (side === 1 && s >= 6.65 && s < 14.12) {
    const over:Point = [.493,1.278,12.407];
    if (s < 7.02) return blend(grip,over,move(s,6.65,7.02));
    if (s < 7.42) return blend(over,rest,move(s,7.02,7.42));
    if (s < 13.25) return tool;
    if (s < 13.68) return blend(rest,over,move(s,13.25,13.68));
    return blend(over,grip,move(s,13.68,14.12));
  }
  // Retract the leading hand clear of the outgoing path, then push from
  // behind until the powered rollers take over. Keep palms off the top face.
  const release = lead ? 14.12 : 15.36;
  if (s < release) return grip;
  const x = holdX(lead ? bench : bench+.17);
  const clear:Point = [x,1.273,12.432];
  if (s < release+.28) return blend([x,1.274,12.236],clear,move(s,release,release+.28));
  return blend(clear,idle,move(s,release+.28,release+1.1));
}

export function packingPoses(t:number) {
  const result:Record<string,Pose> = {};
  for (let lane=0; lane<2; lane++) {
    const s = t-origin(lane), dir = sign(lane), n = lane+1;
    const home = dir*bench;
    const place = (p:Point):Point => [p[0]+home,p[1],p[2]];
    const lean = span(s,3.5,5.2,15.4,16.7);
    const watch = span(s,2,4.5,5.3,6.65);
    const reach = span(s,6.62,7.43,8.3,8.9) + span(s,11.66,12.53,13.3,14.1);
    const push = span(s,14.25,15.36,15.6,16.9);
    const shift = -.057*dir*watch + .044*reach + .046*dir*push;
    const yaw = .229*dir*watch - .267*reach - .155*dir*push + .034*Math.sin(s*.77);
    // Straighten the back when raising the hand tool, keeping the wrist and
    // forearm outside the helmet brim even at the far end of the seal.
    const inspect = span(s,7.44,8.24,12.43,13.18);
    const pitch = .083-.155*lean-.049*reach+.224*inspect+.009*Math.sin(2.35*s);
    const hip = place([shift,.917+.005*Math.sin(2.35*s),12.74]);
    const tool = toolAt(lane,s);
    result['PackTorso'+n] = {p:hip,yaw,pitch};
    result['PackHead'+n] = {p:[0,.565,-.122],
      pitch:-.098-.22*lean+.043*Math.cos(s*1.39),yaw:.27*dir*watch-.28*reach+.109*Math.sin(s*.98)};
    for (const side of [-1,1]) {
      const key = n+(side < 0 ? 'L' : 'R');
      const shoulder = add(hip,rotate([side*.19,.457,-.10],yaw,pitch));
      const palm = place(palmAt(lane,s,side,tool));
      const elbow = solveElbow(shoulder,palm,side);
      result['PackUpper'+key] = bone(shoulder,elbow);
      result['PackFore'+key] = bone(elbow,palm);
      result['PackHand'+key] = {p:palm};
    }
    result['PackTool'+n] = {p:place(tool)};
    result['PackLift'+n] = {p:[0,.985+.065*span(s,2.05,2.45,4.65,5.05),track]};
    const outgoing = dir*offset(s);
    if (lane === 0) {
      // The scanner deposits one printed label, which leaves with this carton.
      result.PackLabel = {p:s < 10.28 ? place(add(tool,[0,-.1,-.123]))
        : [outgoing-.088,labelY,12.142]};
      const beam = Math.max(.001, span(s,8.77,8.96,9.65,9.81));
      result.PackScan = {p:place([tool[0],labelY,tool[2]-.123]), scale:[beam,beam,beam]};
    } else {
      const progress = move(s,10.28,11.32);
      result.PackSeal = {p:[outgoing-.155+.161*progress,labelY,12.142],
        scale:[Math.max(.001,progress),1,Math.max(.001,move(s,10.28,10.36))]};
    }
  }
  return result;
}
