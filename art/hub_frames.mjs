import { duration, posesAt, racks, goods, docks } from '../src/hub/plan.ts';

// Stable joint names keep the web scene and the editable animation interchangeable.
const fps = 25;
const samples = Array.from({length:duration*fps+1},(_,i)=>posesAt(i/fps));
process.stdout.write(JSON.stringify({ racks, goods, docks, samples, fps, stride:1 }));
