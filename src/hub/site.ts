import type { HubView } from './useHub';

export const exterior=(area:HubView)=>['park','yard','gate','queue','outbound'].includes(area);
export const panelView=(area:HubView)=>['cold','quality','gate','queue','outbound','shipping'].includes(area);
export const roomProbe=(n:number,t:number)=>(3.1+n*.53+.27*Math.sin(.18*t+n)).toFixed(1);
export const entrances={
  all:'中心仓',cold:'冷链库',quality:'退货质检中心',queue:'候车区',gate:'东门岗',outbound:'出园道闸',shipping:'月台',
};
export type Portal = {view:'entrance';id:keyof typeof entrances;lane?:number};
