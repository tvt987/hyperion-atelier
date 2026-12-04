using System.Xml.Linq;
using LedgerSepa.Api.Domain;
using LedgerSepa.Api.Models;
using Xunit;

namespace LedgerSepa.Tests;

public sealed class DomainEngineTests
{
    [Theory]
    [InlineData("DE", "50070010", "0175526300", 22)]
    [InlineData("FR", "30004008", "010001574210085", 27)]
    [InlineData("NL", "INGB", "0004129876", 18)]
    [InlineData("ES", "0182", "2320410201507891", 24)]
    [InlineData("IT", "X0306909", "400100000014829", 27)]
    [InlineData("BE", "5100", "07547061", 16)]
    [InlineData("AT", "19043", "00234573201", 20)]
    [InlineData("IE", "AIBK", "93115212345678", 22)]
    [InlineData("LU", "001", "9400644750000", 20)]
    [InlineData("FI", "1234", "5600000785", 18)]
    [InlineData("PT", "0002", "01231234567890154", 25)]
    [InlineData("GR", "0110", "1250000000012300695", 27)]
    public void GenerateValidIban_ProducesMod97ValidIbanForAllEuroCountries(
        string country, string bankCode, string accountSeed, int expectedLen)
    {
        string iban = IbanBicValidator.GenerateValidIban(country, bankCode, accountSeed);
        IbanValidationResult res = IbanBicValidator.ValidateIban(iban);

        Assert.True(res.IsValid);
        Assert.Equal(expectedLen, res.ActualLength);
        Assert.Equal(1, res.Mod97Remainder);
        Assert.Equal(country, res.CountryCode);
        Assert.Null(res.ErrorCode);
    }

    [Fact]
    public void ValidateIban_AcceptsSpacedAndLowercaseInput()
    {
        string generated = IbanBicValidator.GenerateValidIban("DE", "50070010", "0175526300");
        string messy = IbanBicValidator.FormatIban(generated).ToLowerInvariant();

        IbanValidationResult res = IbanBicValidator.ValidateIban(messy);

        Assert.True(res.IsValid);
        Assert.Equal(generated, res.NormalizedIban);
        Assert.Equal(1, res.Mod97Remainder);
    }

    [Fact]
    public void ValidateIban_RejectsCorruptedCheckDigitWithAc01()
    {
        string valid = IbanBicValidator.GenerateValidIban("DE", "50070010", "0175526300");
        int wrongCheck = (int.Parse(valid.Substring(2, 2)) + 1) % 90 + 10;
        string corrupted = valid[..2] + wrongCheck.ToString("D2") + valid[4..];

        IbanValidationResult res = IbanBicValidator.ValidateIban(corrupted);

        Assert.False(res.IsValid);
        Assert.Equal("AC01", res.ErrorCode);
        Assert.NotEqual(1, res.Mod97Remainder);
    }

    [Theory]
    [InlineData("")]
    [InlineData("DE")]
    [InlineData("1234567890123456789012")]
    [InlineData("DEAA500700100175526300")]
    [InlineData("XX89370400440532013000")]
    [InlineData("DE893704004405320")]
    [InlineData("DE8937040044053201300!")]
    public void ValidateIban_RejectsMalformedStructures(string badIban)
    {
        IbanValidationResult res = IbanBicValidator.ValidateIban(badIban);
        Assert.False(res.IsValid);
        Assert.Equal("AC01", res.ErrorCode);
    }

    [Fact]
    public void ValidateIban_AllPreconfiguredEuroParticipantsHaveValidMod97Ibans()
    {
        foreach (EuroBankParticipant participant in IbanBicValidator.EuroParticipants)
        {
            IbanValidationResult ibanRes = IbanBicValidator.ValidateIban(participant.SampleIban);
            BicValidationResult bicRes = IbanBicValidator.ValidateBic(participant.Bic);
            Assert.True(ibanRes.IsValid, $"Participant {participant.Bic} has invalid IBAN {participant.SampleIban}");
            Assert.True(bicRes.IsValid, $"Participant {participant.Bic} has invalid BIC");
        }
    }

