// Client-side input sanitizers (keystroke/paste guards) and statutory format validators.

export const PATTERNS = {
  // Indian GSTIN: 2 digits state (01-38/97/99) + 5 letters + 4 digits + 1 letter + 1 entity + Z + 1 checksum (15 chars)
  GSTIN: /^(?:0[1-9]|[12]\d|3[0-8]|9[79])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  // Indian TAN: 4 letters + 5 digits + 1 letter (10 chars)
  TAN: /^[A-Z]{4}[0-9]{5}[A-Z]$/,
  // Indian PAN: 5 letters + 4 digits + 1 letter (10 chars)
  PAN: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  // Email (strict basic structure, no consecutive dots, valid TLD >= 2 chars)
  EMAIL: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/,
  // Indian mobile (after stripping spaces/hyphens): optional +91/0 + 10 digits starting with 6-9
  PHONE_MOBILE_COMPACT: /^(?:\+91|0)?[6-9]\d{9}$/,
  // Indian STD landline (after stripping spaces/hyphens): +91/0 + 10 national digits
  PHONE_LANDLINE_COMPACT: /^(?:\+91|0)[1-9]\d{9}$/,
  // Positive monetary decimal (up to 2 decimal places)
  MONEY: /^\d+(\.\d{1,2})?$/,
  // Short organization/budget/DDO/invoice codes
  CODE: /^[A-Z0-9][A-Z0-9\-_/]{1,49}$/,
  // Role code in UPPER_SNAKE_CASE
  ROLE_CODE: /^[A-Z][A-Z0-9_]{2,49}$/,
  // ISO 3-letter currency code
  CURRENCY: /^[A-Z]{3}$/,
};

/** Allow only digits and at most one decimal point with up to `decimals` places. */
export function sanitizeDecimal(value: string, decimals = 2, maxIntDigits = 12): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) {
    return cleaned.slice(0, maxIntDigits);
  }
  const intPart = cleaned.slice(0, dotIdx).slice(0, maxIntDigits);
  const decPart = cleaned
    .slice(dotIdx + 1)
    .replace(/\./g, "")
    .slice(0, decimals);
  return `${intPart}.${decPart}`;
}

/** Allow only whole-number digits (0-9). */
export function sanitizeInteger(value: string, maxDigits = 6): string {
  return value.replace(/\D/g, "").slice(0, maxDigits);
}

/** Uppercase alphanumeric only, capped to `maxLen`. Used for PAN (10), TAN (10), GSTIN (15). */
export function sanitizeAlnumUpper(value: string, maxLen: number): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, maxLen);
}

function sanitizeByMask(value: string, mask: RegExp[]): string {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let out = "";
  for (let i = 0; i < raw.length && out.length < mask.length; i++) {
    const ch = raw[i];
    if (mask[out.length].test(ch)) {
      out += ch;
    }
  }
  return out;
}

const PAN_MASK: RegExp[] = [
  /[A-Z]/, /[A-Z]/, /[A-Z]/, /[A-Z]/, /[A-Z]/,
  /[0-9]/, /[0-9]/, /[0-9]/, /[0-9]/,
  /[A-Z]/,
];

const TAN_MASK: RegExp[] = [
  /[A-Z]/, /[A-Z]/, /[A-Z]/, /[A-Z]/,
  /[0-9]/, /[0-9]/, /[0-9]/, /[0-9]/, /[0-9]/,
  /[A-Z]/,
];

const GSTIN_MASK: RegExp[] = [
  /[0-9]/, /[0-9]/,
  /[A-Z]/, /[A-Z]/, /[A-Z]/, /[A-Z]/, /[A-Z]/,
  /[0-9]/, /[0-9]/, /[0-9]/, /[0-9]/,
  /[A-Z]/,
  /[1-9A-Z]/,
  /Z/,
  /[0-9A-Z]/,
];

export const sanitizePan = (value: string) => sanitizeByMask(value, PAN_MASK);
export const sanitizeTan = (value: string) => sanitizeByMask(value, TAN_MASK);
export const sanitizeGstin = (value: string) => sanitizeByMask(value, GSTIN_MASK);

/** Uppercase code characters (A-Z, 0-9, -, _, /) without spaces. */
export function sanitizeCode(value: string, maxLen = 50): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\-_/]/g, "")
    .slice(0, maxLen);
}

