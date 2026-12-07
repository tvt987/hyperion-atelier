// @ts-expect-error Node built-in module available in Vitest runtime
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in module available in Vitest runtime
import { dirname, join, resolve } from 'node:path';
// @ts-expect-error Node built-in module available in Vitest runtime
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  CONSENSUS_ACTIVITY_PHASES,
  ConsensusActivityDirector,
  MAX_ACTIVITY_DT_SEC,
  clampActivityDt,
  getPhaseSpecById,
  getPhaseSpecByIndex
} from '../consensusActivityDirector';
import { runRound } from '../../engine/bftEngine';
import {
  LivingConsensusActorsRig,
  type LivingActorValidatorAnchor
} from '../../graphics/livingConsensusActors';
import { createScratchPool } from '../../graphics/studioStageRuntime';
import { getTranslations } from '../../i18n/translations';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = resolve(CURRENT_DIR, '..', '..');

describe('Wave 18 ConsensusActivityDirector & LivingConsensusActorsRig', () => {
  it('defines all 4 distinct choreography phases with bilingual EN/VI labels and zero UI emojis', () => {
    expect(CONSENSUS_ACTIVITY_PHASES).toHaveLength(4);
    expect(CONSENSUS_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'LEADER_PROPOSE',
      'QUORUM_VOTE',
      'BYZANTINE_TRAP',
      'FINALITY_LOCK'
    ]);

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
    const en = getTranslations('en');
    const vi = getTranslations('vi');

    expect(en.phasePropose).toBe('01 Leader Propose');
    expect(en.phaseVote).toBe('02 2f+1 Vote');
    expect(en.phaseByzantine).toBe('03 Byzantine Trap');
    expect(en.phaseFinality).toBe('04 Finality Lock');

    expect(vi.phasePropose).toContain('Đề Xuất Khối Mới');
    expect(vi.phaseVote).toContain('Quorum 2f+1');
    expect(vi.phaseByzantine).toContain('Gian Lận BFT');
    expect(vi.phaseFinality).toContain('Chốt Khối Bất Biến');

    for (const spec of CONSENSUS_ACTIVITY_PHASES) {
      expect(emojiRe.test(spec.labelEn)).toBe(false);
      expect(emojiRe.test(spec.labelVi)).toBe(false);
      expect(emojiRe.test(spec.statusEn)).toBe(false);
      expect(emojiRe.test(spec.statusVi)).toBe(false);
      expect(getPhaseSpecById(spec.id).index).toBe(spec.index);
      expect(getPhaseSpecByIndex(spec.index).id).toBe(spec.id);
    }
    expect(getPhaseSpecByIndex(-1).id).toBe('FINALITY_LOCK');
    expect(getPhaseSpecByIndex(4).id).toBe('LEADER_PROPOSE');
  });

  it('strictly clamps dt to [0, 0.05] to protect kinematics against tab-switch or negative spikes', () => {
    expect(clampActivityDt(-0.25)).toBe(0);
    expect(clampActivityDt(0)).toBe(0);
    expect(clampActivityDt(Number.NaN)).toBe(0);
    expect(clampActivityDt(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampActivityDt(0.016)).toBe(0.016);
    expect(clampActivityDt(1.5)).toBe(MAX_ACTIVITY_DT_SEC);

    const director = new ConsensusActivityDirector({ initialPhase: 'LEADER_PROPOSE', autoCycle: true });
    const before = director.getSnapshot();
    const afterHugeJump = director.step(12.0);
    expect(afterHugeJump.phaseElapsedSec - before.phaseElapsedSec).toBeCloseTo(0.05, 6);
    expect(afterHugeJump.phaseId).toBe('LEADER_PROPOSE');
  });

  it('auto-cycles seamlessly through all 4 phases and tracks full cycle wrap-around', () => {
    const director = new ConsensusActivityDirector({ initialPhase: 'LEADER_PROPOSE', autoCycle: true });
    const seenPhases: string[] = [director.phaseId];
    const listener = vi.fn((snap) => {
      seenPhases.push(snap.phaseId);
    });
    const unsub = director.subscribe(listener);

    // Advance 600 steps of 0.05s = 30.0s (covers all 4 phase durations ~24.7s)
    for (let i = 0; i < 600; i++) {
      director.step(0.05);
    }

    expect(seenPhases.slice(0, 5)).toEqual([
      'LEADER_PROPOSE',
      'QUORUM_VOTE',
      'BYZANTINE_TRAP',
      'FINALITY_LOCK',
      'LEADER_PROPOSE'
    ]);
    expect(director.getSnapshot().cycleCount).toBeGreaterThanOrEqual(1);
    expect(listener).toHaveBeenCalledTimes(4);
    unsub();
  });

  it('drives distinct actor kinematics across all 4 phases and respects manual pause & reduced-motion', () => {
    const director = new ConsensusActivityDirector({ initialPhase: 'LEADER_PROPOSE', autoCycle: true });

    // Phase 1: Leader Propose -> Brass Leader-Baton Carriage projecting emerald-gold QC beams
    for (let i = 0; i < 20; i++) director.step(0.05);
    const p1 = director.getSnapshot();
    expect(p1.weights.proposeWeight).toBeGreaterThan(0.95);
    expect(p1.weights.batonFlightU).toBeGreaterThan(0.1);
    expect(p1.weights.automatonMode).toBe('PROPOSE');
    expect(p1.weights.relayBeamIntensity).toBeGreaterThan(0.8);

    // Phase 2: 2f+1 Vote -> highest shuttle speed multiplier & carriage full-ring sweep
    director.setPhase('QUORUM_VOTE', { pauseAutoCycle: true });
    expect(director.isAutoCycleEnabled).toBe(false);
    for (let i = 0; i < 30; i++) director.step(0.05);
    const p2 = director.getSnapshot();
    expect(p2.weights.voteWeight).toBeGreaterThan(0.95);
    expect(p2.weights.shuttleSpeedMultiplier).toBeGreaterThan(1.4);
    expect(p2.weights.carriageOrbitSpeed).toBeGreaterThan(1.0);
    expect(p2.weights.automatonMode).toBe('COORDINATE');

    // Phase 3: Byzantine Trap -> mechanical brass-and-crimson slashing cages lock & 2f+1 shields peak
    director.setPhase('BYZANTINE_TRAP', { pauseAutoCycle: true });
    for (let i = 0; i < 30; i++) director.step(0.05);
    const p3 = director.getSnapshot();
    expect(p3.weights.trapWeight).toBeGreaterThan(0.95);
    expect(p3.weights.cageLockProgress).toBeGreaterThan(0.92);
    expect(p3.weights.honestShieldIntensity).toBeGreaterThan(0.92);
    expect(p3.weights.automatonMode).toBe('CONTAIN');

    // Phase 4: Finality Lock -> Emerald Crown Seal descends & carriage aligns symmetrically
    director.setPhase('FINALITY_LOCK', { pauseAutoCycle: true });
    for (let i = 0; i < 30; i++) director.step(0.05);
    const p4 = director.getSnapshot();
    expect(p4.weights.finalityWeight).toBeGreaterThan(0.95);
    expect(p4.weights.crownSealDescent).toBeGreaterThan(0.92);
    expect(p4.weights.batonFlightU).toBe(1.0);
    expect(p4.weights.turretElevation).toBeGreaterThan(0.45);
    expect(p4.weights.automatonMode).toBe('CELEBRATE');

    // Re-enable autoCycle then turn on reducedMotion -> autoCycle safely disables
    director.setAutoCycle(true);
    expect(director.isAutoCycleEnabled).toBe(true);
    director.setReducedMotion(true);
    expect(director.isAutoCycleEnabled).toBe(false);
  });

  it('constructs non-human horological LivingConsensusActorsRig with zero cartoon human geometry, zero PointLights, and clean disposal', () => {
    const actorsSrc = readFileSync(join(SRC_ROOT, 'graphics', 'livingConsensusActors.ts'), 'utf-8');
    expect(actorsSrc).not.toContain('new THREE.PointLight');
    // Wave 21C: strictly context-authentic horological automata (zero human figure remnants!)
    expect(actorsSrc).not.toContain('architectGroup');
    expect(actorsSrc).not.toContain('skinMat');
    expect(actorsSrc).not.toContain('hairCrown');
    expect(actorsSrc).not.toContain('glassesBridge');
    expect(actorsSrc).toContain('carriageGroup');
    expect(actorsSrc).toContain('relaySatellites');
    expect(actorsSrc).toContain('slashingCages');

    const round = runRound({
      validatorCount: 13,
      view: 4,
      height: 104,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 2,
      consecutiveTimeouts: 0,
      seed: 42
    });

    const anchors: LivingActorValidatorAnchor[] = round.validators.map((v, i) => {
      const a = ((-16 + (212 * i) / 12) * Math.PI) / 180;
      const r = i % 2 === 1 ? 7.05 : 5.42;
      return {
        validatorId: v.validatorId,
        x: Math.cos(a) * r,
        z: -Math.sin(a) * r - 0.55,
        baseY: i % 2 === 1 ? 0.72 : 0.34,
        topY: 3.1,
        angle: a,
        isMinorityPartition: false,
        isLeader: v.isLeader,
        isQuarantined: v.isQuarantined,
        isHonest: v.status === 'HONEST'
      };
    });

    const rig = new LivingConsensusActorsRig();
    let pointLightCount = 0;
    rig.root.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount += 1;
    });
    expect(pointLightCount).toBe(0);

    rig.syncContext({
      anchors,
      round,
      lightingMode: 'OBSIDIAN_QUORUM',
      zigguratCenter: new THREE.Vector3(0, 0, -0.55)
    });

    const director = new ConsensusActivityDirector({ initialPhase: 'LEADER_PROPOSE', autoCycle: false });
    const scratch = createScratchPool();

    for (const spec of CONSENSUS_ACTIVITY_PHASES) {
      director.setPhase(spec.id, { snapWeights: true });
      const snap = director.step(0.016);
      expect(() => rig.update(1.25 + spec.index, snap, 'OBSIDIAN_QUORUM', scratch)).not.toThrow();
    }

    expect(() => rig.dispose()).not.toThrow();
  });
});
