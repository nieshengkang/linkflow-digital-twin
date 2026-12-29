import { intakeId, spurs, spurSeconds, stackerAt, type Point } from './plan';

// These are model identifiers, separate from order, bay and vehicle IDs.
export const equipment = {
  'as-rs': { name:'自动化立体库', nodes:['HighBay'], point:[-5.96,6,-19.9], size:[29.5,12.3,12.2], distance:37 },
  'sc-01': { name:'堆垛机 01', nodes:['Stacker1'], point:[0,0,0], size:[1.94,1.5,1.65], distance:7 },
  'sc-02': { name:'堆垛机 02', nodes:['Stacker2'], point:[0,0,0], size:[1.94,1.5,1.65], distance:7 },
  'p-01': { name:'包装工位 01', nodes:['PackingLine1','PackLoad1'], point:[-16.4,1,11.8], size:[4.7,2.2,3.2], distance:12 },
  'p-02': { name:'包装工位 02', nodes:['PackingLine2','PackLoad2'], point:[-5.04,1,11.8], size:[4.7,2.2,3.2], distance:12 },
  'buffer': { name:'托盘暂存区', nodes:['Staging'], point:[1.7,1.07,12.28], size:[6.54,2.19,4.02], distance:16 },
  'fl-01': { name:'叉车 FL-01', nodes:['Forklift'], point:[7.93,1.2,12.28], size:[4.74,2.44,2.85], distance:10.2 },
  'cold': { name:'冷链库', nodes:['ColdStore'], point:[19.47,4.44,-19.5], size:[17.45,9,12.7], distance:38 },
} satisfies Record<string,{name:string; nodes:string[]; point:Point; size:Point; distance:number}>;

export type StationId = keyof typeof equipment;
export function stationPoint(id:StationId,t:number):Point {
  if (id==='sc-01' || id==='sc-02') {
    const crane=stackerAt(id==='sc-01'?0:1,t);
    return [crane.x,crane.y+.46,crane.z];
  }
  return equipment[id].point;
}

export function stationRows(id:StationId,t:number):string[][] {
  if (id==='sc-01' || id==='sc-02') {
    const machine=stackerAt(id==='sc-01'?0:1,t);
    return [['目标',machine.targetLevel+' 层 · '+(machine.stopped?'停靠':'运行中')],
      ['载台高度',machine.y.toFixed(2)+' m'],['巷道行程',(-machine.z-14.8).toFixed(2)+' / 10.20 m']];
  }
  if (id==='p-01' || id==='p-02') {
    const spur=spurs[id==='p-01'?0:1];
    return [['支线',spur.name+' · 入库预检'],['来件',intakeId(spur.index)],['状态',t<spur.turn?'等待分流':t<spur.turn+spurSeconds?'转入支线':'已到工位']];
  }
  if(id==='fl-01') return [['区域','集货区东侧'],['状态','驻车 · 货叉落地'],['用途','短距托盘搬运']];
  if(id==='cold') return [['分区','保温库体 · 3 个库门'],['设备','屋面冷凝机组'],['温度监测','未接入传感器']];
  if(id==='buffer') return [['集货通道','3 条'],['布局','分组暂存 · 叉车转运'],['货垛','5 组示意托盘']];
  return [['结构','7 排 × 7 列 × 7 层'],['设备','2 台轨道堆垛机'],['口径','示意托盘不计入在库量']];
}
