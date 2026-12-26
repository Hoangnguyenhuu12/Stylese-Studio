// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.

/** Hue in degrees; saturation and lightness from 0 to 1. `warm` compares red with blue. */
export type Tone = { hue: number; saturation: number; lightness: number; warm: number };
const FALLBACK = "#8a7f7a";

export function toneOf(hex: string): Tone {
  const value = parseInt((/^#[0-9a-f]{6}$/i.test(hex) ? hex : FALLBACK).slice(1), 16);
  const [red, green, blue] = [value >> 16, (value >> 8) & 255, value & 255];
  const r = red / 255, g = green / 255, b = blue / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const lightness = (max + min) / 2, range = max - min;
  let hue = 0;
  if (range) hue = (max === r ? (g - b) / range + (g < b ? 6 : 0) : max === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60;
  return { hue, saturation: range ? range / (1 - Math.abs(2 * lightness - 1)) : 0, lightness, warm: (red - blue) / 60 };
}

/** How much color there is, 0 to 1. Unlike saturation, it stays low for near-black and near-white. */
export const strength = ({ saturation, lightness }: Tone) => saturation * (1 - Math.abs(2 * lightness - 1));

/** Degrees between two hues, 0 to 180. */
export function hueDistance(a: Tone, b: Tone) {
  const turn = Math.abs(a.hue - b.hue);
  return Math.min(turn, 360 - turn);
}

export type ToneReader = (piece: { hex: string }) => Tone;

/** Reads tones and remembers them, because one request asks for the same few colours many times. */
export function toneReader(): ToneReader {
  const known = new Map<string, Tone>();
  return ({ hex }) => {
    let tone = known.get(hex);
    if (!tone) known.set(hex, (tone = toneOf(hex)));
    return tone;
  };
}
