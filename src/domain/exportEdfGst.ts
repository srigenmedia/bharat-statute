import {
  type ExportEdfGstInput,
  type ExportEdfGstResult,
  type StatuteEnvelope,
  makeCitation,
  wrapEnvelope,
} from "./types.js";

const FEMA_EDF_EFFECTIVE_DATE = "2026-10-01";
const DEFAULT_SAC_CODE = "998315";

function parseInvoiceDate(isoUtc: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(isoUtc.trim());
  if (!match) {
    throw new Error(`Invalid invoice_date_iso_utc: ${isoUtc}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Calendar invoice date out of range: ${isoUtc}`);
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function validateExportEdfGst(
  input: ExportEdfGstInput,
): StatuteEnvelope<ExportEdfGstResult> {
  if (input.supplier_country !== "IN") {
    throw new Error(`supplier_country must be "IN", got: ${input.supplier_country}`);
  }
  if (!/^[A-Z]{2}$/.test(input.customer_country_iso2)) {
    throw new Error(`customer_country_iso2 must be 2-letter uppercase ISO2`);
  }
  if (!Number.isInteger(input.amount_minor) || input.amount_minor <= 0) {
    throw new Error(`amount_minor must be a positive integer`);
  }

  const invoiceDate = parseInvoiceDate(input.invoice_date_iso_utc);
  const sacCode = (input.sac_code ?? DEFAULT_SAC_CODE).trim() || DEFAULT_SAC_CODE;
  const softexRetired = invoiceDate >= FEMA_EDF_EFFECTIVE_DATE;

  if (input.customer_country_iso2 === "IN") {
    const taxMinor = Math.round((input.amount_minor * 18) / 100);
    const result: ExportEdfGstResult = {
      supplier_country: "IN",
      customer_country_iso2: "IN",
      supply_classification: "DOMESTIC_TAXABLE",
      gst_treatment: "IGST_OR_CGST_SGST_18_PERCENT",
      gst_rate_percent: 18,
      currency: input.currency,
      net_amount_minor: input.amount_minor,
      tax_minor: taxMinor,
      total_minor: input.amount_minor + taxMinor,
      sac_code: sacCode,
      softex_retired: softexRetired,
      export_filing_form: "NONE_DOMESTIC",
      purpose_code: null,
      bank_ad_fira_checklist: [
        "Issue GST tax invoice with supplier & recipient GSTIN (where B2B registered) under SAC " + sacCode,
        "Charge 18% GST (9% CGST + 9% SGST intra-state or 18% IGST inter-state)",
        "No FEMA Export Declaration Form (EDF) or FIRA required for domestic supply",
      ],
    };
    return wrapEnvelope(
      [
        makeCitation("CGST / IGST Act, 2017", "Section 9 & SAC 998315 (18% SaaS/IT Services)"),
      ],
      result,
    );
  }

  const zeroRatedLut = input.has_active_gst_lut_rfd11 && input.currency !== "INR";
  const gstRate: 0 | 18 = zeroRatedLut ? 0 : 18;
  const taxMinor = zeroRatedLut ? 0 : Math.round((input.amount_minor * 18) / 100);
  const purposeCode: "P0807" | "P0802" =
    input.service_type === "offsite_software_export" ? "P0807" : "P0802";
  const exportFilingForm: "EDF" | "SOFTEX_OR_PRE_EDF" = softexRetired
    ? "EDF"
    : "SOFTEX_OR_PRE_EDF";

  const checklist: string[] = [
    softexRetired
      ? `File consolidated/invoice-level Export Declaration Form (EDF) under FEMA 23(R)/2026-RB (SOFTEX retired effective ${FEMA_EDF_EFFECTIVE_DATE})`
      : `Legacy pre-2026-10-01 regime: file SOFTEX via STPI/Non-STP portal where applicable (EDF transition effective ${FEMA_EDF_EFFECTIVE_DATE})`,
    `Tag inward remittance with RBI Purpose Code ${purposeCode} (${input.service_type === "offsite_software_export" ? "Off-site software exports" : "Software consultancy / SaaS / API implementation"})`,
    "Obtain electronic FIRA / e-FIRC from Authorized Dealer (AD Category-I) Bank matching invoice number & convertible FX currency",
    zeroRatedLut
      ? "Endorse tax invoice: 'SUPPLY MEANT FOR EXPORT UNDER BOND OR LETTER OF UNDERTAKING (FORM GST RFD-11) WITHOUT PAYMENT OF INTEGRATED TAX'"
      : "Charge 18% IGST on export invoice and claim refund under Section 16(3)(b) IGST Act (or renew Form GST RFD-11 LUT & settle in convertible foreign exchange)",
    "Realize and repatriate full export proceeds within statutory FEMA timeline via AD Bank",
  ];

  const result: ExportEdfGstResult = {
    supplier_country: "IN",
    customer_country_iso2: input.customer_country_iso2,
    supply_classification: "EXPORT_OF_SERVICES",
    gst_treatment: zeroRatedLut
      ? "ZERO_RATED_IGST_LUT_RFD11"
      : "IGST_WITH_REFUND_CLAIM_REQUIRED",
    gst_rate_percent: gstRate,
    currency: input.currency,
    net_amount_minor: input.amount_minor,
    tax_minor: taxMinor,
    total_minor: input.amount_minor + taxMinor,
    sac_code: sacCode,
    softex_retired: softexRetired,
    export_filing_form: exportFilingForm,
    purpose_code: purposeCode,
    bank_ad_fira_checklist: checklist,
  };

  return wrapEnvelope(
    [
      makeCitation("IGST Act, 2017 & CGST Rules", "Section 2(6), Section 16(3) & Rule 96A (Form GST RFD-11 LUT)"),
      makeCitation("FEMA Notification No. FEMA 23(R)/2026-RB", "Export Declaration Form (EDF) effective 2026-10-01; Purpose Codes P0802 / P0807"),
    ],
    result,
  );
}
