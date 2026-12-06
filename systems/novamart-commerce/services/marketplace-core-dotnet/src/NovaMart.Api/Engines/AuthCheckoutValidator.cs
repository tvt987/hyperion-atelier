using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace NovaMart.Api.Engines;

public sealed record CheckoutPersonalInfo(
    string FullName,
    string PhoneVn,
    string Email,
    string Province,
    string District,
    string StreetAddress,
    bool RequireVatInvoice,
    string? CompanyName,
    string? TaxCode,
    string PaymentMethod,
    string? CardNumber);

public sealed record ValidationOutcome(bool IsValid, IReadOnlyList<string> Errors);

public static partial class AuthCheckoutValidator
{
    [GeneratedRegex(@"^(0|\+84)(3|5|7|8|9)\d{8}$", RegexOptions.Compiled)]
    private static partial Regex VnPhoneRegex();

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled)]
    private static partial Regex EmailRegex();

    [GeneratedRegex(@"^\d{10}(\-\d{3})?$", RegexOptions.Compiled)]
    private static partial Regex VnTaxCodeRegex();

    public static string HashPassword(string password, string salt)
    {
        byte[] bytes = Encoding.UTF8.GetBytes($"{salt}:{password}");
        byte[] hash = SHA256.HashData(bytes);
        return Convert.ToHexString(hash);
    }

    public static bool VerifyLuhn(string? rawCard)
    {
        if (string.IsNullOrWhiteSpace(rawCard)) return false;
        string digits = string.Concat(rawCard.Where(char.IsDigit));
        if (digits.Length < 13 || digits.Length > 19) return false;

        int sum = 0;
        bool doubleDigit = false;
        for (int i = digits.Length - 1; i >= 0; i--)
        {
            int d = digits[i] - '0';
            if (doubleDigit)
            {
                d *= 2;
                if (d > 9) d -= 9;
            }
            sum += d;
            doubleDigit = !doubleDigit;
        }
        return sum % 10 == 0;
    }

    public static ValidationOutcome ValidatePersonalInfo(CheckoutPersonalInfo info)
    {
        ArgumentNullException.ThrowIfNull(info);
        var errors = new List<string>();

        if (string.IsNullOrWhiteSpace(info.FullName) || info.FullName.Trim().Length < 3)
            errors.Add("INVALID_FULL_NAME");
        if (string.IsNullOrWhiteSpace(info.PhoneVn) || !VnPhoneRegex().IsMatch(info.PhoneVn.Trim()))
            errors.Add("INVALID_VN_PHONE");
        if (string.IsNullOrWhiteSpace(info.Email) || !EmailRegex().IsMatch(info.Email.Trim()))
            errors.Add("INVALID_EMAIL");
        if (string.IsNullOrWhiteSpace(info.Province) || string.IsNullOrWhiteSpace(info.District) || string.IsNullOrWhiteSpace(info.StreetAddress) || info.StreetAddress.Trim().Length < 5)
            errors.Add("INCOMPLETE_ADDRESS");

        if (info.RequireVatInvoice)
        {
            if (string.IsNullOrWhiteSpace(info.CompanyName))
                errors.Add("MISSING_VAT_COMPANY");
            if (string.IsNullOrWhiteSpace(info.TaxCode) || !VnTaxCodeRegex().IsMatch(info.TaxCode.Trim()))
                errors.Add("INVALID_VN_TAX_CODE");
        }

        if (string.Equals(info.PaymentMethod, "CARD", StringComparison.OrdinalIgnoreCase) && !VerifyLuhn(info.CardNumber))
        {
            errors.Add("INVALID_CARD_LUHN");
        }

        return new ValidationOutcome(errors.Count == 0, errors);
    }
}
