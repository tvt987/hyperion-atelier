import { sha256Hex } from './crypto';
import type { HlcMergeRequest, HlcMergeResult, HlcTimestamp } from './types';

export const DEFAULT_HLC_MAX_DRIFT_MS = 60_000;

export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.physicalMs !== b.physicalMs) {
    return a.physicalMs < b.physicalMs ? -1 : 1;
  }
  if (a.logical !== b.logical) {
    return a.logical < b.logical ? -1 : 1;
  }
  if (a.nodeId === b.nodeId) return 0;
  return a.nodeId < b.nodeId ? -1 : 1;
}

export function formatHlcCompact(ts: HlcTimestamp): string {
  const phys = String(ts.physicalMs).padStart(13, '0');
  const log = String(ts.logical).padStart(4, '0');
  return `${phys}:${log}@${ts.nodeId}`;
}

export function computeHlcCausalDigest(ts: HlcTimestamp): string {
  return `0xhlc_${sha256Hex(`CHRONO_HLC:${ts.physicalMs}:${ts.logical}:${ts.nodeId}`).slice(0, 24)}`;
}

export function tickHlcLocal(
  current: HlcTimestamp,
  wallNowMs: number,
  maxDriftMs = DEFAULT_HLC_MAX_DRIFT_MS
): HlcTimestamp {
  if (wallNowMs < 0) {
    throw new RangeError('WallNowMs must be non-negative.');
  }
  if (maxDriftMs < 0) {
    throw new RangeError('MaxDriftMs must be non-negative.');
  }
  if (current.logical < 0) {
    throw new RangeError('Logical counter must be non-negative.');
  }

  const nextPhysical = Math.max(current.physicalMs, wallNowMs);
  const driftMs = nextPhysical - wallNowMs;
  if (driftMs > maxDriftMs) {
    throw new RangeError(`HLC local drift ${driftMs}ms exceeds bounded MaxDriftMs=${maxDriftMs}ms.`);
  }

  const nextLogical = nextPhysical === current.physicalMs ? current.logical + 1 : 0;
  return {
    physicalMs: nextPhysical,
    logical: nextLogical,
    nodeId: current.nodeId
  };
}

export function mergeHlcRemote(request: HlcMergeRequest): HlcMergeResult {
  const maxDriftMs = request.maxDriftMs && request.maxDriftMs > 0 ? request.maxDriftMs : DEFAULT_HLC_MAX_DRIFT_MS;
  if (request.wallNowMs < 0) {
    throw new RangeError('WallNowMs must be non-negative.');
  }
  if (request.local.logical < 0 || request.remote.logical < 0) {
    throw new RangeError('Logical counters must be non-negative.');
  }

  const nextPhysical = Math.max(request.local.physicalMs, request.remote.physicalMs, request.wallNowMs);
  const driftMs = nextPhysical - request.wallNowMs;
  if (driftMs > maxDriftMs) {
    throw new RangeError(`Byzantine remote HLC skew ${driftMs}ms exceeds MaxDriftMs=${maxDriftMs}ms.`);
  }

  let nextLogical: number;
  let branchTaken: HlcMergeResult['branchTaken'];

  if (nextPhysical === request.local.physicalMs && nextPhysical === request.remote.physicalMs) {
    nextLogical = Math.max(request.local.logical, request.remote.logical) + 1;
    branchTaken = 'TIED_PHYSICAL_MAX_LOGICAL_INC';
  } else if (nextPhysical === request.local.physicalMs) {
    nextLogical = request.local.logical + 1;
    branchTaken = 'LOCAL_PHYSICAL_DOMINANT';
  } else if (nextPhysical === request.remote.physicalMs) {
    nextLogical = request.remote.logical + 1;
    branchTaken = 'REMOTE_CAUSAL_CATCHUP';
  } else {
    nextLogical = 0;
    branchTaken = 'WALL_CLOCK_ADVANCE_RESET';
  }

  const merged: HlcTimestamp = {
    physicalMs: nextPhysical,
    logical: nextLogical,
    nodeId: request.local.nodeId
  };

  const strictlyMonotonicOverLocal = compareHlc(merged, request.local) > 0;
  const strictlyMonotonicOverRemote =
    merged.physicalMs > request.remote.physicalMs ||
    (merged.physicalMs === request.remote.physicalMs && merged.logical > request.remote.logical);

  return {
    merged,
    compact: formatHlcCompact(merged),
    causalDigest: computeHlcCausalDigest(merged),
    branchTaken,
    driftMs,
    strictlyMonotonicOverLocal,
    strictlyMonotonicOverRemote
  };
}

export interface HlcChainStep {
  readonly hop: number;
  readonly senderId: string;
  readonly receiverId: string;
  readonly wallNowMs: number;
  readonly incoming: HlcTimestamp;
  readonly result: HlcMergeResult;
}

export function simulateConsensusHlcTrace(
  leaderId: string,
  validatorIds: readonly string[],
  baseWallMs: number,
  networkDelayMs: number
): HlcChainStep[] {
  const steps: HlcChainStep[] = [];
  let current: HlcTimestamp = { physicalMs: baseWallMs, logical: 0, nodeId: leaderId };
  current = tickHlcLocal(current, baseWallMs);

  const peers = validatorIds.filter((id) => id !== leaderId).slice(0, 4);
  for (let i = 0; i < peers.length; i++) {
    const receiverId = peers[i];
    const skewOffsets = [-15, 25, 0, -8];
    const receiverWall =
      baseWallMs + Math.round(networkDelayMs * (i + 1) * 0.45) + skewOffsets[i % skewOffsets.length];
    const localBefore: HlcTimestamp = {
      physicalMs: receiverWall + (i === 0 ? 30 : i === 2 ? 0 : -12),
      logical: i === 2 ? current.logical : i,
      nodeId: receiverId
    };
    const res = mergeHlcRemote({
      local: localBefore,
      remote: current,
      wallNowMs: receiverWall,
      maxDriftMs: DEFAULT_HLC_MAX_DRIFT_MS
    });
    steps.push({
      hop: i + 1,
      senderId: current.nodeId,
      receiverId,
      wallNowMs: receiverWall,
      incoming: current,
      result: res
    });
    current = res.merged;
  }
  return steps;
}
