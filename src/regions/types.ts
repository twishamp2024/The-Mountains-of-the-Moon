import type { Game } from '../Game';
import type { World } from '../world/World';
import type { Climate, LandShape, WaterBody } from '../world/types';
import type { Mood } from '../audio/Audio';
import type { Beat } from '../story/Story';
import type { Wild } from '../systems/Wild';

export interface Kit { w: World; wild: Wild; g: Game }
export interface RegionDef {
  id: string; name: string; chapter: string;
  /** Shown while the region is built. */
  intro: string;
  land: LandShape; climate: Climate; waters: WaterBody[];
  start: { x: number; z: number; heading: number; hour: number; moonAge?: number };
  /** False where the needle wanders and no position can be drawn. */
  marker?: boolean;
  map: boolean; noMap?: string;
  /** The underside of the rock, for caves. Anything above 200 m is open sky. */
  roof?: LandShape;
  dark?: boolean; lights?: number; base?: number;
  mood: (hour: number) => Mood;
  /** Strength of natural sounds, 0..1. */
  sound: { insects: number; birds: number; heat: number };
  build: (k: Kit) => void;
  beats: Beat[];
  next: string | null;
}
