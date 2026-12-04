import {
  aggregateBlsSignature,
  buildSignerBitmask,
  computeBlockHash,
  computeEvidenceHash,
  computeTimeoutCertificateHash,
  deriveBlsPublicKey,
  sha256Hex,
  signPartialBls
} from './crypto';
import type {
  AttackType,
  ByzantineInjectionResult,
  ConsensusEvent,
  EquivocationFraudProof,
  InjectByzantineRequest,
  ProtocolInvariant,
  QuorumCertificate,
  RoundExecutionResult,
  RunRoundRequest,
  ThreeChainBlockNode,
  ValidatorState,
  ValidatorStatus
} from './types';

export const MIN_VALIDATORS = 4;
export const MAX_VALIDATORS = 22;
export const MIN_SLASH_PERCENT = 5.0;
export const MAX_SLASH_PERCENT = 33.0;
export const PACEMAKER_BACKOFF_FACTOR = 1.5;

const MONIKERS = [
  'Aegis Custody',
  'Meridian Vault',
  'Chronos Core',
  'Helios Quorum',
  'Bastion Nodes',
  'Obsidian Stake',
  'Solaris Ledger',
  'Apex Finality',
  'Veridian Relay',
  'Sentinel Mesh',
  'Citadel BLS',
  'Sovereign Ops',
  'Valiant Proof',
  'Keystone BFT',
  'Vanguard Sign',
  'Polaris Stake',
  'Nexus Commit',
  'Halcyon Vault',
  'Zenith Guard',
  'Quantum Epoch',
  'Solstice Node',
  'Atlas Quorum'
];

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function validateValidatorCount(validatorCount: number): void {
  if (!Number.isInteger(validatorCount) || validatorCount < MIN_VALIDATORS || validatorCount > MAX_VALIDATORS) {
    throw new RangeError(`ValidatorCount must be between ${MIN_VALIDATORS} and ${MAX_VALIDATORS}.`);
  }
}

export function computeMaxFaults(validatorCount: number): number {
  return Math.floor((validatorCount - 1) / 3);
}

export function computeQuorumThreshold(validatorCount: number): number {
  return 2 * computeMaxFaults(validatorCount) + 1;
}

export function computeStakeQuorumThreshold(totalEpochStake: number): number {
  return Math.floor((2 * totalEpochStake) / 3) + 1;
}

export function computeCorrelatedSlashPercent(equivocatingCount: number, maxFaultsF: number): number {
  if (equivocatingCount <= 0) return 0.0;
  if (equivocatingCount === 1) return MIN_SLASH_PERCENT;
  const ratio = Math.min(1.0, (equivocatingCount - 1.0) / Math.max(1.0, maxFaultsF));
  const raw = MIN_SLASH_PERCENT + (MAX_SLASH_PERCENT - MIN_SLASH_PERCENT) * ratio;
  return roundTo(Math.min(MAX_SLASH_PERCENT, Math.max(MIN_SLASH_PERCENT, raw)), 2);
}

export function computeHotStuffMessages(validatorCount: number): number {
  return 4 * validatorCount;
}

export function computePbftMessages(validatorCount: number): number {
  return 2 * validatorCount * validatorCount + validatorCount;
}

export function createGenesisValidators(validatorCount: number, seed = 42): ValidatorState[] {
  validateValidatorCount(validatorCount);
  const stakes: number[] = [];
  let totalStake = 0;

  for (let i = 0; i < validatorCount; i++) {
    const tier = (i + Math.abs(seed)) % 5;
    const stake = 10_000 + tier * 250;
    stakes.push(stake);
    totalStake += stake;
  }

  return stakes.map((stake, i) => ({
    validatorId: `VLD-${String(i + 1).padStart(2, '0')}`,
    moniker: MONIKERS[i % MONIKERS.length],
    index: i,
    blsPublicKey: deriveBlsPublicKey(i, seed),
    initialStake: stake,
    currentStake: stake,
    slashedAmount: 0,
    slashPercent: 0.0,
    stakeSharePct: roundTo((stake * 100.0) / totalStake, 2),
    status: 'HONEST',
    lastPhaseVoted: 'NONE',
    partialSignature: '',
    isLeader: false,
    isQuarantined: false
  }));
}

