/**
 * Deterministic 32-Bit Cross-Runtime PRNG Kernel (SplitMix32).
 *
 * Guarantees 100% bit-exact sequence equality with
 * services/tokamak-physics-python/app/splitmix32.py.
 */

export const SPLITMIX32_INCREMENT = 0x9e3779b9 >>> 0;
export const SPLITMIX32_MIX1 = 0x85ebca6b >>> 0;
export const SPLITMIX32_MIX2 = 0xc2b2ae35 >>> 0;
export const UINT32_INV_SCALE = 1 / 4294967296;

export interface ParityBatchResult {
  seed: number;
  count: number;
  first5Uint32: number[];
  last5Uint32: number[];
  first5Float64: number[];
  checksumXor: number;
  bytePayload: Uint8Array;
}

export class SplitMix32 {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  getState(): number {
    return this.state >>> 0;
  }

  nextUint32(): number {
    this.state = (this.state + SPLITMIX32_INCREMENT) >>> 0;
    let z = this.state;
    z = Math.imul(z ^ (z >>> 16), SPLITMIX32_MIX1) >>> 0;
    z = Math.imul(z ^ (z >>> 13), SPLITMIX32_MIX2) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  }

  nextFloat64(): number {
    return this.nextUint32() * UINT32_INV_SCALE;
  }

  nextRangeFloat(min: number, max: number): number {
    return min + (max - min) * this.nextFloat64();
  }

  nextRangeInt(minInclusive: number, maxInclusive: number): number {
    if (maxInclusive <= minInclusive) return minInclusive;
    const span = (maxInclusive - minInclusive + 1) >>> 0;
    if (span <= 1) return minInclusive;
    const u = this.nextUint32();
    return minInclusive + Math.floor(u * span * UINT32_INV_SCALE);
  }

  static generateParityBatch(seed: number, count = 1000): ParityBatchResult {
    const rng = new SplitMix32(seed);
    const bytes = new Uint8Array(count * 4);
    const view = new DataView(bytes.buffer);
    const first5Uint32: number[] = [];
    const last5Uint32: number[] = [];
    const first5Float64: number[] = [];
    let checksumXor = 0;

    for (let i = 0; i < count; i++) {
      const u = rng.nextUint32();
      view.setUint32(i * 4, u, true);
      checksumXor = (checksumXor ^ u) >>> 0;
      if (i < 5) {
        first5Uint32.push(u);
        first5Float64.push(u * UINT32_INV_SCALE);
      }
      if (i >= count - 5) {
        last5Uint32.push(u);
      }
    }

    return {
      seed: seed >>> 0,
      count,
      first5Uint32,
      last5Uint32,
      first5Float64,
      checksumXor,
      bytePayload: bytes,
    };
  }
}
