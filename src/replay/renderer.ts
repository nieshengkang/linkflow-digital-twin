import * as T from 'three';
import { buildModels } from './models';
import { clamp, motionAt, sortingGateX } from './motion';
import type { LivePlayhead } from './usePlayback';

export function mountWarehouse(canvas: HTMLCanvasElement, tag: HTMLElement, head: LivePlayhead) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xe3eefc);
  scene.fog = new T.Fog(0xe6f0fc, 24, 48);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const camera = new T.OrthographicCamera(-9,9,4,-4,.1,100);
  const sky = new T.HemisphereLight(0xfafcff,0xc7dbff,1.75);
  const sun = new T.DirectionalLight(0xfff6e9,2.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.normalBias = .016;
  sun.shadow.bias = -.00014;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  const fill = new T.DirectionalLight(0xdaecff,.68);
  fill.position.set(0,6,-5);
  scene.add(sun, sun.target, sky, fill);
  const m = buildModels(scene);
  const point = new T.Vector3();
  let lastTime = -1, lastWide = false, aspect = 1, width = 0, height = 0;
  function size() {
    width = Math.max(2, canvas.clientWidth);
    height = Math.max(2, canvas.clientHeight);
    aspect = width / height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6, 1850 / width));
    renderer.setSize(width,height,false);
    lastTime = -1;
  }
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  size();
  let id = 0;
  function draw() {
    id = requestAnimationFrame(draw);
    const { time, wide } = head.current;
    if (lastTime === time && wide === lastWide) return;
    lastTime = time; lastWide = wide;
    const f = motionAt(time);
    m.parcel.position.set(f.x,f.y,f.z);
    m.parcel.rotation.y=f.yaw;
    m.robot.position.set(f.agvX,0,f.agvZ);
    m.robot.rotation.y=f.agvYaw;
    m.pusher.position.z=f.diverter;
    m.platform.position.y=f.deck;
    m.liftGroup.position.set(-8,1.05+f.hoist*.83,0);
    m.forkGroup.position.set(-8,1.05+f.hoist*.83,-2.04*f.fork);
    m.lorry.position.x=8+f.truckTravel;
    m.door.scale.y=Math.max(.002,f.shutter);
    m.wheels.forEach(wheel=>{wheel.rotation.z=-f.truckTravel/.61;});
    m.scanners.forEach((ray,i)=>{
      ray.visible = Math.abs(f.x-(i===0 ? -11.62 : sortingGateX)) < 1.23;
      ray.scale.x = .96 + .04 * Math.sin(time/34);
    });
    const truckFrame = clamp((f.s - 3.85) / 1.05);
    const centerX = wide ? 3 + f.truckTravel*.48 : f.x + .62 + truckFrame*.43;
    const centerY = wide ? 1.55 : 1.5 + f.hoist*.43 + truckFrame*.32;
    const centerZ = wide ? 0 : f.z*.49;
    const viewHeight = wide ? Math.max(12.8,(37 + f.truckTravel)/aspect)
      : Math.max(6.35 + .84 * truckFrame,(10.5 + truckFrame*4.7)/aspect);
    const viewW = viewHeight*aspect;
    camera.left=-viewW/2; camera.right=viewW/2; camera.bottom=-viewHeight/2; camera.top=viewHeight/2;
    camera.position.set(centerX+(wide?1.4:5.7),centerY+(wide?11.6:8.25),centerZ+17);
    camera.lookAt(centerX,centerY,centerZ);
    camera.updateProjectionMatrix();
    const half = wide ? 29 : Math.max(11, viewW*.55);
    const shadow = sun.shadow.camera;
    shadow.left=-half; shadow.right=half; shadow.top=half; shadow.bottom=-half;
    shadow.updateProjectionMatrix();
    sun.position.set(centerX+7,20,11);
    sun.target.position.set(centerX,0,0);
    renderer.render(scene,camera);
    const scannerDistance = Math.min(Math.abs(f.x+11.62), Math.abs(f.x-sortingGateX));
    const nearScanner = clamp((2.05 - scannerDistance) / 1.1);
    const tagHeight = f.y + 1.66 + 1.19 * nearScanner + 1.19 * clamp((f.x - 7.4) / 1.3);
    point.set(f.x,tagHeight,f.z).project(camera);
    const x = Math.min(width-62,Math.max(62,(point.x+1)*width*.5));
    const y = Math.max(36,(1-point.y)*height*.5 - 6);
    tag.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
  }
  draw();
  return () => {
    cancelAnimationFrame(id);
    resize.disconnect();
    m.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    if (!canvas.isConnected) renderer.forceContextLoss();
  };
}
