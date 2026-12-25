import type { LessonRunner } from '../lessons/runner';
import type { Step } from '../lessons/types';
import { STEP, type Drone, type Sticks } from '../sim/drone';
import { DemoPilot } from '../sim/pilot';
import type { MapDef } from '../sim/world';

/** Lets the demo pilot of the lessons fly laps of a course: arm, climb to the first gate, then gate after gate. */
export class LapPilot {
  private readonly pilot = new DemoPilot();
  private readonly run: { drone: Drone; index: number; crashes: number; retries: number; gateIndex: number; step: Step };
  constructor(map: MapDef, private readonly drone: Drone, pace = 5) {
    const gates = map.circuit!, s = map.start;
    this.run = { drone, index: 0, crashes: 0, retries: 0, gateIndex: 0, step: { kind: 'hover', text: '', at: [s.at[0], Math.max(gates[0].at[1], s.at[1] + 1), s.at[2]], r: 1, tall: 1, hold: 1, pace: 2.5 } };
    this.gates = { kind: 'gates', text: '', gates: [...gates, gates[0]], pace };
  }
  private readonly gates: Extract<Step, { kind: 'gates' }>;
  set pace(v: number) { this.gates.pace = v; }
  fly(gate: number): Sticks {
    const r = this.run, d = this.drone;
    if (!d.armed && !d.crashed) d.arm(0);
    if (r.index === 0 && r.step.kind === 'hover' && d.pos.y > r.step.at[1] - 0.4) { r.index = 1; r.step = this.gates; }
    r.gateIndex = gate;
    return this.pilot.fly(r as unknown as LessonRunner, STEP);
  }
}
