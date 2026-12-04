using System.Security.Cryptography;
using System.Text;

namespace ChronoBft.Api.Engine;

public static class BftCryptography
{
    public static string Sha256Hex(string input)
    {
        byte[] bytes = Encoding.UTF8.GetBytes(input);
        byte[] hash = SHA256.HashData(bytes);
        return Convert.ToHexStringLower(hash);
    }

    public static string DeriveBlsPublicKey(int validatorIndex, int seed)
    {
        string digest = Sha256Hex($"CHRONO_BLS_PK:{seed}:{validatorIndex}");
        return $"0xbls1_{digest[..40]}";
    }

    public static string DeriveCometAddress(int validatorIndex, int seed)
    {
        string digest = Sha256Hex($"CHRONO_ADDR:{seed}:{validatorIndex}");
        return digest[..40].ToUpperInvariant();
    }

    public static string ComputeBlockHash(
        int height,
        int view,
        string parentHash,
        string proposerId,
        string payloadTag)
    {
        string digest = Sha256Hex($"CHRONO_BLK:{height}:{view}:{parentHash}:{proposerId}:{payloadTag}");
        return $"0x{digest[..32]}";
    }

    public static string SignPartialBls(
        string validatorId,
        string phase,
        int height,
        int view,
        string blockHash)
    {
        string digest = Sha256Hex($"CHRONO_PARTIAL:{validatorId}:{phase}:{height}:{view}:{blockHash}");
        return $"0xsig_{digest[..24]}";
    }

    public static string AggregateBlsSignature(
        IEnumerable<string> partialSignatures,
        string phase,
        int view,
        string blockHash)
    {
        List<string> sorted = partialSignatures.OrderBy(s => s, StringComparer.Ordinal).ToList();
        string joined = string.Join("|", sorted);
        string digest = Sha256Hex($"CHRONO_BLS_AGG:{phase}:{view}:{blockHash}:{joined}");
        return $"0xagg_{digest[..40]}";
    }

    public static string ComputeTimeoutCertificateHash(
        int originalView,
        int nextView,
        IEnumerable<string> signerIds,
        string highQcHash)
    {
        List<string> sorted = signerIds.OrderBy(s => s, StringComparer.Ordinal).ToList();
        string digest = Sha256Hex($"CHRONO_TC:{originalView}:{nextView}:{highQcHash}:{string.Join(",", sorted)}");
        return $"0xtc_{digest[..32]}";
    }

    public static string ComputeEvidenceHash(
        string validatorId,
        int height,
        int view,
        string phase,
        string hashA,
        string hashB)
    {
        string digest = Sha256Hex($"CHRONO_EQUIV:{validatorId}:{height}:{view}:{phase}:{hashA}:{hashB}");
        return $"0xevd_{digest[..32]}";
    }

    public static string BuildSignerBitmask(int totalValidators, IReadOnlySet<int> signerIndices)
    {
        char[] bits = new char[totalValidators];
        for (int i = 0; i < totalValidators; i++)
        {
            bits[i] = signerIndices.Contains(i) ? '1' : '0';
        }
        return new string(bits);
    }
}
