import * as T from 'three';
import { lens, epoxyFloor } from './finish';
import { cameraPose } from './camera';
import { prepareScene, release, warehouseAsset } from './models';
import { warehouseRoute } from './route';
import { motionAt } from './motion';
import { navigation, type SceneInput } from './navigation';
import type { OrbitView } from './inspection';
import type { LivePlayhead } from './usePlayback';

// Procedural HDR softboxes model the long roof apertures, window bands and
// bright loading doors. They give the rollers, glazing and paint distinct lusters.
export function skylights(renderer: T.WebGLRenderer) {
  const w = 256, h = 128;
  const pixels = new Float32Array(w*h*4);
  for (let y = 0; y < h; ++y) {
    const elevation = (y/h-.5)*Math.PI;
    const up = Math.sin(elevation);
    for (let x = 0; x < w; ++x) {
      const a = x/w*2*Math.PI;
      const side = Math.abs(Math.cos(a));
      let amount = up < 0 ? .32 + .24 * -up : .35 + .25*up;
      if (up > .53 && Math.abs(Math.sin(Math.cos(a)*Math.cos(elevation)*15)) < .32) amount += 3.6;
      if (up > .1 && up < .52 && side > .8 && (x%7) > 0) amount += side*2.92;
      if (up > -.08 && up < .5 && x >= 48 && x < 69) amount += 1.85;
      if (up > -.05 && up < .07) amount *= .34;
      pixels.set([amount*.91,amount*.96,amount*1.06,1],4*(y*w+x));
    }
  }
  const hdr = new T.DataTexture(pixels,w,h,T.RGBAFormat,T.FloatType);
  hdr.mapping = T.EquirectangularReflectionMapping;
  hdr.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(hdr);
  hdr.dispose();
  pmrem.dispose();
  return env;
}

export async function mountWarehouse(canvas: HTMLCanvasElement, tag: HTMLElement, layer: HTMLElement, head: LivePlayhead, signal: AbortSignal, input: SceneInput) {
  const root = await warehouseAsset();
  if (signal.aborted) return;
  const animate = prepareScene(root);
  const scene = new T.Scene();
  scene.background = new T.Color(0xe2ecfc);
  scene.fog = new T.Fog(0xdbe6f7, 10, 32);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  const env = skylights(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = .62;
  const camera = new T.PerspectiveCamera(26, 2, .32, 180);
  const finish = lens(renderer,camera);
  const reflection = renderer.extensions.has('EXT_color_buffer_float') ? epoxyFloor(scene) : null;
  const sky = new T.HemisphereLight(0xf8fbff,0xd8e7ff,.45);
  const sun = new T.DirectionalLight(0xfff6e9,1.82);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.normalBias = .016;
  sun.shadow.bias = -.00016;
  sun.shadow.radius = 3.2;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 85;
  const edge = new T.DirectionalLight(0xc5ddff,.79);
  edge.position.set(1,5,-7);
  scene.add(root, sun, sun.target, sky, edge);
  const point = new T.Vector3();
  const route = warehouseRoute(layer,camera);
  let lastTime = -1, lastWide = false, aspect = 1, width = 0, height = 0;
  let lastOrbit: OrbitView | null = null;
  const nav = navigation(canvas,root,camera,input,() => { lastTime = -1; },signal);
  const walls = ['Hall','DockDoors'].map(name => root.getObjectByName(name)!);
  function size() {
    width = Math.max(2, canvas.clientWidth);
    height = Math.max(2, canvas.clientHeight);
    aspect = width / height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55, 1850 / width));
    renderer.setSize(width,height,false);
    finish.size(canvas.width,canvas.height);
    lastTime = -1;
  }
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  size();
  let id = 0;
  function draw() {
    const { time, wide } = head.current;
    const orbit = input.interaction.orbit.current;
    const moving = lastTime !== time || lastWide !== wide || lastOrbit !== orbit;
    if (!moving) return false;
    lastTime = time; lastWide = wide; lastOrbit = orbit;
    const f = motionAt(time);
    animate(f);
    if (camera.view?.enabled) camera.clearViewOffset();
    camera.aspect = aspect;
    if (orbit) {
      nav.place(orbit);
    } else {
      const pose = cameraPose(f,wide,aspect);
      camera.fov = pose.fov;
      camera.position.set(...pose.eye);
      nav.target.set(...pose.aim);
      camera.lookAt(nav.target);
    }
    nav.cutaway(orbit?.follow);
    const distance = camera.position.distanceTo(nav.target);
    const field = 2*distance*Math.tan(camera.fov*Math.PI/360);
    const overview = orbit ? field > 10 : wide;
    // Cut away the outer facade when orbiting behind it.
    const behind = !!orbit && camera.position.z < -8.1;
    walls[0].visible = !behind && !(orbit && camera.position.x < -18.5);
    walls[1].visible = !behind;
    camera.updateProjectionMatrix();
    (scene.fog as T.Fog).near = distance + (overview ? 5 : 1.9);
    (scene.fog as T.Fog).far = distance + (overview ? 38 : 17);
    const half = overview ? 32 : Math.min(15, Math.max(7.5, field*aspect*.73));
    const shadow = sun.shadow.camera;
    shadow.left=-half; shadow.right=half; shadow.top=half; shadow.bottom=-half;
    shadow.updateProjectionMatrix();
    const track = Math.round(nav.target.x*64)/64;
    sun.position.set(track-10,19,17);
    sun.target.position.set(track,0,0);
    if (reflection) reflection.visible = !overview && nav.target.x < 17;
    finish.render(scene,distance,overview || !!orbit);
    tag.style.visibility = wide && !orbit ? 'visible' : 'hidden';
    if (wide && !orbit) {
      route(f,width,height);
      point.set(f.x, f.loaded ? 4.6 : f.y+1.94, f.z).project(camera);
      const x = Math.min(width-53,Math.max(53,(point.x+1)*width*.5));
      const y = Math.max(49,(1-point.y)*height*.5 - 10);
      tag.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
    }
    return true;
  }
  function tick() {
    nav.updateHover(performance.now(), draw());
    id = requestAnimationFrame(tick);
  }
  const dispose = () => {
    cancelAnimationFrame(id);
    resize.disconnect();
    nav.dispose();
    release(root);
    reflection?.geometry.dispose();
    reflection?.dispose();
    finish.dispose();
    env.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    if (!canvas.isConnected) renderer.forceContextLoss();
  };
  signal.addEventListener('abort', dispose, { once: true });
  tick();
  return nav.api;
}