/** Uppercase snake case characters (A-Z, 0-9, _) without spaces. */
export function sanitizeRoleCode(value: string, maxLen = 50): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "")
    .slice(0, maxLen);
}

/** Uppercase letters only (e.g. currency code INR). */
export function sanitizeCurrency(value: string, maxLen = 3): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, maxLen);
}

/** Allow only digits, optional leading +, hyphens, and spaces for phone numbers. */
export function sanitizePhone(value: string, maxLen = 16): string {
  const cleaned = value.replace(/[^0-9+\-\s]/g, "");
  const hasPlus = cleaned.startsWith("+");
  const rest = cleaned.replace(/\+/g, "");
  return (hasPlus ? "+" + rest : rest).slice(0, maxLen);
}

/** Reference/UTR/Invoice numbers: alphanumeric + - / _ */
export function sanitizeRef(value: string, maxLen = 100): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\-_/]/g, "")
    .slice(0, maxLen);
}

export function validateGstin(value: string, required = false): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return required ? "GSTIN is required." : null;
  if (v.length !== 15) {
    return "GSTIN must be exactly 15 characters (e.g. 27ABCDE1234F1Z5).";
  }
  if (!PATTERNS.GSTIN.test(v)) {
    return "Invalid GSTIN format. Expected 2-digit state code + 10-char PAN + entity + Z + check digit (e.g. 27ABCDE1234F1Z5).";
  }
  return null;
}

export function validatePan(value: string, required = false): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return required ? "PAN is required." : null;
  if (v.length !== 10) {
    return "PAN must be exactly 10 characters (e.g. ABCDE1234F).";
  }
  if (!PATTERNS.PAN.test(v)) {
    return "Invalid PAN format. Expected 5 letters + 4 digits + 1 letter (e.g. ABCDE1234F).";
  }
  return null;
}

export function validateGstinMatchesPan(gstin: string, pan: string): string | null {
  const g = gstin.trim().toUpperCase();
  const p = pan.trim().toUpperCase();
  if (!g || !p) return null;
  if (validateGstin(g) || validatePan(p)) return null;
  if (g.slice(2, 12) !== p) {
    return `GSTIN PAN segment (${g.slice(2, 12)}) must match the entered PAN (${p}).`;
  }
  return null;
}

export function validateTan(value: string, required = false): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return required ? "TAN is required." : null;
  if (v.length !== 10) {
    return "TAN must be exactly 10 characters (e.g. MUMD12345A).";
  }
  if (!PATTERNS.TAN.test(v)) {
    return "Invalid TAN format. Expected 4 letters + 5 digits + 1 letter (e.g. MUMD12345A).";
  }
  return null;
}

export function validateEmail(value: string, required = false): string | null {
  const v = value.trim();
  if (!v) return required ? "Email address is required." : null;
  if (v.length > 254 || v.includes("..") || !PATTERNS.EMAIL.test(v)) {
    return "Enter a valid email address (e.g. officer@mahait.gov.in).";
  }
  return null;
}

export function validatePhone(value: string, required = false): string | null {
  const v = value.trim();
  if (!v) return required ? "Phone number is required." : null;
  if (!/^\+?[0-9\-\s]+$/.test(v)) {
    return "Phone number can only contain digits, spaces, hyphens, and an optional leading +.";
  }
  const compact = v.replace(/[\s\-]/g, "");
  const digits = compact.replace(/\D/g, "");
  const national = compact.startsWith("+91")
    ? compact.slice(3)
    : compact.startsWith("0")
      ? compact.slice(1)
      : compact;
  if (/^(\d)\1+$/.test(national)) {
    return "Enter a valid Indian phone number.";
  }
  if (
    digits.length < 10 ||
    digits.length > 12 ||
    (!PATTERNS.PHONE_MOBILE_COMPACT.test(compact) &&
      !PATTERNS.PHONE_LANDLINE_COMPACT.test(compact))
  ) {
    return "Enter a valid 10-digit Indian mobile (6–9) or STD landline (e.g. +91 98200 11223 or 022-22021100).";
  }
  return null;
}

