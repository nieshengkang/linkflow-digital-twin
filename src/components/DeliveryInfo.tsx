import { FileCheck2, Map as MapIcon, MapPinned, PackageOpen, RotateCcw } from 'lucide-react';
import type { TruckUnit } from '../types';
import './deliveryInfo.css';

export type OpenTransport = (truckId: string, at?: number, boxId?: string) => void;

export function roadTrip(truck?: TruckUnit) {
  return truck?.transport?.phase === 'scheduled' ? undefined : truck?.transport;
}

export const km = (distance: number) => distance.toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' km';

export function MapLink({ truck, boxId, open, primary }: {
  truck?: TruckUnit; boxId?: string; open?: OpenTransport; primary?: boolean;
}) {
  if (!open || !truck?.transport) return null;
  return (
    <button type="button" className={primary ? 'btn-primary' : 'btn-ghost'}
      onClick={() => boxId ? open(truck.id, undefined, boxId) : open(truck.id)}>
      <MapIcon size={14} />{roadTrip(truck) ? '运输地图' : '路线规划'}
    </button>
  );
}

export function UnloadReplay({ truck, boxId, open }: { truck: TruckUnit; boxId: string; open?: OpenTransport }) {
  const trip = truck.transport;
  if (!open || !trip) return null;
  const item = trip.manifest.indexOf(boxId);
  if (item < 0 || item >= trip.unloaded) return null;
  // Seek halfway through this specific box's transfer instead of the first one on the truck.
  const at = trip.unloadAt + (item + .5) * (trip.completeAt - trip.unloadAt) / trip.manifest.length;
  return (
    <button className="btn-ghost" type="button" onClick={() => open(truck.id, at, boxId)}>
      <RotateCcw size={13} />回看卸货
    </button>
  );
}

// Counts on the receipt refer to the complete manifest, even on a single box's page.
export function DeliveryInfo({ truck, boxId, open }: {
  truck: TruckUnit; boxId?: string; open?: OpenTransport;
}) {
  const trip = truck.transport;
  if (!trip) return null;
  const { receipt, phase, currentBoxId, unloaded, manifest } = trip;
  const traveling = phase === 'enroute';
  const atStation = !traveling && phase !== 'scheduled';
  const Icon = receipt ? FileCheck2 : atStation ? PackageOpen : MapPinned;
  const progress = atStation ? unloaded / Math.max(1, manifest.length) : trip.progress;
  const detail = receipt ? `${receipt.receiver} · ${receipt.time} 签收`
    : atStation ? `${truck.destination} · 已卸 ${unloaded} / ${manifest.length} 箱`
    : traveling ? `${trip.road} · 剩余 ${km(trip.remainingKm)}`
    : `${truck.destination} · ${km(trip.totalKm)}`;
  return (
    <section className={'delivery-info' + (receipt ? ' signed' : '')}>
      <div className="delivery-main">
        <div className="delivery-title">
          <Icon size={15} />
          <strong>{receipt ? '电子回单' : atStation ? '到站交接' : '运输进度'}</strong>
          <span>{receipt?.id ?? trip.status}</span>
        </div>
        <p className="tabular">{detail}</p>
        <small className="tabular">
          {receipt ? `整车实收 ${receipt.count} 箱 · ${receipt.weightKg.toLocaleString('zh-CN')} kg`
            : phase === 'arrived' ? `预计 ${trip.steps.find(s => s.key === 'unload')?.time} 开始卸货`
            : atStation ? (currentBoxId ? `正在卸货 · ${currentBoxId.toUpperCase()}` : '卸货完成 · 等待整车签收')
            : `${truck.code} · 预计 ${trip.eta} 到达`}
        </small>
      </div>
      {!roadTrip(truck) && <MapLink truck={truck} open={open} boxId={boxId} />}
      {boxId && <UnloadReplay truck={truck} boxId={boxId} open={open} />}
      {!receipt && phase !== 'scheduled' && (
        <div className="delivery-meter"><i style={{ width: `${progress * 100}%` }} /></div>
      )}
    </section>
  );
}
