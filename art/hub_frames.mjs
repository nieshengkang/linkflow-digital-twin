import { duration, posesAt, racks, goods, docks } from '../src/hub/plan.ts';

// Stable joint names keep the web scene and the editable animation interchangeable.
const samples = Array.from({length:duration*5+1},(_,i)=>posesAt(i/5));
process.stdout.write(JSON.stringify({ racks, goods, docks, samples, fps:25, stride:5 }));
