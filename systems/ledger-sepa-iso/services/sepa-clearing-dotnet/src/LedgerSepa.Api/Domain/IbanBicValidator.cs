using System.Globalization;
using System.Text;
using LedgerSepa.Api.Models;

namespace LedgerSepa.Api.Domain;

public static class IbanBicValidator
{
    public static readonly IReadOnlyDictionary<string, int> SepaCountryIbanLengths =
        new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
        {
            ["DE"] = 22,
            ["FR"] = 27,
            ["NL"] = 18,
            ["ES"] = 24,
            ["IT"] = 27,
            ["BE"] = 16,
            ["AT"] = 20,
            ["IE"] = 22,
            ["LU"] = 20,
            ["FI"] = 18,
            ["PT"] = 25,
            ["GR"] = 27
        };

    public static readonly IReadOnlyList<EuroBankParticipant> EuroParticipants = BuildParticipants();
    public static readonly IReadOnlyList<EuroBankParticipant> EuroCorridorBanks = BuildCorridorBanks();

    private static readonly IReadOnlyDictionary<string, EuroBankParticipant> ParticipantByBic =
        EuroParticipants
            .Concat(EuroCorridorBanks)
            .GroupBy(p => p.Bic, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

    private static List<EuroBankParticipant> BuildCorridorBanks()
    {
        return
        [
            new("DEUTDEFFXXX", "Deutsche Bank AG", "Frankfurt", "DE", "50070010", GenerateValidIban("DE", "50070010", "0175526300"), 148_500_000m),
            new("BNPAFRPPXXX", "BNP Paribas SA", "Paris", "FR", "30004008", GenerateValidIban("FR", "30004008", "010001574210085"), 164_000_000m),
            new("INGBNL2AXXX", "ING Bank N.V.", "Amsterdam", "NL", "INGB", GenerateValidIban("NL", "INGB", "0004129876"), 118_000_000m),
            new("BSCHESMMXXX", "Banco Santander SA", "Madrid", "ES", "0049", GenerateValidIban("ES", "0049", "1500051234567892"), 136_000_000m),
            new("BCITITMMXXX", "Intesa Sanpaolo SpA", "Milan", "IT", "X0306909", GenerateValidIban("IT", "X0306909", "400100000014829"), 109_000_000m),
            new("KREDBEBBXXX", "KBC Bank NV", "Brussels", "BE", "7340", GenerateValidIban("BE", "7340", "01234567"), 96_000_000m),
            new("BKAUATWWXXX", "UniCredit Bank Austria", "Vienna", "AT", "12000", GenerateValidIban("AT", "12000", "00123456789"), 88_000_000m),
            new("AIBKIE2DXXX", "Allied Irish Banks plc", "Dublin", "IE", "AIBK", GenerateValidIban("IE", "AIBK", "93115212345678"), 84_000_000m),
            new("CGDIPTPLXXX", "Caixa Geral de Depositos", "Lisbon", "PT", "0035", GenerateValidIban("PT", "0035", "06510001234567830"), 79_000_000m),
            new("NDEAFIHHXXX", "Nordea Bank Abp", "Helsinki", "FI", "1572", GenerateValidIban("FI", "1572", "3000012345"), 105_000_000m)
        ];
    }

    private static List<EuroBankParticipant> BuildParticipants()
    {
        return
        [
            new("DEUTDEFFXXX", "Deutsche Bank AG", "Frankfurt", "DE", "50070010", GenerateValidIban("DE", "50070010", "0175526300"), 148_500_000m),
            new("COBADEFFXXX", "Commerzbank AG", "Frankfurt", "DE", "50040000", GenerateValidIban("DE", "50040000", "0448129000"), 112_000_000m),
            new("BNPAFRPPXXX", "BNP Paribas SA", "Paris", "FR", "30004008", GenerateValidIban("FR", "30004008", "010001574210085"), 164_000_000m),
            new("SOGEFRPPXXX", "Societe Generale", "Paris", "FR", "30003030", GenerateValidIban("FR", "30003030", "000501294810042"), 98_500_000m),
            new("INGBNL2AXXX", "ING Bank N.V.", "Amsterdam", "NL", "INGB", GenerateValidIban("NL", "INGB", "0004129876"), 118_000_000m),
            new("ABNANL2AXXX", "ABN AMRO Bank N.V.", "Amsterdam", "NL", "ABNA", GenerateValidIban("NL", "ABNA", "0417164300"), 94_000_000m),
            new("BBVAESMMXXX", "Banco Bilbao Vizcaya", "Madrid", "ES", "0182", GenerateValidIban("ES", "0182", "2320410201507891"), 104_000_000m),
            new("BSCHESMMXXX", "Banco Santander SA", "Madrid", "ES", "0049", GenerateValidIban("ES", "0049", "1500051234567892"), 136_000_000m),
            new("BCITITMMXXX", "Intesa Sanpaolo SpA", "Milan", "IT", "X0306909", GenerateValidIban("IT", "X0306909", "400100000014829"), 109_000_000m),
            new("UNCRITMMXXX", "UniCredit SpA", "Milan", "IT", "K0200805", GenerateValidIban("IT", "K0200805", "364000030098412"), 121_000_000m),
            new("SHLALULLXXX", "Vektor Shell Clearing SA", "Luxembourg", "LU", "991", GenerateValidIban("LU", "991", "0007788123456"), 8_500_000m, true),
            new("SHLBNL2AXXX", "Nordic Transit SPV", "Amsterdam", "NL", "SHLB", GenerateValidIban("NL", "SHLB", "0009911452"), 6_200_000m, true),
            new("SHLCIE2DXXX", "Kaspian Conduit DAC", "Dublin", "IE", "SHLC", GenerateValidIban("IE", "SHLC", "90123456789012"), 7_100_000m, true)
        ];
    }

    public static string NormalizeCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(raw.Length);
        foreach (char c in raw)
        {
            if (!char.IsWhiteSpace(c) && c != '-')
            {
                sb.Append(char.ToUpperInvariant(c));
            }
        }
        return sb.ToString();
    }

