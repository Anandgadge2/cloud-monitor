// Client-side input sanitizers (keystroke/paste guards) and statutory format validators.

export const PATTERNS = {
  // Indian GSTIN: 2 digits state + 5 letters + 4 digits + 1 letter + 1 entity + Z + 1 checksum (15 chars)
  GSTIN: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  // Indian TAN: 4 letters + 5 digits + 1 letter (10 chars)
  TAN: /^[A-Z]{4}[0-9]{5}[A-Z]$/,
  // Indian PAN: 5 letters + 4 digits + 1 letter (10 chars)
  PAN: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  // Email
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  // Indian phone: 10 digits (mobile 6-9xxxxxxxxx) or +91 / STD landline (10-15 digits)
  PHONE: /^(?:\+91[\-\s]?)?[6-9]\d{9}$|^(?:\+91[\-\s]?|0)?\d{2,4}[\-\s]?\d{6,8}$/,
  // Positive monetary decimal (up to 2 decimal places)
  MONEY: /^\d+(\.\d{1,2})?$/,
  // Short organization/budget/DDO/invoice codes
  CODE: /^[A-Z0-9][A-Z0-9\-_/]{1,49}$/,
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

export const sanitizePan = (value: string) => sanitizeAlnumUpper(value, 10);
export const sanitizeTan = (value: string) => sanitizeAlnumUpper(value, 10);
export const sanitizeGstin = (value: string) => sanitizeAlnumUpper(value, 15);

/** Uppercase code characters (A-Z, 0-9, -, _, /) without spaces. */
export function sanitizeCode(value: string, maxLen = 50): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\-_/]/g, "")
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

export function validateGstin(value: string): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return null;
  if (v.length !== 15) return "GSTIN must be exactly 15 characters (e.g. 27ABCDE1234F1Z5).";
  if (!PATTERNS.GSTIN.test(v)) {
    return "Invalid GSTIN format. Expected 2-digit state code + 10-char PAN + entity + Z + check digit.";
  }
  return null;
}

export function validatePan(value: string): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return null;
  if (v.length !== 10) return "PAN must be exactly 10 characters (e.g. ABCDE1234F).";
  if (!PATTERNS.PAN.test(v)) {
    return "Invalid PAN format. Expected 5 letters + 4 digits + 1 letter (e.g. ABCDE1234F).";
  }
  return null;
}

export function validateTan(value: string): string | null {
  const v = value.trim().toUpperCase();
  if (!v) return null;
  if (v.length !== 10) return "TAN must be exactly 10 characters (e.g. MUMD12345A).";
  if (!PATTERNS.TAN.test(v)) {
    return "Invalid TAN format. Expected 4 letters + 5 digits + 1 letter (e.g. MUMD12345A).";
  }
  return null;
}

export function validateEmail(value: string, required = false): string | null {
  const v = value.trim();
  if (!v) return required ? "Email address is required." : null;
  if (!PATTERNS.EMAIL.test(v)) return "Enter a valid email address (e.g. officer@mahait.gov.in).";
  return null;
}

export function validatePhone(value: string, required = false): string | null {
  const v = value.trim();
  if (!v) return required ? "Phone number is required." : null;
  const digits = v.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13 || !PATTERNS.PHONE.test(v)) {
    return "Enter a valid 10-digit mobile or Indian landline number.";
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

export function validateFutureDate(value: string, label = "Date"): string | null {
  if (!value) return `${label} is required.`;
  const parsed = new Date(value + "T23:59:59Z");
  if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
    return `${label} must be a future date.`;
  }
  return null;
}
