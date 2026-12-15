import type { SimSnapshot } from '../sim/sim';
import type { AgentView } from './types';

export function viewOf(snap: SimSnapshot): AgentView {
  return {
    time: snap.time,
    x: snap.x,
    y: snap.y,
    heading: snap.heading,
    vx: snap.vx,
    vy: snap.vy,
    speed: snap.speed,
    vFwd: snap.vFwd,
    leeway: snap.leeway,
    heel: snap.heel,
    yawRate: snap.yawRate,
    sheet: snap.sheet,
    aoa: snap.aoa,
    awa: snap.awa,
    twa: snap.twa,
    windFrom: snap.windFrom,
    sail: snap.sail,
    inIrons: snap.inIrons,
    capsized: snap.capsized,
    recoveryPhase: snap.recoveryPhase,
    suggestedSheet: snap.suggestedSheet,
    crew: snap.crew,
  };
}
