import type { RGB } from '../gen/MeshBuilder';

export type Surface = 'grass' | 'sand' | 'rock' | 'mud' | 'snow' | 'wood' | 'leaf' | 'water';
export type WeatherKind = 'clear' | 'cloudy' | 'haze' | 'rain' | 'storm' | 'mist' | 'dust' | 'ash';

export interface WaterBody {
  x: number; z: number; w: number; d: number; level: number; name: string;
  /** Unsafe water can be drunk, with consequences. */
  safe: boolean; color?: string;
}
export interface SkyTint { zenith: string; horizon: string; dusk: string; night: string; ground: string }
export interface Climate {
  /** Celsius at the coldest and hottest hour, at base height. */
  min: number; max: number;
  /** Base fog density. */
  fog: number; sky: SkyTint;
  weather: [WeatherKind, number][];
  /** Degrees of latitude, for the stars. */
  latitude: number;
  /** Degrees of heat the body has learned to bear by the time it comes here. */
  used?: number;
}
/** The shape of the land in one region. All functions must be deterministic. */
export interface LandShape {
  size: [number, number];
  cell: number;
  height(x: number, z: number): number;
  color(x: number, z: number, h: number, slope: number): RGB;
  surface(x: number, z: number, h: number, slope: number): Surface;
  /** Points inside solid rock. Triangles with all three corners here are not built. */
  solid?(x: number, z: number): boolean;
}
