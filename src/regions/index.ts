import type { RegionDef } from './types';
import { savanna } from './savanna';
import { south } from './south';

/** The journey, in order. */
export const REGIONS: RegionDef[] = [savanna, south];
export const regionById = (id: string): RegionDef => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
