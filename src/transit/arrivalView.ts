import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { combineFinishes } from '../hub/surfaces';
import { decal, release } from '../replay/models';
import { skylights } from '../replay/renderer';
import { arrivalFrame, arrivalManifest, readerX } from './arrivalMotion';
import type { TruckUnit } from '../types';

export interface ArrivalProps {
  truck: TruckUnit;
  progress: number;
  head?: {current:number};
  selectedBoxId?: string;
  onSelect?: (id: string) => void;
}

function disposeModel(root: T.Object3D) {
  const images = new Set<ImageBitmap>();
  root.traverse(node => {
    if (node instanceof T.Mesh) {
      const image = node.material.map?.image;
      if (image?.close) images.add(image);
    }
  });
  release(root);
  for (const image of images) image.close();
}

export async function mountArrival(
  canvas: HTMLCanvasElement, tip: HTMLElement, current: () => ArrivalProps, signal: AbortSignal,
) {
  const response = await fetch('/assets/replay/arrival.glb', { signal });
  if (!response.ok) throw new Error('Arrival asset ' + response.status);
  const file = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  const root = file.scene;
  const scene = new T.Scene();
  scene.add(root);
  signal.addEventListener('abort', () => disposeModel(scene), { once: true });
  if (signal.aborted) {
    disposeModel(scene);
    return;
  }
  combineFinishes(file);
  const part = (name: string) => {
    const obj = root.getObjectByName(name);
    if (!obj) throw new Error('Missing receiving station part ' + name);
    return obj;
  };
  const { truck } = current();
  const items = arrivalManifest(truck);
  const shutter = part('Curtain'), bridge = part('DockBridge');
  const drives = [0, 1, 2].map(row => part('Drive' + row));
  part('ArrivalCooler').visible = truck.id === 'trk-02';
  // Replace the editable Blender example with the actual vehicle manifest.
  const freight = part('ArrivalFreight');
  freight.clear();
  const library = part('TemplateLibrary');
  library.visible = false;
  const units = items.map(item => {
    const unit = library.getObjectByName(item.mesh)!.clone();
    unit.name = item.id.toUpperCase();
    unit.position.set(item.start, 1.41, item.z);
    unit.traverse(node => { node.userData.box = item.id; });
    freight.add(unit);
    return unit;
  });
  decal(root, truck.destination, [-3.795, 3.045, -6.528], 6.38, .926, '', '#f7fcff');
  decal(root, truck.code, [8.896, 1.59, 1.558], .824, .198, '#f8faff', '#103f86');
  decal(root, truck.plate, [11.454, .755, 0], .554, .14, '#ffc130', '#15232b').rotation.y = Math.PI / 2;
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.material.map) obj.material.map.anisotropy = 4;
  });

  const scanner = new T.Mesh(new T.BoxGeometry(.024, 1.009, .857),
    new T.MeshBasicMaterial({ color: 0x00dcff, transparent: true, opacity: .6,
      depthWrite: false, blending: T.AdditiveBlending }));
  const selection = new T.Box3Helper(new T.Box3(), new T.Color(0x00d8ff));
  selection.renderOrder = 2;
  const dots = items.map(item => {
    const led = new T.Mesh(new T.BoxGeometry(.294,.022,.037), new T.MeshBasicMaterial());
    led.position.set(item.end,1.538,1.494 + (item.row - 1) * .049);
    scene.add(led);
    return led;
  });
  scene.add(scanner, selection);
  signal.addEventListener('abort', () => selection.dispose(), { once: true });
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  signal.addEventListener('abort', () => {
    renderer.dispose();
    if (!canvas.isConnected) renderer.forceContextLoss();
  }, { once: true });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.background = new T.Color(0xe6edf8);
  const env = skylights(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = .58;
  signal.addEventListener('abort', () => env.dispose(), { once: true });
  const sun = new T.DirectionalLight(0xfff4df, 2.16);
  sun.position.set(-5, 15, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.normalBias = .014;
  sun.shadow.bias = -.00017;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: .3, far: 42 });
  sun.shadow.camera.updateProjectionMatrix();
  signal.addEventListener('abort', () => sun.shadow.dispose(), { once: true });
  const rim = new T.DirectionalLight(0xbcdcff, 1.16);
  rim.position.set(7, 4, -8);
  scene.add(sun, rim, new T.HemisphereLight(0xf3faff,0xc6d7e4,.51));
  const camera = new T.PerspectiveCamera(31, 1, .17, 135);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.minPolarAngle = .09;
  controls.maxPolarAngle = 1.431;
  controls.minAzimuthAngle = -1.42;
  controls.maxAzimuthAngle = 1.42;
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let frame = 0, down: T.Vector2 | undefined, hover: string | undefined;
  function draw() {
    frame = 0;
    const { head, truck, progress: sample, selectedBoxId } = current();
    const progress = head ? head.current - truck.transport!.unloadAt : sample;
    if (head && progress > -1 && progress < items.length + 1) update();
    const state = arrivalFrame(items, progress);
    shutter.scale.y = state.curtain;
    bridge.scale.x = state.bridge;
    drives.forEach((node, row) => { node.rotation.z = state.turns[row]; });
    scanner.visible = state.scan >= 0;
    scanner.position.set(readerX, 1.917, (state.scan - 1) * .918);
    units.forEach((unit, i) => {
      unit.position.x = state.positions[i];
      dots[i].material.color.setHex(i < state.active ? 0x00d89a : i === state.active ? 0xffb31d : 0x293948);
    });
    const selected = items.findIndex(item => item.id === selectedBoxId);
    selection.visible = selected >= 0;
    if (selected >= 0) selection.box.setFromObject(units[selected]).expandByScalar(.035);
    renderer.render(scene, camera);
    const i = hover ? items.findIndex(item => item.id === hover) : selected;
    tip.hidden = true;
    if (i >= 0) {
      const { id, z, height, label } = items[i];
      const p = new T.Vector3(state.positions[i],1.53+height,z).project(camera);
      if (Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1) {
        tip.textContent = id.toUpperCase() + ' · ' + label;
        tip.hidden = false;
        tip.style.left = Math.max(87,Math.min(canvas.clientWidth-87,(p.x+1)*canvas.clientWidth/2)) + 'px';
        tip.style.top = Math.max(38,(1-p.y)*canvas.clientHeight/2) + 'px';
      }
    }
  }
  function update() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  function reset() {
    controls.target.set(1,1.62,0);
    const distance = Math.max(13.2,24.55/camera.aspect) / (2 * Math.tan(camera.fov * Math.PI / 360));
    camera.position.set(.38,.551,1).setLength(distance).add(controls.target);
    controls.maxDistance = distance*1.36;
    controls.update();
    update();
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,1920/w));
    renderer.setSize(w,h,false);
    reset();
  }
  function hit(e: PointerEvent): string | undefined {
    const r = canvas.getBoundingClientRect();
    pointer.set(2*(e.clientX-r.left)/r.width-1, 1-2*(e.clientY-r.top)/r.height);
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects(units,true)[0]?.object.userData.box;
  }
  const clear = () => { hover = undefined; down = undefined; canvas.style.cursor = ''; update(); };
  canvas.addEventListener('pointerleave',clear,{signal});
  canvas.addEventListener('pointercancel',clear,{signal});
  canvas.addEventListener('pointerdown',e => {
    if (e.isPrimary && !e.button) down = new T.Vector2(e.clientX,e.clientY);
  },{signal});
  canvas.addEventListener('pointermove',e => {
    hover = e.buttons ? undefined : hit(e);
    canvas.style.cursor = hover ? 'pointer' : e.buttons ? 'grabbing' : '';
    update();
  },{signal});
  canvas.addEventListener('pointerup',e => {
    if (down && Math.hypot(e.clientX-down.x,e.clientY-down.y)<5) {
      const id = hit(e);
      if (id) current().onSelect?.(id);
    }
    clear();
  },{signal});
  canvas.addEventListener('dblclick',reset,{signal});
  controls.addEventListener('change',update);
  const observer = new ResizeObserver(resize);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.removeEventListener('change',update);
    controls.dispose();
  }, {once:true});
  observer.observe(canvas);
  resize();
  return update;
}
