using System.Collections.Concurrent;
using System.Globalization;

namespace NovaMart.Api.Engines;

public enum EscrowStatus
{
    HeldInEscrow = 0,
    DisputeOpened = 1,
    SellerResponded = 2,
    EscalatedToArbiter = 3,
    RefundedFull = 4,
    RefundedPartial = 5,
    ReleasedToSeller = 6
}

public enum DisputeReason
{
    DamagedItem = 0,
    WrongVariantOrMissingParts = 1,
    NotAsDescribed3D = 2,
    NeverDelivered = 3
}

public sealed record DisputeTimelineEntry(
    string TimestampUtc,
    string ActorRole,
    string Action,
    string Note);

public sealed record DisputeCase(
    string DisputeId,
    string SubOrderId,
    string ShopId,
    string BuyerEmail,
    long EscrowAmountVnd,
    DisputeReason Reason,
    string BuyerClaimText,
    bool HasUnboxVideo,
    bool HasCarrierWeightMismatch,
    long RequestedRefundVnd,
    EscrowStatus Status,
    bool SellerProvidedPackingCctv,
    string? SellerResponseNote,
    long FinalBuyerRefundVnd,
    long FinalSellerPayoutVnd,
    string? ArbiterVerdictNote,
    IReadOnlyList<DisputeTimelineEntry> AuditTrail);

public sealed record OpenDisputeRequest(
    string SubOrderId,
    string ShopId,
    string BuyerEmail,
    long EscrowAmountVnd,
    DisputeReason Reason,
    string BuyerClaimText,
    bool HasUnboxVideo,
    bool HasCarrierWeightMismatch,
    long RequestedRefundVnd);

public sealed record SellerDisputeActionRequest(
    string DisputeId,
    string Decision,
    long? ProposedPartialRefundVnd,
    bool ProvidedPackingCctv,
    string Note);

public sealed class DisputeResolutionEngine
{
    private readonly object _lock = new();
    private readonly ConcurrentDictionary<string, DisputeCase> _cases = new(StringComparer.Ordinal);
    private int _seq = 100;

    public IReadOnlyList<DisputeCase> ListCases() => _cases.Values.OrderByDescending(c => c.DisputeId, StringComparer.Ordinal).ToList();

