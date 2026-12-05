import {
  SCENARIO_PRESETS,
  computeBuildingIsolation,
  computeEarlyWarning,
  simulateRupture,
  type HistoricalScenarioSummary,
  type OptimizeIsolationPoint,
  type OptimizeIsolationResult,
  type SeismicScenarioInput,
} from './seismicPhysics';

const OPTIMIZER_PERIODS_S = [2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6] as const;
const OPTIMIZER_DAMPINGS = [0.12, 0.16, 0.2, 0.24, 0.28] as const;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Constrained Pareto sweep over LRB Isolation Period (Tb) and Damping Ratio (zeta)
 * minimizing peak inter-story drift subject to seismic moat clearance budget.
 * Exact 1:1 counterpart to optimize_base_isolation() in FastAPI physics.py.
 */
export function optimizeBaseIsolation(
  input: SeismicScenarioInput,
  pgaG: number,
  momentMagnitude: number,
  maxMoatClearanceCm = 48.0,
): OptimizeIsolationResult {
  const candidates: OptimizeIsolationPoint[] = [];
  let bestFeasible: OptimizeIsolationPoint | null = null;
  let bestFallback: OptimizeIsolationPoint | null = null;
  let feasibleCount = 0;

  for (const periodS of OPTIMIZER_PERIODS_S) {
    for (const dampingRatio of OPTIMIZER_DAMPINGS) {
      const iso = computeBuildingIsolation(
        { ...input, isolatorPeriodS: periodS, isolatorDampingRatio: dampingRatio },
        pgaG,
        momentMagnitude,
      );
      const feasible = iso.moatClearanceRequiredCm <= maxMoatClearanceCm;
      if (feasible) feasibleCount += 1;

      const pt: OptimizeIsolationPoint = {
        periodS,
        dampingRatio,
        isolatedPeakDriftPct: iso.isolatedPeakDriftPct,
        driftReductionPct: iso.driftReductionPct,
        isolatorDisplacementCm: iso.isolatorDisplacementCm,
        moatClearanceRequiredCm: iso.moatClearanceRequiredCm,
        feasible,
      };
      candidates.push(pt);

      if (feasible) {
        if (
          !bestFeasible ||
          pt.isolatedPeakDriftPct < bestFeasible.isolatedPeakDriftPct - 1e-4 ||
          (Math.abs(pt.isolatedPeakDriftPct - bestFeasible.isolatedPeakDriftPct) <= 1e-4 &&
            pt.moatClearanceRequiredCm < bestFeasible.moatClearanceRequiredCm)
        ) {
          bestFeasible = pt;
        }
      }
      if (!bestFallback || pt.moatClearanceRequiredCm < bestFallback.moatClearanceRequiredCm) {
        bestFallback = pt;
      }
    }
  }

  const chosen = bestFeasible ?? bestFallback ?? candidates[0];
  return {
    maxMoatClearanceCm: round1(maxMoatClearanceCm),
    optimalPeriodS: chosen.periodS,
    optimalDampingRatio: chosen.dampingRatio,
    optimalDriftPct: chosen.isolatedPeakDriftPct,
    optimalDriftReductionPct: chosen.driftReductionPct,
    optimalMoatClearanceCm: chosen.moatClearanceRequiredCm,
    feasibleCount,
    candidates,
  };
}

/** Deterministic 4-Event Historical Mega-Quake Comparator (SAF / Tohoku / Hayward / Cascadia). */
export function compareHistoricalScenarios(): HistoricalScenarioSummary[] {
  return SCENARIO_PRESETS.map((preset) => {
    const rup = simulateRupture(preset.input);
    const eew = computeEarlyWarning(preset.input, rup.momentMagnitude);
    const iso = computeBuildingIsolation(preset.input, rup.pgaG, rup.momentMagnitude);
    return {
      id: preset.id,
      code: preset.code,
      eventName: preset.input.eventName,
      faultType: preset.input.faultType,
      momentMagnitude: rup.momentMagnitude,
      pgaG: rup.pgaG,
      pgvCmS: rup.pgvCmS,
      mmi: rup.mmi,
      mmiRoman: rup.mmiRoman,
      netWarningLeadS: eew.netWarningLeadS,
      fixedPeakDriftPct: iso.fixedPeakDriftPct,
      isolatedPeakDriftPct: iso.isolatedPeakDriftPct,
      driftReductionPct: iso.driftReductionPct,
      fixedDamageState: iso.fixedDamageState,
      isolatedDamageState: iso.isolatedDamageState,
    };
  });
}