export function runRound(request: RunRoundRequest): RoundExecutionResult {
  validateValidatorCount(request.validatorCount);
  if (request.view < 1 || request.view > 100_000) {
    throw new RangeError('View must be between 1 and 100000.');
  }
  if (request.height < 1 || request.height > 100_000) {
    throw new RangeError('Height must be between 1 and 100000.');
  }
  if (request.networkDelayMs < 10 || request.networkDelayMs > 5000) {
    throw new RangeError('NetworkDelayMs must be between 10 and 5000.');
  }
  if (request.byzantineCount < 0 || request.byzantineCount > request.validatorCount) {
    throw new RangeError('ByzantineCount must be between 0 and ValidatorCount.');
  }

  const n = request.validatorCount;
  const f = computeMaxFaults(n);
  const quorumThreshold = computeQuorumThreshold(n);
  const genesis = createGenesisValidators(n, request.seed);
  const totalEpochStake = genesis.reduce((acc, v) => acc + v.initialStake, 0);
  const stakeQuorumThreshold = computeStakeQuorumThreshold(totalEpochStake);

  const slashedIds = new Set((request.slashedValidatorIds ?? []).map((id) => id.toUpperCase()));

  const originalLeaderIdx = (request.view - 1) % n;
  const originalLeaderId = genesis[originalLeaderIdx].validatorId;
  const leaderIsSlashed = slashedIds.has(originalLeaderId);
  const pacemakerTriggered = request.silentLeader || leaderIsSlashed;

  let effectiveView = request.view;
  let activeLeaderIdx = originalLeaderIdx;

  const byzantineIds = new Set<string>(slashedIds);
  let additionalNeeded = Math.max(0, request.byzantineCount - byzantineIds.size);
  if (additionalNeeded > 0) {
    const stride = n > 5 ? 3 : 1;
    let cursor = (originalLeaderIdx + 1) % n;
    let guard = 0;
    while (additionalNeeded > 0 && guard < n * 2) {
      const candidateId = genesis[cursor].validatorId;
      if (!byzantineIds.has(candidateId) && (candidateId !== originalLeaderId || !pacemakerTriggered)) {
        byzantineIds.add(candidateId);
        additionalNeeded--;
      }
      cursor = (cursor + stride) % n;
      guard++;
    }
  }

  const consecutiveTimeouts = pacemakerTriggered ? Math.max(1, request.consecutiveTimeouts + 1) : 0;
  const baseTimeoutMs = request.networkDelayMs * 3;
  const pacemakerTimeoutMs = pacemakerTriggered
    ? Math.round(baseTimeoutMs * PACEMAKER_BACKOFF_FACTOR ** Math.min(6, consecutiveTimeouts - 1))
    : 0;

  if (pacemakerTriggered) {
    let hops = 1;
    while (hops < n) {
      const candidateIdx = (originalLeaderIdx + hops) % n;
      const candidateId = genesis[candidateIdx].validatorId;
      if (!slashedIds.has(candidateId)) {
        activeLeaderIdx = candidateIdx;
        effectiveView = request.view + hops;
        break;
      }
      hops++;
    }
  }

  const activeLeaderId = genesis[activeLeaderIdx].validatorId;
  const parentHash =
    request.parentHash && request.parentHash.trim().length > 0
      ? request.parentHash
      : computeBlockHash(
          Math.max(0, request.height - 1),
          Math.max(0, effectiveView - 1),
          '0xgenesis_0000000000000000',
          'VLD-01',
          'GENESIS_PARENT'
        );

  const proposalBlockHash = computeBlockHash(
    request.height,
    effectiveView,
    parentHash,
    activeLeaderId,
    `TX_BATCH_${request.seed}_${effectiveView}`
  );

  const events: ConsensusEvent[] = [];
  let step = 1;
  let elapsedMs = 0.0;

  const honestVoters = genesis.filter((v) => {
    if (slashedIds.has(v.validatorId)) return false;
    if (byzantineIds.has(v.validatorId)) return false;
    if (request.silentLeader && v.validatorId === originalLeaderId) return false;
    return true;
  });

  const newViewVotes = pacemakerTriggered ? honestVoters.length : 0;
  const honestStake = honestVoters.reduce((acc, v) => acc + v.initialStake, 0);
  const pacemakerRecovered =
    !pacemakerTriggered || (newViewVotes >= quorumThreshold && honestStake >= stakeQuorumThreshold);
  let tcHash = '';

  if (pacemakerTriggered) {
    elapsedMs += pacemakerTimeoutMs;
    events.push({
      step: step++,
      elapsedMs: roundTo(elapsedMs, 1),
      phase: 'PACEMAKER',
      actorId: originalLeaderId,
      action: leaderIsSlashed
        ? `Tombstoned leader ${originalLeaderId} skipped; Pacemaker escalating view ${request.view} -> ${effectiveView}`
        : `Silent leader ${originalLeaderId} exceeded timeout (${pacemakerTimeoutMs}ms); broadcasting NEW_VIEW`,
      digest: `timeout:${pacemakerTimeoutMs}ms`,
      severity: 'WARN'
    });

    tcHash = computeTimeoutCertificateHash(
      request.view,
      effectiveView,
      honestVoters.map((v) => v.validatorId),
      parentHash
    );

    elapsedMs += request.networkDelayMs * 0.6;
    events.push({
      step: step++,
      elapsedMs: roundTo(elapsedMs, 1),
      phase: 'NEW_VIEW',
      actorId: activeLeaderId,
      action: pacemakerRecovered
        ? `Aggregated TimeoutCertificate (${newViewVotes}/${quorumThreshold} NEW_VIEW votes); elected leader ${activeLeaderId}`
        : `Insufficient NEW_VIEW votes (${newViewVotes}/${quorumThreshold}); liveness stalled safely`,
      digest: tcHash,
      severity: pacemakerRecovered ? 'INFO' : 'CRITICAL'
    });
  }

  const canPropose = pacemakerRecovered && !byzantineIds.has(activeLeaderId);
  const phases: QuorumCertificate[] = [];
  const phaseNames = ['PREPARE', 'PRE_COMMIT', 'COMMIT', 'DECIDE'];
  const phaseDelayMultipliers = [1.0, 0.95, 0.95, 0.55];

  const lastVoteByValidator = new Map<string, { phase: string; sig: string }>();
  let allPhasesCommitted = canPropose;
  let lockedQcHash = parentHash;
  let highQcHash = parentHash;

  for (let p = 0; p < phaseNames.length; p++) {
    const phase = phaseNames[p];
    const phaseLatency = roundTo(request.networkDelayMs * phaseDelayMultipliers[p] + n * 0.85, 2);
    elapsedMs += phaseLatency;

    const signerIds: string[] = [];
    const signerIndices = new Set<number>();
    const partialSigs: string[] = [];
    let signedStake = 0;

    if (allPhasesCommitted) {
      for (const voter of honestVoters) {
        const sig = signPartialBls(voter.validatorId, phase, request.height, effectiveView, proposalBlockHash);
        signerIds.push(voter.validatorId);
        signerIndices.add(voter.index);
        partialSigs.push(sig);
        signedStake += voter.initialStake;
        lastVoteByValidator.set(voter.validatorId, { phase, sig });
      }
    }

    const quorumMet = allPhasesCommitted && signerIds.length >= quorumThreshold && signedStake >= stakeQuorumThreshold;
    if (!quorumMet) {
      allPhasesCommitted = false;
    }

    const aggSig = quorumMet
      ? aggregateBlsSignature(partialSigs, phase, effectiveView, proposalBlockHash)
      : '0xagg_quorum_unmet';

    if (quorumMet) {
      highQcHash = aggSig;
      if (phase === 'PRE_COMMIT') {
        lockedQcHash = aggSig;
      }
    }

    phases.push({
      phase,
      view: effectiveView,
      height: request.height,
      blockHash: proposalBlockHash,
      signerIds,
      signerCount: signerIds.length,
      signedStake,
      requiredCount: quorumThreshold,
      requiredStake: stakeQuorumThreshold,
      quorumMet,
      blsAggregateSignature: aggSig,
      signerBitmask: buildSignerBitmask(n, signerIndices),
      messageCount: n,
      phaseLatencyMs: phaseLatency
    });

    events.push({
      step: step++,
      elapsedMs: roundTo(elapsedMs, 1),
      phase,
      actorId: activeLeaderId,
      action: quorumMet
        ? `${phase} QC verified (${signerIds.length}/${n} validators, ${signedStake.toLocaleString('en-US')}/${stakeQuorumThreshold.toLocaleString('en-US')} stake)`
        : `${phase} QC failed (${signerIds.length}/${quorumThreshold} required); SafeNode prevents unsafe commit`,
      digest: aggSig,
      severity: quorumMet ? 'SUCCESS' : 'CRITICAL'
    });
  }

  const correlatedSlash = slashedIds.size > 0 ? computeCorrelatedSlashPercent(slashedIds.size, f) : 0.0;
  let totalCurrentStake = 0;

  const rawValidators: ValidatorState[] = genesis.map((v) => {
    const isTombstoned = slashedIds.has(v.validatorId);
    const isByz = byzantineIds.has(v.validatorId) && !isTombstoned;
    const isSilent = request.silentLeader && v.validatorId === originalLeaderId && !isTombstoned;
    const isActiveLeader = v.validatorId === activeLeaderId && !isTombstoned;

    const slashedAmount = isTombstoned ? Math.round(v.initialStake * (correlatedSlash / 100.0)) : 0;
    const currentStake = v.initialStake - slashedAmount;
    totalCurrentStake += currentStake;

    const status: ValidatorStatus = isTombstoned
      ? 'TOMBSTONED'
      : isByz
        ? 'BYZANTINE'
        : isSilent
          ? 'SILENT'
          : isActiveLeader
            ? 'LEADER'
            : 'HONEST';

    const voteInfo = lastVoteByValidator.get(v.validatorId);
    return {
      ...v,
      currentStake,
      slashedAmount,
      slashPercent: isTombstoned ? correlatedSlash : 0.0,
      status,
      lastPhaseVoted: voteInfo ? voteInfo.phase : 'NONE',
      partialSignature: voteInfo ? voteInfo.sig : '',
      isLeader: isActiveLeader,
      isQuarantined: isTombstoned || isByz
    };
  });

  const finalValidators = rawValidators.map((v) => ({
    ...v,
    stakeSharePct: totalCurrentStake > 0 ? roundTo((v.currentStake * 100.0) / totalCurrentStake, 2) : 0.0
  }));

  const effectiveFaulty =
    byzantineIds.size + (request.silentLeader && !byzantineIds.has(originalLeaderId) ? 1 : 0);
  const byzantineFraction = roundTo(byzantineIds.size / n, 4);
  const safetyProven = byzantineIds.size <= f;
  const livenessPossible = effectiveFaulty <= f && honestVoters.length >= quorumThreshold;

  const protocolInvariant: ProtocolInvariant = {
    validatorCount: n,
    maxFaultsF: f,
    quorumThreshold,
    totalActiveStake: totalCurrentStake,
    stakeQuorumThreshold,
    activeValidatorCount: honestVoters.length,
    byzantineCount: byzantineIds.size,
    byzantineFraction,
    safetyProven,
    livenessPossible,
    invariantSummary: `n=${n} >= 3f+1 (f=${f}), QC >= ${quorumThreshold} (${stakeQuorumThreshold.toLocaleString('en-US')} CHR)`
  };

  const threeChain = buildThreeChainLineage(
    request.height,
    effectiveView,
    parentHash,
    proposalBlockHash,
    activeLeaderId,
    highQcHash,
    allPhasesCommitted,
    genesis
  );

  const hotStuffMessages = computeHotStuffMessages(n);
  const pbftMessages = computePbftMessages(n);
  const speedup = roundTo(pbftMessages / hotStuffMessages, 2);
  const pbftLatency = roundTo(request.networkDelayMs * 3.0 + n * n * 0.65 + n * 2.2, 2);

  return {
    protocolInvariant,
    validators: finalValidators,
    pacemaker: {
      triggered: pacemakerTriggered,
      originalLeaderId,
      activeLeaderId,
      originalView: request.view,
      effectiveView,
      timeoutMs: pacemakerTimeoutMs,
      backoffFactor: PACEMAKER_BACKOFF_FACTOR,
      consecutiveTimeouts,
      newViewVotesCount: newViewVotes,
      requiredThreshold: quorumThreshold,
      timeoutCertificateHash: tcHash,
      recovered: pacemakerRecovered
    },
    phases,
    threeChain,
    metrics: {
      hotStuffMessages,
      pbftMessages,
      messageSpeedupRatio: speedup,
      finalityLatencyMs: roundTo(elapsedMs, 2),
      pbftEstimatedLatencyMs: pbftLatency,
      safeNodeVerified: safetyProven,
      committed: allPhasesCommitted,
      committedBlockHash: allPhasesCommitted ? proposalBlockHash : '',
      lockedQcHash,
      highQcHash
    },
    events
  };
}

