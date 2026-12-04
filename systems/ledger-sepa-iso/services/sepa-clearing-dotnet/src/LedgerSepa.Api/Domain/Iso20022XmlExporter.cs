using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using LedgerSepa.Api.Models;

namespace LedgerSepa.Api.Domain;

public static class Iso20022XmlExporter
{
    public const string Pacs008Namespace = "urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08";
    public const string Camt053Namespace = "urn:iso:std:iso:20022:tech:xsd:camt.053.001.08";

    public static ExportIsoXmlResponse ExportBundle(ExportIsoXmlRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        IReadOnlyList<ClearPaymentRequest> payments = request.Payments ?? [];
        string nowIso = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture);
        string todayDate = DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        string msgId = string.IsNullOrWhiteSpace(request.MessageId)
            ? $"PACS008-TIPS-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : request.MessageId.Trim();
        string stmtId = string.IsNullOrWhiteSpace(request.StatementId)
            ? $"CAMT053-ECB-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : request.StatementId.Trim();

        decimal ctrlSum = Math.Round(payments.Sum(p => Math.Max(0m, p.AmountEur)), 2);
        string ownerIban = IbanBicValidator.NormalizeCode(request.AccountOwnerIban);
        string ownerBic = IbanBicValidator.NormalizeCode(request.AccountOwnerBic);

        XNamespace pns = Pacs008Namespace;
        var grpHdr = new XElement(pns + "GrpHdr",
            new XElement(pns + "MsgId", msgId),
            new XElement(pns + "CreDtTm", nowIso),
            new XElement(pns + "NbOfTxs", payments.Count.ToString(CultureInfo.InvariantCulture)),
            new XElement(pns + "CtrlSum", ctrlSum.ToString("F2", CultureInfo.InvariantCulture)),
            new XElement(pns + "SttlmInf",
                new XElement(pns + "SttlmMtd", "CLRG"),
                new XElement(pns + "ClrSys",
                    new XElement(pns + "Cd", "TGT")
                )
            )
        );

        var fiToFi = new XElement(pns + "FIToFICstmrCdtTrf", grpHdr);
        int idx = 1;
        foreach (ClearPaymentRequest p in payments)
        {
            string instrId = $"INSTR-{idx:D4}";
            string e2e = string.IsNullOrWhiteSpace(p.EndToEndId) ? $"E2E-SEPA-{idx:D4}" : p.EndToEndId.Trim();
            string txId = $"TX-TIPS-{idx:D4}";
            string dbtrIban = IbanBicValidator.NormalizeCode(p.DebtorIban);
            string cdtrIban = IbanBicValidator.NormalizeCode(p.CreditorIban);
            string dbtrBic = IbanBicValidator.NormalizeCode(p.DebtorBic);
            string cdtrBic = IbanBicValidator.NormalizeCode(p.CreditorBic);

            fiToFi.Add(new XElement(pns + "CdtTrfTxInf",
                new XElement(pns + "PmtId",
                    new XElement(pns + "InstrId", instrId),
                    new XElement(pns + "EndToEndId", e2e),
                    new XElement(pns + "TxId", txId)
                ),
                new XElement(pns + "PmtTpInf",
                    new XElement(pns + "SvcLvl", new XElement(pns + "Cd", "SEPA")),
                    new XElement(pns + "LclInstrm", new XElement(pns + "Cd", "INST"))
                ),
                new XElement(pns + "IntrBkSttlmAmt",
                    new XAttribute("Ccy", "EUR"),
                    Math.Round(p.AmountEur, 2).ToString("F2", CultureInfo.InvariantCulture)
                ),
                new XElement(pns + "IntrBkSttlmDt", todayDate),
                new XElement(pns + "ChrgBr", "SLEV"),
                new XElement(pns + "Dbtr",
                    new XElement(pns + "Nm", p.DebtorName.Trim())
                ),
                new XElement(pns + "DbtrAcct",
                    new XElement(pns + "Id", new XElement(pns + "IBAN", dbtrIban))
                ),
                new XElement(pns + "DbtrAgt",
                    new XElement(pns + "FinInstnId", new XElement(pns + "BICFI", dbtrBic))
                ),
                new XElement(pns + "CdtrAgt",
                    new XElement(pns + "FinInstnId", new XElement(pns + "BICFI", cdtrBic))
                ),
                new XElement(pns + "Cdtr",
                    new XElement(pns + "Nm", p.CreditorName.Trim())
                ),
                new XElement(pns + "CdtrAcct",
                    new XElement(pns + "Id", new XElement(pns + "IBAN", cdtrIban))
                ),
                new XElement(pns + "RmtInf",
                    new XElement(pns + "Ustrd", string.IsNullOrWhiteSpace(p.RemittanceInfo) ? "SEPA Instant Settlement" : p.RemittanceInfo.Trim())
                )
            ));
            idx++;
        }

        var pacsDoc = new XDocument(
            new XDeclaration("1.0", "UTF-8", null),
            new XElement(pns + "Document", fiToFi)
        );
        string pacsXml = SerializeXml(pacsDoc);

        // Compute camt.053 closing balance relative to owner account (inflows - outflows)
        decimal netDelta = 0m;
        var entries = new List<XElement>();
        XNamespace cns = Camt053Namespace;
        int entrySeq = 1;

