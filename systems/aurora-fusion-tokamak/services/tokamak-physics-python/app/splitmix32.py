"""Deterministic 32-Bit Cross-Runtime PRNG Kernel (SplitMix32).

Guarantees 100% bit-exact sequence equality with web/src/engine/splitmix32.ts.
"""

from __future__ import annotations

import hashlib
import math
import struct
from dataclasses import dataclass

SPLITMIX32_INCREMENT: int = 0x9E3779B9
SPLITMIX32_MIX1: int = 0x85EBCA6B
SPLITMIX32_MIX2: int = 0xC2B2AE35
UINT32_MASK: int = 0xFFFFFFFF
UINT32_INV_SCALE: float = 1.0 / 4294967296.0


@dataclass(frozen=True)
class ParityDigest:
    seed: int
    count: int
    first5_uint32: list[int]
    last5_uint32: list[int]
    first5_float64: list[float]
    checksum_xor: int
    sha256_le_hex: str


class SplitMix32:
    __slots__ = ("_state",)

    def __init__(self, seed: int) -> None:
        self._state: int = seed & UINT32_MASK

    @property
    def state(self) -> int:
        return self._state

    def next_uint32(self) -> int:
        self._state = (self._state + SPLITMIX32_INCREMENT) & UINT32_MASK
        z = self._state
        z = ((z ^ (z >> 16)) * SPLITMIX32_MIX1) & UINT32_MASK
        z = ((z ^ (z >> 13)) * SPLITMIX32_MIX2) & UINT32_MASK
        return (z ^ (z >> 16)) & UINT32_MASK

    def next_float64(self) -> float:
        return self.next_uint32() * UINT32_INV_SCALE

    def next_range_float(self, low: float, high: float) -> float:
        return low + (high - low) * self.next_float64()

    def next_range_int(self, min_inclusive: int, max_inclusive: int) -> int:
        if max_inclusive <= min_inclusive:
            return min_inclusive
        span = (max_inclusive - min_inclusive + 1) & UINT32_MASK
        if span <= 1:
            return min_inclusive
        u = self.next_uint32()
        return min_inclusive + math.floor((u * span) * UINT32_INV_SCALE)

    @classmethod
    def compute_parity_digest(cls, seed: int, count: int = 1000) -> ParityDigest:
        rng = cls(seed)
        buf = bytearray(count * 4)
        first5_u32: list[int] = []
        last5_u32: list[int] = []
        first5_f64: list[float] = []
        checksum_xor = 0

        for i in range(count):
            u = rng.next_uint32()
            struct.pack_into("<I", buf, i * 4, u)
            checksum_xor = (checksum_xor ^ u) & UINT32_MASK
            if i < 5:
                first5_u32.append(u)
                first5_f64.append(u * UINT32_INV_SCALE)
            if i >= count - 5:
                last5_u32.append(u)

        sha256_hex = hashlib.sha256(buf).hexdigest()
        return ParityDigest(
            seed=seed & UINT32_MASK,
            count=count,
            first5_uint32=first5_u32,
            last5_uint32=last5_u32,
            first5_float64=first5_f64,
            checksum_xor=checksum_xor,
            sha256_le_hex=sha256_hex,
        )
