import { describe, expect, it } from "vitest";
import { exportKubernetesManifests } from "../manifestExporter";
import type { MigProfile } from "../types";

describe("K8sManifestExporter TypeScript Twin", () => {
  it("exports 4 multi-document Kubernetes resources", () => {
    const res = exportKubernetesManifests();
    expect(res.documents).toHaveLength(4);
    expect(res.documents.map((d) => d.kind)).toEqual([
      "PodGroup",
      "NodePool",
      "EC2NodeClass",
      "Deployment",
    ]);
    expect(res.combinedYaml.split("\n---")).toHaveLength(4);
  });

  it("embeds exact minMember and GPU minResources in PodGroup", () => {
    const res = exportKubernetesManifests({
      namespace: "ai-core",
      podGroupName: "deepseek-r1-gang",
      minMember: 4,
      gpusPerPod: 8,
    });
    expect(res.combinedYaml).toContain("name: deepseek-r1-gang");
    expect(res.combinedYaml).toContain("namespace: ai-core");
    expect(res.combinedYaml).toContain("minMember: 4");
    expect(res.combinedYaml).toContain('nvidia.com/gpu: "32"');
  });

  it("includes Karpenter WhenEmptyOrUnderutilized consolidation policy", () => {
    const res = exportKubernetesManifests({ consolidateAfterSeconds: 45 });
    expect(res.combinedYaml).toContain(
      "consolidationPolicy: WhenEmptyOrUnderutilized"
    );
    expect(res.combinedYaml).toContain("consolidateAfter: 45s");
  });

  it("switches Spot vs On-Demand capacity-type requirements cleanly", () => {
    const spot = exportKubernetesManifests({ enableSpotConsolidation: true });
    const od = exportKubernetesManifests({ enableSpotConsolidation: false });
    expect(spot.combinedYaml).toContain("- spot");
    expect(spot.combinedYaml).toContain("- on-demand");
    expect(od.combinedYaml).not.toContain("- spot");
    expect(od.combinedYaml).toContain("- on-demand");
  });

  it("selects Blackwell p6-b200 and NVLink 5.0 for B200 architecture", () => {
    const res = exportKubernetesManifests({ gpuArch: "B200_192GB" });
    expect(res.combinedYaml).toContain("p6-b200.48xlarge");
    expect(res.combinedYaml).toContain("nvlink-5.0-1800gbps");
    expect(res.combinedYaml).toContain("value: b200");
  });

  it("selects Hopper p5.48xlarge and NVLink 4.0 for H100 architecture", () => {
    const res = exportKubernetesManifests({ gpuArch: "H100_80GB" });
    expect(res.combinedYaml).toContain("p5.48xlarge");
    expect(res.combinedYaml).toContain("nvlink-4.0-900gbps");
    expect(res.combinedYaml).toContain("value: h100");
  });

  it.each<[MigProfile, string]>([
    ["Mig1g10gb", 'nvidia.com/mig-1g.10gb: "1"'],
    ["Mig3g40gb", 'nvidia.com/mig-3g.40gb: "1"'],
    ["None", 'nvidia.com/gpu: "1"'],
  ])("maps MIG profile %s to Kubernetes resource limit %s", (profile, expected) => {
    const res = exportKubernetesManifests({ inferenceMigProfile: profile });
    expect(res.combinedYaml).toContain(expected);
  });

  it("sanitizes invalid characters into RFC-1123 lowercase metadata names", () => {
    const res = exportKubernetesManifests({
      namespace: "ML_Prod/Team!",
      podGroupName: "My Gang #1",
    });
    expect(res.combinedYaml).toContain("namespace: ml-prod-team");
    expect(res.combinedYaml).toContain("name: my-gang--1");
    expect(res.combinedYaml).not.toContain("!");
    expect(res.combinedYaml).not.toContain("#");
  });

  it("clamps consolidateAfterSeconds, minMember, and gpusPerPod bounds", () => {
    const low = exportKubernetesManifests({
      consolidateAfterSeconds: 1,
      minMember: 0,
      gpusPerPod: 0,
    });
    const high = exportKubernetesManifests({
      consolidateAfterSeconds: 9999,
      minMember: 99,
      gpusPerPod: 64,
    });
    expect(low.combinedYaml).toContain("consolidateAfter: 10s");
    expect(low.combinedYaml).toContain("minMember: 1");
    expect(low.combinedYaml).toContain('nvidia.com/gpu: "1"');
    expect(high.combinedYaml).toContain("consolidateAfter: 600s");
    expect(high.combinedYaml).toContain("minMember: 16");
    expect(high.combinedYaml).toContain('nvidia.com/gpu: "128"');
  });

  it("includes scoring strategy annotation and TopologySpreadConstraints", () => {
    const res = exportKubernetesManifests({ scoringStrategy: "MostAllocated" });
    expect(res.combinedYaml).toContain(
      "forge.k8s.io/scoring-plugin: MostAllocated"
    );
    expect(res.combinedYaml).toContain("topologySpreadConstraints:");
    expect(res.combinedYaml).toContain("topologyKey: topology.kubernetes.io/zone");
  });
});
