import {
  UI_BREACH_RESOURCE_URI,
  UI_CONSENT_EDF_RESOURCE_URI,
} from "../../edge/src/mcp/uiResources.js";
import { type ToolName } from "./guardTypes.js";
import { EXTENDED_TOOL_CATALOG } from "./toolCatalogExtended.js";

export type JsonSchemaProperty = {
  readonly type: "string" | "boolean" | "integer" | "array";
  readonly description: string;
  readonly enum?: readonly string[];
  readonly items?: { readonly type: "string"; readonly enum?: readonly string[] };
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
};

export type ToolInputSchema = {
  readonly type: "object";
  readonly additionalProperties: false;
  readonly required: readonly string[];
  readonly properties: { readonly [key: string]: JsonSchemaProperty };
};

export type ToolAnnotations = {
  readonly title: string;
  readonly readOnlyHint: true;
  readonly destructiveHint: false;
  readonly idempotentHint: true;
  readonly openWorldHint: false;
};

export type ToolDefinition = {
  readonly name: ToolName;
  readonly title: string;
  readonly description: string;
  readonly annotations: ToolAnnotations;
  readonly inputSchema: ToolInputSchema;
  readonly _meta?: { readonly ui: { readonly resourceUri: string } };
};

const ro = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

export const TOOL_CATALOG: readonly ToolDefinition[] = [
  {
    name: "statute_evaluate_dpdp_obligations",
    title: "Evaluate DPDP 2025 Obligations",
    description:
      "Evaluate Indian DPDP Act 2023 & Rules 2025 (G.S.R. 846(E)) role obligations, 365-day log retention, enforcement countdowns, and INR penalty ceilings.",
    annotations: ro("Evaluate DPDP 2025 Obligations"),
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [
        "entity_role",
        "processing_scope",
        "as_of_iso_utc",
        "processes_children_data",
        "processes_person_with_disability",
        "data_volume_tier",
      ],
      properties: {
        entity_role: { type: "string", description: "Statutory entity classification under DPDP Act 2023.", enum: ["data_fiduciary", "significant_data_fiduciary", "consent_manager", "data_processor"] },
        processing_scope: { type: "string", description: "Domestic Indian vs. foreign extraterritorial processing scope.", enum: ["india_domestic", "foreign_extraterritorial"] },
        as_of_iso_utc: { type: "string", description: "Evaluation reference date/timestamp in ISO 8601 UTC." },
        processes_children_data: { type: "boolean", description: "Whether personal data of individuals under 18 is processed." },
        processes_person_with_disability: { type: "boolean", description: "Whether personal data of persons with disability is processed." },
        data_volume_tier: { type: "string", description: "Operational volume tier for SDF readiness assessment.", enum: ["startup", "midmarket", "enterprise"] },
        is_cloud_vps_vpn_dc_vasp: { type: "boolean", description: "Optional: Cloud/VPS/VPN/Data Centre/VASP subject to 5-year CERT-In KYC retention." },
      },
    },
  },
  {
    name: "statute_compute_breach_deadlines",
    title: "Compute CERT-In & DPDP Breach Deadlines",
    description:
      "Compute exact UTC and IST (+05:30) statutory breach notification deadlines across CERT-In 6-hour Directions and DPDP Rule 7(1)/(2) 72-hour reporting.",
    annotations: ro("Compute CERT-In & DPDP Breach Deadlines"),
    _meta: { ui: { resourceUri: UI_BREACH_RESOURCE_URI } },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [
        "incident_discovered_iso_utc",
        "involves_personal_data",
        "cert_in_reportable_category",
        "affected_principals_in_india",
      ],
      properties: {
        incident_discovered_iso_utc: { type: "string", description: "Incident discovery timestamp in ISO 8601 UTC." },
        involves_personal_data: { type: "boolean", description: "Whether the incident involves personal data." },
        cert_in_reportable_category: { type: "boolean", description: "Whether the incident falls under CERT-In 2022 Annexure-I." },
        affected_principals_in_india: { type: "boolean", description: "Whether affected Data Principals are located in India." },
        sectoral_regulators: { type: "array", description: "Optional Indian sectoral regulators (RBI, SEBI, IRDAI).", items: { type: "string", enum: ["RBI", "SEBI", "IRDAI"] } },
        client_sla_hours: { type: "integer", description: "Optional contractual client breach notification SLA (1-720h).", minimum: 1, maximum: 720 },
      },
    },
  },
  {
    name: "statute_validate_consent_notice",
    title: "Validate DPDP Consent Notice",
    description:
      "Validate DPDP Section 5 / Rule 3 standalone notice clarity, Eighth Schedule 22-language coverage, and Rule 10 verifiable parental consent.",
    annotations: ro("Validate DPDP Consent Notice"),
    _meta: { ui: { resourceUri: UI_CONSENT_EDF_RESOURCE_URI } },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [
        "itemized_personal_data_categories",
        "specific_purposes",
        "withdrawal_mechanism_as_easy_as_grant",
        "grievance_redressal_contact_present",
        "dpbi_complaint_right_disclosed",
        "languages_provided",
        "targets_under_18",
        "verifiable_parental_consent_flow",
        "bundled_with_unrelated_terms",
      ],
      properties: {
        itemized_personal_data_categories: { type: "array", description: "Itemized non-PII categories of personal data collected.", items: { type: "string" } },
        specific_purposes: { type: "array", description: "Specific processing purposes tied to collected categories.", items: { type: "string" } },
        withdrawal_mechanism_as_easy_as_grant: { type: "boolean", description: "Whether consent withdrawal matches grant ease." },
        grievance_redressal_contact_present: { type: "boolean", description: "Whether DPO/grievance contact details are present." },
        dpbi_complaint_right_disclosed: { type: "boolean", description: "Whether right to complain to DPBI is disclosed." },
        languages_provided: { type: "array", description: "Languages in which the notice is published.", items: { type: "string" } },
        targets_under_18: { type: "boolean", description: "Whether the service targets or processes data of minors under 18." },
        verifiable_parental_consent_flow: { type: "boolean", description: "Whether Rule 10 verifiable parental consent flow is enforced." },
        bundled_with_unrelated_terms: { type: "boolean", description: "Whether consent notice is bundled inside unrelated terms." },
        targets_person_with_disability: { type: "boolean", description: "Optional: whether data of a person with disability is processed (Rule 10(2))." },
        verifiable_lawful_guardian_consent_flow: { type: "boolean", description: "Optional: whether verifiable lawful guardian consent flow is enforced." },
      },
    },
  },
  {
    name: "statute_validate_export_edf_gst",
    title: "Validate Export EDF & GST LUT",
    description:
      "Validate Indian GST 18% vs. 0% IGST LUT (Form RFD-11) and FEMA 23(R)/2026-RB EDF/purpose-code (P0807/P0802) obligations for domestic and export invoices.",
    annotations: ro("Validate Export EDF & GST LUT"),
    _meta: { ui: { resourceUri: UI_CONSENT_EDF_RESOURCE_URI } },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [
        "supplier_country",
        "customer_country_iso2",
        "service_type",
        "currency",
        "amount_minor",
        "has_active_gst_lut_rfd11",
        "invoice_date_iso_utc",
      ],
      properties: {
        supplier_country: { type: "string", description: "Supplier country code (must be IN).", enum: ["IN"] },
        customer_country_iso2: { type: "string", description: "Customer 2-letter uppercase ISO 3166-1 alpha-2 country code.", pattern: "^[A-Z]{2}$" },
        service_type: { type: "string", description: "Digital or software service classification.", enum: ["saas_subscription", "offsite_software_export", "api_compute_pack", "consulting"] },
        currency: { type: "string", description: "Invoice settlement currency.", enum: ["INR", "USD", "EUR", "GBP"] },
        amount_minor: { type: "integer", description: "Net invoice amount in minor currency units (> 0).", minimum: 1 },
        has_active_gst_lut_rfd11: { type: "boolean", description: "Whether supplier holds an active Form GST RFD-11 LUT." },
        invoice_date_iso_utc: { type: "string", description: "Invoice date in ISO 8601 UTC." },
        sac_code: { type: "string", description: "Optional GST Service Accounting Code (defaults to 998315).", pattern: "^\\d{6}$" },
        exporter_entity_type: { type: "string", description: "Optional exporter type for FEMA 23(R)/(2)/2026-RB INR 10L deemed-EDF rule.", enum: ["non_individual", "resident_individual"] },
        inr_equivalent_minor: { type: "integer", description: "Optional INR equivalent in paise to verify the INR 10 lakh EDF threshold.", minimum: 1 },
      },
    },
  },
  ...EXTENDED_TOOL_CATALOG,
];

export function findToolDefinition(name: string): ToolDefinition | undefined {
  return TOOL_CATALOG.find((tool) => tool.name === name);
}
