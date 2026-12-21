import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { agvPath, laneOffset, sortingGateX } from './motion';

const blue = 0x1760ce, navy = 0x163765, steel = 0xa7bbd5, white = 0xf4f8ff;
const dark = 0x24344d, black = 0x172238, amber = 0xf8ad29, mint = 0x14d4b5;

// Batch rigid parts in their own local frames. Only the assemblies that actually
// move (lift, fork, wheels, cargo, shutters) need per-frame transforms.
export function buildModels(scene: T.Scene) {
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .66, metalness: .085 });
  const resources: (T.Material | T.BufferGeometry | T.Texture)[] = [paint];
  const shapes = new Map<string, T.BufferGeometry>();
  function solid(key: string, create: () => T.BufferGeometry) {
    if (!shapes.has(key)) {
      const geometry = create();
      shapes.set(key, geometry.index ? geometry.toNonIndexed() : geometry);
      if (geometry.index) geometry.dispose();
    }
    return shapes.get(key)!;
  }
  const cube = solid('cube', () => new T.BoxGeometry(1, 1, 1));
  const drum = solid('drum', () => new T.CylinderGeometry(1, 1, 1, 24));
  const vector = new T.Vector3(), color = new T.Color();
  function assembly(parent: T.Object3D = scene, cast = true) {
    const group = new T.Group();
    parent.add(group);
    const positions: number[] = [], normals: number[] = [], colors: number[] = [];
    function add(geo: T.BufferGeometry, hex: number, x: number, y: number, z: number,
      w: number, h: number, d: number, axis: 'x' | 'y' | 'z' = 'y') {
      color.setHex(hex);
      const pos = geo.attributes.position, norm = geo.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        vector.fromBufferAttribute(pos, i);
        const a = vector.x * w, b = vector.y * h, c = vector.z * d;
        if (axis === 'x') positions.push(x + b, y - a, z + c);
        else if (axis === 'z') positions.push(x + a, y - c, z + b);
        else positions.push(x + a, y + b, z + c);
        vector.fromBufferAttribute(norm, i);
        if (axis === 'x') normals.push(vector.y, -vector.x, vector.z);
        else if (axis === 'z') normals.push(vector.x, -vector.z, vector.y);
        else normals.push(vector.x, vector.y, vector.z);
        colors.push(color.r, color.g, color.b);
      }
    }
    const box = (hex: number, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0) => {
      if (!bevel) add(cube, hex, x, y, z, w, h, d);
      else add(solid([w,h,d,bevel].join(','), () => new RoundedBoxGeometry(w,h,d,1,bevel)), hex, x,y,z,1,1,1);
    };
    const cyl = (hex: number, x: number, y: number, z: number, r: number, h: number, axis: 'x' | 'y' | 'z' = 'y') =>
      add(drum, hex, x,y,z,r,h,r,axis);
    function finish() {
      const shape = new T.BufferGeometry();
      shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      const mesh = new T.Mesh(shape, paint);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      group.add(mesh);
      resources.push(shape);
      positions.length = normals.length = colors.length = 0;
      return group;
    }
    return { group, box, cyl, finish };
  }

  function sign(parent: T.Object3D, text: string, x: number, y: number, z: number, w: number, h: number,
    bg = '#114ab8', fg = '#ffffff', floor = false) {
    const canvas = document.createElement('canvas');
    canvas.height = 96;
    canvas.width = Math.round(96 * w / h);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg; ctx.fillRect(0,0,canvas.width,96);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 58px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillText(text,canvas.width/2,51,canvas.width-20);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new T.MeshBasicMaterial({map:texture, transparent:true});
    const geo = new T.PlaneGeometry(w,h);
    const plate = new T.Mesh(geo,material);
    plate.position.set(x,y,z);
    if (floor) plate.rotation.x = -Math.PI / 2;
    parent.add(plate);
    resources.push(texture,material,geo);
    return plate;
  }

  const floor = assembly(scene,false);
  floor.box(0xd9e5f2, 3,-.10,0, 135,.19,87);
  for(let i=-28;i<=43;i+=2) floor.box(0xc2d2e5,i,0,0,.012,.006,42);
  for(let i=-20;i<=20;i+=2) floor.box(0xc2d2e5,4,0,i,76,.006,.012);
  for(const z of [-1.4,3.02]) floor.box(0xfafcff,-5,.006,z,23,.012,.07);
  floor.box(0x879fbb,24,.008,0,31.4,.018,5.6);
  for(const side of [-1,1]) {
    floor.box(0xeef5ff,24,.022,side*2.54,31,.012,.09);
    for(let i=10;i<39;i+=2) floor.box(0xdde9fa,i,.022,side*2.15,.9,.012,.06);
  }
  for(let i=0;i<18;i++) {
    const p=i/17;
    floor.box(0x3887e6,.75+p*6.1,.014,agvPath(p),.22,.015,.08);
  }
  for(const x of [-14.6,-9.1,-3.55,3.85,7.7,18.8]) {
    for(const z of [-1.3,2.05]) floor.box(amber,x,.018,z,1.12,.016,.085);
  }
  floor.finish();

  const hall=assembly(scene,false);
  hall.box(0xe2ecf7,-9,4,-10.1,56,8,.4);
  hall.box(0xc2d2e6,-9,.66,-9.84,56,1.3,.12);
  hall.box(blue,-9,1.4,-9.75,56,.12,.13);
  for(let x=-28;x<18;x+=5) {
    hall.box(white,x,4,-9.65,.32,8,.5);
    hall.box(0xabc8e9,x+2.5,5,-9.84,4.45,2.2,.16);
    for(let j=1;j<5;j++) hall.box(white,x+j,5,-9.73,.06,2.2,.10);
    hall.box(white,x+2.5,5,-9.73,4.45,.06,.10);
  }
  for(let x=-21;x<18;x+=5) {
    if(x===-11 || x===-6) continue;
    hall.box(0xbacde1,x,1.52,-9.52,3.55,3.04,.35);
    for(let i=0;i<9;i++) hall.box(0x93afce,x,.3+i*.3,-9.34,3.46,.022,.055);
    for(const side of [-1,1]) hall.box(blue,x+side*1.86,1.68,-9.48,.19,3.36,.62);
    hall.box(blue,x,3.32,-9.48,3.89,.18,.62);
  }
  function store(a: ReturnType<typeof assembly>, x: number, y: number, z: number, paper: boolean) {
    a.box(0xa27a55,x,y+.085,z,1.73,.15,1.24);
    for(const sign of [-1,1]) {
      a.box(paper?0xd6a061:0xe7edf5,x+sign*.413,y+.655,z,.79,.97,1.12);
      a.box(paper?0xb08154:0x8da3c0,x+sign*.413,y+1.143,z,.085,.015,1.13);
      a.box(white,x+sign*.413-.155,y+.78,z+.565,.26,.19,.015);
    }
  }
  for(const x of [-17,-14.8,-12.6,-2.2,.4,3,6.2,11,13.6]) {
    for(let j=0;j<2;j++)store(hall,x,0,-5.2-j*1.55,j===0);
    if(x!==3)store(hall,x,1.14,-6.75,true);
  }
  hall.finish();

  const yard=assembly();
  yard.box(0x9ec8ab,32,.016,-9.8,26,.025,13.4);
  yard.box(0x9ec8ab,32,.016,8.4,26,.025,10);
  for(const z of [-3,3]) {
    yard.box(0xd5e4ee,32,.085,z,26,.17,.42);
    for(let i=0;i<6;i++) {
      yard.box(white,20+i*3.7,.033,z*.32,1.8,.015,.078);
    }
  }
  for(let x=19.2;x<40;x+=1.54) {
    yard.box(0x688597,x,1.02,-9.4,.114,2.04,.114);
    for(let i=1;i<7;i++) yard.box(0x92adbe,x+i*.214,1,-9.4,.05,1.96,.05);
  }
  for(const y of [.3,1.93]) yard.box(0x64859b,30,y,-9.4,22,.1,.11);
  for(const x of [20.7,24.6,28.5,32.4,36.3]) {
    yard.cyl(0x916953,x,.85,-7,.145,1.7);
    yard.box(0x398678,x,2.19,-7,2.04,2.52,1.92,.84);
    yard.box(0x5ea58a,x+.24,2.97,-6.93,1.45,1.72,1.43,.66);
    yard.box(0x459781,x,.39,-4.12,3.69,.77,1.37,.34);
    yard.box(0x459781,x,.39,4.58,3.69,.77,1.37,.34);
  }
  yard.finish();

  // Picking rack, with a vacant physical bay for the travelling pallet.
  const rack=assembly();
  for(let i=0;i<4;i++) {
    for(const z of [-2.94,-1.17]) {
      rack.box(blue,-11.24+i*2.16,2.4,z,.117,4.8,.13);
      rack.box(navy,-11.24+i*2.16,.069,z,.32,.14,.32);
    }
  }
  for(const y of [1.88,3.54]) {
    for(const z of [-2.84,-1.21]) rack.box(blue,-8,y-.109,z,6.58,.21,.18);
    rack.box(steel,-8,y-.055,-2.04,6.35,.09,1.53);
    for(let i=-1;i<=1;i++) if(i!==0 || y>2)store(rack,-8+i*2.16,y,-2.04,i!==1);
  }
  for(const side of [-1,1]) {
    rack.box(0x617b9b,-8+side*.96,.92,-.79,.12,1.84,.17);
    rack.box(0x4172b6,-8+side*.96,.22,0,.15,.42,1.7);
  }
  rack.finish();
  sign(scene,'B-1-02',-8,1.73,-1.10,1.22,.29,'#1249ac');
  sign(scene,'B 区   /   01',-8,4.97,-1.13,2.35,.52);
  const lift=assembly();
  for (const side of [-1, 1]) {
    lift.cyl(steel,.56 * side,-.98,0,.124,1.6);
    lift.cyl(navy,.56 * side,-1.46,0,.21,1.24);
  }
  lift.box(blue,0,-.19,0,1.92,.19,1.66,.035);
  for(const dx of [-.77,.77]) lift.box(steel,dx,-.075,0,.29,.09,1.46);
  const liftGroup=lift.finish();
  const fork=assembly();
  for(const dx of [-.5,.5]) fork.box(0x445670,dx,-.048,0,.13,.09,1.36);
  const forkGroup=fork.finish();

  function conveyor(left: number, right: number, extra = 0) {
    const a=assembly();
    const len=right-left, cx=(left+right)/2;
    for(const z of [-.78,.78 + extra]) {
      a.box(blue,cx,.84,z,len,.27,.1);
      a.box(0x7a97bb,cx,.975,z,len,.035,.12);
      for(let x=left+.16;x<right;x+=1.48) {
        a.box(navy,x,.4,z,.14,.8,.13);
        a.box(dark,x,.041,z,.28,.082,.25);
      }
    }
    for(let x=left+.095;x<right;x+=.225)a.cyl(steel,x,.957,extra/2,.09,1.49+extra,'z');
    a.finish();
  }
  conveyor(-17.2,-9.0);
  conveyor(-7.0,-3.18);
  conveyor(-3.18,-.36,laneOffset);
  const sorting = assembly();
  sorting.box(navy,-1.86,1.13,-1.15,2.26,.38,.64,.045);
  sorting.box(blue,-1.86,1.24,-1.32,1.88,.27,.58,.04);
  sorting.box(blue,-1.85,.91,.835,2.52,.07,.075);
  sorting.finish();
  sign(scene,'分流   /   02',-1.86,.835,.84+laneOffset,1.61,.245);
  const slide = assembly();
  slide.box(amber,-1.87,1.28,-.662,1.65,.43,.132,.035);
  slide.box(navy,-1.87,1.28,-.594,1.46,.16,.015);
  for(const x of [-2.4,-1.34]) slide.cyl(steel,x,1.26,-1.93,.065,2.46,'z');
  const pusher = slide.finish();
  const scanners: T.Mesh[]=[];
  function scanner(x: number, text: string) {
    const a=assembly();
    // Cantilevered scan head keeps the front of the parcel visible.
    a.box(blue,x,1.8,-.89,.41,1.98,.21,.045);
    a.box(navy,x,.95,-.89,.55,.31,.26,.03);
    a.box(white,x,2.62,-.89,.415,.31,.228);
    a.box(white,x,2.89,0,.52,.41,2.06,.075);
    a.box(blue,x,3.09,0,.5,.095,2.08,.03);
    a.box(black,x,2.59,0,.43,.23,.5,.04);
    a.cyl(dark,x,3.18,.75,.1,.14);
    a.cyl(mint,x,3.32,.75,.083,.17);
    a.finish();
    sign(scene,text,x,2.9,1.042,1.3,.33);
    const mat=new T.MeshBasicMaterial({color:0x00fadd,opacity:.58,transparent:true,depthWrite:false,side:T.DoubleSide});
    const geo=new T.PlaneGeometry(1.5,1.56);
    const beam=new T.Mesh(geo,mat);
    beam.rotation.y=Math.PI/2; beam.position.set(x,1.8,0);
    const stripeMaterial = new T.MeshBasicMaterial({ color: 0x10fff2 });
    const stripeGeometry = new T.BoxGeometry(.037, 1.48, .038);
    const stripe = new T.Mesh(stripeGeometry, stripeMaterial);
    stripe.position.x = -.625;
    beam.add(stripe);
    scene.add(beam);scanners.push(beam);
    resources.push(mat, geo, stripeMaterial, stripeGeometry);
  }
  scanner(-11.62,'收货  01');scanner(sortingGateX,'分拣  02');

  // A single taped, labelled box stays in world space for all six operations.
  const box=assembly();
  box.box(0xe0a965,0,.603,0,1.52,1.20,1.16,.033);
  box.box(0x2881e7,0,1.209,0,.195,.015,1.167);
  for(const z of [-.58,.58])box.box(0x2274cf,0,1.045,z,.195,.325,.014);
  box.box(0xc48f58,0,.044,0,1.525,.055,1.165);
  box.box(white,.387,.62,.584,.53,.43,.012);
  for(let i=0;i<19;i++)box.box(0x182434,.177+i*.023,.687,.596,i%3?.013:.006,.153,.01);
  const parcel=box.finish();
  sign(parcel,'BX-4028',.385,.502,.596,.48,.154,'#ffffff','#1b2945');
  sign(parcel,'↑ ↑',-.47,.39,.592,.36,.34,'#c89758','#46311e');
  sign(parcel,'BX-4028',.766,.58,0,.54,.25,'#fff','#292e42').rotation.y=Math.PI/2;

  const amr=assembly();
  amr.box(dark,0,.24,0,1.92,.32,1.53,.12);
  amr.box(blue,0,.365,0,2.02,.125,1.63,.047);
  amr.box(white,0,.516,0,2.04,.31,1.65,.108);
  amr.box(0x0b233c,.98,.448,0,.14,.195,.76,.035);
  for(const side of [-1,1]){
    amr.box(mint,1.032,.499,side*.54,.037,.077,.22);
    amr.cyl(black,side*.57,.16,.68,.164,.18,'z');
    amr.cyl(black,side*.57,.16,-.68,.164,.18,'z');
  }
  const robot=amr.finish();
  sign(robot,'AGV-02',0,.56,.83,.96,.25,'#f5faff','#154191');
  const jack=assembly(robot);
  jack.box(navy,0,-.35,0,1.3,.58,1);
  jack.box(0x6c92bd,0,-.069,0,1.74,.145,1.35,.038);
  const platform=jack.finish();

  // Open-sided trailer, docking lift and a rolling shutter.
  const vehicle=assembly();
  vehicle.box(black,4.3,.985,0,8.46,.42,2.03,.055);
  vehicle.box(blue,3.24,1.259,0,6.48,.24,2.35);
  vehicle.box(0xe7f1ff,3.28,2.465,-1.09,6.44,2.235,.11);
  vehicle.box(0xf6faff,3.25,3.63,0,6.52,.17,2.35,.045);
  for(let i=0;i<26;i++)vehicle.box(0xc2d2e6,.08+.248*i,2.49,-1,.067,2.12,.07);
  for(const x of [.05,6.43])vehicle.box(blue,x,2.51,1.105,.115,2.28,.115);
  vehicle.box(blue,3.25,3.58,1.12,6.56,.23,.15);
  vehicle.box(blue,6.43,2.53,0,.095,2.14,2.21);
  vehicle.box(white,7.8,1.63,0,2.24,1.36,2.31,.13);
  vehicle.box(white,7.73,2.71,0,2.02,1.56,2.24,.18);
  vehicle.box(0x21466c,8.675,2.745,0,.18,1.015,2.07,.075);
  for(const side of [-1,1]){
    vehicle.box(0x234767,7.99,2.745,side*1.125,1.245,1.005,.08,.055);
    vehicle.box(0x6585ab,7.42,1.875,side*1.154,.31,.058,.026);
    vehicle.box(blue,7.82,1.45,side*1.158,2.09,.14,.025);
    vehicle.box(dark,8.52,2.7,side*1.29,.18,.38,.21,.03);
    vehicle.box(0xffd16a,8.909,1.43,side*.826,.047,.22,.46);
  }
  vehicle.box(0x284462,8.92,1.675,0,.05,.64,1.27);
  for(let i=0;i<4;i++)vehicle.box(0x829ab6,8.953,1.452+.148*i,0,.03,.035,1.20);
  vehicle.box(0xc9d4db,8.92,1.056,0,.13,.215,2.25,.05);
  vehicle.box(steel,4.6,.875,1.05,2.6,.26,.1,.035);
  const lorry=vehicle.finish();
  sign(lorry,'TRK-06',7.78,1.84,1.177,1.08,.38,'#f4f8ff','#174eac');
  sign(lorry,'T6-A3',3.98,1.215,1.187,1.34,.274);
  const shutter=assembly(lorry);
  shutter.box(blue,3.24,-1.07,1.10,6.34,2.14,.105);
  for(let i=0;i<11;i++)shutter.box(0x2c7ce2,3.24,-.10-.187*i,1.16,6.31,.032,.033);
  shutter.box(blue,.04,-1.07,0,.12,2.14,2.22);
  const door=shutter.finish();door.position.y=3.5;
  const wheels:T.Group[]=[];
  for(const x of [1.02,2.37,5.8,7.96]){
    const wheel=assembly(lorry);
    for(const side of [-1,1]){
      wheel.cyl(black,0,0,side*.965,.61,.42,'z');
      wheel.cyl(0x65758c,0,0,side*1.178,.389,.041,'z');
      wheel.cyl(0xd7e3f1,0,0,side*1.21,.27,.05,'z');
      for(let i=0;i<6;i++)wheel.cyl(dark,.198*Math.sin(i*Math.PI/3),.198*Math.cos(i*Math.PI/3),1.244,.036,.036,'z');
    }
    const group=wheel.finish();group.position.set(x,.61,0);wheels.push(group);
  }
  const lane=assembly();
  for(const side of [-1,1]){
    lane.box(blue,19,2.58,side*2.29,.35,5.15,.4,.04);
    lane.box(amber,19,.64,side*2.29,.48,1.26,.48);
    for(let i=0;i<3;i++) lane.box(dark,19,.21+i*.39,side*2.29,.49,.14,.49);
  }
  lane.box(white,19,5.01,0,.68,.72,5.03,.06);
  lane.finish();
  sign(scene,'出口   02',19,4.93,2.545,1.86,.52,'#086458');
  for(const [x, label] of [[-13,'01   收货区'],[-8,'02   货架区'],[-3.3,'03   分拣区'],[3.3,'04   AGV 通道'],[8.6,'05   装车区'],[17.8,'06   发运区']] as const) {
    sign(scene,label,x,.038,(x>-5&&x<7)?3.65:2.95,3.15,.74,'#f4f9ff','#2e609d',true);
  }
  for(const geometry of shapes.values()) geometry.dispose();
  return { parcel, robot, platform, lorry, wheels, door, liftGroup, forkGroup, scanners, pusher,
    dispose() { for(const resource of resources) resource.dispose(); scene.clear(); } };
}
