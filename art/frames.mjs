// Read by Blender at build time. Sample the same trajectory that drives the demo.
import { duration, motionAt, stageMs } from '../src/replay/motion.ts';
import { isCarried, RACK_ZONES } from '../src/data/mockData.ts';
import { rigAt } from '../src/replay/rig.ts';
import { cameraPose } from '../src/replay/camera.ts';

const fps = Number(process.argv[2]);
const frames = Array.from({ length: Math.round(duration * fps / 1000) + 1 }, (_, i) => {
  const frame = motionAt(i * 1000 / fps);
  return { rig: rigAt(frame), camera: cameraPose(frame, false, 16 / 9) };
});
const racks = RACK_ZONES.map(({ id, bays }) => ({
  id, bays: bays.filter(b => !isCarried(b.boxId)),
}));
process.stdout.write(JSON.stringify({ frames, racks, step: stageMs * fps / 1000 }));
