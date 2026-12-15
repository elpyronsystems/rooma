import type { CancellationPolicy } from "../api/types";

export const POLICY_LABEL: Record<CancellationPolicy, string> = {
  flexible: "Flexible",
  moderate: "Moderate",
  strict: "Strict",
};

export const POLICY_TEXT: Record<CancellationPolicy, string> = {
  flexible: "Full refund if you cancel at least 1 day before check-in. No refund after that.",
  moderate: "Full refund at least 5 days before check-in, half refund at least 1 day before, none after that.",
  strict: "Half refund if you cancel at least 7 days before check-in. No refund after that.",
};
