import { clamp, type Frame } from './motion.ts';

/** Local transforms relative to the Blender pivots. Both the viewer and
 * the editable Blender animation use this exact set of channels. */
export type Transform = {
  position?: [number, number, number];
  yaw?: number;
  pitch?: number;
  roll?: number;
  height?: number;
  length?: number;
};

export function rigAt(f: Frame) {
  const lift = 1.05 + f.hoist*.83;
  const bridge = clamp((f.s-4.18)/.09) - clamp((f.s-4.57)/.09);
  const parts: Record<string, Transform> = {
    Parcel: { position:[f.x,f.y,f.z], yaw:f.yaw },
    Robot: { position:[f.agvX,0,f.agvZ], yaw:f.agvYaw },
    Deck: { position:[0,f.deck,0] },
    Jack: { height:Math.max(.01, f.deck-.70) },
    Pusher: { position:[0,0,f.diverter] },
    Lift: { position:[-8,lift,0] },
    Extension: { position:[-8,lift,-1.02*f.fork] },
    Fork: { position:[-8,lift,-2.04*f.fork] },
    Bridge: { length:Math.max(.001,bridge) },
    Lorry: { position:[8+f.truckTravel,0,0] },
    Curtain: { height:Math.max(.001,f.shutter) },
    Sill: { position:[0,3.54-2.182*f.shutter,0] },
  };
  // Each section pivots around the preceding hinge as it clears the roof.
  // Propagate its top edge to the next panel to keep the lettering rigid.
  const panel = 2.182 / 4;
  let y = 3.54 - 2.182*f.shutter, z = 1.121;
  for (let i=0; i<4; ++i) {
    const pitch = -Math.acos(clamp((3.54-y)/panel));
    parts['Shutter'+i] = { position:[0,y,z], pitch };
    y += panel*Math.cos(pitch);
    z += panel*Math.sin(pitch);
  }
  for (let i=0; i<5; ++i) {
    parts['Bellows'+i] = { position:[0,.64+(i+1)*(f.deck-.71)/6,0] };
  }
  for (let i=0; i<2; ++i) parts['Caster'+i] = { roll:-(f.agvX-.75)/.139 };
  for (let i=0; i<4; ++i) parts['Wheel'+i] = { roll:-f.truckTravel/.503 };
  return parts;
}
