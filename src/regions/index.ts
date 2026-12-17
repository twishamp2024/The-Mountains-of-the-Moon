import type { RegionDef } from './types';
import { savanna } from './savanna';
import { south } from './south';
import { richtersveld } from './richtersveld';
import { mine } from './mine';
import { kalahari } from './kalahari';
import { salisbury } from './salisbury';

/** The journey, in order. */
export const REGIONS: RegionDef[] = [savanna, south, richtersveld, mine, kalahari, salisbury];
export const regionById = (id: string): RegionDef => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
