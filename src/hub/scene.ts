import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { lens, epoxyFloor } from '../replay/finish';
import { contactTexture, decal, release } from '../replay/models';
import { skylights } from '../replay/renderer';
import { nearestBay } from '../replay/inspection';
import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from '../data/mockData';
import { bayPoint, carrier, cargoPoint, jobs, jobFor, posesAt, rackCentres, rackZ, slotPose, truckLane, type Point } from './plan';
import { arrivals, departures, docks, onTruck, truckPose } from './yard';
import { returnPoint } from './returnLoad';
import { intakeCount, intakeId, intakeIndex, intakeScan, readers, tote } from './plan';
import type { Hub, HubView, HubTarget } from './useHub';
import { equipment, stationPoint, type StationId } from './equipment';
import { combineFinishes } from './surfaces';
import { isWorkId, tasks, workIds, taskOf } from './work';
import { reserveTasks } from './reserve';
import { packScale } from './packing';
import { flight, prepareBuildings, type ColdPart } from './buildings';
import { exterior, panelView, entrances, type Portal } from './site';
import { coldTransferAt } from './coldTransfer';
import { move } from './timing';

let asset:Promise<T.Group>|undefined;
const rackNames=['AisleA','BayB','AisleC'];
const presets: Record<HubView,{centre:Point; direction:Point; width:number; height:number}> = {
  park:{centre:[17,3,5],direction:[.46,.77,1],width:114,height:78},
  gate:{centre:[63.4,1.5,22.3],direction:[.41,.74,1],width:34,height:20},
  outbound:{centre:[58,1,-3.5],direction:[.48,.63,1],width:30,height:16},
  queue:{centre:[45,1.1,24.8],direction:[.18,.72,1],width:38,height:18},
  quality:{centre:[-.3,1.6,24.87],direction:[.18,.78,1],width:21,height:13.5},
  all:{centre:[1.8,3.4,-5.7],direction:[.26,.64,1],width:65,height:46.5},
  cold:{centre:[19.4,3.35,-19.56],direction:[.22,.52,1],width:23.5,height:17.8},
  reserve:{centre:[-5.93,5.94,-18.55],direction:[.28,.54,1],width:36,height:20.3},
  storage:{centre:[-4.4,2.28,-8.5],direction:[.06,.26,1],width:30.7,height:10.3},
  intake:{centre:[-10.48,1.04,9.3],direction:[.23,.79,1],width:22,height:11.6},
  staging:{centre:[6.95,1.12,11.96],direction:[.18,.49,1],width:19.4,height:9.6},
  yard:{centre:[38,1.78,12.6],direction:[.31,.98,1],width:74,height:51},
  shipping:{centre:[15.76,1.96,1.66],direction:[.69,1.39,1],width:26,height:21.8},
};
function same(a:HubTarget|null,b:HubTarget|null) {
  return a?.id===b?.id && a?.position===b?.position;
}

function centre(target:HubTarget,t:number):Point {
  const {id,view,position}=target;
  if(view==='work') return tasks[id].at(t).p;
  if(view==='equipment') return stationPoint(id,t);
  if(view==='intake') return tote(intakeIndex(id),t).p;
  if(view==='truck') {
    const lane=truckLane(id);
    if(position==='RT-03') return returnPoint(t);
    return position ? slotPose(position,t).p : onTruck(lane,t,[5.62,1.82,0]).p;
  }
  if(view==='rack') return position ? bayPoint(position) : [rackCentres[RACK_ZONES.findIndex(r=>r.id===id)],2.32,rackZ];
  if(view==='agv') {
    const a=carrier(jobs[AGV_UNITS.findIndex(unit=>unit.id===id)],t);
    return [a.x,.52,a.z];
  }
  return cargoPoint(BOX_CATALOG.find(b=>b.id===id)!,t);
}

function inTruck(target:HubTarget,t:number) {
  if (target.view==='truck') return target.id;
  const box=BOX_CATALOG.find(b=>b.id===target.id);
  return box && t >= (jobFor(box.id)?.handoff ?? 0) ? box.truckId : undefined;
}

// Repeated Blender parts retain their own transform and raycast identity.
// Upload the matrices together so all the cartons, wheels and pallets sharing
// one primitive take just one draw call per material, also in the shadow pass.
function batchParts(root:T.Group,meshes:T.Mesh[]) {
  const buckets=new Map<string,T.Mesh[]>();
  for(const mesh of meshes) {
    if(Array.isArray(mesh.material)) continue;
    const key=mesh.geometry.uuid+'-'+mesh.material.uuid;
    if(!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key)!.push(mesh);
  }
  const batches:{list:T.Mesh[];instances:T.InstancedMesh}[]=[];
  for(const list of buckets.values()) {
    if(list.length<2) continue;
    const first=list[0];
    const instances=new T.InstancedMesh(first.geometry,first.material,list.length);
    instances.frustumCulled=false;
    instances.castShadow=instances.receiveShadow=true;
    instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(instances);
    for(const mesh of list) mesh.layers.set(1);
    batches.push({list,instances});
  }
  return {
    update() {
      root.updateMatrixWorld();
      for(const {list,instances} of batches) {
        let count=0;
        for(const mesh of list) {
          let parent:T.Object3D|null=mesh;
          while(parent && parent.visible) parent=parent.parent;
          if(!parent) instances.setMatrixAt(count++,mesh.matrixWorld);
        }
        instances.count=count;
        instances.instanceMatrix.needsUpdate=true;
      }
    },
    dispose(){for(const b of batches)b.instances.dispose();},
  };
}

