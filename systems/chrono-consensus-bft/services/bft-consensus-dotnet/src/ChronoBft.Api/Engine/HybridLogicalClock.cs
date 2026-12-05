using ChronoBft.Api.Models;

namespace ChronoBft.Api.Engine;

/// <summary>
/// Deterministic Kulkarni et al. (2014) Hybrid Logical Clock (HLC) engine guaranteeing
/// strict monotonic causality (e -> f => HLC(e) < HLC(f)) while bounding physical skew
/// against Byzantine clock-drift manipulation.
/// </summary>
public sealed class HybridLogicalClock
{
    public const long DefaultMaxDriftMs = 60_000L;

    public static int Compare(HlcTimestamp a, HlcTimestamp b)
    {
        int phys = a.PhysicalMs.CompareTo(b.PhysicalMs);
        if (phys != 0)
        {
            return phys;
        }
        int log = a.Logical.CompareTo(b.Logical);
        if (log != 0)
        {
            return log;
        }
        return string.CompareOrdinal(a.NodeId, b.NodeId);
    }

    public static string FormatCompact(HlcTimestamp ts) =>
        $"{ts.PhysicalMs:D13}:{ts.Logical:D4}@{ts.NodeId}";

    public static string ComputeCausalDigest(HlcTimestamp ts) =>
        $"0xhlc_{BftCryptography.Sha256Hex($"CHRONO_HLC:{ts.PhysicalMs}:{ts.Logical}:{ts.NodeId}")[..24]}";

    public HlcTimestamp TickLocal(HlcTimestamp current, long wallNowMs, long maxDriftMs = DefaultMaxDriftMs)
    {
        if (wallNowMs < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(wallNowMs), "WallNowMs must be non-negative.");
        }
        if (maxDriftMs < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(maxDriftMs), "MaxDriftMs must be non-negative.");
        }
        if (current.Logical < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(current), "Logical counter must be non-negative.");
        }

        long nextPhysical = Math.Max(current.PhysicalMs, wallNowMs);
        long driftMs = nextPhysical - wallNowMs;
        if (driftMs > maxDriftMs)
        {
            throw new ArgumentOutOfRangeException(
                nameof(wallNowMs),
                $"HLC local drift {driftMs}ms exceeds bounded MaxDriftMs={maxDriftMs}ms."
            );
        }

        int nextLogical = nextPhysical == current.PhysicalMs ? current.Logical + 1 : 0;
        return new HlcTimestamp(nextPhysical, nextLogical, current.NodeId);
    }

    public HlcMergeResult MergeRemote(HlcMergeRequest request)
    {
        long maxDriftMs = request.MaxDriftMs > 0 ? request.MaxDriftMs : DefaultMaxDriftMs;
        if (request.WallNowMs < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "WallNowMs must be non-negative.");
        }
        if (request.Local.Logical < 0 || request.Remote.Logical < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "Logical counters must be non-negative.");
        }

        long nextPhysical = Math.Max(
            Math.Max(request.Local.PhysicalMs, request.Remote.PhysicalMs),
            request.WallNowMs
        );
        long driftMs = nextPhysical - request.WallNowMs;
        if (driftMs > maxDriftMs)
        {
            throw new ArgumentOutOfRangeException(
                nameof(request),
                $"Byzantine remote HLC skew {driftMs}ms exceeds MaxDriftMs={maxDriftMs}ms."
            );
        }

        int nextLogical;
        string branch;
        if (nextPhysical == request.Local.PhysicalMs && nextPhysical == request.Remote.PhysicalMs)
        {
            nextLogical = Math.Max(request.Local.Logical, request.Remote.Logical) + 1;
            branch = "TIED_PHYSICAL_MAX_LOGICAL_INC";
        }
        else if (nextPhysical == request.Local.PhysicalMs)
        {
            nextLogical = request.Local.Logical + 1;
            branch = "LOCAL_PHYSICAL_DOMINANT";
        }
        else if (nextPhysical == request.Remote.PhysicalMs)
        {
            nextLogical = request.Remote.Logical + 1;
            branch = "REMOTE_CAUSAL_CATCHUP";
        }
        else
        {
            nextLogical = 0;
            branch = "WALL_CLOCK_ADVANCE_RESET";
        }

        HlcTimestamp merged = new(nextPhysical, nextLogical, request.Local.NodeId);
        bool strictlyMonotonicLocal = Compare(merged, request.Local) > 0;
        bool strictlyMonotonicRemote =
            merged.PhysicalMs > request.Remote.PhysicalMs ||
            (merged.PhysicalMs == request.Remote.PhysicalMs && merged.Logical > request.Remote.Logical);

        return new HlcMergeResult(
            Merged: merged,
            Compact: FormatCompact(merged),
            CausalDigest: ComputeCausalDigest(merged),
            BranchTaken: branch,
            DriftMs: driftMs,
            StrictlyMonotonicOverLocal: strictlyMonotonicLocal,
            StrictlyMonotonicOverRemote: strictlyMonotonicRemote
        );
    }
}
