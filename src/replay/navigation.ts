import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { isRack, nearestBay, rackSlots, selectable, type OrbitView, type SceneApi, type Selection } from './inspection';
import type { Playback } from './usePlayback';

export interface SceneInput {
  interaction: Playback['interaction'];
  tooltip: HTMLElement;
  hover: (item: Selection | null) => void;
}

function owner(mesh: T.Object3D) {
  for (let node: T.Object3D | null = mesh; node; node = node.parent) {
    if (selectable(node.name)) return node;
  }
}

function visible(mesh: T.Object3D) {
  for (let node: T.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

export function navigation(canvas: HTMLCanvasElement, root: T.Group, camera: T.PerspectiveCamera,
  { interaction, tooltip, hover }: SceneInput, invalidate: () => void, signal: AbortSignal) {
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 2.6;
  controls.maxDistance = 145;
  controls.minPolarAngle = .075;
  controls.maxPolarAngle = Math.PI / 2 - .065;
  controls.rotateSpeed = .67;
  controls.zoomSpeed = 1.18;
  controls.zoomToCursor = true;
  const objects = new Map<string,T.Object3D>();
  const solids: T.Mesh[] = [];
  const owners = new Map<T.Object3D,T.Object3D>();
  root.traverse(node => {
    if (selectable(node.name)) objects.set(node.name,node);
    // Test occluding walls and equipment too. Ignore the scan light, painted
    // ground, highlights and fake contact shadows when deciding what was hit.
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return;
    solids.push(node);
    const target = owner(node);
    if (target) owners.set(node,target);
  });
  const slots = new Map<string,{ rack:T.Object3D; centre:T.Vector3 }>();
  // A ray through a vacant shelf should select that bay, not the rack behind it.
  // Place the pick surface at the back, leaving the carrier and moving parcel in front.
  const empty: { rack:T.Object3D; bounds:T.Box3; bay:string }[] = [];
  const depth = new T.Vector3(1.99,1.48,.02);
  for (const rack of objects.values()) {
    for (const {code:bay,x,y} of rackSlots(rack.name)) {
      slots.set(bay,{rack,centre:new T.Vector3(x,y+.845,.963)});
      if (objects.has('Stock_'+bay)) continue;
      const centre = rack.localToWorld(new T.Vector3(x,y+.845,-.64));
      empty.push({rack,bay,bounds:new T.Box3().setFromCenterAndSize(centre,depth)});
    }
  }
  const ray = new T.Raycaster();
  const mouse = new T.Vector2();
  const hitPoint = new T.Vector3();
  function pick(x: number, y: number): Selection | null {
    const rect = canvas.getBoundingClientRect();
    mouse.set(2*(x-rect.left)/rect.width-1, 1-2*(y-rect.top)/rect.height);
    ray.setFromCamera(mouse,camera);
    // The clip distance is perpendicular to the near plane, not along the
    // ray. Match the visible section even at the edges of an offset view.
    ray.near = camera.near / ray.ray.direction.dot(camera.getWorldDirection(hitPoint));
    const hit = ray.intersectObjects(solids,false).find(i => visible(i.object));
    const side = mouse.x > 0 ? 'left' : 'right';
    let nearest = hit?.distance ?? Infinity;
    let slot: Selection | undefined;
    for (const {rack,bounds,bay} of empty) {
      if (!rack.visible || !ray.ray.intersectBox(bounds,hitPoint)) continue;
      const distance = ray.ray.origin.distanceTo(hitPoint);
      if (distance >= ray.near && distance < nearest) {
        nearest = distance;
        slot = {node:rack.name, bay, side};
      }
    }
    if (slot) return slot;
    const node = hit && owners.get(hit.object);
    if (!node || !hit) return null;
    const local = node.worldToLocal(hitPoint.copy(hit.point));
    const bay = hit.object.userData.rackLabel ? (node.name === 'BayB' ? 'B-1-02' : undefined)
      : nearestBay(node.name,local.x,local.y);
    return { node:node.name, bay, side };
  }

  // Mark the exact shelf opening, leaving adjacent stock untouched.
  const marker = new T.Group();
  const bracket = new T.BoxGeometry(1,1,1);
  const paint = new T.MeshBasicMaterial({ color:0x24f6ec, toneMapped:false });
  for (const x of [-1,1]) for (const y of [-1,1]) {
    const arm = new T.Mesh(bracket,paint), leg = new T.Mesh(bracket,paint);
    arm.position.set(x*.824,y*.735,0);
    arm.scale.set(.34,.052,.032);
    leg.position.set(x*.968,y*.601,0);
    leg.scale.set(.052,.27,.032);
    marker.add(arm,leg);
  }

  // GLB instances share their source materials. Tint only the selected meshes.
  const saved = new Map<T.Mesh,T.MeshStandardMaterial>();
  let selected: Selection | null = null;
  function highlight(item: Selection | null) {
    const changedBay = selected !== null && selected.bay !== item?.bay;
    selected = item;
    const name = item?.node;
    marker.removeFromParent();
    const slot = item?.bay && slots.get(item.bay);
    if (slot && name === slot.rack.name) {
      slot.rack.add(marker);
      marker.position.copy(slot.centre);
    }
    const tracked = interaction.orbit.current?.follow;
    if (!signal.aborted && tracked && (tracked !== name || changedBay)) save();
    for (const [mesh,original] of saved) {
      if (mesh.material instanceof T.MeshStandardMaterial) mesh.material.dispose();
      mesh.material = original;
    }
    saved.clear();
    if (name) for (const [mesh,group] of owners) {
      if (group.name !== name || !(mesh instanceof T.Mesh)) continue;
      saved.set(mesh,mesh.material);
      mesh.material = mesh.material.clone();
      mesh.material.emissive.add(new T.Color(.005,.04,.105));
    }
    invalidate();
  }

  let hovered: Selection | null = null;
  let pointer: { x:number; y:number } | undefined;
  let dirty = false, lastPick = 0;
  function clearHover() {
    pointer = undefined;
    delete canvas.dataset.hover;
    if (hovered) hover(null);
    hovered = null;
  }
  // One hit test per visual frame at most. Recheck stationary cursors as cargo passes.
  function updateHover(now:number, moving:boolean) {
    if (!pointer || (!dirty && (!moving || now-lastPick < 90))) return;
    lastPick = now;
    dirty = false;
    const result = pick(pointer.x,pointer.y);
    if (result?.node !== hovered?.node || result?.bay !== hovered?.bay) hover(result);
    hovered = result;
    if (!result) {
      delete canvas.dataset.hover;
      return;
    }
    canvas.dataset.hover = result.node;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(8,Math.min(rect.width-188,pointer.x-rect.left+14));
    const y = pointer.y-rect.top;
    tooltip.style.transform = `translate(${x}px,${y < 54 ? y+19 : y-39}px)`;
  }

  const target = controls.target;
  const previousAim = new T.Vector3();
  const shift = new T.Vector3();
  const min = new T.Vector3(-18,.25,-8);
  const max = new T.Vector3(31,6,5);
  function save(follow?:string) {
    shift.copy(target).clamp(min,max).sub(target);
    target.add(shift);
    camera.position.add(shift);
    interaction.save({ eye:camera.position.toArray(), aim:target.toArray(), fov:camera.fov, follow });
    previousAim.copy(target);
    clearHover();
  }
  controls.addEventListener('change', () => {
    const follow = target.distanceToSquared(previousAim) < 1e-7 ? interaction.orbit.current?.follow : undefined;
    save(follow);
  });

  function focusedSlot(name: string) {
    const slot = selected?.bay && slots.get(selected.bay);
    return slot && slot.rack.name === name ? slot : undefined;
  }
  function focusPoint(name: string) {
    const node = objects.get(name)!;
    const slot = focusedSlot(name);
    if (slot) return node.localToWorld(slot.centre.clone().setZ(.36));
    const centre = isRack(name) ? new T.Vector3(1.08,2.6,0)
      : name === 'Lorry' ? new T.Vector3(4.48,1.84,0)
      : new T.Vector3(0,name === 'Parcel' ? .53 : name === 'Robot' ? .59 : .72,0);
    return node.localToWorld(centre);
  }
  const reserved = () => Math.min(304, canvas.clientWidth*.4);
  const panels = [0,1,2,3].map(i => root.getObjectByName('Shutter'+i)!);
  const near = camera.near;
  function cutaway(follow?:string) {
    controls.zoomToCursor = !follow;
    // Look through the front aisle or trailer wall only during explicit inspection.
    const rear = !!follow && /^(Aisle[AC]|(?:Stock|Tray)_[AC]-)/.test(follow);
    objects.get('BayB')!.visible = !rear;
    // Look past the staging lane when inspecting a specific rear bay.
    // Retain the entire shelf opening, including the near face of its stock.
    camera.near = rear && (!isRack(follow) || focusedSlot(follow))
      ? Math.max(near,camera.position.distanceTo(target)-2.05) : near;
    for (const panel of panels) panel.visible = follow !== 'Parcel';
  }
  function place(view: OrbitView) {
    target.fromArray(view.aim);
    camera.position.fromArray(view.eye);
    if (view.follow && objects.has(view.follow)) {
      const centre = focusPoint(view.follow);
      camera.position.sub(target).add(centre);
      target.copy(centre);
    }
    camera.fov = view.fov;
    camera.lookAt(target);
    // Offset the projection, not the orbit pivot. Large vehicles and shelving
    // stay centred in the available area without rotating around the card.
    if (selected && selected.node === view.follow) {
      const {clientWidth:w, clientHeight:h} = canvas;
      const inset = reserved() * (isRack(selected.node) || selected.node === 'Lorry' ? .5 : .26);
      if (w && h) camera.setViewOffset(w,h,selected.side === 'left' ? -inset : inset,0,w,h);
    }
    previousAim.copy(target);
  }
  function locate(name:string) {
    if (!objects.has(name)) return;
    const bay = focusedSlot(name);
    const wide = name === 'Lorry' || (isRack(name) && !bay);
    const available = Math.max(1,canvas.clientWidth-reserved()) / Math.max(1,canvas.clientHeight);
    const span = wide ? Math.max(7.9,11.8/available)
      : bay ? Math.max(2.94,3.35/available) : Math.max(3.58,3.5/available);
    const distance = .5*span / Math.tan(26*Math.PI/360);
    target.copy(focusPoint(name));
    camera.fov = 26;
    camera.position.set(isRack(name) ? .08 : .44,bay ? .14 : isRack(name) ? .34 : .42,1)
      .normalize().multiplyScalar(distance).add(target);
    save(name);
  }
  function zoom(scale:number) {
    const distance = T.MathUtils.clamp(camera.position.distanceTo(target)*scale,controls.minDistance,controls.maxDistance);
    camera.position.sub(target).setLength(distance).add(target);
    save(interaction.orbit.current?.follow);
  }
  const api:SceneApi = { highlight, free: () => save(), zoom, locate };

  let press: { id:number; x:number; y:number; click:boolean } | undefined;
  const capture = { signal, capture:true };
  canvas.addEventListener('pointerdown',event => {
    clearHover();
    if (press) { press.click = false; return; }
    press = { id:event.pointerId, x:event.clientX, y:event.clientY, click:event.button === 0 };
  },capture);
  canvas.addEventListener('pointermove',event => {
    if (press) {
      if (press.click && Math.hypot(event.clientX-press.x,event.clientY-press.y) < 5) {
        event.stopImmediatePropagation();
        return;
      }
      press.click = false;
      canvas.dataset.drag = 'true';
    } else if (event.pointerType !== 'touch') {
      pointer = { x:event.clientX, y:event.clientY };
      dirty = true;
    }
  },capture);
  function release(event:PointerEvent) {
    if (!press || press.id !== event.pointerId) return;
    const clicked = press.click && event.type === 'pointerup' &&
      Math.hypot(event.clientX-press.x,event.clientY-press.y) < 5;
    press = undefined;
    delete canvas.dataset.drag;
    if (clicked) interaction.select(pick(event.clientX,event.clientY));
  }
  canvas.addEventListener('pointerup',release,capture);
  canvas.addEventListener('pointercancel',release,capture);
  canvas.addEventListener('lostpointercapture',release,capture);
  canvas.addEventListener('pointerleave',clearHover,{signal});
  canvas.addEventListener('keydown',event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (['+','=','-'].includes(event.key)) zoom(event.key === '-' ? 1.22 : 1/1.22);
    else if (event.key.startsWith('Arrow')) {
      const v = new T.Spherical().setFromVector3(camera.position.clone().sub(target));
      if (event.key === 'ArrowLeft') v.theta -= .14;
      if (event.key === 'ArrowRight') v.theta += .14;
      if (event.key === 'ArrowUp') v.phi -= .11;
      if (event.key === 'ArrowDown') v.phi += .11;
      v.phi = T.MathUtils.clamp(v.phi,controls.minPolarAngle,controls.maxPolarAngle);
      camera.position.setFromSpherical(v).add(target);
      save(interaction.orbit.current?.follow);
    } else return;
    event.preventDefault();
  },{signal});

  return {
    api, target, place, updateHover, cutaway,
    dispose() {
      controls.dispose();
      highlight(null);
      bracket.dispose();
      paint.dispose();
    },
  };
}
