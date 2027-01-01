// [Blood] fx input buffer layout (shared by all fx packers; read in Blood via the header table).
//   fx[2k] = offset, fx[2k+1] = float count of module k's section (0, 0 = absent)
//   fx[0 .. FX_HEADER) header table (32 modules), sections packed back to back from FX_HEADER.
// Each packer takes the next free offset `at`, writes its section + header and returns the floats
// used; main.ts chains them (`at += packX(fx, at, ...)`). A section that does not fit is dropped
// (header 0, 0), so Blood never reads past the buffer.
export const FX_HEADER = 64;
/** fx buffer size in floats (wasm.ts allocates it) */
export { FX_FLOATS } from "./wasm.ts";
/** module index k per fx module; must match FX_K / FX_SLOT in render/*.blood */
export const FXK = {
  drama: 0, smithy: 1, transport: 2, leisure: 3, being: 4, guilds: 5, inauguration: 6, knowledge: 7,
  money: 8, development: 9, free10: 10, weather: 11, animals: 12,
} as const;

/** Write `data` as module k's section at fx[at..]; returns the floats used (0 if it does not fit). */
export function writeSection(fx: Float32Array, k: number, at: number, data: ArrayLike<number>): number {
  if (at < FX_HEADER || at + data.length > fx.length) { fx[2 * k] = 0; fx[2 * k + 1] = 0; return 0; }
  for (let i = 0; i < data.length; i++) fx[at + i] = data[i]!;
  fx[2 * k] = at; fx[2 * k + 1] = data.length;
  return data.length;
}
