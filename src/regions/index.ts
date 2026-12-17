import type { RegionDef } from './types';
import { savanna } from './savanna';
import { south } from './south';
import { richtersveld } from './richtersveld';

/** The journey, in order. */
export const REGIONS: RegionDef[] = [savanna, south, richtersveld];
export const regionById = (id: string): RegionDef => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