    public DisputeCase OpenDispute(OpenDisputeRequest req)
    {
        ArgumentNullException.ThrowIfNull(req);
        lock (_lock)
        {
            string id = string.Create(CultureInfo.InvariantCulture, $"DSP-2612-{++_seq:D4}");
            long safeEscrow = Math.Max(0, req.EscrowAmountVnd);
            long safeReqRefund = Math.Clamp(req.RequestedRefundVnd, 0, safeEscrow);
            var trail = new List<DisputeTimelineEntry>
            {
                new(DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture), "BUYER", "OPEN_DISPUTE",
                    $"Opened dispute ({req.Reason}), requested refund {safeReqRefund} VND; Escrow frozen.")
            };

            var item = new DisputeCase(
                DisputeId: id,
                SubOrderId: req.SubOrderId,
                ShopId: req.ShopId,
                BuyerEmail: req.BuyerEmail,
                EscrowAmountVnd: safeEscrow,
                Reason: req.Reason,
                BuyerClaimText: req.BuyerClaimText,
                HasUnboxVideo: req.HasUnboxVideo,
                HasCarrierWeightMismatch: req.HasCarrierWeightMismatch,
                RequestedRefundVnd: safeReqRefund,
                Status: EscrowStatus.DisputeOpened,
                SellerProvidedPackingCctv: false,
                SellerResponseNote: null,
                FinalBuyerRefundVnd: 0,
                FinalSellerPayoutVnd: 0,
                ArbiterVerdictNote: null,
                AuditTrail: trail);

            _cases[id] = item;
            return item;
        }
    }

    public DisputeCase? SellerRespond(SellerDisputeActionRequest req)
    {
        ArgumentNullException.ThrowIfNull(req);
        lock (_lock)
        {
            if (!_cases.TryGetValue(req.DisputeId, out var existing)) return null;
            if (existing.Status is EscrowStatus.RefundedFull or EscrowStatus.RefundedPartial or EscrowStatus.ReleasedToSeller)
                return existing;

            var trail = existing.AuditTrail.ToList();
            string ts = DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture);

            if (string.Equals(req.Decision, "ACCEPT_FULL_REFUND", StringComparison.OrdinalIgnoreCase))
            {
                trail.Add(new(ts, "SELLER", "ACCEPT_FULL_REFUND", req.Note));
                var settled = existing with
                {
                    Status = EscrowStatus.RefundedFull,
                    SellerResponseNote = req.Note,
                    FinalBuyerRefundVnd = existing.EscrowAmountVnd,
                    FinalSellerPayoutVnd = 0,
                    AuditTrail = trail
                };
                _cases[existing.DisputeId] = settled;
                return settled;
            }

            if (string.Equals(req.Decision, "OFFER_PARTIAL", StringComparison.OrdinalIgnoreCase))
            {
                long offer = Math.Clamp(req.ProposedPartialRefundVnd ?? (existing.EscrowAmountVnd / 2), 0, existing.EscrowAmountVnd);
                trail.Add(new(ts, "SELLER", "OFFER_PARTIAL", $"Proposed {offer} VND refund: {req.Note}"));
                var updated = existing with
                {
                    Status = EscrowStatus.SellerResponded,
                    SellerProvidedPackingCctv = req.ProvidedPackingCctv,
                    SellerResponseNote = req.Note,
                    FinalBuyerRefundVnd = offer,
                    FinalSellerPayoutVnd = existing.EscrowAmountVnd - offer,
                    AuditTrail = trail
                };
                _cases[existing.DisputeId] = updated;
                return updated;
            }

            // Escalate to Platform Arbiter with CCTV evidence
            trail.Add(new(ts, "SELLER", "ESCALATE_ARBITER", req.Note));
            var escalated = existing with
            {
                Status = EscrowStatus.EscalatedToArbiter,
                SellerProvidedPackingCctv = req.ProvidedPackingCctv,
                SellerResponseNote = req.Note,
                AuditTrail = trail
            };
            _cases[existing.DisputeId] = escalated;
            return escalated;
        }
    }

    public DisputeCase? ArbitrateDispute(string disputeId)
    {
        lock (_lock)
        {
            if (!_cases.TryGetValue(disputeId, out var existing)) return null;
            if (existing.Status is EscrowStatus.RefundedFull or EscrowStatus.RefundedPartial or EscrowStatus.ReleasedToSeller)
                return existing;

            // Deterministic evidence-weighted arbiter scoring
            int buyerScore = 20;
            if (existing.HasUnboxVideo) buyerScore += 45;
            if (existing.HasCarrierWeightMismatch) buyerScore += 35;
            if (existing.Reason == DisputeReason.NeverDelivered) buyerScore += 30;

            int sellerScore = 25;
            if (existing.SellerProvidedPackingCctv) sellerScore += 45;
            if (!existing.HasUnboxVideo) sellerScore += 20;

            EscrowStatus nextStatus;
            long buyerRefund;
            long sellerPayout;
            string verdict;

            if (buyerScore - sellerScore >= 20)
            {
                nextStatus = EscrowStatus.RefundedFull;
                buyerRefund = existing.EscrowAmountVnd;
                sellerPayout = 0;
                verdict = $"ARBITER_BUYER_FAVOR (Buyer {buyerScore} vs Seller {sellerScore}): Full Escrow refund to NovaPay.";
            }
            else if (sellerScore - buyerScore >= 20)
            {
                nextStatus = EscrowStatus.ReleasedToSeller;
                buyerRefund = 0;
                sellerPayout = existing.EscrowAmountVnd;
                verdict = $"ARBITER_SELLER_FAVOR (Seller {sellerScore} vs Buyer {buyerScore}): Escrow released to Shop.";
            }
            else
            {
                nextStatus = EscrowStatus.RefundedPartial;
                buyerRefund = existing.EscrowAmountVnd / 2;
                sellerPayout = existing.EscrowAmountVnd - buyerRefund;
                verdict = $"ARBITER_SPLIT_50_50 (Buyer {buyerScore} vs Seller {sellerScore}): 50% refund / 50% shop release.";
            }

            var trail = existing.AuditTrail.ToList();
            trail.Add(new(DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture), "ARBITER", nextStatus.ToString(), verdict));

            var resolved = existing with
            {
                Status = nextStatus,
                FinalBuyerRefundVnd = buyerRefund,
                FinalSellerPayoutVnd = sellerPayout,
                ArbiterVerdictNote = verdict,
                AuditTrail = trail
            };
            _cases[existing.DisputeId] = resolved;
            return resolved;
        }
    }
}
