using LedgerSepa.Api.Models;

namespace LedgerSepa.Api.Domain;

public static class LiquidityNettingEngine
{
    public static NetLiquidityResponse SolveMultilateralNetting(NetLiquidityRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        List<NettingObligation> obligations = (request.Obligations ?? [])
            .Where(o => o.AmountEur > 0m && !string.Equals(
                IbanBicValidator.NormalizeCode(o.DebtorBic),
                IbanBicValidator.NormalizeCode(o.CreditorBic),
                StringComparison.OrdinalIgnoreCase))
            .ToList();

        if (obligations.Count == 0)
        {
            return new NetLiquidityResponse(
                0, 0, 0m, 0m, 0m, 0m, 0.0, 0.0, 0m, true, [], []
            );
        }

        var grossOut = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        var grossIn = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        var directedMatrix = new Dictionary<(string From, string To), decimal>();
        var banks = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (NettingObligation ob in obligations)
        {
            string from = CanonicalBic(ob.DebtorBic);
            string to = CanonicalBic(ob.CreditorBic);
            decimal amt = Math.Round(ob.AmountEur, 2);

            banks.Add(from);
            banks.Add(to);

            grossOut[from] = grossOut.GetValueOrDefault(from) + amt;
            grossIn[to] = grossIn.GetValueOrDefault(to) + amt;

            var key = (from, to);
            directedMatrix[key] = directedMatrix.GetValueOrDefault(key) + amt;
        }

        // Bilateral netting: offset each bank pair (A, B)
        var bilateralOutPerBank = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        List<string> sortedBanks = banks.OrderBy(b => b, StringComparer.Ordinal).ToList();

        for (int i = 0; i < sortedBanks.Count; i++)
        {
            for (int j = i + 1; j < sortedBanks.Count; j++)
            {
                string a = sortedBanks[i];
                string b = sortedBanks[j];
                decimal ab = directedMatrix.GetValueOrDefault((a, b));
                decimal ba = directedMatrix.GetValueOrDefault((b, a));
                if (ab > ba)
                {
                    bilateralOutPerBank[a] = bilateralOutPerBank.GetValueOrDefault(a) + (ab - ba);
                }
                else if (ba > ab)
                {
                    bilateralOutPerBank[b] = bilateralOutPerBank.GetValueOrDefault(b) + (ba - ab);
                }
            }
        }

        decimal grossTotal = Math.Round(obligations.Sum(o => o.AmountEur), 2);
        decimal bilateralTotal = Math.Round(bilateralOutPerBank.Values.Sum(), 2);

        var bankPositions = new List<BankNetPosition>(sortedBanks.Count);
        decimal multilateralLiquidityRequired = 0m;
        decimal netSumCheck = 0m;

        foreach (string bic in sortedBanks)
        {
            decimal outAmt = Math.Round(grossOut.GetValueOrDefault(bic), 2);
            decimal inAmt = Math.Round(grossIn.GetValueOrDefault(bic), 2);
            decimal bilateralOut = Math.Round(bilateralOutPerBank.GetValueOrDefault(bic), 2);
            decimal multiNet = Math.Round(inAmt - outAmt, 2);
            netSumCheck += multiNet;

            decimal multiLiqNeeded = multiNet < 0m ? Math.Abs(multiNet) : 0m;
            multilateralLiquidityRequired += multiLiqNeeded;

            decimal liqFreed = Math.Round(Math.Max(0m, outAmt - multiLiqNeeded), 2);
            double savingsPct = outAmt > 0m ? Math.Round((double)(liqFreed / outAmt) * 100.0, 2) : 0.0;
            string role = multiNet < 0m ? "NET_PAYER" : multiNet > 0m ? "NET_RECEIVER" : "BALANCED";

            EuroBankParticipant? info = IbanBicValidator.LookupBank(bic);
            string bankName = info?.Name ?? $"SEPA Participant {bic[..Math.Min(4, bic.Length)]}";
            string country = info?.CountryCode ?? (bic.Length >= 6 ? bic.Substring(4, 2) : "EU");

            bankPositions.Add(new BankNetPosition(
                bic,
                bankName,
                country,
                outAmt,
                inAmt,
                bilateralOut,
                multiNet,
                multiLiqNeeded,
                liqFreed,
                savingsPct,
                role
            ));
        }

        multilateralLiquidityRequired = Math.Round(multilateralLiquidityRequired, 2);
        decimal savedVsGross = Math.Round(grossTotal - multilateralLiquidityRequired, 2);
        double multilateralSavingsPct = grossTotal > 0m
            ? Math.Round((double)(savedVsGross / grossTotal) * 100.0, 2)
            : 0.0;
        double bilateralSavingsPct = grossTotal > 0m
            ? Math.Round((double)((grossTotal - bilateralTotal) / grossTotal) * 100.0, 2)
            : 0.0;

        List<OffsettingLoop> loops = ExtractOffsettingLoops(directedMatrix, sortedBanks);

        return new NetLiquidityResponse(
            obligations.Count,
            sortedBanks.Count,
            grossTotal,
            bilateralTotal,
            multilateralLiquidityRequired,
            savedVsGross,
            multilateralSavingsPct,
            bilateralSavingsPct,
            Math.Round(netSumCheck, 2),
            Math.Abs(netSumCheck) < 0.01m,
            bankPositions.OrderByDescending(p => p.GrossOutflowEur).ToList(),
            loops
        );
    }

