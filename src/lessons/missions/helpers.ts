import type { Cargo } from '../../sim/load';
import type { Spawn } from '../../sim/drone';
import type { Lesson } from '../types';

export const air = (x: number, y: number, z: number, heading = 0): Spawn => ({ at: [x, y, z], heading, air: true });
export const medicine = (name: string, grams: number): Cargo => ({ what: 'medicine', name, grams });
export const job = (l: Omit<Lesson, 'mode' | 'view'> & Partial<Lesson>): Lesson => ({ mode: 'angle', view: 'fpv', ...l });
export const PERMIT = 'Before you drop anything from a real drone, ask DGCA what permission you need. Never fly a load over people.';
