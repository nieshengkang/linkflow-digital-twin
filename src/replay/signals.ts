import * as T from 'three';
import { clamp, sortingGateX, type Frame } from './motion.ts';

export function signalsAt(f: Frame) {
  const scanner = (x: number) => f.x < x-1.05 ? 'idle' : f.x < x+.74 ? 'reading' : 'passed';
  const travel = (from: number, to: number) => clamp(Math.min(f.s-from,to-f.s)/.065);
  return {
    receive: scanner(-11.62), sort: scanner(sortingGateX),
    driving: travel(3.18,3.94)-travel(4.68,5.81),
    returning: f.unloaded && f.s < 5.81,
    released: f.shutter === 1, headlights: clamp((f.s-5.09)/.04),
  };
}

// A pair of safety chevrons projected on the floor ahead of the AGV.
// Keeping the projector on Robot makes the beam follow the steering angle.
function projector(robot: T.Object3D) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const g = tile.getContext('2d')!;
  g.strokeStyle = g.shadowColor = '#ffffff';
  g.shadowBlur = 14;
  g.lineWidth = 12;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const x of [36,92]) {
    g.beginPath();
    g.moveTo(x,28);
    g.lineTo(x+53,96);
    g.lineTo(x,164);
    g.stroke();
  }
  const texture = new T.CanvasTexture(tile);
  const material = new T.MeshBasicMaterial({ map:texture, transparent:true, depthWrite:false });
  const beam = new T.Mesh(new T.PlaneGeometry(.84,.96),material);
  beam.rotation.x = -Math.PI/2;
  robot.add(beam);
  return (speed: number) => {
    beam.visible = speed !== 0;
    if (!beam.visible) return;
    const direction = Math.sign(speed);
    beam.position.set(direction*1.61,.021,0);
    beam.rotation.z = speed > 0 ? 0 : Math.PI;
    material.color.setHex(speed > 0 ? 0x006bff : 0xff920e);
    material.opacity = .76*Math.abs(speed);
  };
}

export function equipmentSignals(root: T.Group) {
  // GLB primitives share materials. Isolate just the lamp on each machine,
  // and resolve its current material again when inspection tints an object.
  function lamp(name: string, material: string) {
    const lights: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[] = [];
    root.getObjectByName(name)!.traverse(mesh => {
      if (!(mesh instanceof T.Mesh) || mesh.material.name !== material) return;
      mesh.material = mesh.material.clone();
      lights.push(mesh);
    });
    return (color:number, intensity:number) => {
      for (const mesh of lights) {
        mesh.material.color.setHex(color);
        mesh.material.emissive.setHex(color);
        mesh.material.emissiveIntensity = intensity;
      }
    };
  }
  const reader = (name:string) => {
    const light = lamp(name,'Ready diode');
    return (state: ReturnType<typeof signalsAt>['receive']) => {
      if (state === 'idle') light(0x386367,.12);
      else if (state === 'reading') light(0xffa016,1.65);
      else light(0x00e48e,1.55);
    };
  };
  const inbound = reader('Reader'), sorter = reader('SortReader');
  const bumper = lamp('Bumper','Ice diode'), side = lamp('PearlFascia','Ice diode');
  const gate = lamp('Gate','Ready diode'), cab = lamp('Cab','Strip light'), rear = lamp('Chassis','Stop lamp');
  const project = projector(root.getObjectByName('Robot')!);
  return (frame:Frame) => {
    const s = signalsAt(frame);
    inbound(s.receive);
    sorter(s.sort);
    project(s.driving);
    const color = s.returning ? 0xff8e18 : frame.onAgv ? 0x28cfff : 0x35dfbc;
    bumper(color, .55+2*Math.abs(s.driving));
    side(color, 1.8);
    gate(s.released ? 0x00e48e : 0xdc311f,1.7);
    cab(0xe6f4ff, .06+3.6*s.headlights);
    rear(0xe62012, frame.loaded && !s.released ? 2.2 : .34);
  };
}
