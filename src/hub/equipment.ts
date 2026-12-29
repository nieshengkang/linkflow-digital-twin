import { forkliftAt, transferAt } from './forklift';
import { tasks, taskOf } from './work';
import { stackerAt, type Point } from './plan';

// These are model identifiers, separate from order, bay and vehicle IDs.
export const equipment = {
  'as-rs': { name:'自动化立体库', nodes:['HighBay'], point:[-5.96,6,-19.9], size:[29.5,12.3,12.2], distance:37 },
  'sc-01': { name:'堆垛机 01', nodes:['Stacker1'], point:[0,0,0], size:[1.94,1.5,1.65], distance:7 },
  'sc-02': { name:'堆垛机 02', nodes:['Stacker2'], point:[0,0,0], size:[1.94,1.5,1.65], distance:7 },
  'p-01': { name:'包装工位 01', nodes:['PackingLine1'], point:[-16.4,1,11.8], size:[4.7,2.2,3.2], distance:12 },
  'p-02': { name:'包装工位 02', nodes:['PackingLine2'], point:[-5.04,1,11.8], size:[4.7,2.2,3.2], distance:12 },
  'buffer': { name:'托盘暂存区', nodes:['Staging'], point:[1.7,1.07,12.28], size:[6.54,2.19,4.02], distance:16 },
  'fl-01': { name:'叉车 FL-01', nodes:['Forklift'], point:[0,0,0], size:[4.15,2.44,2.51], distance:11.7 },
  'pt-01': { name:'移载车 PT-01', nodes:['TransferCart'], point:[0,0,0], size:[1.52,.48,1.28], distance:9.5 },
  'cold': { name:'冷链库', nodes:['ColdStore'], point:[19.47,4.44,-19.5], size:[17.45,9,12.7], distance:38 },
} satisfies Record<string,{name:string; nodes:string[]; point:Point; size:Point; distance:number}>;

export type StationId = keyof typeof equipment;
export function stationPoint(id:StationId,t:number):Point {
  if (id==='sc-01' || id==='sc-02') {
    const crane=stackerAt(id==='sc-01'?0:1,t);
    return [crane.x,crane.y+.46,crane.z];
  }
  if(id==='fl-01') {
    const {x,z,yaw}=forkliftAt(t);
    return [x-.66*Math.cos(yaw),1.22,z+.66*Math.sin(yaw)];
  }
  if(id==='pt-01') {
    const {x,z}=transferAt(t);
    return [x,.24,z];
  }
  return equipment[id].point;
}

export function stationRows(id:StationId,t:number):string[][] {
  const code=taskOf({view:'equipment',id});
  const work=code && tasks[code].at(t);
  if (id==='sc-01' || id==='sc-02') {
    const machine=stackerAt(id==='sc-01'?0:1,t);
    return [['动作',machine.phase],['载台高度',machine.y.toFixed(2)+' m'],
      ['伸叉行程',Math.round(machine.fork*100)+'%'],['载荷',machine.carrying?code!:'空载']];
  }
  if (id==='p-01' || id==='p-02') {
    return [['来件',code!],['当前工序',work!.phase],['所在位置',work!.holder]];
  }
  if(id==='fl-01') {
    const {phase,carrying,speed,lift}=forkliftAt(t);
    return [['动作',phase],['车速',Math.abs(speed).toFixed(2)+' m/s'],['叉面高度',lift.toFixed(2)+' m'],
      ['载荷',carrying?'PL-03':'空载']];
  }
  if(id==='pt-01') {
    const {carrying,phase}=transferAt(t);
    return [['动作',phase],['载荷',carrying?'PL-03':'空载'],['接收设备','叉车 FL-01']];
  }
  if(id==='cold') return [['分区','保温库体 · 3 个库门'],['设备','屋面冷凝机组'],['温度监测','未接入传感器']];
  if(id==='buffer') {
    const arrived=tasks['PL-03'].at(t).done;
    return [['集货通道','3 条 · 6 个托位'],['已占托位',arrived?'6 / 6':'5 / 6'],['S-03 前位',arrived?'PL-03 已落托':'预留给 PL-03']];
  }
  const loads=[tasks['RS-01'].at(t),tasks['RS-02'].at(t)];
  return [['结构','7 排 × 7 列 × 7 层'],['已离架',loads.filter(s=>s.holder.startsWith('SC')||s.holder.startsWith('OUT')).length+' / 2 托'],
    ['末端暂存',loads.filter(s=>s.done).length+' / 2 托']];
}
