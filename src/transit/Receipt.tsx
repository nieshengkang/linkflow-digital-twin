import { useRef } from 'react';
import { ChevronRight, Download, FileCheck2, X } from 'lucide-react';
import type { CargoBox, TruckUnit } from '../types';
import { stamp } from './schedule';

type Props={truck:TruckUnit;boxes:CargoBox[];chosen:string;onTrace:(id:string)=>void};
export function Receipt({truck,boxes,chosen,onTrace}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const trip=truck.transport!;
  const pod=trip.receipt!;
  const items=trip.manifest.map(id=>boxes.find(b=>b.id===id)!);
  const columns=['箱号','原车位','运单号','重量 (kg)','卸货完成'];
  const rows=items.map((b,i)=>[b.code,b.truckSlotLabel!,b.orderNo,String(b.weightKg),stamp(trip.unloadAt+i+1)]);
  function download() {
    const metadata=['回单号','车次','车牌','收货站','签收岗','签收时间','性质'];
    const values=[pod.id,truck.code,truck.plate,truck.destination,pod.receiver,pod.time,'模拟签收'];
    const csv=[[...metadata,...columns],...rows.map(r=>[...values,...r])]
      .map(line=>line.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;
    a.download=pod.id+'-模拟签收.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="rt-pod">
    <div><FileCheck2 size={16}/><strong>电子回单</strong><button onClick={()=>dialog.current?.showModal()}>签收明细<ChevronRight size={14}/></button></div>
    <b>{pod.id}</b>
    <p>{pod.receiver} · {pod.time} · 实收 {pod.count} 箱 / {pod.weightKg} kg</p>
    <dialog ref={dialog} className="rt-sheet" aria-label="签收明细"
      onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current) dialog.current.close();}}>
      <article>
        <header><FileCheck2 size={22}/><h2>签收明细</h2><b>模拟签收</b>
          <button aria-label="关闭签收明细" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
        <p>{pod.id}　·　{truck.code}　·　{truck.plate}　·　{truck.destination}</p>
        <div>
          <table>
            <thead><tr>{columns.map(col=><th key={col}>{col}</th>)}</tr></thead>
            <tbody>{rows.map(([code,...cells],i)=>
              <tr key={code} aria-selected={items[i].id===chosen}>
                <td><button onClick={()=>{dialog.current?.close();onTrace(items[i].id);}}>{code}<ChevronRight size={13}/></button></td>
                {cells.map((v,j)=><td key={j}>{v}</td>)}
              </tr>)}</tbody>
          </table>
        </div>
        <footer><strong>{pod.receiver} · {pod.time} 签收　实收 {pod.count} 箱 / {pod.weightKg} kg</strong>
          <button onClick={download}><Download size={15}/>导出明细</button></footer>
      </article>
    </dialog>
  </section>;
}
