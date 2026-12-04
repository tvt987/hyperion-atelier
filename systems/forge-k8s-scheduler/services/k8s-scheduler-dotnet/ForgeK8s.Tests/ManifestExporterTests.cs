using ForgeK8s.Api.Engine;
using ForgeK8s.Api.Models;
using Xunit;

namespace ForgeK8s.Tests;

public sealed class ManifestExporterTests
{
    private readonly K8sManifestExporter _exporter = new();

    [Fact]
    public void Export_DefaultRequest_GeneratesFourValidKubernetesDocuments()
    {
        var res = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix"));

        Assert.Equal(4, res.Documents.Count);
        Assert.Contains(res.Documents, d => d.Kind == "PodGroup" && d.ApiVersion == "scheduling.volcano.sh/v1beta1");
        Assert.Contains(res.Documents, d => d.Kind == "NodePool" && d.ApiVersion == "karpenter.sh/v1");
        Assert.Contains(res.Documents, d => d.Kind == "EC2NodeClass" && d.ApiVersion == "karpenter.k8s.aws/v1");
        Assert.Contains(res.Documents, d => d.Kind == "Deployment" && d.ApiVersion == "apps/v1");

        var docCount = res.CombinedYaml.Split("\n---", StringSplitOptions.None).Length;
        Assert.Equal(4, docCount);
    }

    [Fact]
    public void Export_PodGroupContainsExactMinMemberAndGpuMinResources()
    {
        var res = _exporter.Export(new ExportManifestsRequest(
            "llm-training-mig-mix", Namespace: "ai-core", PodGroupName: "deepseek-r1-gang", MinMember: 4, GpusPerPod: 8));

        Assert.Contains("name: deepseek-r1-gang", res.CombinedYaml);
        Assert.Contains("namespace: ai-core", res.CombinedYaml);
        Assert.Contains("minMember: 4", res.CombinedYaml);
        Assert.Contains("nvidia.com/gpu: \"32\"", res.CombinedYaml);
    }

    [Fact]
    public void Export_NodePoolContainsKarpenterConsolidationPolicy()
    {
        var res = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix", ConsolidateAfterSeconds: 45));

        Assert.Contains("consolidationPolicy: WhenEmptyOrUnderutilized", res.CombinedYaml);
        Assert.Contains("consolidateAfter: 45s", res.CombinedYaml);
    }

    [Fact]
    public void Export_SpotEnabledIncludesSpotAndOnDemandCapacityTypes()
    {
        var withSpot = _exporter.Export(new ExportManifestsRequest("spot-finops-consolidate", EnableSpotConsolidation: true));
        var onDemandOnly = _exporter.Export(new ExportManifestsRequest("spot-finops-consolidate", EnableSpotConsolidation: false));

        Assert.Contains("- spot", withSpot.CombinedYaml);
        Assert.Contains("- on-demand", withSpot.CombinedYaml);
        Assert.DoesNotContain("- spot", onDemandOnly.CombinedYaml);
        Assert.Contains("- on-demand", onDemandOnly.CombinedYaml);
    }

    [Fact]
    public void Export_B200ArchitectureSelectsBlackwellInstanceAndNvLink5()
    {
        var res = _exporter.Export(new ExportManifestsRequest("b200-nvlink5-burst", GpuArch: GpuArchitecture.B200_192GB));

        Assert.Contains("p6-b200.48xlarge", res.CombinedYaml);
        Assert.Contains("nvlink-5.0-1800gbps", res.CombinedYaml);
        Assert.Contains("value: b200", res.CombinedYaml);
    }

    [Fact]
    public void Export_H100ArchitectureSelectsP5InstanceAndNvLink4()
    {
        var res = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix", GpuArch: GpuArchitecture.H100_80GB));

        Assert.Contains("p5.48xlarge", res.CombinedYaml);
        Assert.Contains("nvlink-4.0-900gbps", res.CombinedYaml);
        Assert.Contains("value: h100", res.CombinedYaml);
    }

    [Theory]
    [InlineData(MigProfile.Mig1g10gb, "nvidia.com/mig-1g.10gb: \"1\"")]
    [InlineData(MigProfile.Mig3g40gb, "nvidia.com/mig-3g.40gb: \"1\"")]
    [InlineData(MigProfile.None, "nvidia.com/gpu: \"1\"")]
    public void Export_InferenceMigProfileMapsToExactKubernetesResourceKey(MigProfile profile, string expectedLine)
    {
        var res = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix", InferenceMigProfile: profile));

        Assert.Contains(expectedLine, res.CombinedYaml);
    }

    [Fact]
    public void Export_SanitizesUnsafeCharactersInMetadataNames()
    {
        var res = _exporter.Export(new ExportManifestsRequest(
            "llm-training-mig-mix", Namespace: "ML_Prod/Team!", PodGroupName: "My Gang #1"));

        Assert.Contains("namespace: ml-prod-team", res.CombinedYaml);
        Assert.Contains("name: my-gang--1", res.CombinedYaml);
        Assert.DoesNotContain("!", res.CombinedYaml);
        Assert.DoesNotContain("#", res.CombinedYaml);
    }

    [Fact]
    public void Export_ClampsConsolidateAfterBounds()
    {
        var low = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix", ConsolidateAfterSeconds: 1));
        var high = _exporter.Export(new ExportManifestsRequest("llm-training-mig-mix", ConsolidateAfterSeconds: 9999));

        Assert.Contains("consolidateAfter: 10s", low.CombinedYaml);
        Assert.Contains("consolidateAfter: 600s", high.CombinedYaml);
    }
}
