using System.Globalization;
using LedgerSepa.Api.Models;

namespace LedgerSepa.Api.Domain;

public static class SepaClearingEngine
{
    public const double TargetSlaMs = 1800.0;
    public const double HardEpcLimitMs = 10000.0;
    public const decimal SctInstMaxAmountEur = 100_000.00m;

    public static ClearPaymentResponse ClearPayment(ClearPaymentRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        double loadFactor = Math.Clamp(request.NetworkLoadFactor <= 0 ? 1.0 : request.NetworkLoadFactor, 0.5, 16.0);
        string msgId = string.IsNullOrWhiteSpace(request.MessageId)
            ? $"MSG-SCT-{DateTime.UtcNow:yyyyMMdd}-{Math.Abs(HashDeterministic(request.DebtorIban + request.CreditorIban + request.AmountEur)):D6}"
            : request.MessageId.Trim();
        string e2eId = string.IsNullOrWhiteSpace(request.EndToEndId)
            ? $"E2E-{Math.Abs(HashDeterministic(msgId + request.CreditorName)):D8}"
            : request.EndToEndId.Trim();
        string txId = $"TX-{Math.Abs(HashDeterministic(msgId + e2eId)):D10}";

        IbanValidationResult debtorIban = IbanBicValidator.ValidateIban(request.DebtorIban);
        IbanValidationResult creditorIban = IbanBicValidator.ValidateIban(request.CreditorIban);
        BicValidationResult debtorBic = IbanBicValidator.ValidateBic(request.DebtorBic);
        BicValidationResult creditorBic = IbanBicValidator.ValidateBic(request.CreditorBic);

        var watchlistHits = new List<SanctionsMatch>();
        SanctionsMatch? debtorSanction = AmlSanctionsEngine.ScreenEntityName(request.DebtorName);
        if (debtorSanction is not null) watchlistHits.Add(debtorSanction);
        SanctionsMatch? creditorSanction = AmlSanctionsEngine.ScreenEntityName(request.CreditorName);
        if (creditorSanction is not null) watchlistHits.Add(creditorSanction);

        double inlineAmlScore = watchlistHits.Count > 0
            ? Math.Round(Math.Clamp(72.0 + watchlistHits.Max(h => h.CompositeScore) * 28.0, 0.0, 100.0), 1)
            : (request.AmountEur >= 8500m && request.AmountEur < 10000m ? 34.5 : 8.2);

        string amlTier = inlineAmlScore switch
        {
            >= 75.0 => "QUARANTINED",
            >= 50.0 => "HIGH_RISK",
            >= 25.0 => "REVIEW",
            _ => "CLEAR"
        };

        // Determine ISO 20022 pacs.002 status and reason code
        string status = "ACSC";
        string? reasonCode = null;
        string? reasonDesc = null;

        if (!string.Equals(request.Currency?.Trim(), "EUR", StringComparison.OrdinalIgnoreCase))
        {
            status = "RJCT";
            reasonCode = "AC03";
            reasonDesc = "EPC SCT Inst mandates EUR settlement currency only.";
        }
        else if (!debtorIban.IsValid || !creditorIban.IsValid)
        {
            status = "RJCT";
            reasonCode = "AC01";
            reasonDesc = !debtorIban.IsValid
                ? $"Debtor IBAN failed ISO 13616 Mod-97 verification: {debtorIban.ErrorMessage}"
                : $"Creditor IBAN failed ISO 13616 Mod-97 verification: {creditorIban.ErrorMessage}";
        }
        else if (!debtorBic.IsValid || !creditorBic.IsValid)
        {
            status = "RJCT";
            reasonCode = "RC01";
            reasonDesc = "Originating or beneficiary BIC failed ISO 9362 verification.";
        }
        else if (request.AmountEur <= 0m)
        {
            status = "RJCT";
            reasonCode = "AM09";
            reasonDesc = "Interbank settlement amount must be strictly positive.";
        }
        else if (request.EnforceSctInstLimit && request.AmountEur > SctInstMaxAmountEur)
        {
            status = "RJCT";
            reasonCode = "AM02";
            reasonDesc = $"Amount EUR {request.AmountEur.ToString("N2", CultureInfo.InvariantCulture)} exceeds EPC SCT Inst single-transfer ceiling (EUR 100,000.00).";
        }
        else if (watchlistHits.Count > 0)
        {
            status = "RJCT";
            reasonCode = "RR04";
            reasonDesc = $"Regulatory AML/Sanctions quarantine: fuzzy hit against {watchlistHits[0].WatchlistSource} ({watchlistHits[0].MatchedEntity}).";
        }
        else if (request.AvailableLiquidityEur.HasValue && request.AmountEur > request.AvailableLiquidityEur.Value)
        {
            status = "RJCT";
            reasonCode = "AM04";
            reasonDesc = "Insufficient prefunded TARGET2/TIPS instant settlement liquidity.";
        }

        // Deterministic micro-variance from transaction fingerprint for realistic telemetry
        double jitter = (Math.Abs(HashDeterministic(msgId)) % 100) / 100.0;

        double s1 = Math.Round((124.0 + jitter * 28.0) * Math.Sqrt(loadFactor), 1, MidpointRounding.AwayFromZero);
        double s2 = Math.Round((102.0 + (1.0 - jitter) * 24.0) * Math.Sqrt(loadFactor), 1, MidpointRounding.AwayFromZero);
        double s3 = Math.Round((228.0 + jitter * 54.0 + (watchlistHits.Count > 0 ? 115.0 : 0.0)) * loadFactor, 1, MidpointRounding.AwayFromZero);
        double s4 = Math.Round((385.0 + jitter * 86.0) * loadFactor, 1, MidpointRounding.AwayFromZero);
        double s5 = Math.Round((215.0 + (1.0 - jitter) * 48.0) * Math.Sqrt(loadFactor), 1, MidpointRounding.AwayFromZero);

        bool failedAtSchema = reasonCode is "AC01" or "RC01" or "AC03" or "AM02" or "AM09";
        bool failedAtAml = reasonCode == "RR04";
        bool failedAtTips = reasonCode == "AM04";

        var waterfall = new List<LatencyStage>(5);
        double cumulative = 0.0;

        cumulative = Math.Round(cumulative + s1, 1);
        waterfall.Add(new LatencyStage("originator_psp", "Originator PSP (IBAN Mod-97 & BIC)", s1, cumulative, failedAtSchema ? "REJECTED" : "PASS"));

        cumulative = Math.Round(cumulative + s2, 1);
        waterfall.Add(new LatencyStage("iso_pacs008", "ISO 20022 pacs.008 Schema Parse", s2, cumulative, failedAtSchema ? "ABORTED" : "PASS"));

        if (!failedAtSchema)
        {
            cumulative = Math.Round(cumulative + s3, 1);
            waterfall.Add(new LatencyStage("aml_sanctions", "Real-Time OFAC/EU Sanctions & Graph", s3, cumulative, failedAtAml ? "QUARANTINED" : "PASS"));
        }
        else
        {
            waterfall.Add(new LatencyStage("aml_sanctions", "Real-Time OFAC/EU Sanctions & Graph", 0.0, cumulative, "SKIPPED"));
        }

        if (!failedAtSchema && !failedAtAml)
        {
            cumulative = Math.Round(cumulative + s4, 1);
            waterfall.Add(new LatencyStage("tips_rtgs", "ECB TIPS RTGS Atomic Settlement", s4, cumulative, failedAtTips ? "INSUFFICIENT_LIQ" : "PASS"));
        }
        else
        {
            waterfall.Add(new LatencyStage("tips_rtgs", "ECB TIPS RTGS Atomic Settlement", 0.0, cumulative, "SKIPPED"));
        }

        if (status == "ACSC")
        {
            cumulative = Math.Round(cumulative + s5, 1);
            waterfall.Add(new LatencyStage("beneficiary_credit", "Beneficiary Credit & pacs.002 ACSC", s5, cumulative, "SETTLED"));
        }
        else
        {
            waterfall.Add(new LatencyStage("beneficiary_credit", "Beneficiary Credit & pacs.002 RJCT", 32.0, Math.Round(cumulative + 32.0, 1), "RJCT_SENT"));
            cumulative = Math.Round(cumulative + 32.0, 1);
        }

        if (cumulative > HardEpcLimitMs && status == "ACSC")
        {
            status = "RJCT";
            reasonCode = "TM01";
            reasonDesc = "Exceeded EPC SCT Inst 10-second maximum clearing timeout.";
        }

        return new ClearPaymentResponse(
            msgId,
            e2eId,
            txId,
            status,
            reasonCode,
            reasonDesc,
            Math.Round(request.AmountEur, 2),
            (request.Currency ?? "EUR").ToUpperInvariant(),
            cumulative,
            TargetSlaMs,
            HardEpcLimitMs,
            cumulative < TargetSlaMs,
            cumulative < HardEpcLimitMs,
            debtorIban,
            creditorIban,
            debtorBic,
            creditorBic,
            inlineAmlScore,
            amlTier,
            watchlistHits,
            waterfall,
            DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture)
        );
    }

    private static int HashDeterministic(string input)
    {
        unchecked
        {
            int hash = 23;
            foreach (char c in input)
            {
                hash = hash * 31 + c;
            }
            return hash == int.MinValue ? 0 : hash;
        }
    }
}