    public static string FormatIban(string normalized)
    {
        if (string.IsNullOrEmpty(normalized))
        {
            return string.Empty;
        }

        var sb = new StringBuilder(normalized.Length + normalized.Length / 4);
        for (int i = 0; i < normalized.Length; i++)
        {
            if (i > 0 && i % 4 == 0)
            {
                sb.Append(' ');
            }
            sb.Append(normalized[i]);
        }
        return sb.ToString();
    }

    public static int ComputeMod97(string rearrangedAlphanumeric)
    {
        int remainder = 0;
        foreach (char ch in rearrangedAlphanumeric)
        {
            if (ch is >= '0' and <= '9')
            {
                remainder = (remainder * 10 + (ch - '0')) % 97;
            }
            else if (ch is >= 'A' and <= 'Z')
            {
                int val = ch - 'A' + 10;
                remainder = (remainder * 10 + (val / 10)) % 97;
                remainder = (remainder * 10 + (val % 10)) % 97;
            }
            else
            {
                return -1;
            }
        }
        return remainder;
    }

    public static string GenerateValidIban(string countryCode, string bankCode, string accountSeed)
    {
        string cc = NormalizeCode(countryCode);
        if (!SepaCountryIbanLengths.TryGetValue(cc, out int targetLength))
        {
            throw new ArgumentException($"Unsupported SEPA country code: {countryCode}", nameof(countryCode));
        }

        string cleanBank = NormalizeCode(bankCode);
        string cleanAccount = NormalizeCode(accountSeed);
        int bbanLength = targetLength - 4;
        string combined = cleanBank + cleanAccount;

        string bban = combined.Length >= bbanLength
            ? combined[..bbanLength]
            : combined.PadRight(bbanLength, '0');

        string rearranged = bban + cc + "00";
        int rem = ComputeMod97(rearranged);
        int checkDigits = 98 - rem;
        string checkStr = checkDigits.ToString("D2", CultureInfo.InvariantCulture);
        return cc + checkStr + bban;
    }

