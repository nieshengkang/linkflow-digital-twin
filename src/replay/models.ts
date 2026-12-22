import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { equipmentSignals } from './signals';
import { rackPlates } from './rackPlates';
import { rigAt } from './rig';
import { agvPath, sortingGateX, type Frame } from './motion';

// The hierarchy, pivots and UVs are authored in art/*.py. Reuse the CPU copy
// across page switches. Each canvas owns its own GPU resources and transforms.
let source: Promise<T.Group> | undefined;
export async function warehouseAsset() {
  source ??= new GLTFLoader().loadAsync('/assets/replay/warehouse.glb')
    .then(file => file.scene)
    .catch(error => { source = undefined; throw error; });
  const root = (await source).clone(true);
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.castShadow = node.name !== 'Slab';
    node.receiveShadow = true;
    if (node.material.map) node.material.map.anisotropy = 4;
  });
  return root;
}

export function decal(parent: T.Object3D, title: string, xyz: [number, number, number], width: number, height: number,
  background = '#f9fbff', ink = '#16417c', rotation = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(94 * width / height);
  canvas.height = 94;
  const g = canvas.getContext('2d')!;
  if (background) {
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, 94);
  }
  g.fillStyle = ink;
  g.font = 'bold 65px "Segoe UI","Microsoft YaHei",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(title, canvas.width * .5, 47, canvas.width - 14);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshStandardMaterial({ map, alphaTest: .24, roughness: .55 });
  const badge = new T.Mesh(new T.PlaneGeometry(width, height), material);
  badge.position.set(...xyz);
  badge.rotation.x = rotation;
  badge.receiveShadow = true;
  parent.add(badge);
  return badge;
}

export function contactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.filter = 'blur(12px)';
  g.fillStyle = '#0b1937';
  g.fillRect(23,23,82,82);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function prepareScene(root: T.Group) {
  const find = (name: string) => {
    const part = root.getObjectByName(name);
    if (!part) throw new Error('Missing warehouse part ' + name);
    return part;
  };
  const parcel = find('Parcel'), robot = find('Robot'), lorry = find('Lorry');
  const signals = equipmentSignals(root);
  const wheels = [0, 1, 2, 3].map(i => find('Wheel' + i));
  const parts = new Map<string, T.Object3D>();
  const occlusion = contactTexture();
  function shadow(parent: T.Object3D, x: number, z: number, w: number, d: number, opacity: number) {
    const material = new T.MeshBasicMaterial({map: occlusion, transparent: true, opacity, depthWrite: false});
    const plane = new T.Mesh(new T.PlaneGeometry(w, d), material);
    plane.rotation.x = -Math.PI/2;
    plane.position.set(x, .019, z);
    parent.add(plane);
    return plane;
  }
  // Broad skylight occlusion supplements the moving direct-light shadow.
  shadow(robot, 0, 0, 3.29, 2.78, .52);
  shadow(lorry, 4.49, 0, 13.12, 4.72, .37);
  for (const w of wheels) shadow(lorry, w.position.x, 0, 1.38, 3.65, .53);
  shadow(root, -8, -2.13, 9.23, 3.88, .32);
  for (const name of ['Staged0','Staged1','Staged2','Staged3','Staged4','Staged5','Staged6']) {
    shadow(find(name), 0, 0, 3.23, 2.87, .42);
  }
  shadow(root, -9.6, 0, 24, 2.95, .14);
  const foot = shadow(parcel, 0, 0, 2.49, 1.99, .75);
  foot.position.y = .008;
  const plates = [['AisleA','A  /  01'], ['BayB','B  /  02'], ['AisleC','C  /  03']].map(([name,title]) => {
    const label = decal(find(name), title, [0,5.46,.91], 1.41, .386, '#0f52a0', '#fff');
    label.userData.rackLabel = true;
    return rackPlates(find(name));
  });
  decal(root, '02', [-1.89, .913, 2.531], .322, .158, '#1c4275', '#fff');
  decal(root, '出口   02', [19, 5.397, 2.59], 1.55, .48, '#006454', '#fff');
  for (const x of [3.65, 9.29, 14.93]) {
    decal(root, '0' + (1 + Math.round((x-3.65)/5.64)), [x,4.47,-7.94], .95,.645,'#0c50a5','#fff');
  }
  for (const s of [-1, 1]) {
    for (let i=0; i<14; i++) {
      const a = i / 13;
      const pin = new T.Mesh(new T.PlaneGeometry(.128,.033), new T.MeshBasicMaterial({color: 0x97abc0}));
      pin.rotation.set(-Math.PI/2, 0, .38 * Math.sin(Math.PI*a));
      pin.position.set(.76+6.1*a, .009, agvPath(a) + s*.34);
      root.add(pin);
    }
  }
  // The optical curtain intersects the front label and top of the moving box.
  // Share one LED across the two readers. A constant light count avoids
  // rebuilding all material shaders when the first parcel reaches a scanner.
  const led = new T.PointLight(0x32dbff, 0, 1.55);
  root.add(led);
  const beams = [-11.62, sortingGateX].map((x,i) => {
    const group = new T.Group();
    group.position.set(x, 0, 0);
    const ray = new T.MeshBasicMaterial({color: i ? 0x00ffe1 : 0x3ddcff, blending:T.AdditiveBlending,
      transparent:true, opacity:.87, depthWrite:false});
    const volume = new T.Mesh(new T.PlaneGeometry(1.338,1.395),
      new T.MeshBasicMaterial({color:0x20baff, transparent:true, opacity:.13, depthWrite:false, side:T.DoubleSide}));
    volume.position.y = 1.751;
    volume.rotation.y = Math.PI/2;
    const line = new T.Mesh(new T.BoxGeometry(.018,1.045,.009),ray);
    line.position.set(0,1.576,.582);
    const cross = new T.Mesh(new T.BoxGeometry(.018,.008,1.155),ray);
    cross.position.y = 2.111;
    group.add(volume, line, cross);
    root.add(group);
    return {group,line,cross};
  });
  const cargoLight = new T.PointLight(0xfff2dd, 2.2, 5);
  cargoLight.position.set(3.89, 3.32, .85);
  lorry.add(cargoLight);

  return (f: Frame) => {
    signals(f);
    for (const update of plates) update(f.onRack);
    for (const [name, pose] of Object.entries(rigAt(f))) {
      const part = parts.get(name) ?? find(name);
      if (!parts.has(name)) parts.set(name, part);
      if (pose.position) part.position.set(...pose.position);
      if (pose.pitch !== undefined) part.rotation.x = pose.pitch;
      if (pose.yaw !== undefined) part.rotation.y = pose.yaw;
      if (pose.roll !== undefined) part.rotation.z = pose.roll;
      if (pose.height !== undefined) part.scale.y = pose.height;
      if (pose.length !== undefined) part.scale.x = pose.length;
    }
    cargoLight.intensity = 1.78 * (1 - f.shutter);
    led.intensity = 0;
    beams.forEach(({group,line,cross}) => {
      const distance = Math.abs(f.x - group.position.x);
      group.visible = distance < 1.05;
      line.visible = cross.visible = distance <= .738;
      if (distance < 1) {
        led.position.set(group.position.x,2.36,.36);
        led.intensity = .58 * (1-distance);
      }
    });
  };
}

export function release(root: T.Object3D) {
  const disposed = new Set<T.Material>();
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      if (disposed.has(material)) continue;
      material.map?.dispose();
      material.dispose();
      disposed.add(material);
    }
  });
}
