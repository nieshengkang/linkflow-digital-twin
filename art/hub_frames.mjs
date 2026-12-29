import { coldTransferStart } from '../src/hub/coldTransfer.ts';
import { duration, posesAt, racks, goods, docks } from '../src/hub/plan.ts';

// Stable joint names keep the web scene and the editable animation interchangeable.
const fps = 25;
const lead = -coldTransferStart*fps;
const samples = Array.from({length:lead+duration*fps+1},(_,i)=>posesAt((i-lead)/fps));
process.stdout.write(JSON.stringify({ racks, goods, docks, samples, lead, fps, stride:1 }));