export function injectByzantine(request: InjectByzantineRequest): ByzantineInjectionResult {
  validateValidatorCount(request.validatorCount);
  if (request.equivocatingCount < 1 || request.equivocatingCount > request.validatorCount) {
    throw new RangeError('EquivocatingCount must be between 1 and ValidatorCount.');
  }

  const normalizedAttack = (request.attackType || 'EQUIVOCATION').toUpperCase() as AttackType;
  if (!['EQUIVOCATION', 'SILENT_LEADER', 'COMBINED'].includes(normalizedAttack)) {
    throw new Error('AttackType must be EQUIVOCATION, SILENT_LEADER, or COMBINED.');
  }

  const n = request.validatorCount;
  const f = computeMaxFaults(n);
  const genesis = createGenesisValidators(n, request.seed);
  const genesisTotalStake = genesis.reduce((acc, v) => acc + v.initialStake, 0);

  const leaderIdx = (request.view - 1) % n;
  const attackers: ValidatorState[] = [];

  if (request.targetLeader) {
    attackers.push(genesis[leaderIdx]);
  }

  const stride = n > 5 ? 3 : 1;
  let cursor = (leaderIdx + 1) % n;
  let guard = 0;
  while (attackers.length < request.equivocatingCount && guard < n * 2) {
    const candidate = genesis[cursor];
    if (!attackers.some((a) => a.validatorId === candidate.validatorId)) {
      attackers.push(candidate);
    }
    cursor = (cursor + stride) % n;
    guard++;
  }

  const slashPercent =
    normalizedAttack === 'SILENT_LEADER' ? 0.0 : computeCorrelatedSlashPercent(attackers.length, f);

  const parentHash = computeBlockHash(
    Math.max(0, request.height - 1),
    Math.max(0, request.view - 1),
    '0xgenesis_0000000000000000',
    'VLD-01',
    'EPOCH_PARENT'
  );

  const blockHashA = computeBlockHash(
    request.height,
    request.view,
    parentHash,
    genesis[leaderIdx].validatorId,
    `CANONICAL_BRANCH_A_${request.seed}`
  );

  const blockHashB = computeBlockHash(
    request.height,
    request.view,
    parentHash,
    genesis[leaderIdx].validatorId,
    `FORKED_BRANCH_B_${request.seed}`
  );

  const fraudProofs: EquivocationFraudProof[] = [];
  let totalBurned = 0;
  const slashedIds: string[] = [];

  if (normalizedAttack !== 'SILENT_LEADER') {
    for (let i = 0; i < attackers.length; i++) {
      const attacker = attackers[i];
      const phase = i % 2 === 0 ? 'PRE_COMMIT' : 'PREPARE';
      const sigA = signPartialBls(attacker.validatorId, phase, request.height, request.view, blockHashA);
      const sigB = signPartialBls(attacker.validatorId, phase, request.height, request.view, blockHashB);
      const evidenceHash = computeEvidenceHash(
        attacker.validatorId,
        request.height,
        request.view,
        phase,
        blockHashA,
        blockHashB
      );

      const burned = Math.round(attacker.initialStake * (slashPercent / 100.0));
      const postSlash = attacker.initialStake - burned;
      totalBurned += burned;
      slashedIds.push(attacker.validatorId);

      const baseTimestamp = 1_764_800_000_000 + request.view * 1_000 + i * 35;
      fraudProofs.push({
        evidenceHash,
        validatorId: attacker.validatorId,
        moniker: attacker.moniker,
        blsPublicKey: attacker.blsPublicKey,
        height: request.height,
        view: request.view,
        phase,
        voteA: {
          validatorId: attacker.validatorId,
          phase,
          height: request.height,
          view: request.view,
          blockHash: blockHashA,
          partialSignature: sigA,
          timestampMs: baseTimestamp
        },
        voteB: {
          validatorId: attacker.validatorId,
          phase,
          height: request.height,
          view: request.view,
          blockHash: blockHashB,
          partialSignature: sigB,
          timestampMs: baseTimestamp + 18
        },
        verifiedConflict: blockHashA !== blockHashB,
        slashPercent,
        preSlashStake: attacker.initialStake,
        slashedStake: burned,
        postSlashStake: postSlash,
        tombstoned: true
      });
    }
  }

  const silentLeader = normalizedAttack === 'SILENT_LEADER' || normalizedAttack === 'COMBINED';
  const postAttackRound = runRound({
    validatorCount: n,
    view: request.view,
    height: request.height,
    networkDelayMs: request.networkDelayMs,
    silentLeader,
    byzantineCount: normalizedAttack === 'SILENT_LEADER' ? 0 : attackers.length,
    consecutiveTimeouts: silentLeader ? 1 : 0,
    seed: request.seed,
    parentHash,
    slashedValidatorIds: slashedIds
  });

  const remainingActive = n - slashedIds.length;
  const postSlashF = remainingActive >= 4 ? computeMaxFaults(remainingActive) : 0;
  const safetyPreserved = attackers.length <= f;
  const forkRiskDetected = attackers.length > f;

  return {
    fraudProofs,
    slashingSummary: {
      totalEquivocators: fraudProofs.length,
      correlatedSlashPercent: slashPercent,
      totalBurnedStake: totalBurned,
      burnedPercentOfGenesis: roundTo((totalBurned * 100.0) / genesisTotalStake, 2),
      activeValidatorsRemaining: remainingActive,
      postSlashMaxFaultsF: postSlashF,
      safetyPreserved,
      forkRiskDetected,
      attackType: normalizedAttack
    },
    postAttackRound
  };
}