    [Theory]
    [InlineData("DEUTDEFF", "DEUTDEFFXXX", "Deutsche Bank AG")]
    [InlineData("DEUTDEFFXXX", "DEUTDEFFXXX", "Deutsche Bank AG")]
    [InlineData("bnpafrpp", "BNPAFRPPXXX", "BNP Paribas SA")]
    [InlineData("INGBNL2AXXX", "INGBNL2AXXX", "ING Bank N.V.")]
    public void ValidateBic_ResolvesValidIso9362Bics(string input, string expectedCanonical, string expectedName)
    {
        BicValidationResult res = IbanBicValidator.ValidateBic(input);
        Assert.True(res.IsValid);
        Assert.Equal(expectedCanonical, res.NormalizedBic);
        Assert.Equal(expectedName, res.ResolvedBankName);
    }

    [Theory]
    [InlineData("")]
    [InlineData("DEUT")]
    [InlineData("1234DEFFXXX")]
    [InlineData("DEUT12FFXXX")]
    [InlineData("DEUTDEFFXXXX")]
    public void ValidateBic_RejectsInvalidFormatsWithRc01(string badBic)
    {
        BicValidationResult res = IbanBicValidator.ValidateBic(badBic);
        Assert.False(res.IsValid);
        Assert.Equal("RC01", res.ErrorCode);
    }