        foreach (ClearPaymentRequest p in payments)
        {
            string dbtrIban = IbanBicValidator.NormalizeCode(p.DebtorIban);
            string cdtrIban = IbanBicValidator.NormalizeCode(p.CreditorIban);
            bool isCredit = string.Equals(cdtrIban, ownerIban, StringComparison.OrdinalIgnoreCase);
            bool isDebit = string.Equals(dbtrIban, ownerIban, StringComparison.OrdinalIgnoreCase);

            string indicator = isCredit && !isDebit ? "CRDT" : "DBIT";
            decimal amt = Math.Round(p.AmountEur, 2);
            netDelta += indicator == "CRDT" ? amt : -amt;

            entries.Add(new XElement(cns + "Ntry",
                new XElement(cns + "NtryRef", $"NTRY-{entrySeq:D4}"),
                new XElement(cns + "Amt", new XAttribute("Ccy", "EUR"), amt.ToString("F2", CultureInfo.InvariantCulture)),
                new XElement(cns + "CdtDbtInd", indicator),
                new XElement(cns + "Sts", new XElement(cns + "Cd", "BOOK")),
                new XElement(cns + "BookgDt", new XElement(cns + "Dt", todayDate)),
                new XElement(cns + "ValDt", new XElement(cns + "Dt", todayDate)),
                new XElement(cns + "BkTxCd",
                    new XElement(cns + "Domn",
                        new XElement(cns + "Cd", "PMNT"),
                        new XElement(cns + "Fmly",
                            new XElement(cns + "Cd", indicator == "CRDT" ? "RCDT" : "ICDT"),
                            new XElement(cns + "SubFmlyCd", "ESCT")
                        )
                    )
                ),
                new XElement(cns + "NtryDtls",
                    new XElement(cns + "TxDtls",
                        new XElement(cns + "Refs",
                            new XElement(cns + "EndToEndId", string.IsNullOrWhiteSpace(p.EndToEndId) ? $"E2E-SEPA-{entrySeq:D4}" : p.EndToEndId.Trim())
                        ),
                        new XElement(cns + "RmtInf",
                            new XElement(cns + "Ustrd", string.IsNullOrWhiteSpace(p.RemittanceInfo) ? "SEPA Instant Settlement" : p.RemittanceInfo.Trim())
                        )
                    )
                )
            ));
            entrySeq++;
        }

        decimal opening = Math.Round(request.OpeningBalanceEur, 2);
        decimal closing = Math.Round(opening + netDelta, 2);

        var stmtElem = new XElement(cns + "Stmt",
            new XElement(cns + "Id", stmtId),
            new XElement(cns + "ElctrncSeqNb", "1"),
            new XElement(cns + "CreDtTm", nowIso),
            new XElement(cns + "Acct",
                new XElement(cns + "Id", new XElement(cns + "IBAN", ownerIban)),
                new XElement(cns + "Ccy", "EUR"),
                new XElement(cns + "Svcr",
                    new XElement(cns + "FinInstnId", new XElement(cns + "BICFI", ownerBic))
                )
            ),
            new XElement(cns + "Bal",
                new XElement(cns + "Tp", new XElement(cns + "CdOrPrtry", new XElement(cns + "Cd", "OPBD"))),
                new XElement(cns + "Amt", new XAttribute("Ccy", "EUR"), Math.Abs(opening).ToString("F2", CultureInfo.InvariantCulture)),
                new XElement(cns + "CdtDbtInd", opening >= 0m ? "CRDT" : "DBIT"),
                new XElement(cns + "Dt", new XElement(cns + "Dt", todayDate))
            ),
            new XElement(cns + "Bal",
                new XElement(cns + "Tp", new XElement(cns + "CdOrPrtry", new XElement(cns + "Cd", "CLBD"))),
                new XElement(cns + "Amt", new XAttribute("Ccy", "EUR"), Math.Abs(closing).ToString("F2", CultureInfo.InvariantCulture)),
                new XElement(cns + "CdtDbtInd", closing >= 0m ? "CRDT" : "DBIT"),
                new XElement(cns + "Dt", new XElement(cns + "Dt", todayDate))
            )
        );
        foreach (XElement ntry in entries) stmtElem.Add(ntry);

        var camtDoc = new XDocument(
            new XDeclaration("1.0", "UTF-8", null),
            new XElement(cns + "Document",
                new XElement(cns + "BkToCstmrStmt",
                    new XElement(cns + "GrpHdr",
                        new XElement(cns + "MsgId", stmtId),
                        new XElement(cns + "CreDtTm", nowIso)
                    ),
                    stmtElem
                )
            )
        );
        string camtXml = SerializeXml(camtDoc);

        byte[] hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(pacsXml));
        string shaHex = Convert.ToHexStringLower(hashBytes);

        return new ExportIsoXmlResponse(
            msgId,
            stmtId,
            Pacs008Namespace,
            Camt053Namespace,
            payments.Count,
            ctrlSum,
            opening,
            closing,
            pacsXml,
            camtXml,
            shaHex,
            nowIso
        );
    }

    private static string SerializeXml(XDocument doc)
    {
        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.Append(doc.Root?.ToString(SaveOptions.None));
        return sb.ToString();
    }
}
