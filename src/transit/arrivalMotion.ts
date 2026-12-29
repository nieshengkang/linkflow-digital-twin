import type { TruckUnit } from '../types';
import { BOX_CATALOG } from '../data/mockData.ts';
import { move } from '../hub/timing.ts';

const kinds = new Map(BOX_CATALOG.map(box => [box.id, box.cargoType]));
const shapes = {
  'brown-sealed': { mesh: 'Parcel', height: .776 },
  'white-wrapped': { mesh: 'Wrapped', height: .804 },
  'brown-empty': { mesh: 'Returnable', height: .697 },
};

// A received slot retains its identity even though its state is now empty.
// Sort a copy and leave gaps in both grids where there was no freight.
export function arrivalManifest(truck: TruckUnit) {
  return truck.slots.filter(s => s.boxId).sort((a, b) => a.col - b.col || a.row - b.row).map(s => ({
    id: s.boxId!, label: s.label, row: s.row, col: s.col,
    ...shapes[kinds.get(s.boxId!) ?? 'brown-sealed'],
    z: (s.row - 1) * .918, start: .79 + 1.304 * s.col, end: -8.55 + 1.34 * s.col,
  }));
}

export type ArrivalManifest = ReturnType<typeof arrivalManifest>;
export const readerX = -1.22;

// The business clock is measured in completed units. Everything here is
// absolute, including the door/bridge interlock and roller rotation.
export function arrivalFrame(items: ArrivalManifest, progress: number) {
  const opening = Math.min(1 + progress, 1 + items.length - progress);
  const curtain = 1 - .96 * move(opening, 0, .62);
  const bridge = .018 + .982 * move(opening, .62, 1);
  const turns = [0, 0, 0];
  const positions = items.map(({ start, end, row }, i) => {
    const dx = (start - end) * move(progress, i, i + 1);
    turns[row] += dx / .062;
    return start - dx;
  });
  const active = Math.floor(progress);
  const scan = active >= 0 && active < items.length && Math.abs(positions[active] - readerX) <= .557
    ? items[active].row : -1;
  return { curtain, bridge, positions, turns, active, scan };
}