    public static IbanValidationResult ValidateIban(string? rawIban)
    {
        string normalized = NormalizeCode(rawIban);
        if (normalized.Length < 4)
        {
            return new IbanValidationResult(
                false, normalized, FormatIban(normalized),
                string.Empty, string.Empty, 0, normalized.Length, -1,
                "AC01", "IBAN too short for ISO 13616 structure."
            );
        }

        string countryCode = normalized[..2];
        string checkDigits = normalized.Substring(2, 2);

        if (!char.IsAsciiLetterUpper(countryCode[0]) || !char.IsAsciiLetterUpper(countryCode[1]))
        {
            return new IbanValidationResult(
                false, normalized, FormatIban(normalized),
                countryCode, checkDigits, 0, normalized.Length, -1,
                "AC01", "Invalid ISO 3166 country prefix in IBAN."
            );
        }

        if (!char.IsAsciiDigit(checkDigits[0]) || !char.IsAsciiDigit(checkDigits[1]))
        {
            return new IbanValidationResult(
                false, normalized, FormatIban(normalized),
                countryCode, checkDigits, 0, normalized.Length, -1,
                "AC01", "IBAN check digits must be numeric."
            );
        }

        if (!SepaCountryIbanLengths.TryGetValue(countryCode, out int expectedLength))
        {
            return new IbanValidationResult(
                false, normalized, FormatIban(normalized),
                countryCode, checkDigits, 0, normalized.Length, -1,
                "AC01", $"Country code '{countryCode}' is outside configured SEPA Eurozone registry."
            );
        }

        if (normalized.Length != expectedLength)
        {
            return new IbanValidationResult(
                false, normalized, FormatIban(normalized),
                countryCode, checkDigits, expectedLength, normalized.Length, -1,
                "AC01", $"Invalid IBAN length for {countryCode}: expected {expectedLength}, got {normalized.Length}."
            );
        }

        foreach (char c in normalized)
        {
            if (!char.IsAsciiLetterUpper(c) && !char.IsAsciiDigit(c))
            {
                return new IbanValidationResult(
                    false, normalized, FormatIban(normalized),
                    countryCode, checkDigits, expectedLength, normalized.Length, -1,
                    "AC01", "IBAN contains non-alphanumeric characters."
                );
            }
        }

        string rearranged = normalized[4..] + normalized[..4];
        int mod97 = ComputeMod97(rearranged);
        bool valid = mod97 == 1;

        return new IbanValidationResult(
            valid,
            normalized,
            FormatIban(normalized),
            countryCode,
            checkDigits,
            expectedLength,
            normalized.Length,
            mod97,
            valid ? null : "AC01",
            valid ? null : $"ISO 13616 Mod-97 checksum failed (remainder={mod97}, expected=1)."
        );
    }

    public static BicValidationResult ValidateBic(string? rawBic)
    {
        string normalized = NormalizeCode(rawBic);
        if (normalized.Length != 8 && normalized.Length != 11)
        {
            return new BicValidationResult(
                false, normalized, string.Empty, string.Empty, string.Empty, string.Empty,
                null, "RC01"
            );
        }

        string bankCode = normalized[..4];
        string countryCode = normalized.Substring(4, 2);
        string locationCode = normalized.Substring(6, 2);
        string branchCode = normalized.Length == 11 ? normalized.Substring(8, 3) : "XXX";

        bool bankValid = bankCode.All(char.IsAsciiLetterUpper);
        bool countryValid = countryCode.All(char.IsAsciiLetterUpper);
        bool locationValid = locationCode.All(c => char.IsAsciiLetterUpper(c) || char.IsAsciiDigit(c));
        bool branchValid = branchCode.All(c => char.IsAsciiLetterUpper(c) || char.IsAsciiDigit(c));

        bool isValid = bankValid && countryValid && locationValid && branchValid;
        string canonicalBic = normalized.Length == 8 ? normalized + "XXX" : normalized;

        string? bankName = ParticipantByBic.TryGetValue(canonicalBic, out EuroBankParticipant? p)
            ? p.Name
            : null;

        return new BicValidationResult(
            isValid,
            canonicalBic,
            bankCode,
            countryCode,
            locationCode,
            branchCode,
            bankName,
            isValid ? null : "RC01"
        );
    }

    public static EuroBankParticipant? LookupBank(string? bic)
    {
        string norm = NormalizeCode(bic);
        if (norm.Length == 8)
        {
            norm += "XXX";
        }
        return ParticipantByBic.TryGetValue(norm, out EuroBankParticipant? participant) ? participant : null;
    }
}
