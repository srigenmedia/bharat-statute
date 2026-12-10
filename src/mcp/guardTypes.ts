export type ToolName =
  | "statute_evaluate_dpdp_obligations"
  | "statute_compute_breach_deadlines"
  | "statute_validate_consent_notice"
  | "statute_validate_export_edf_gst"
  | "statute_evaluate_ai_lifecycle"
  | "statute_dpdp_prelaunch_check";

export type GuardFaultCode = "ARG-01" | "ARG-02" | "ARG-03" | "PII-01";
export type GuardErrorCode = "INVALID_ARGUMENTS" | "PII_DETECTED";

export type GuardFailure = {
  readonly ok: false;
  readonly error_code: GuardErrorCode;
  readonly fault_code: GuardFaultCode;
  readonly message: string;
};

export type GuardSuccess<T> = {
  readonly ok: true;
  readonly value: T;
};

export type GuardOutcome<T> = GuardSuccess<T> | GuardFailure;
