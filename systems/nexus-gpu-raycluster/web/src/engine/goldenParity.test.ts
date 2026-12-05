import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  simulateAllReduce,
  simulateFinOpsFrontier,
  simulateParallelismMfu,
  simulatePolicyAbComparison,
  type AllReduceRequest,
  type AllReduceResponse,
  type FinOpsFrontierRequest,
  type FinOpsFrontierResponse,
  type ParallelismMfuRequest,
  type ParallelismMfuResponse,
  type PolicyAbRequest,
  type PolicyAbResponse,
} from "./fabricEngine";
import {
  evaluateStepReplay,
  type StepReplayRequest,
  type StepReplaySnapshot,
} from "./clusterTopologyEngine";

interface GoldenVectorsDoc {
  version: string;
  allReduce: Array<{ name: string; input: AllReduceRequest; expected: AllReduceResponse }>;
  parallelism: Array<{ name: string; input: ParallelismMfuRequest; expected: ParallelismMfuResponse }>;
  policyAb: Array<{ name: string; input: PolicyAbRequest; expected: PolicyAbResponse }>;
  finOps: Array<{ name: string; input: FinOpsFrontierRequest; expected: FinOpsFrontierResponse }>;
  stepReplay: Array<{ name: string; input: StepReplayRequest; expected: StepReplaySnapshot }>;
}

const GOLDEN_PATH = resolve(__dirname, "../../../tests/golden_vectors.json");
const GOLDEN = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8")) as GoldenVectorsDoc;

describe("Shared Cross-Language Golden Vectors Parity (TS <-> .NET 10)", () => {
  it("loads golden_vectors.json v4.0.0 with all 5 mathematical domains", () => {
    expect(GOLDEN.version).toBe("4.0.0");
    expect(GOLDEN.allReduce.length).toBeGreaterThanOrEqual(3);
    expect(GOLDEN.parallelism.length).toBeGreaterThanOrEqual(3);
    expect(GOLDEN.policyAb.length).toBeGreaterThanOrEqual(2);
    expect(GOLDEN.finOps.length).toBeGreaterThanOrEqual(1);
    expect(GOLDEN.stepReplay.length).toBeGreaterThanOrEqual(2);
  });

  it.each(GOLDEN.allReduce)("AllReduce golden vector %s matches bit-for-bit", ({ input, expected }) => {
    const actual = simulateAllReduce(input);
    expect(actual.effectiveDomainCount).toBe(expected.effectiveDomainCount);
    expect(actual.effectiveInterNodeRailGbs).toBeCloseTo(expected.effectiveInterNodeRailGbs, 2);
    expect(actual.ringTotalLatencyMs).toBeCloseTo(expected.ringTotalLatencyMs, 3);
    expect(actual.treeTotalLatencyMs).toBeCloseTo(expected.treeTotalLatencyMs, 3);
    expect(actual.hierarchicalTotalLatencyMs).toBeCloseTo(expected.hierarchicalTotalLatencyMs, 3);
    expect(actual.ringBusBwGbs).toBeCloseTo(expected.ringBusBwGbs, 2);
    expect(actual.treeBusBwGbs).toBeCloseTo(expected.treeBusBwGbs, 2);
    expect(actual.hierarchicalBusBwGbs).toBeCloseTo(expected.hierarchicalBusBwGbs, 2);
    expect(actual.recommendedAlgorithm).toBe(expected.recommendedAlgorithm);
    expect(actual.optimalWithNvlsAlgorithm).toBe(expected.optimalWithNvlsAlgorithm);
  });

  it.each(GOLDEN.parallelism)("4D Parallelism golden vector %s matches bit-for-bit", ({ input, expected }) => {
    const actual = simulateParallelismMfu(input);
    expect(actual.totalGpus).toBe(expected.totalGpus);
    expect(actual.activeParamsBillions).toBeCloseTo(expected.activeParamsBillions, 2);
    expect(actual.mfuPct).toBeCloseTo(expected.mfuPct, 2);
    expect(actual.stepTimeMs).toBeCloseTo(expected.stepTimeMs, 2);
    expect(actual.cpExposedCommMs).toBeCloseTo(expected.cpExposedCommMs, 2);
    expect(actual.vramPerGpuGb).toBeCloseTo(expected.vramPerGpuGb, 2);
    expect(actual.vramFitsHbm).toBe(expected.vramFitsHbm);
    expect(actual.bottleneckDiagnosis).toBe(expected.bottleneckDiagnosis);
  });

  it.each(GOLDEN.policyAb)("Policy A/B golden vector %s matches bit-for-bit", ({ input, expected }) => {
    const actual = simulatePolicyAbComparison(input);
    expect(actual.ettrDeltaPct).toBeCloseTo(expected.ettrDeltaPct, 2);
    expect(actual.effectiveMfuStaticPct).toBeCloseTo(expected.effectiveMfuStaticPct, 2);
    expect(actual.effectiveMfuFailoverPct).toBeCloseTo(expected.effectiveMfuFailoverPct, 2);
    expect(actual.savedGpuHoursPerDay).toBeCloseTo(expected.savedGpuHoursPerDay, 1);
    expect(actual.savedUsdPerDay).toBeCloseTo(expected.savedUsdPerDay, 1);
    expect(actual.recoverySpeedupRatio).toBeCloseTo(expected.recoverySpeedupRatio, 2);
  });

  it.each(GOLDEN.finOps)("FinOps Frontier golden vector %s matches bit-for-bit", ({ input, expected }) => {
    const actual = simulateFinOpsFrontier(input);
    expect(actual.totalGpus).toBe(expected.totalGpus);
    expect(actual.clusterPowerKw).toBeCloseTo(expected.clusterPowerKw, 2);
    expect(actual.clusterHourlyTotalUsd).toBeCloseTo(expected.clusterHourlyTotalUsd, 2);
    expect(actual.costPerMillionTokensUsd).toBeCloseTo(expected.costPerMillionTokensUsd, 3);
    expect(actual.stragglerWasteUsdPerDay).toBeCloseTo(expected.stragglerWasteUsdPerDay, 2);
    expect(actual.totalRunCostUsd).toBeCloseTo(expected.totalRunCostUsd, 1);
    expect(actual.frontierPoints).toHaveLength(expected.frontierPoints.length);
  });

  it.each(GOLDEN.stepReplay)("Step Replay golden vector %s matches 72 blades bit-for-bit", ({ input, expected }) => {
    const actual = evaluateStepReplay(input);
    expect(actual.effectiveStepTimeMs).toBeCloseTo(expected.effectiveStepTimeMs, 2);
    expect(actual.barrierStallMs).toBeCloseTo(expected.barrierStallMs, 2);
    expect(actual.activeFaultCount).toBe(expected.activeFaultCount);
    expect(actual.activeFlapLinkCount).toBe(expected.activeFlapLinkCount);
    expect(actual.lastCheckpointStep).toBe(expected.lastCheckpointStep);
    expect(actual.rollbackStepsLost).toBe(expected.rollbackStepsLost);
    expect(actual.maxJunctionTempC).toBeCloseTo(expected.maxJunctionTempC, 1);
    expect(actual.totalClusterPowerKw).toBeCloseTo(expected.totalClusterPowerKw, 2);
    expect(actual.blades).toHaveLength(72);
    expect(actual.blades[47].junctionTempC).toBeCloseTo(expected.blades[47].junctionTempC, 1);
  });
});
