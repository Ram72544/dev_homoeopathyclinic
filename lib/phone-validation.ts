/** Normalize and validate an Indian 10-digit mobile number (starts with 6-9, not all identical digits). */
export function normalizeIndianMobile(raw: string): string {
  let digits = raw.trim().replace(/[\s().-]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  const digits = normalizeIndianMobile(raw);
  if (!/^[6-9]\d{9}$/.test(digits)) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;
  return true;
}

export function isValidOptionalIndianMobile(raw: string | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === "not provided") return true;
  return isValidIndianMobile(trimmed);
}

export const INVALID_MOBILE_MESSAGE =
  "Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9";
