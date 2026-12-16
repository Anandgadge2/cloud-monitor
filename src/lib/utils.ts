import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import Decimal from "decimal.js";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(value: string | number | Decimal | null | undefined): string {
  if (value === null || value === undefined || value === "") return "₹0.00";
  try {
    const dec = new Decimal(value.toString());
    const num = dec.toNumber();
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return "₹0.00";
  }
}

export function formatDate(date: string | Date | null | undefined, locale: "en" | "mr" = "en"): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: string | Date | null | undefined, locale: "en" | "mr" = "en"): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function daysSince(date: string | Date | null | undefined): number {
  if (!date) return 0;
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return 0;
  const diffMs = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function computeInvoicePreview(baseAmountInput: string | number) {
  try {
    const base = new Decimal(baseAmountInput || 0);
    if (base.lte(0)) {
      return {
        baseAmount: "0.00",
        gstAmount: "0.00",
        grossAmount: "0.00",
        itTdsAmount: "0.00",
        gstTdsAmount: "0.00",
        netPayableToCsp: "0.00",
      };
    }
    const gstAmount = base.mul("0.18").toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const grossAmount = base.plus(gstAmount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const itTdsAmount = base.mul("0.02").toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const gstTdsAmount = base.mul("0.02").toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const netPayableToCsp = grossAmount
      .minus(itTdsAmount)
      .minus(gstTdsAmount)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    return {
      baseAmount: base.toFixed(2),
      gstAmount: gstAmount.toFixed(2),
      grossAmount: grossAmount.toFixed(2),
      itTdsAmount: itTdsAmount.toFixed(2),
      gstTdsAmount: gstTdsAmount.toFixed(2),
      netPayableToCsp: netPayableToCsp.toFixed(2),
    };
  } catch {
    return {
      baseAmount: "0.00",
      gstAmount: "0.00",
      grossAmount: "0.00",
      itTdsAmount: "0.00",
      gstTdsAmount: "0.00",
      netPayableToCsp: "0.00",
    };
  }
}