export async function mountHub(canvas:HTMLCanvasElement,layer:HTMLElement,tip:HTMLElement,
  ref:{current:Hub},signal:AbortSignal) {
  asset ??= new GLTFLoader().loadAsync('/assets/replay/hub.glb').then(combineFinishes)
    .catch(error=>{asset=undefined;throw error;});
  const root=(await asset).clone(true);
  if (signal.aborted) return;
  const parts=new Map<string,T.Object3D>();
  const solids:T.Mesh[]=[];
  root.traverse(o=>{
    if(o.name) parts.set(o.name,o);
    if(!(o instanceof T.Mesh)) return;
    solids.push(o);
    o.castShadow=true;
    o.receiveShadow=true;
    if (o.material.map && !o.material.map.isDataTexture) o.material.map.anisotropy=8;
  });
  const get=(key:string)=>{
    const part=parts.get(key);
    if(!part) throw new Error('Missing hub object '+key);
    return part;
  };
  // Each tracked bay has one local section plane. Clip its foreground
  // members just inside the front cross-brace, keeping the support beam
  // and the rest of the bank in view while the forks enter the pallet.
  const sections=reserveTasks.map(job=>{
    const [bank,column]=job.source.split('-').map(v=>Number(v.replace('H','')));
    const rack=get('RackBank'+bank);
    const front=Array.from({length:7-column},(_,n)=>get('HighStock'+bank+'_'+(column+1+n)));
    const cut=rack.clone(true);
    const plane=new T.Plane(new T.Vector3(0,0,-1),job.slot[2]+.74);
    cut.traverse(part=>{
      if(!(part instanceof T.Mesh)) return;
      part.material=part.material.clone();
      part.material.clippingPlanes=[plane];
      part.material.clipShadows=true;
    });
    cut.visible=false;
    rack.parent!.add(cut);
    return {rack,cut,front};
  });
  const targets=new Map<T.Object3D,HubTarget>();
  const destination=(node:T.Object3D,d:HubTarget)=>node.traverse(o=>{if(o instanceof T.Mesh) targets.set(o,d);});
  for(const key of ['RT-03','ReturnShuttle','ReturnBay']) {
    destination(get(key),{view:'truck',id:'trk-03',position:'RT-03'});
  }
  for(const box of BOX_CATALOG) destination(get(box.code),{view:'box',id:box.id});
  for(let i=0;i<intakeCount;i++) destination(get('Tote'+i),{view:'intake',id:intakeId(i)});
  for(const id of Object.keys(equipment) as StationId[]) {
    for (const name of equipment[id].nodes) destination(get(name),{view:'equipment',id});
  }
  // Register the load after its carrier so that selecting a pallet always
  // follows the same physical item, including nested parts and labels.
  for(const id of workIds) destination(get(tasks[id].node),{view:'work',id});
  const contact=contactTexture();
  const plane=new T.PlaneGeometry(1,1);
  function shade(parent:T.Object3D,x:number,z:number,w:number,h:number,opacity:number,y=.024) {
    const shadow=new T.Mesh(plane,new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,opacity}));
    shadow.rotation.x=-Math.PI/2;
    shadow.position.set(x,y,z);
    shadow.scale.set(w,h,1);
    parent.add(shadow);
  }
  const heats:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[]=[];
  const empty:T.Mesh[]=[];
  const rackDetails=new T.Group();
  root.add(rackDetails);
  const ring=new T.Mesh(new T.RingGeometry(1.26,1.311,80),new T.MeshBasicMaterial({color:0x0bb7fc,side:T.DoubleSide}));
  const robots:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>[]=[];
  for(let i=0;i<3;i++) {
    const rack=get(rackNames[i]+'_Zone'), truck=get('Truck'+(i+1)), robot=get('AGV'+(i+1));
    destination(rack,{view:'rack',id:RACK_ZONES[i].id});
    destination(robot,{view:'agv',id:AGV_UNITS[i].id});
    destination(truck,{view:'truck',id:TRUCK_UNITS[i].id});
    shade(rackDetails,rackCentres[i],rackZ,12.53,3.91,.48);
    shade(robot,0,0,3.56,3.02,.55);
    shade(truck,5.6,0,15.7,5.61,.51,.043);
    for(const x of [1.274,2.394,5.888,8.146]) shade(truck,x*1.258,0,1.91,4.93,.56,.044);
    const halo=i===0?ring:ring.clone();
    if(i) halo.material=ring.material.clone();
    halo.rotation.x=-Math.PI/2;
    halo.position.y=.032;
    robot.add(halo);
    robots.push(halo);
    for(const b of RACK_ZONES[i].bays) {
      const [x,y,z]=bayPoint(b.bayCode);
      const mat=new T.MeshBasicMaterial({transparent:true,opacity:.4,depthWrite:false});
      const cell=new T.Mesh(plane,mat);
      cell.scale.set(1.99,1.43,1);
      cell.position.set(x,y+.793,z+.954);
      cell.visible=false;
      root.add(cell);
      heats.push(cell);
      const d:HubTarget={view:'rack',id:RACK_ZONES[i].id,position:b.bayCode};
      const tag=decal(rackDetails,b.bayCode,[x,y-.085,z+.909],.82,.136);
      solids.push(tag);
      targets.set(tag,d);
      const proxy=new T.Mesh(plane,mat);
      proxy.scale.set(2.03,1.57,1);
      proxy.position.set(x,y+.78,z-.66);
      proxy.visible=false;
      root.add(proxy);
      empty.push(proxy);
      targets.set(proxy,d);
    }
  }
  shade(get('ReturnShuttle'),0,0,2.47,1.98,.51);
  shade(root,-10.5,6.55,25.4,8.74,.23);
  for (let i=0;i<7;i++) shade(root,-19.5+i*4.5,-19.9,4.29,16.2,.47);
  for (const x of [-17.45,-4.05]) shade(root,x,11.92,3.8,3.91,.31);
  for (const x of [-11.26,-9.93]) shade(root,x,10.98,1.86,1.61,.43);
  shade(root,1.7,12.2,9,6.3,.31);
  shade(get('Forklift'),-.16,0,4.17,2.32,.62);
  shade(get('TransferCart'),0,0,2.05,1.85,.54);
  shade(get('BufferLoadF'),0,0,1.84,1.56,.42,.015);
  shade(root,19.5,-19.4,24,18.96,.42);
  const scans=readers.map(([x,z])=>{
    const beam=new T.Mesh(new T.BoxGeometry(.035,1.41,1.334),new T.MeshBasicMaterial({
      color:0x00eeff,transparent:true,opacity:.53,blending:T.AdditiveBlending,depthWrite:false}));
    beam.position.set(x,1.735,z);
    root.add(beam);
    return beam;
  });
  const activeBerth=new T.Mesh(new T.PlaneGeometry(11.98,4.98),
    new T.MeshBasicMaterial({color:0x00a1fa,transparent:true,opacity:.28,depthWrite:false}));
  activeBerth.rotation.x=-Math.PI/2;
  root.add(activeBerth);
  const buildings=prepareBuildings(root,get);
  const batches=batchParts(root,solids);
  const scene=new T.Scene();
  scene.background=new T.Color(0xdbe6f2);
  const fog=scene.fog=new T.Fog(0xe5eef9,40,105);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;
  renderer.localClippingEnabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.NeutralToneMapping;
  const env=skylights(renderer);
  scene.environment=env.texture;
  scene.environmentIntensity=.58;
  const camera=new T.PerspectiveCamera(30,2,.22,420);
  const finish=lens(renderer,camera);
  const floor=renderer.extensions.has('EXT_color_buffer_float')?epoxyFloor(scene):null;
  const sun=new T.DirectionalLight(0xfff3de,2.36);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.normalBias=.018;
  sun.shadow.bias=-.00016;
  sun.shadow.camera.far=108;
  const edge=new T.DirectionalLight(0xc3e7ff,1.07);
  edge.position.set(4,5,-7);
  scene.add(root,new T.HemisphereLight(0xf5fbff,0xbac9dc,.46),sun,sun.target,edge);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=2.75;
  controls.maxDistance=240;
  controls.minPolarAngle=.075;
  controls.maxPolarAngle=Math.PI/2-.065;
  controls.rotateSpeed=.68;
  controls.zoomSpeed=1.13;
  const aim=controls.target;
  let area=ref.current.view,revision=ref.current.viewRevision;
  const pose={eye:camera.position,aim,cover:Number(exterior(area)),room:Number(area==='cold'),quality:Number(area==='quality')};
  const capture=()=>({...pose,eye:camera.position.clone(),aim:aim.clone()});
  let flying:ReturnType<typeof flight>|undefined;
  const places=new Map<HubView,ReturnType<typeof capture>>();
  let dirty=true,w=1,h=1,frame=0,previous=-1;
  let selected:HubTarget|null=null,follow=false,heat=false,labels=false;
  let inspected:ColdPart|null=null;
  let group:string[] | null=null;
  const selection=new T.Box3Helper(new T.Box3(),new T.Color(0x00d7ff));
  selection.renderOrder=10;
  scene.add(selection);
  const path=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({
    color:0x0b73fb,dashSize:.32,gapSize:.12,depthTest:true,transparent:true,opacity:.79}));
  path.visible=false;
  path.renderOrder=11;
  scene.add(path);

  function view(view:HubView) {
    const p=presets[view];
    const available=panelView(view)?1-Math.min(298/w,.37):1;
    const distance=Math.max(p.height,p.width/(camera.aspect*available))/(2*Math.tan(Math.PI/12));
    aim.set(...p.centre);
    camera.position.set(...p.direction).setLength(distance).add(aim);
    camera.lookAt(aim);
    ref.current.orbit.current=null;
    dirty=true;
  }
  function save() {
    flying=undefined;
    dirty=true;
    ref.current.orbit.current={eye:camera.position.toArray(),aim:aim.toArray()};
  }
  function zoom(scale:number) {
    manual=true;
    const dist=T.MathUtils.clamp(camera.position.distanceTo(aim)*scale,controls.minDistance,controls.maxDistance);
    camera.position.sub(aim).setLength(dist).add(aim);
    save();
  }
  function size() {
    w=Math.max(canvas.clientWidth,2);h=Math.max(canvas.clientHeight,2);
    camera.aspect=w/h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5,1920/w));
    renderer.setSize(w,h,false);
    finish.size(canvas.width,canvas.height);
    if(!ref.current.orbit.current && !follow) {
      flying=undefined;
      view(ref.current.view);
    }
    dirty=true;
  }
  const resize=new ResizeObserver(size);
  resize.observe(canvas);
  size();
  const saved=ref.current.orbit.current;
  let manual=!!saved;
  if(saved) {
    camera.position.fromArray(saved.eye); aim.fromArray(saved.aim);
    camera.lookAt(aim);
  }
  controls.addEventListener('change',()=>{manual=true;save();});
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  ray.layers.enable(1);
  function nearestDock(z:number) {
    return docks.reduce((best,v,i)=>Math.abs(z-v)<Math.abs(z-docks[best])?i:best,0);
  }
  function hit(x:number,y:number):HubTarget|Portal|ColdPart|null {
    if(flying) return null;
    const rect=canvas.getBoundingClientRect();
    pointer.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camera);
    const pickable=solids.filter(mesh=>{
      for(let p:T.Object3D|null=mesh;p;p=p.parent) if(!p.visible) return false;
      return true;
    });
    // Empty bay proxies are deliberately invisible. Only include them in cutaways.
    if(!exterior(area) && area!=='cold' && area!=='quality' && rackDetails.visible) pickable.push(...empty);
    for(const {object:mesh,point} of ray.intersectObjects(pickable,false)) {
      if(area==='cold') return buildings.fixtures.get(mesh)??null;
      const portal=buildings.portals.get(mesh);
      if(portal?.id==='shipping') return {...portal,lane:portal.lane??nearestDock(point.z)};
      if(portal) return portal;
      if(mesh===get('Floor') || mesh.parent===get('Floor') || mesh===get('YardRoad') || mesh.parent===get('YardRoad')) {
        if(point.x>10.9 && point.x<23 && Math.abs(point.z-docks[1])<8.36)
          return {view:'entrance',id:'shipping',lane:nearestDock(point.z)};
        if(point.x>31.78 && point.x<58.55 && Math.abs(point.z-25.45)<2.45)
          return {view:'entrance',id:'queue'};
      }
      const target=targets.get(mesh);
      if(!target) return null;
      if(target.view!=='rack'||target.position) return target;
      const name=rackNames[RACK_ZONES.findIndex(r=>r.id===target.id)];
      const loc=get(name+'_Zone').worldToLocal(point);
      return {...target,position:nearestBay(name,loc.x,loc.y)};
    }
    return null;
  }
  let down:Point|undefined,lastHover=0;
  const clear=()=>{tip.hidden=true;delete canvas.dataset.pick;};
  canvas.addEventListener('pointerdown',e=>{
    clear();
    down=e.button===0 && e.isPrimary?[e.clientX,e.clientY,e.pointerId]:undefined;
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(down && down[2]===e.pointerId && Math.hypot(e.clientX-down[0],e.clientY-down[1])<5) {
      const target=hit(e.clientX,e.clientY);
      if(target?.view==='fixture') ref.current.inspect(target);
      else if(target?.view==='entrance') ref.current.showArea(target.id,false,target.lane);
      else if(target?.view==='truck' && exterior(area)) ref.current.followTruck(target.id);
      else if(!flying) ref.current.pick(target);
    }
    down=undefined;
  },{signal});
  canvas.addEventListener('pointercancel',()=>{down=undefined;},{signal});
  canvas.addEventListener('pointerleave',clear,{signal});
  canvas.addEventListener('pointermove',e=>{
    if(down && Math.hypot(e.clientX-down[0],e.clientY-down[1])>=5) down=undefined;
    if(e.buttons || performance.now()-lastHover<68) return;
    lastHover=performance.now();
    const item=hit(e.clientX,e.clientY);
    if(!item) {clear();return;}
    tip.textContent=item.view==='fixture'?item.label:item.view==='entrance'?('点击进入'+entrances[item.id]+(item.lane===undefined?'':' D0'+(item.lane+1))):
      item.view==='equipment'?equipment[item.id].name:item.position||item.id.toUpperCase();
    tip.hidden=false;
    tip.style.transform='translate('+Math.min(w-164,e.offsetX+12)+'px,'+Math.max(5,e.offsetY-37)+'px)';
    canvas.dataset.pick='';
  },{signal});
  canvas.addEventListener('keydown',e=>{
    if (e.key==='+'||e.key==='='||e.key==='-') zoom(e.key==='-'?1.22:.82);
    else if (e.key.startsWith('Arrow')) {
      manual=true;
      const s=new T.Spherical().setFromVector3(camera.position.clone().sub(aim));
      s.theta+=e.key==='ArrowLeft'?-.11:e.key==='ArrowRight'?.11:0;
      s.phi=T.MathUtils.clamp(s.phi+(e.key==='ArrowUp'?-.075:e.key==='ArrowDown'?.075:0),.075,1.49);
      camera.position.setFromSpherical(s).add(aim);
      save();
    } else return;
    e.preventDefault();
  },{signal});
  const world=new T.Vector3(),centrePt=new T.Vector3(),extent=new T.Vector3();
  // Fit all three live positions, reserving the right edge for the comparison
  // controls. Manual orbit/zoom takes precedence until the group changes.
  const bounds=new T.Box3(),span=new T.Vector3();
  function frameGroup(ids:string[],t:number) {
    const inset=Math.min(290,w*.36);
    if (!manual) {
      bounds.makeEmpty();
      for (const id of ids) bounds.expandByPoint(world.set(...centre(isWorkId(id)?{id,view:'work'}:{id,view:'box'},t)));
      bounds.getCenter(aim);
      aim.y+=.96;
      bounds.getSize(span);
      const vertical=span.y+span.z*.66+10.5;
      const horizontal=span.x+span.z*.25+10;
      const distance=Math.max(vertical,horizontal*h/(w-inset))/(2*Math.tan(Math.PI/12));
      camera.position.set(.18,.78,1).setLength(distance).add(aim);
    }
    camera.setViewOffset(w,h,inset/2,0,w,h);
  }
  function updateTags(t:number) {
    const occupied:[number,number][]=[];
    for(const el of layer.children as HTMLCollectionOf<HTMLElement>) {
      const {id,view}=el.dataset;
      if(!view) {
        // Anchor the selected number just above its physical outline. Keep the
        // label away from the camera toolbar at high magnification.
        world.copy(centrePt);
        world.y+=extent.y*.5;
        world.z-=extent.z*.26;
        world.project(camera);
        const x=(1+world.x)*w*.5, y=(1-world.y)*h*.5;
        el.hidden=!selected || !labels || world.z>1 || x<45 || x>w-45 || y<78 || y>h-43;
        if(!el.hidden) el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';
        continue;
      }
      if(view==='berth' || view==='qc' || view==='sensor') {
        if(view==='berth') world.set(21.1,6.18,docks[Number(id)]);
        else if(view==='sensor') world.set(7.75+5.86*Number(id),7.14,-24.3);
        else {get(id!).getWorldPosition(world);world.y+=.56;}
        world.project(camera);
        const x=(world.x+1)*w*.5;
        let y=(1-world.y)*h*.5;
        while(occupied.some(([a,b])=>Math.abs(a-x)<114 && Math.abs(b-y)<33)) y-=36;
        el.hidden=!labels||!!flying||!!selected||world.z>1||x<40||x>w-Math.min(304,w*.39)||y<97||y>h-46;
        if(!el.hidden) {
          el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';
          occupied.push([x,y]);
        }
        continue;
      }
      if(view==='entrance') {
        if(id==='cold') world.set(19.47,10.1,-19.5);
        else if(id==='quality') world.set(-.3,6.4,25.3);
        else if(id==='gate') world.set(60,5,10.6);
        else world.set(-3,18.7,-5.5);
        world.project(camera);
        const x=(world.x+1)*w/2,y=(1-world.y)*h/2;
        el.hidden=!labels || !!selected || !!flying || world.z>1 || x<80 || x>w-80 || y<62 || y>h-56;
        if(!el.hidden) {
          el.style.transform='translate('+x.toFixed(1)+'px,'+Math.max(98,y).toFixed(1)+'px) translate(-50%,-100%)';
          occupied.push([x,Math.max(98,y)]);
        }
        continue;
      }
      const target={id,view} as HubTarget;
      if(target.view==='equipment' && target.id==='buffer') {
        // The centre of the staging area is open. Anchor the pin on the blue bins.
        get('BufferLoadC').getWorldPosition(world);
        world.y+=.81;
      } else {
        world.set(...centre(target,t));
        world.y+=target.view==='rack'?3.72:target.view==='truck'?2.29:target.view==='intake'?.78:
          target.view==='work'?(tasks[target.id].area==='intake'?.52:1.6):
          target.view==='equipment'?equipment[target.id].size[1]*.5+.1:1.12;
      }
      world.project(camera);
      const x=(world.x+1)*.5*w, originalY=(1-world.y)*.5*h;
      let y=originalY;
      const overlaps=()=>occupied.some(([a,b])=>Math.abs(a-x)<132 && Math.abs(b-y)<(group?31:48));
      if(group || view==='work' || view==='truck') {
        const step=group ? 33 : 49;
        while(overlaps()) y-=step;
        if(y<99) {
          y=originalY;
          while(overlaps()) y+=step;
        }
        el.style.setProperty('--stem',Math.max(5,originalY-y+14)+'px');
      } else el.style.removeProperty('--stem');
      const hidden=!labels || !!flying || !!selected || x<48 || x>w-48 || y<88 || y>h-48 || world.z>1 || overlaps();
      el.hidden=hidden;
      if(!hidden) {
        el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';
        occupied.push([x,y]);
      }
    }
  }
  function draw() {
    const hub=ref.current,t=hub.head.current;
    const nextGroup=hub.comparing && !hub.selection ? hub.group : null;
    const navigation=area!==hub.view || revision!==hub.viewRevision;
    const changed=navigation || !same(selected,hub.selection)||follow!==hub.following || (manual && !hub.orbit.current) || group!==nextGroup;
    const needsTick=previous!==t;
    const leavingTransfer=previous<0 && t>=0 && area==='cold';
    if(!flying && !dirty && !changed && !needsTick && inspected===hub.fixture && heat===hub.heat && labels===hub.labels) return;
    previous=t;dirty=false;heat=hub.heat;labels=hub.labels;
    if(leavingTransfer && !navigation) { manual=false;view(area); }
    if(navigation) {
      clear();
      const from=capture();
      if(!flying && !selected && !group && area!==hub.view) places.set(area,from);
      const returning=(hub.view==='park' && area!=='park') || (area==='cold' && hub.view==='all');
      area=hub.view;
      revision=hub.viewRevision;
      flying=undefined;
      manual=false;
      view(area);
      const back=returning?places.get(area):undefined;
      if(back) {
        aim.copy(back.aim);
        camera.position.copy(back.eye);
      }
      if(!hub.selection && !nextGroup) {
        flying=flight(from,{...capture(),cover:Number(exterior(area)),room:Number(area==='cold'),quality:Number(area==='quality')});
      }
    }
    selected=hub.selection;
    group=nextGroup;
    follow=hub.following && !!selected;
    if(follow || group) flying=undefined;
    const poses=posesAt(t);
    for(const [name,pose] of Object.entries(poses)) {
      const part=get(name);
      part.position.set(...pose.p);
      if(pose.scale) part.scale.set(...pose.scale);
      if(pose.yaw!==undefined || pose.roll!==undefined || pose.pitch!==undefined) {
        // Blender's XYZ order with its Z-up basis mapped onto the aisle's Y-up basis.
        part.rotation.set(pose.pitch??0,pose.yaw??0,pose.roll??0,'YZX');
      }
    }
    for(const beam of scans) beam.visible=false;
    for(let i=0;i<intakeCount;i++) {
      const {active}=intakeScan(i,Math.max(t,0));
      if(active!==-1) scans[active].visible=true;
    }
    const inside=selected && inTruck(selected,t);
    const rig=selected?.view==='agv'?jobs[AGV_UNITS.findIndex(u=>u.id===selected?.id)]:undefined;
    const approach=rig ?? (selected && jobFor(selected.id));
    const dockLane=inside ? truckLane(inside) : approach && carrier(approach,t).x>4 ? approach.lane : -1;
    const close=follow && dockLane>=0;
    const wholeTruck=selected?.view==='truck' && !selected.position;
    const dockWork=wholeTruck && t>=arrivals[dockLane] && t<departures[dockLane]-3.5;
    const returning=selected?.position==='RT-03';
    const id=taskOf(selected);
    const task=id ? tasks[id] : undefined;
    const inAisle=follow && task?.area==='reserve';
    // A-3-01 shares the column immediately above A-2-01. Hold the rear
    // shot until the first AGV's mast has cleared the front of the rack.
    const rearHandoff=follow && selected?.id==='wp-2108' && t>=0 && t<6.5;
    const coldSection=rearHandoff || (area==='cold' && t<0 && t>-24.5);
    get('HighBay').visible=!coldSection;
    for(const name of ['Stacker1','Stacker2','ReserveLoad1','ReserveLoad2']) get(name).visible=!coldSection;
    rackDetails.visible=!inAisle;
    for (const [lane,{rack,cut,front}] of sections.entries()) {
      const section=inAisle && task.lane===lane && t<reserveTasks[lane].start+22.2;
      rack.visible=!section;
      cut.visible=section;
      for(const part of front) part.visible=!section;
    }
    get('VacantPallet').visible=!inAisle;
    for(const box of BOX_CATALOG) if(box.bayCode) {
      const job=jobFor(box.id);
      get(box.code).visible=area==='cold'?t<0:!inAisle || (!!job && t>=job.lift);
    }
    const openTrucks=group?.map(id=>inTruck({id,view:'box'},t));
    for(let i=0;i<3;i++) {
      get(rackNames[i]+'_Zone').visible=!inAisle;
      const slice=!wholeTruck || (dockWork && follow);
      const peel=(inside===TRUCK_UNITS[i].id && slice) || !!openTrucks?.includes(TRUCK_UNITS[i].id);
      get('Side'+(i+1)).visible=!peel;
      get('Canvas'+(i+1)).visible=!peel;
      // Cut away neighbouring gantries in a dock close-up. A second lane's
      // uprights otherwise pass between the camera and the handoff point.
      get('Track'+(i+1)).visible=!close || i<dockLane || (wholeTruck && i===dockLane);
      get('Curtain'+(i+1)).visible=!(peel && !wholeTruck);
      get('FarSide'+(i+1)).visible=!peel;
      for (const part of ['Crane','Trolley','Winch','Grip']) {
        const lifting=jobs.some(j=>j.lane===i && t>=j.handoff && t<j.loaded) || (i===2 && t>=60 && t<70);
        get(part+(i+1)).visible=!close || i<=dockLane || lifting;
      }
      robots[i].material.color.set(carrier(jobs[i],t).carrying?0x00a3ff:0x04cca0);
      for(let j=0;j<12;j++) {
        const cell=heats[i*12+j],b=hub.snapshot.racks[i].bays[j];
        cell.visible=heat && !inAisle;
        if(heat) cell.material.color.set(b.outgoing?0xf49314:b.status==='occupied'?0x116afa:0x1dcba1);
      }
    }
    if(changed) {
      if(frame) manual=false;
      if(!navigation && !selected && !hub.orbit.current && !flying) view(hub.view);
      const job=selected && (selected.view==='agv'?jobs[AGV_UNITS.findIndex(a=>a.id===selected?.id)]:jobFor(selected.id));
      const route=selected?.view==='truck' && !selected.position ? truckLane(selected.id) : -1;
      path.visible=!!job || route>=0;
      if(route>=0) {
        const points=[];
        for(let s=0;s<=departures[route]+18;s+=.25) {
          const [x,,z]=onTruck(route,s,[2.3,0,0]).p;
          const v=new T.Vector3(x,.068,z);
          if(!points.length || points.at(-1)!.distanceTo(v)>.02) points.push(v);
        }
        path.geometry.dispose();
        path.geometry=new T.BufferGeometry().setFromPoints(points);
        path.computeLineDistances();
      }
      if(job) {
        const points=[];
        for(let s=job.pick;s<=job.loaded;s+=.25) {
          const [x,,z]=cargoPoint(job.box,s);
          points.push(new T.Vector3(x,.044,z));
        }
        path.geometry.dispose();
        path.geometry=new T.BufferGeometry().setFromPoints(points);
        path.computeLineDistances();
      }
    }
    // The truck is indicated by its route and plate. A fixed world-axis
    // selection box would point across the roadway while the cab turns.
    if(inspected!==hub.fixture) {
      inspected=hub.fixture;
    }
    if(inspected) {
      const part=get(inspected.id);
      part.updateWorldMatrix(true,true);
      selection.box.setFromObject(part).expandByScalar(.04);
    }
    selection.visible=!!inspected || !!selected && !wholeTruck;
    activeBerth.visible=area==='shipping' && !selected;
    activeBerth.position.set(17,.032,docks[hub.dockLane]);
    if(camera.view?.enabled) camera.clearViewOffset();
    if(panelView(area) && !selected) {
      camera.setViewOffset(w,h,Math.min(149,w*.185),0,w,h);
      if(!hub.orbit.current && area==='cold' && t<0) {
        flying=undefined;
        const {p}=coldTransferAt(t);
        const travel=move(t,-28,-22), back=move(t,-10,-5);
        aim.set(...p);
        aim.y+=.42;
        aim.z+=.44*(1-move(t,-38,-35));
        camera.position.set(.43+.53*Math.sin(travel*Math.PI)-.75*travel+.21*back,.4+1.45*travel-1.38*back,1-2*travel)
          .setLength(9.4+2.3*travel-4.6*back).add(aim);
      }
      if(!flying && !hub.orbit.current && area==='quality') {
        const transfer=move(t,72,76)-move(t,89,92);
        const inspect=move(t,89,92)-move(t,97,102);
        const p=presets.quality;
        const distance=Math.max(p.height,p.width/(camera.aspect*(1-Math.min(298/w,.37))))/(2*Math.tan(Math.PI/12));
        const [x,y,z]=poses['RQ-031'].p;
        aim.set(...p.centre).lerp(world.set(x+.225,y+.36,z),transfer).lerp(world.set(3.3,1.32,22.58),inspect);
        // Look along the open side of the overhead transfer. The two cartons
        // stay framed from the cage to the scanner, even on a backwards seek.
        const lift=transfer*(1-move(t,80,82));
        const side=transfer*(1-.72*move(t,87,89))-.32*lift;
        const shot=distance*(1-.65*transfer-.56*inspect);
        camera.position.set(.18+.96*side,.78-.35*transfer+.25*lift,1-.94*side)
          .setLength(T.MathUtils.lerp(shot,6.35,lift)).add(aim);
      }
    }
    if(group) frameGroup(group,t);
    if(selected) {
      const rack=selected.view==='rack', truck=selected.view==='truck';
      const wide=(rack||truck)&&!selected.position;
      const station=selected.view==='equipment'?equipment[selected.id]:undefined;
      const crane=selected.view==='equipment' && selected.id.startsWith('sc-');
      centrePt.set(...centre(selected,t));
      const work=selected.view==='work'?tasks[selected.id]:null;
      if(!wide && !station) centrePt.y+=rack?.8:selected.view==='agv'?.15:
        work?.area==='intake'?packScale*.53:work?.area==='reserve'?.69:work?.area==='staging'?.58:.44;
      if(station) extent.set(...station.size);
      else if(rack) extent.set(wide?8.85:2.02,wide?5.5:1.58,1.86);
      else if(truck && wide) extent.set(11.68,3.78,3.38);
      else if(work?.area==='intake') extent.set(.615,.444,.474);
      else if(work?.area==='reserve') extent.set(1.31,1.46,1.37);
      else if(work?.area==='staging') extent.set(1.34,1.24,1.28);
      else if(selected.view==='agv') extent.set(2.23,1.4,1.86);
      else extent.set(1.26,.976,.909);
      selection.box.setFromCenterAndSize(centrePt,extent);
      if(follow) {
        if(!manual) {
          // Ease from the aisle front to a high oblique cutaway before lowering
          // the load. Absolute-time interpolation also handles backwards seeks.
          const lift=jobFor(selected.id);
          const nearBay=T.MathUtils.smoothstep(-centrePt.z,5.95,8.5);
          const bed=inside ? lift ? T.MathUtils.smoothstep(t,lift.handoff+2,lift.loaded):1 : 0;
          const lifting=lift ? T.MathUtils.smoothstep(t,lift.dock-4,lift.handoff-1)
            * (1-T.MathUtils.smoothstep(t,lift.loaded+1,lift.loaded+5)) : 0;
          camera.position.set(.47-.39*nearBay-.26*bed-1.39*lifting,.55-.42*nearBay+bed*(1.36-.34*lifting),1)
            .setLength(wide?(truck?30:20):9.8-3.03*nearBay);
          if(rearHandoff) {
            camera.position.set(-.11,.47,-1).setLength(7.1);
          } else if(truck && wide) {
            const at=arrivals[dockLane],leave=departures[dockLane];
            const docked=(at===0?1:T.MathUtils.smoothstep(t,at-6,at))*(1-T.MathUtils.smoothstep(t,leave,leave+5));
            camera.position.set(.49+.19*docked,.66+.08*docked,1).setLength(33+3*docked);
          } else if(returning) {
            const near=T.MathUtils.smoothstep(t,54,60);
            camera.position.set(.31-.93*near,1.41-1.08*near,1).setLength(11.8-3.12*near);
          } else if(inside && !lift) {
            camera.position.set(.22,1.57,1).applyAxisAngle(new T.Vector3(0,1,0),truckPose(dockLane,t).yaw).setLength(11.2);
          }
          if(station) camera.position.set(.28,.56,1).setLength(station.distance);
          if(inAisle) {
            const job=reserveTasks[task.lane];
            const exit=T.MathUtils.smoothstep(centrePt.z,-16,-12.05);
            const dx=T.MathUtils.clamp(centrePt.x-job.x,0,2.25);
            camera.position.set((.1-dx*.115)*(1-exit)+exit*.19,.22+.29*exit,1).setLength(8.9+exit*1.45);
          } else if(work?.area==='intake') {
            const bench=T.MathUtils.smoothstep(centrePt.z,10,12.06);
            const side=work.lane===0?1:-1;
            camera.position.set(side*(.45+.41*bench),.65-.12*bench,1-1.25*bench).setLength(8.6-4.15*bench);
          } else if(work?.area==='staging') {
            camera.position.set(-.42,.48,1).setLength(10.8);
          }
        } else camera.position.sub(aim);
        aim.copy(centrePt);
        if(!manual && wholeTruck) {
          const area=T.MathUtils.smoothstep(19-centrePt.x,0,1.56);
          aim.x-=area*2.04;
          aim.y+=area*.54;
        }
        if(!manual && returning) aim.y+=.24;
        if(!manual && crane) aim.x+=.62;
        if(!manual && inAisle && work) aim.x-=T.MathUtils.smoothstep(centrePt.x-reserveTasks[work.lane].x,.3,2.2)*.87;
        if(!manual && work?.area==='staging') aim.x+=.82;
        camera.position.add(aim);
        camera.setViewOffset(w,h,Math.min(146,w*.17),0,w,h);
        if(manual) save();
      }
    }
    if(flying) {
      if(!flying(pose)) flying=undefined;
    } else {
      pose.cover=exterior(area) && !group && (!selected || wholeTruck) ? 1 : 0;
      // Follow the cab under the canopy without the roof crossing the lens.
      if(wholeTruck && follow) pose.cover*=T.MathUtils.smoothstep(centrePt.x,20,32);
      pose.room=area==='cold'?(t<0?1-move(t,-27,-22):1):0;
      pose.quality=area==='quality'?1:0;
    }
    buildings.show(pose,camera.position,t);
    const dist=camera.position.distanceTo(aim);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    const broad=pose.cover*Number(!follow);
    fog.near=dist+9+24*broad;
    fog.far=dist+76+58*broad;
    const half=T.MathUtils.clamp(dist*.87,9,48+16*broad);
    const sh=sun.shadow.camera;
    sh.far=108+65*broad;
    sh.left=sh.bottom=-half;sh.right=sh.top=half;
    sh.updateProjectionMatrix();
    sun.target.position.set(Math.round(aim.x*8)/8,0,Math.round(aim.z*8)/8);
    sun.position.copy(sun.target.position).add(world.set(-19,31,14).multiplyScalar(1+broad));
    if(floor) floor.visible=dist<23 && aim.x<22;
    batches.update();
    finish.render(scene,dist,true);
    updateTags(t);
    dirty=false;
  }

  function tick() {draw();frame=requestAnimationFrame(tick);}
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame);
    resize.disconnect(); controls.dispose(); batches.dispose();
    release(root);
    selection.dispose(); path.geometry.dispose(); path.material.dispose();
    floor?.geometry.dispose();floor?.dispose(); finish.dispose();env.dispose();
    sun.shadow.dispose();renderer.dispose();
    if(!canvas.isConnected)renderer.forceContextLoss();
  },{once:true});
  tick();
  return {zoom};
}