export function validateCode(
  value: string,
  opts: { required?: boolean; label?: string; minLen?: number; maxLen?: number } = {},
): string | null {
  const { required = true, label = "Code", minLen = 2, maxLen = 50 } = opts;
  const v = value.trim().toUpperCase();
  if (!v) return required ? `${label} is required.` : null;
  if (v.length < minLen || v.length > maxLen) {
    return `${label} must be between ${minLen} and ${maxLen} characters.`;
  }
  if (!PATTERNS.CODE.test(v)) {
    return `${label} must start with a letter/digit and use only A–Z, 0–9, -, _, or /.`;
  }
  return null;
}

export function validateRoleCode(value: string, required = true): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return required ? "Role code is required." : null;
  if (!PATTERNS.ROLE_CODE.test(v)) {
    return "Role code must be 3–50 characters in UPPER_SNAKE_CASE starting with a letter (e.g. AGRI_DEPT_AUDITOR).";
  }
  return null;
}

export function validateText(
  value: string,
  opts: { required?: boolean; label?: string; minLen?: number; maxLen?: number } = {},
): string | null {
  const { required = false, label = "Field", minLen = 2, maxLen = 200 } = opts;
  const v = value.trim();
  if (!v) return required ? `${label} is required.` : null;
  if (v.length < minLen) {
    return `${label} must be at least ${minLen} characters.`;
  }
  if (v.length > maxLen) {
    return `${label} must be at most ${maxLen} characters.`;
  }
  return null;
}

export function validateMoney(
  value: string,
  opts: { required?: boolean; allowZero?: boolean; label?: string } = {},
): string | null {
  const { required = false, allowZero = false, label = "Amount" } = opts;
  const v = value.trim();
  if (!v) return required ? `${label} is required.` : null;
  if (!PATTERNS.MONEY.test(v)) {
    return `${label} must be a valid number with up to 2 decimal places.`;
  }
  const num = Number(v);
  if (!allowZero && num <= 0) {
    return `${label} must be greater than zero.`;
  }
  return null;
}

export function validatePercent(
  value: string,
  opts: { required?: boolean; label?: string; max?: number } = {},
): string | null {
  const { required = true, label = "GST %", max = 100 } = opts;
  const v = value.trim();
  if (!v) return required ? `${label} is required.` : null;
  if (!PATTERNS.MONEY.test(v)) {
    return `${label} must be a valid number with up to 2 decimal places.`;
  }
  const num = Number(v);
  if (num < 0 || num > max) {
    return `${label} must be between 0 and ${max}.`;
  }
  return null;
}

export function validateCurrency(value: string, required = true): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return required ? "Currency is required." : null;
  if (!PATTERNS.CURRENCY.test(v)) {
    return "Currency must be a 3-letter ISO code (e.g. INR).";
  }
  return null;
}

export function validateFutureDate(
  value: string,
  label = "Date",
  required = true,
): string | null {
  if (!value) return required ? `${label} is required.` : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `Enter a valid ${label.toLowerCase()} (YYYY-MM-DD).`;
  }
  const parsed = new Date(value + "T23:59:59Z");
  if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
    return `${label} must be a future date.`;
  }
  return null;
}

export function validateDate(
  value: string,
  label = "Date",
  required = true,
): string | null {
  if (!value) return required ? `${label} is required.` : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `Enter a valid ${label.toLowerCase()} (YYYY-MM-DD).`;
  }
  const parsed = new Date(value + "T00:00:00Z");
  if (Number.isNaN(parsed.getTime())) {
    return `Enter a valid ${label.toLowerCase()}.`;
  }
  return null;
}

export function validateHttpsOrUploadUrl(
  value: string,
  required = false,
): string | null {
  const v = value.trim();
  if (!v) return required ? "Document URL is required." : null;
  if (v.startsWith("/api/upload/")) {
    return /^\/api\/upload\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
      ? null
      : "Invalid uploaded document reference.";
  }
  try {
    const parsed = new URL(v);
    if (parsed.protocol !== "https:") {
      return "Fallback document URL must start with https://";
    }
    return null;
  } catch {
    return "Enter a valid HTTPS URL (e.g. https://example.gov.in/doc.pdf).";
  }
}

export function firstError(
  errors: Record<string, string | null | undefined>,
): string | null {
  for (const val of Object.values(errors)) {
    if (val) return val;
  }
  return null;
}

export function inputErrorClass(hasError: boolean, base: string): string {
  return hasError
    ? `${base} border-rose-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20`
    : `${base} border-slate-300 focus:border-[#0f295c] focus:outline-none focus:ring-2 focus:ring-[#0f295c]/20`;
}
