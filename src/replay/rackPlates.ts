import * as T from 'three';
import { rackSlots } from './inspection';
import { bayCode } from './projection';

// Batch the printed labels into one atlas and one draw call per rack. Only
// the transfer bay changes during playback, so a seek seldom needs an upload.
export function rackPlates(rack: T.Object3D) {
  const slots = rackSlots(rack.name);
  const canvas = document.createElement('canvas');
  const w = 384, h = 60, gutter = 4;
  canvas.width = w * 4;
  canvas.height = h * 3;
  const g = canvas.getContext('2d')!;
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  function paint(i: number, active: boolean) {
    const { code, status } = slots[i];
    const x = i % 4 * w, y = Math.floor(i / 4) * h;
    g.fillStyle = active ? '#006655' : '#f8fbff';
    g.fillRect(x, y, w, h);
    g.fillStyle = active ? '#5fffc5' : status === 'occupied' ? '#1654ad' : status === 'empty-pallet' ? '#d9881a' : '#b1c4d9';
    g.fillRect(x + 12, y + 9, 19, h - 18);
    g.fillStyle = active ? '#ffffff' : '#092950';
    g.font = 'bold 54px "Consolas", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(code, x + w/2, y + h/2 + 2);
    // Registration stripes at the right edge of each printed label.
    for (const offset of [0, 6, 13, 17, 25, 34, 41]) g.fillRect(x+w-56+offset, y+14, offset%3 ? 2 : 4, h-28);
  }
  slots.forEach(({x,y,z},i) => {
    paint(i,false);
    const u = i%4*w, v = Math.floor(i/4)*h;
    for (const [a,b] of [[0,0],[1,0],[1,1],[0,1]]) {
      vertices.push(x+(a-.5)*.625, y+(b-.5)*.096, z+.004);
      uv.push((u+gutter+a*(w-2*gutter))/canvas.width, 1-(v+gutter+(1-b)*(h-2*gutter))/canvas.height);
    }
    const base = i*4;
    indices.push(base,base+1,base+2,base,base+2,base+3);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ map, roughness:.8 });
  const plates = new T.Mesh(geometry,material);
  rack.add(plates);
  // Hide the one baked identifier replaced by the live plate.
  const baked = rack.getObjectByName('ID_'+bayCode);
  if (baked) baked.visible = false;
  const index = slots.findIndex(slot => slot.code === bayCode);
  let occupied = false;
  return (onRack: boolean) => {
    if (index < 0 || onRack === occupied) return;
    occupied = onRack;
    paint(index,onRack);
    map.needsUpdate = true;
  };
}