function buildThreeChainLineage(
  currentHeight: number,
  effectiveView: number,
  parentHash: string,
  currentBlockHash: string,
  activeLeaderId: string,
  currentQcHash: string,
  currentCommitted: boolean,
  genesis: ValidatorState[]
): ThreeChainBlockNode[] {
  const n = genesis.length;
  const h0 = Math.max(1, currentHeight - 3);
  const h1 = Math.max(1, currentHeight - 2);
  const h2 = Math.max(1, currentHeight - 1);
  const v0 = Math.max(1, effectiveView - 3);
  const v1 = Math.max(1, effectiveView - 2);
  const v2 = Math.max(1, effectiveView - 1);

  const p0 = genesis[(v0 - 1) % n].validatorId;
  const p1 = genesis[(v1 - 1) % n].validatorId;
  const p2 = genesis[(v2 - 1) % n].validatorId;

  const b0 = computeBlockHash(h0, v0, '0xgenesis_root', p0, 'DECIDED_ANCESTOR');
  const b1 = computeBlockHash(h1, v1, b0, p1, 'COMMITTED_PARENT');
  const b2 = parentHash;

  return [
    {
      height: h0,
      view: v0,
      blockHash: b0,
      parentHash: '0xgenesis_root',
      proposerId: p0,
      pipelineStage: 'DECIDED',
      qcHash: `0xqc_${sha256Hex(b0).slice(0, 16)}`,
      finalized: true
    },
    {
      height: h1,
      view: v1,
      blockHash: b1,
      parentHash: b0,
      proposerId: p1,
      pipelineStage: 'COMMITTED',
      qcHash: `0xqc_${sha256Hex(b1).slice(0, 16)}`,
      finalized: true
    },
    {
      height: h2,
      view: v2,
      blockHash: b2,
      parentHash: b1,
      proposerId: p2,
      pipelineStage: 'PRE_COMMITTED',
      qcHash: `0xqc_${sha256Hex(b2).slice(0, 16)}`,
      finalized: currentCommitted
    },
    {
      height: currentHeight,
      view: effectiveView,
      blockHash: currentBlockHash,
      parentHash: b2,
      proposerId: activeLeaderId,
      pipelineStage: currentCommitted ? 'DECIDED' : 'HALTED',
      qcHash: currentQcHash,
      finalized: currentCommitted
    }
  ];
}