    private static List<OffsettingLoop> ExtractOffsettingLoops(
        Dictionary<(string From, string To), decimal> directedMatrix,
        List<string> sortedBanks)
    {
        var residual = new Dictionary<(string From, string To), decimal>(directedMatrix);
        var loops = new List<OffsettingLoop>();

        // 1. Bilateral 2-bank offsetting pairs
        for (int i = 0; i < sortedBanks.Count; i++)
        {
            for (int j = i + 1; j < sortedBanks.Count; j++)
            {
                string a = sortedBanks[i];
                string b = sortedBanks[j];
                decimal ab = residual.GetValueOrDefault((a, b));
                decimal ba = residual.GetValueOrDefault((b, a));
                decimal minFlow = Math.Min(ab, ba);
                if (minFlow >= 10_000m)
                {
                    residual[(a, b)] = ab - minFlow;
                    residual[(b, a)] = ba - minFlow;
                    loops.Add(new OffsettingLoop([a, b, a], Math.Round(minFlow, 2)));
                }
            }
        }

        // 2. Triangular 3-bank multilateral cycles (A -> B -> C -> A)
        for (int i = 0; i < sortedBanks.Count; i++)
        {
            for (int j = 0; j < sortedBanks.Count; j++)
            {
                if (j == i) continue;
                for (int k = 0; k < sortedBanks.Count; k++)
                {
                    if (k == i || k == j) continue;
                    string a = sortedBanks[i];
                    string b = sortedBanks[j];
                    string c = sortedBanks[k];
                    decimal ab = residual.GetValueOrDefault((a, b));
                    decimal bc = residual.GetValueOrDefault((b, c));
                    decimal ca = residual.GetValueOrDefault((c, a));
                    decimal minFlow = Math.Min(ab, Math.Min(bc, ca));
                    if (minFlow >= 10_000m)
                    {
                        residual[(a, b)] = ab - minFlow;
                        residual[(b, c)] = bc - minFlow;
                        residual[(c, a)] = ca - minFlow;
                        loops.Add(new OffsettingLoop([a, b, c, a], Math.Round(minFlow, 2)));
                    }
                }
            }
        }

        return loops.OrderByDescending(l => l.EliminatedFlowEur).Take(12).ToList();
    }

    private static string CanonicalBic(string raw)
    {
        string norm = IbanBicValidator.NormalizeCode(raw);
        return norm.Length == 8 ? norm + "XXX" : norm;
    }
}
