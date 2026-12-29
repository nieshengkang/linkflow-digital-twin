import type { Point, Pose } from './plan.ts';
import { clamp, mix, move } from './timing.ts';

export const coldTransferStart = -44;
export const coldSource = 'CR-C-01-2';
const source:Point = [17.35,1.98,-17.58];
const target:Point = [-17.04,1.88,-8.50];
const pickZ = -15.91, exitX = 19.47, probeZ = -14.675, aisleZ = -9.87;
// The underside of the WP skid is 5.5 mm above its model origin, with
// the existing Staged1 mesh scaled by .59 vertically in art/hub.py.
const skid = .0055*.59, rim = .034, low = .823;
const pickup = -38, approved = -28, staged = -3;
export { pickup as coldPickup, approved as coldApproved, staged as coldStaged };

function carrier(t:number) {
  // The cart never yaws. Its four steerable bogies turn at rest before
  // crossing the door and again before running along the rear of aisle A.
  const x = mix(source[0],exitX,move(t,-35.45,-33.52))
    +(target[0]-exitX)*move(t,-23.50,-7.84);
  const z = mix(pickZ,probeZ,move(t,-33.08,-32))
    +(aisleZ-probeZ)*move(t,-27.45,-24.30);
  const ground = (q:number) => rim*clamp((-12.78-q)/.58);
  const floor = (ground(z-.226)+ground(z+.226))/2;
  const reach = (source[2]-pickZ)*(move(t,-40.87,-38.48)-move(t,-37.53,-35.50))
    +(target[2]-aisleZ)*(move(t,-5.71,-3.5)-move(t,-2.69,-1.37));
  // Raise a little clear of each shelf before traversing. The final
  // 32 mm of down travel opens a gap under the skid before retraction.
  const height = low+floor
    +(source[1]-.032-low-rim)*move(t,-43.84,-40.94)
    +.032*move(t,-38.48,pickup)+.082*move(t,pickup,-37.53)
    -(source[1]+.082-low-rim)*move(t,-35.46,-33.44)
    +(target[1]+.082-low)*move(t,-7.80,-5.76)
    -.082*move(t,-3.5,staged)-.032*move(t,staged,-2.72)
    -(target[1]-.032-low)*move(t,-1.33,0);
  return {x,z,floor,ground,reach,height};
}

export function coldTransferAt(t:number) {
  const {x,z,reach,height}=carrier(t);
  const p:Point = t<pickup ? [...source] : t<staged ? [x,height,z+reach] : [...target];
  const holder = t<pickup ? coldSource : t<staged ? 'CT-01' : 'A-2-01';
  const phase = t<-40.87 ? '升台对位' : t<pickup ? '伸叉取托' : t<-35.50 ? '托起离架'
    : t<-32 ? '送往 C2 复核门' : t<approved ? '读取随货温度记录' : t<-27.45 ? '复核通过'
    : t<-24.30 ? '通过 C2 库门' : t<-7.84 ? '沿后通道转运' : t<-5.71 ? '暂存位对位'
    : t<staged ? '伸叉交接' : t<0 ? '落位收叉' : 'A-2-01 待取货';
  return {p,yaw:0,phase,holder,checked:t>=approved,staged:t>=staged};
}

const lamp = (p:Point,lit:boolean):Pose => {
  const s=lit?1:.001;
  return {p,scale:[s,s,s]};
};

/** Local transforms for Blender and Three. WP-2108 itself remains a single
 * top-level shipment owned by plan.ts throughout the handover. */
export function coldTransferPoses(t:number):Record<string,Pose> {
  const {x,z,ground,floor,reach,height}=carrier(t);
  const deck=height+skid-floor;
  const pose:Record<string,Pose>={
    ColdCarrier:{p:[x,floor,z]},
    ColdPlatform:{p:[0,deck,0]},
    ColdReader:{p:[0,2.15,mix(-.359,.359,move(t,-31.79,-28.41))]},
    ColdScan:lamp([0,low+rim+.821-2.15,0],t>=-31.79 && t<-28.41),
    ColdAmber:lamp([.93,2.394,0],t>=-33.08 && t<approved),
    ColdReady:lamp([.93,2.526,0],t>=approved && t<-25.5),
  };
  for(let n=1;n<=4;n++) pose['ColdFork'+n]={p:[0,0,n*reach/4]};
  const rise=(deck-.248-.409)/3, angle=Math.asin(rise/.798);
  for(let n=0;n<3;n++) {
    for(const side of [-1,1]) {
      const suffix=String(n+1)+(side<0?'L':'R');
      pose['ColdLink'+suffix]={p:[0,.409+(n+.5)*rise,0],roll:side*angle};
      pose['ColdFan'+suffix]={p:[side*.771,0,.648],roll:t*(6.2+n*.34)};
    }
  }
  const steer=-Math.PI/2*(move(t,-33.52,-33.08)-move(t,-24.28,-23.52));
  const roll=-(x-source[0]+z-pickZ)/.112;
  for(let n=0;n<4;n++) {
    const dz=n<2?-.226:.226;
    pose['ColdBogie'+n]={p:[n%2 ? .485 : -.485,.112+ground(z+dz)-floor,dz],yaw:steer};
    pose['ColdTyre'+n]={p:[0,0,0],roll};
  }
  return pose;
}
