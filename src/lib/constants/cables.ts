/**
 * Cable type metadata: default colors and human-readable labels.
 * Colors are chosen from the Dracula palette used throughout the app so
 * cables look at home in both light and dark themes.
 */

import type { CableType } from "$lib/types";

export const CABLE_TYPE_DEFAULT_COLOR: Record<CableType, string> = {
  cat5e: "#8BE9FD",
  cat6: "#8BE9FD",
  cat6a: "#6272A4",
  cat7: "#6272A4",
  cat8: "#4A7A8A",
  "dac-passive": "#BD93F9",
  "dac-active": "#BD93F9",
  "mmf-om3": "#F1FA8C",
  "mmf-om4": "#FFB86C",
  "smf-os2": "#FFB86C",
  aoc: "#50FA7B",
  power: "#FF5555",
  serial: "#9E9E9E",
};

export const CABLE_TYPE_LABELS: Record<CableType, string> = {
  cat5e: "Cat5e",
  cat6: "Cat6",
  cat6a: "Cat6a",
  cat7: "Cat7",
  cat8: "Cat8",
  "dac-passive": "DAC (Passive)",
  "dac-active": "DAC (Active)",
  "mmf-om3": "Fiber MM (OM3)",
  "mmf-om4": "Fiber MM (OM4)",
  "smf-os2": "Fiber SM (OS2)",
  aoc: "AOC",
  power: "Power",
  serial: "Serial",
};

/**
 * Ordered list of cable types for selects.
 */
export const CABLE_TYPE_OPTIONS: readonly CableType[] = [
  "cat5e",
  "cat6",
  "cat6a",
  "cat7",
  "cat8",
  "dac-passive",
  "dac-active",
  "mmf-om3",
  "mmf-om4",
  "smf-os2",
  "aoc",
  "power",
  "serial",
] as const;

/** Fallback color used when a cable's type is unset and no color override is given. */
export const CABLE_DEFAULT_COLOR = "#8BE9FD";

/**
 * Resolve a cable's effective stroke color: override wins, then type default,
 * then a sensible fallback.
 */
export function resolveCableColor(
  type: CableType | undefined,
  override: string | undefined,
): string {
  if (override) return override;
  if (type) return CABLE_TYPE_DEFAULT_COLOR[type];
  return CABLE_DEFAULT_COLOR;
}

export function formatCableType(type: CableType | undefined): string {
  if (!type) return "Cable";
  return CABLE_TYPE_LABELS[type];
}