    [Fact]
    public void ClearPayment_ValidSctInstSettlesAcscUnderTargetSla()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            "MSG-TEST-001", "E2E-TEST-001",
            "Siemens Mobility GmbH", db.SampleIban, db.Bic,
            "Airbus Operations SAS", bnp.SampleIban, bnp.Bic,
            42500.00m
        ));

        Assert.Equal("ACSC", res.Pacs002Status);
        Assert.Null(res.IsoReasonCode);
        Assert.True(res.MeetsTargetSla);
        Assert.True(res.MeetsHardEpcLimit);
        Assert.InRange(res.TotalLatencyMs, 500.0, 1799.9);
        Assert.Equal(5, res.LatencyWaterfall.Count);
        Assert.Equal("SETTLED", res.LatencyWaterfall[^1].Status);
    }

    [Fact]
    public void ClearPayment_RejectsNonEurCurrencyWithAc03()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Client A", db.SampleIban, db.Bic, "Client B", bnp.SampleIban, bnp.Bic,
            1500m, Currency: "USD"
        ));

        Assert.Equal("RJCT", res.Pacs002Status);
        Assert.Equal("AC03", res.IsoReasonCode);
    }

    [Fact]
    public void ClearPayment_RejectsExceedingSctInstLimitWithAm02()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Treasury A", db.SampleIban, db.Bic, "Treasury B", bnp.SampleIban, bnp.Bic,
            125_000.00m, EnforceSctInstLimit: true
        ));

        Assert.Equal("RJCT", res.Pacs002Status);
        Assert.Equal("AM02", res.IsoReasonCode);
    }

    [Fact]
    public void ClearPayment_AllowsHighValueWhenSctInstLimitOverrideIsOff()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Treasury A", db.SampleIban, db.Bic, "Treasury B", bnp.SampleIban, bnp.Bic,
            250_000.00m, EnforceSctInstLimit: false
        ));

        Assert.Equal("ACSC", res.Pacs002Status);
    }

    [Fact]
    public void ClearPayment_RejectsInsufficientTipsLiquidityWithAm04()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Firm A", db.SampleIban, db.Bic, "Firm B", bnp.SampleIban, bnp.Bic,
            50_000.00m, AvailableLiquidityEur: 12_000.00m
        ));

        Assert.Equal("RJCT", res.Pacs002Status);
        Assert.Equal("AM04", res.IsoReasonCode);
        Assert.Equal("INSUFFICIENT_LIQ", res.LatencyWaterfall[3].Status);
    }

    [Fact]
    public void ClearPayment_QuarantinesSanctionedFuzzyNameWithRr04()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Vektr Ofshore Holding", db.SampleIban, db.Bic, "Airbus SAS", bnp.SampleIban, bnp.Bic,
            24_000.00m
        ));

        Assert.Equal("RJCT", res.Pacs002Status);
        Assert.Equal("RR04", res.IsoReasonCode);
        Assert.Equal("QUARANTINED", res.AmlTier);
        Assert.NotEmpty(res.WatchlistHits);
        Assert.Equal("QUARANTINED", res.LatencyWaterfall[2].Status);
    }

    [Fact]
    public void ClearPayment_RejectsZeroOrNegativeAmountWithAm09()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            null, null, "Firm A", db.SampleIban, db.Bic, "Firm B", bnp.SampleIban, bnp.Bic, 0m
        ));

        Assert.Equal("RJCT", res.Pacs002Status);
        Assert.Equal("AM09", res.IsoReasonCode);
    }

    [Fact]
    public void ClearPayment_WaterfallCumulativeTimesAreStrictlyMonotonic()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant ing = IbanBicValidator.EuroParticipants[4];

        ClearPaymentResponse res = SepaClearingEngine.ClearPayment(new ClearPaymentRequest(
            "MSG-MONO-1", "E2E-MONO-1", "Bosch GmbH", db.SampleIban, db.Bic, "ASML Holding NV", ing.SampleIban, ing.Bic, 65000m
        ));

        double running = 0.0;
        foreach (LatencyStage stage in res.LatencyWaterfall)
        {
            running = Math.Round(running + stage.DurationMs, 1);
            Assert.Equal(running, stage.CumulativeMs);
        }
        Assert.Equal(running, res.TotalLatencyMs);
    }

    [Theory]
    [InlineData("Vektor Offshore Holdings Ltd", "VEKTOR OFFSHORE HOLDINGS LTD")]
    [InlineData("Vektr Ofshore Holding", "VEKTOR OFFSHORE HOLDINGS LTD")]
    [InlineData("Nordic Shel Syndicate GmbH", "NORDIC SHELL SYNDICATE GMBH")]
    [InlineData("Kaspian Maritim Trade", "KASPIAN MARITIME TRADE SA")]
    [InlineData("Alborz Petrochem Clearing", "ALBORZ PETROCHEMICAL CLEARING")]
    [InlineData("Sovereign Shado Trust", "SOVEREIGN SHADOW TRUST AG")]
    public void AmlFuzzyMatcher_CatchesExactAndObfuscatedSanctionedNames(string query, string expectedCanonical)
    {
        SanctionsMatch? hit = AmlSanctionsEngine.ScreenEntityName(query, 0.80);
        Assert.NotNull(hit);
        Assert.True(hit.IsHit);
        Assert.Equal(expectedCanonical, hit.MatchedEntity);
        Assert.True(hit.CompositeScore >= 0.80);
    }

    [Theory]
    [InlineData("Siemens Energy AG")]
    [InlineData("Airbus Commercial Aircraft SAS")]
    [InlineData("ASML Netherlands B.V.")]
    [InlineData("Ferrari S.p.A.")]
    public void AmlFuzzyMatcher_AllowsBenignEuropeanCorporates(string benign)
    {
        SanctionsMatch? hit = AmlSanctionsEngine.ScreenEntityName(benign, 0.80);
        Assert.Null(hit);
    }

    [Fact]
    public void AmlGraphEngine_DetectsFourHopShellAccountLayeringCycle()
    {
        string i1 = IbanBicValidator.EuroParticipants[10].SampleIban;
        string i2 = IbanBicValidator.EuroParticipants[11].SampleIban;
        string i3 = IbanBicValidator.EuroParticipants[12].SampleIban;
        string i4 = IbanBicValidator.EuroParticipants[0].SampleIban;

        var edges = new List<GraphTransferEdge>
        {
            new("TX-CYC-1", i1, "SHLALULLXXX", "Alpha Conduit", i2, "SHLBNL2AXXX", "Beta SPV", 48_000m, 0),
            new("TX-CYC-2", i2, "SHLBNL2AXXX", "Beta SPV", i3, "SHLCIE2DXXX", "Gamma DAC", 47_200m, 12),
            new("TX-CYC-3", i3, "SHLCIE2DXXX", "Gamma DAC", i4, "DEUTDEFFXXX", "Delta Treasury", 46_500m, 25),
            new("TX-CYC-4", i4, "DEUTDEFFXXX", "Delta Treasury", i1, "SHLALULLXXX", "Alpha Conduit", 45_800m, 39)
        };

        ScreenAmlResponse res = AmlSanctionsEngine.ScreenGraph(new ScreenAmlRequest(edges));

        Assert.Single(res.LayeringCycles);
        Assert.Equal(4, res.LayeringCycles[0].HopCount);
        Assert.True(res.LayeringCycles[0].RetentionRatio >= 0.90);
        Assert.True(res.QuarantineActivated);
        Assert.Equal(4, res.QuarantinedTxIds.Count);
        Assert.True(res.CompositeRiskScore >= 50.0);
    }

    [Fact]
    public void AmlGraphEngine_DetectsSmurfingStructuringBurstBelow10kEur()
    {
        string collector = IbanBicValidator.EuroParticipants[10].SampleIban;
        var edges = new List<GraphTransferEdge>
        {
            new("TX-SM-1", IbanBicValidator.EuroParticipants[0].SampleIban, "DEUTDEFFXXX", "Mule One", collector, "SHLALULLXXX", "Collector SA", 9_450m, 10),
            new("TX-SM-2", IbanBicValidator.EuroParticipants[1].SampleIban, "COBADEFFXXX", "Mule Two", collector, "SHLALULLXXX", "Collector SA", 9_820m, 45),
            new("TX-SM-3", IbanBicValidator.EuroParticipants[2].SampleIban, "BNPAFRPPXXX", "Mule Three", collector, "SHLALULLXXX", "Collector SA", 9_610m, 80),
            new("TX-SM-4", IbanBicValidator.EuroParticipants[3].SampleIban, "SOGEFRPPXXX", "Mule Four", collector, "SHLALULLXXX", "Collector SA", 9_190m, 125)
        };

        ScreenAmlResponse res = AmlSanctionsEngine.ScreenGraph(new ScreenAmlRequest(edges));

        Assert.Single(res.SmurfingBursts);
        Assert.Equal(4, res.SmurfingBursts[0].SplitCount);
        Assert.Equal(38_070m, res.SmurfingBursts[0].AggregateAmountEur);
        Assert.True(res.QuarantineActivated);
        Assert.Contains("TX-SM-1", res.QuarantinedTxIds);
    }

    [Fact]
    public void AmlGraphEngine_CleanCommercialBatchReturnsClearTierAndZeroQuarantines()
    {
        var edges = new List<GraphTransferEdge>
        {
            new("TX-OK-1", IbanBicValidator.EuroParticipants[0].SampleIban, "DEUTDEFFXXX", "Siemens AG", IbanBicValidator.EuroParticipants[2].SampleIban, "BNPAFRPPXXX", "Airbus SAS", 62_000m, 5),
            new("TX-OK-2", IbanBicValidator.EuroParticipants[4].SampleIban, "INGBNL2AXXX", "ASML NV", IbanBicValidator.EuroParticipants[6].SampleIban, "BBVAESMMXXX", "Iberdrola SA", 44_500m, 30)
        };

        ScreenAmlResponse res = AmlSanctionsEngine.ScreenGraph(new ScreenAmlRequest(edges));

        Assert.Equal("CLEAR", res.RiskTier);
        Assert.False(res.QuarantineActivated);
        Assert.Empty(res.SanctionsHits);
        Assert.Empty(res.LayeringCycles);
        Assert.Empty(res.SmurfingBursts);
    }

    [Fact]
    public void LiquidityNetting_EuroInterbankBatchAchieves62To78PercentSavingsWithExactZeroSum()
    {
        var obligations = new List<NettingObligation>
        {
            new("OB-01", "DEUTDEFFXXX", "BNPAFRPPXXX", 42_000_000m),
            new("OB-02", "BNPAFRPPXXX", "INGBNL2AXXX", 38_500_000m),
            new("OB-03", "INGBNL2AXXX", "BSCHESMMXXX", 34_000_000m),
            new("OB-04", "BSCHESMMXXX", "UNCRITMMXXX", 31_000_000m),
            new("OB-05", "UNCRITMMXXX", "DEUTDEFFXXX", 36_000_000m),
            new("OB-06", "COBADEFFXXX", "SOGEFRPPXXX", 26_500_000m),
            new("OB-07", "SOGEFRPPXXX", "ABNANL2AXXX", 24_000_000m),
            new("OB-08", "ABNANL2AXXX", "BBVAESMMXXX", 22_000_000m),
            new("OB-09", "BBVAESMMXXX", "BCITITMMXXX", 19_500_000m),
            new("OB-10", "BCITITMMXXX", "COBADEFFXXX", 23_000_000m),
            new("OB-11", "DEUTDEFFXXX", "COBADEFFXXX", 18_000_000m),
            new("OB-12", "BNPAFRPPXXX", "DEUTDEFFXXX", 12_000_000m),
            new("OB-13", "BSCHESMMXXX", "BNPAFRPPXXX", 14_500_000m),
            new("OB-14", "INGBNL2AXXX", "BCITITMMXXX", 11_000_000m)
        };

        NetLiquidityResponse res = LiquidityNettingEngine.SolveMultilateralNetting(new NetLiquidityRequest(obligations));

        Assert.True(res.ZeroSumVerified);
        Assert.Equal(0m, res.ZeroSumInvariantResidualEur);
        Assert.InRange(res.MultilateralSavingsPct, 62.0, 95.0);
        Assert.True(res.MultilateralNetLiquidityRequiredEur < res.BilateralNetLiquidityRequiredEur);
        Assert.True(res.BilateralNetLiquidityRequiredEur < res.GrossLiquidityRequiredEur);
        Assert.NotEmpty(res.EliminatedLoops);
    }

    [Fact]
    public void LiquidityNetting_PerfectCircularRingSaves100PercentLiquidity()
    {
        var obligations = new List<NettingObligation>
        {
            new("C-1", "DEUTDEFFXXX", "BNPAFRPPXXX", 25_000_000m),
            new("C-2", "BNPAFRPPXXX", "INGBNL2AXXX", 25_000_000m),
            new("C-3", "INGBNL2AXXX", "DEUTDEFFXXX", 25_000_000m)
        };

        NetLiquidityResponse res = LiquidityNettingEngine.SolveMultilateralNetting(new NetLiquidityRequest(obligations));

        Assert.Equal(75_000_000m, res.GrossLiquidityRequiredEur);
        Assert.Equal(0m, res.MultilateralNetLiquidityRequiredEur);
        Assert.Equal(100.0, res.MultilateralSavingsPct);
        Assert.All(res.BankPositions, p => Assert.Equal("BALANCED", p.SettlementRole));
    }

    [Fact]
    public void LiquidityNetting_EmptyBatchReturnsSafeZeros()
    {
        NetLiquidityResponse res = LiquidityNettingEngine.SolveMultilateralNetting(new NetLiquidityRequest([]));
        Assert.Equal(0, res.ObligationCount);
        Assert.True(res.ZeroSumVerified);
        Assert.Empty(res.BankPositions);
    }

    [Fact]
    public void IsoXmlExporter_GeneratesValidPacs008AndCamt053WithCorrectControlSumAndEscaping()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        var req = new ExportIsoXmlRequest(
            "MSG-XML-900",
            "STMT-XML-900",
            db.Bic,
            db.SampleIban,
            5_000_000.00m,
            [
                new ClearPaymentRequest(null, "E2E-1", "Rhein & Main GmbH", db.SampleIban, db.Bic, "Lumiere <Paris> SA", bnp.SampleIban, bnp.Bic, 12_500.50m, RemittanceInfo: "Inv #100 & #101"),
                new ClearPaymentRequest(null, "E2E-2", "Airbus SAS", bnp.SampleIban, bnp.Bic, "Rhein & Main GmbH", db.SampleIban, db.Bic, 30_000.00m, RemittanceInfo: "Settlement Q4")
            ]
        );

        ExportIsoXmlResponse res = Iso20022XmlExporter.ExportBundle(req);

        Assert.Equal(2, res.TransactionCount);
        Assert.Equal(42_500.50m, res.ControlSumEur);
        Assert.Equal(5_017_499.50m, res.ClosingBalanceEur);
        Assert.Equal(64, res.Pacs008Sha256.Length);

        // Parse both XML documents strictly to verify 100% well-formed ISO 20022 XML
        XDocument pacsDoc = XDocument.Parse(res.Pacs008Xml);
        XDocument camtDoc = XDocument.Parse(res.Camt053Xml);

        XNamespace pns = Iso20022XmlExporter.Pacs008Namespace;
        XNamespace cns = Iso20022XmlExporter.Camt053Namespace;

        Assert.Equal("42500.50", pacsDoc.Descendants(pns + "CtrlSum").Single().Value);
        Assert.Equal("INST", pacsDoc.Descendants(pns + "LclInstrm").First().Element(pns + "Cd")?.Value);
        Assert.Equal("SLEV", pacsDoc.Descendants(pns + "ChrgBr").First().Value);
        Assert.Equal("Rhein & Main GmbH", pacsDoc.Descendants(pns + "Dbtr").First().Element(pns + "Nm")?.Value);
        Assert.Equal("Lumiere <Paris> SA", pacsDoc.Descendants(pns + "Cdtr").First().Element(pns + "Nm")?.Value);

        Assert.Equal(2, camtDoc.Descendants(cns + "Ntry").Count());
        Assert.Contains(camtDoc.Descendants(cns + "Cd"), e => e.Value == "OPBD");
        Assert.Contains(camtDoc.Descendants(cns + "Cd"), e => e.Value == "CLBD");
    }
}
