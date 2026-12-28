"use client";

import React from "react";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatINR } from "@/lib/utils";
import type { InvoiceRecord } from "@/types/portal";

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function intToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  if (num < 0) return `Minus ${intToIndianWords(Math.abs(num))}`;

  const parts: string[] = [];
  let rem = num;

  if (rem >= 10000000) {
    parts.push(`${intToIndianWords(Math.floor(rem / 10000000))} Crore`);
    rem %= 10000000;
  }
  if (rem >= 100000) {
    parts.push(`${twoDigitsToWords(Math.floor(rem / 100000))} Lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    parts.push(`${twoDigitsToWords(Math.floor(rem / 1000))} Thousand`);
    rem %= 1000;
  }
  if (rem >= 100) {
    parts.push(`${ONES[Math.floor(rem / 100)]} Hundred`);
    rem %= 100;
  }
  if (rem > 0) {
    parts.push(twoDigitsToWords(rem));
  }
  return parts.join(" ");
}

function amountInWordsINR(value: Decimal): string {
  try {
    const abs = value.abs().toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const [intPart, fracPart] = abs.toFixed(2).split(".");
    const rupees = Number(intPart);
    const paise = Number(fracPart);
    if (!Number.isFinite(rupees) || rupees > Number.MAX_SAFE_INTEGER) {
      return formatINR(value);
    }
    const prefix = value.isNegative() ? "Minus " : "";
    const rupeeWords = `Rupees ${intToIndianWords(rupees)}`;
    const paiseWords =
      paise > 0 ? ` and ${twoDigitsToWords(paise)} Paise` : "";
    return `${prefix}${rupeeWords}${paiseWords} Only`;
  } catch {
    return formatINR(value);
  }
}

interface InvoiceDocumentProps {
  inv: InvoiceRecord;
  locale: "en" | "mr";
  demo?: boolean;
}

export function InvoiceDocument({
  inv,
  locale,
  demo = false,
}: InvoiceDocumentProps) {
  const mr = locale === "mr";

  const base = new Decimal(inv.baseAmount || 0);
  const gross = new Decimal(inv.grossAmount || 0);
  const gst =
    inv.gstAmount !== undefined && inv.gstAmount !== null && inv.gstAmount !== ""
      ? new Decimal(inv.gstAmount)
      : gross.gt(base)
        ? gross.minus(base)
        : new Decimal(0);
  const itTds = new Decimal(inv.itTdsAmount || 0);
  const gstTds = new Decimal(inv.gstTdsAmount || 0);
  const net = new Decimal(inv.netPayableToCsp || 0);

  const dept = inv.workOrder?.requisition?.department;
  const proj = inv.workOrder?.requisition?.project;
  const csp = inv.cloudProvider;
  const reqTitle = inv.workOrder?.requisition?.title;
  const reqNo = inv.workOrder?.requisition?.requisitionNo;
  const usageItems = inv.usage?.items ?? [];

  const billingPeriodLabel = `${formatDate(inv.billingPeriodStart, locale)} – ${formatDate(inv.billingPeriodEnd, locale)}`;

  return (
    <article className="invoice-paper mx-auto w-full max-w-[920px] overflow-hidden border shadow-[0_14px_45px_-16px_rgba(15,23,42,0.22)]">
      {/* Main document sheet tuned so the entire invoice fits visibly on a laptop screen */}
      <div className="px-5 sm:px-9 pb-4">
        {/* Top Row: Hanging Dark Brand Tab (left) + Bold INVOICE Wordmark (right) */}
        <div className="flex items-start justify-between gap-4">
          <div className="inv-band-dark flex w-[124px] shrink-0 flex-col items-center px-3 pt-3.5 pb-3 text-center">
            <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/80 text-[11px] font-black tracking-tight">
              MI
            </div>
            <p className="mt-1.5 text-[10px] font-bold tracking-wide leading-tight">
              {mr ? "MahaIT क्लाउड" : "MahaIT Cloud"}
            </p>
            <p className="text-[8px] uppercase tracking-[0.1em] opacity-80 leading-tight mt-0.5">
              {mr ? "महाराष्ट्र शासन" : "Govt. of Maharashtra"}
            </p>
          </div>

          <div className="pt-4 text-right">
            <h1 className="inv-ink text-2xl sm:text-[34px] font-extrabold tracking-[0.16em] leading-none uppercase">
              {mr ? "देयक" : "INVOICE"}
            </h1>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
              {demo && (
                <span className="rounded-[2px] border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                  {mr ? "नमुना" : "Sample"}
                </span>
              )}
              <StatusBadge status={inv.status} />
            </div>
          </div>
        </div>

        {/* Recipient (INVOICE TO) & Invoice Metadata / Settlement Details */}
        <div className="mt-4 grid sm:grid-cols-12 gap-6 text-xs">
          {/* Left Column: INVOICE TO + Contact/Tax Details */}
          <div className="sm:col-span-6 space-y-2.5">
            <div>
              <p className="inv-subtle text-[9px] font-bold uppercase tracking-[0.14em]">
                {mr ? "देयक प्राप्तकर्ता" : "INVOICE TO"}
              </p>
              <p className="inv-ink mt-0.5 text-base sm:text-lg font-bold leading-snug">
                {dept?.name ||
                  (mr ? "संबंधित शासकीय विभाग" : "Procuring Department")}
              </p>
              <p className="inv-subtle text-[11px] truncate">
                {[proj?.name || reqTitle, proj?.code, dept?.code]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
            </div>

            <div className="inv-rule border-t pt-2 text-[11px]">
              <p className="inv-ink font-semibold mb-1">
                {mr ? "कर व विभाग तपशील" : "Tax & Billing Details"}
              </p>
              <div className="grid grid-cols-[82px_1fr] gap-y-0.5">
                <span className="inv-subtle">GSTIN</span>
                <span className="inv-ink font-mono">
                  : {dept?.gstin || "—"}
                </span>
                <span className="inv-subtle">TAN</span>
                <span className="inv-ink font-mono">: {dept?.tan || "—"}</span>
                {(proj?.budgetHead || proj?.ddoCode) && (
                  <>
                    <span className="inv-subtle">
                      {mr ? "लेखाशीर्ष / DDO" : "Budget / DDO"}
                    </span>
                    <span className="inv-ink font-mono">
                      :{" "}
                      {[proj?.budgetHead, proj?.ddoCode]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Invoice No/Date/WO + Payment Method/Settlement */}
          <div className="sm:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px]">
            <div className="space-y-0.5">
              <p className="inv-subtle text-[9px] font-bold uppercase tracking-[0.14em] mb-1">
                {mr ? "देयक संदर्भ" : "INVOICE DETAILS"}
              </p>
              <div className="grid grid-cols-[72px_1fr] gap-y-0.5">
                <span className="inv-subtle">
                  {mr ? "देयक क्र." : "Invoice No"}
                </span>
                <span className="inv-ink font-mono font-semibold break-all">
                  : {inv.invoiceNo}
                </span>
                <span className="inv-subtle">
                  {mr ? "दिनांक" : "Date"}
                </span>
                <span className="inv-ink">
                  : {formatDate(inv.createdAt, locale)}
                </span>
                <span className="inv-subtle">
                  {mr ? "कार्यादेश" : "Work Order"}
                </span>
                <span className="inv-ink font-mono break-all">
                  : {inv.workOrder?.workOrderNo || "—"}
                </span>
                {reqNo && (
                  <>
                    <span className="inv-subtle">
                      {mr ? "मागणी क्र." : "Req. No"}
                    </span>
                    <span className="inv-ink font-mono">: {reqNo}</span>
                  </>
                )}
                <span className="inv-subtle">
                  {mr ? "कालावधी" : "Period"}
                </span>
                <span className="inv-ink whitespace-nowrap">
                  : {formatDate(inv.billingPeriodStart, locale)} →{" "}
                  {formatDate(inv.billingPeriodEnd, locale)}
                </span>
              </div>
            </div>

            <div className="sm:border-l sm:pl-4 inv-rule space-y-0.5">
              <p className="inv-subtle text-[9px] font-bold uppercase tracking-[0.14em] mb-1">
                {mr ? "निपटारा तपशील" : "SETTLEMENT"}
              </p>
              <div className="grid grid-cols-[64px_1fr] gap-y-0.5">
                <span className="inv-subtle">
                  {mr ? "सूचना क्र." : "Advice No"}
                </span>
                <span className="inv-ink font-mono break-all">
                  : {inv.adviceNo || (mr ? "प्रलंबित" : "Pending")}
                </span>
                <span className="inv-subtle">
                  {mr ? "टप्पा १" : "Leg 1 Ref"}
                </span>
                <span className="inv-ink font-mono break-all">
                  : {inv.deptPaymentRef || (mr ? "प्रलंबित" : "Pending")}
                </span>
                <span className="inv-subtle">
                  {mr ? "टप्पा २" : "Leg 2 UTR"}
                </span>
                <span className="inv-ink font-mono break-all">
                  :{" "}
                  {inv.mahaitDisbursementRef || (mr ? "प्रलंबित" : "Pending")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Service Line Items Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-xs">
            <thead>
              <tr className="inv-band-dark text-[10px] font-bold uppercase tracking-[0.09em]">
                <th className="w-12 py-2 px-3 text-center">#</th>
                <th className="py-2 px-3 text-left">
                  {mr ? "तपशील / सेवा SKU" : "DESCRIPTION"}
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap">
                  {mr ? "दर / संदर्भ" : "PRICE"}
                </th>
                <th className="w-20 py-2 px-3 text-center whitespace-nowrap">
                  {mr ? "प्रमाण" : "QTY"}
                </th>
                <th className="w-32 py-2 px-3 text-right whitespace-nowrap">
                  {mr ? "रक्कम" : "AMOUNT"}
                </th>
              </tr>
            </thead>
            <tbody>
              {usageItems.length > 0 ? (
                usageItems.map((item, idx) => (
                  <tr
                    key={`${item.skuCode}-${idx}`}
                    className={idx % 2 === 1 ? "inv-row-alt" : "inv-surface"}
                  >
                    <td className="inv-ink py-2 px-3 text-center font-mono text-[11px] tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </td>
                    <td className="inv-ink py-2 px-3">
                      <span className="font-semibold font-mono text-xs">
                        {item.skuCode}
                      </span>
                      <span className="inv-muted ml-2 text-[10px]">
                        {billingPeriodLabel}
                      </span>
                    </td>
                    <td className="inv-subtle py-2 px-3 text-right text-[11px]">
                      {mr ? "करारबद्ध दर" : "Contracted"}
                    </td>
                    <td className="inv-ink py-2 px-3 text-center font-mono text-[11px] tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="inv-ink py-2 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatINR(item.amount)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="inv-surface">
                  <td className="inv-ink py-2.5 px-3 text-center font-mono text-[11px] tabular-nums align-top">
                    01
                  </td>
                  <td className="inv-ink py-2.5 px-3 align-top">
                    <p className="font-semibold text-xs">
                      {mr
                        ? "क्लाउड पायाभूत सुविधा व संलग्न सेवा वापर"
                        : "Cloud Infrastructure & Platform Services"}
                    </p>
                    <p className="inv-subtle text-[11px] whitespace-nowrap">
                      {[reqTitle, billingPeriodLabel].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="inv-ink py-2.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap align-top">
                    {formatINR(base)}
                  </td>
                  <td className="inv-ink py-2.5 px-3 text-center font-mono text-xs tabular-nums align-top">
                    1
                  </td>
                  <td className="inv-ink py-2.5 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap align-top">
                    {formatINR(base)}
                  </td>
                </tr>
              )}
              {usageItems.length <= 1 && (
                <tr className="inv-row-alt">
                  <td colSpan={5} className="py-1.5 px-3 text-[10px] inv-subtle">
                    <span className="font-semibold inv-ink">
                      {mr ? "सेवा प्रदाता (CSP):" : "Service Provider (CSP):"}
                    </span>{" "}
                    {csp?.name || "—"}
                    {csp?.meityEmpanelmentNo
                      ? ` · MeitY: ${csp.meityEmpanelmentNo}`
                      : ""}
                    {csp?.gstin ? ` · GSTIN: ${csp.gstin}` : ""}
                    {csp?.pan ? ` · PAN: ${csp.pan}` : ""}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Totals Split Section: Net Payable (left) + Breakdown & Dark TOTAL bar (right) */}
        <div className="mt-4 grid sm:grid-cols-12 gap-6 items-start">
          {/* Left: Prominent Net Payable Summary */}
          <div className="sm:col-span-6 pt-1">
            <p className="inv-subtle text-[10px] font-bold uppercase tracking-[0.09em]">
              {mr ? "निव्वळ देय रक्कम (CSP कडे)" : "Net Payable to CSP"}
            </p>
            <p className="inv-ink mt-0.5 font-mono text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums">
              {formatINR(net)}
            </p>
            <div className="inv-accent-rule mt-2 w-40 border-b-2" />
            <p className="inv-subtle mt-1.5 text-[10.5px] leading-snug">
              {amountInWordsINR(net)}
            </p>
            <p className="inv-muted mt-1 text-[10.5px]">
              {mr ? "एकूण चलन (टप्पा १):" : "Gross Bill (Leg 1 Dept → MahaIT):"}{" "}
              <span className="inv-ink font-mono font-semibold">
                {formatINR(gross)}
              </span>
            </p>
          </div>

          {/* Right: Structured Tax & TDS Calculation */}
          <div className="sm:col-span-6 text-[11px]">
            <div className="space-y-1 px-2.5">
              <div className="flex items-center justify-between gap-4">
                <span className="inv-subtle font-medium">
                  {mr ? "मूळ वापर रक्कम" : "Sub Total (Base Usage)"}
                </span>
                <span className="inv-ink font-mono font-semibold tabular-nums whitespace-nowrap">
                  {formatINR(base)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inv-subtle font-medium">
                  {mr ? "GST (१८%)" : "GST (18%)"}
                </span>
                <span className="inv-ink font-mono font-semibold tabular-nums whitespace-nowrap">
                  {formatINR(gst)}
                </span>
              </div>
              <div className="inv-rule flex items-center justify-between gap-4 border-t pt-1">
                <span className="inv-ink font-bold">
                  {mr ? "एकूण (टप्पा १)" : "Gross Amount (Leg 1)"}
                </span>
                <span className="inv-ink font-mono font-bold tabular-nums whitespace-nowrap">
                  {formatINR(gross)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inv-deduct">
                  {mr ? "वजा: आयकर TDS (२%)" : "Less: IT TDS (2% of base)"}
                </span>
                <span className="inv-deduct font-mono tabular-nums whitespace-nowrap">
                  - {formatINR(itTds)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 pb-1">
                <span className="inv-deduct">
                  {mr ? "वजा: GST TDS (२%)" : "Less: GST TDS (2% of base)"}
                </span>
                <span className="inv-deduct font-mono tabular-nums whitespace-nowrap">
                  - {formatINR(gstTds)}
                </span>
              </div>
            </div>

            <div className="inv-band-dark mt-0.5 flex items-center justify-between gap-4 px-3.5 py-2 text-xs font-bold tracking-wide">
              <span className="uppercase">
                {mr ? "एकूण देय" : "TOTAL PAYABLE"}
              </span>
              <span className="font-mono text-sm tabular-nums whitespace-nowrap">
                {formatINR(net)}
              </span>
            </div>
          </div>
        </div>

        {/* Dispute Notice (if any) */}
        {inv.disputeReason && (
          <div className="mt-3 flex items-start gap-2 rounded-[2px] border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            <div>
              <span className="font-bold">
                {mr ? "आक्षेप कारण:" : "Hold / Dispute Reason:"}{" "}
              </span>
              <span>{inv.disputeReason}</span>
            </div>
          </div>
        )}

        {/* Terms & Conditions + Authorized Signatory Row */}
        <div className="mt-4 grid sm:grid-cols-12 gap-6 items-end">
          <div className="sm:col-span-7 space-y-1">
            <h2 className="inv-ink text-xs font-bold">
              {mr ? "अटी व वैधानिक नोंदी" : "Terms & Conditions"}
            </h2>
            <p className="inv-subtle text-[10px] leading-relaxed">
              {mr
                ? "१. विभाग एकूण रक्कम (मूळ + १८% GST) टप्पा १ म्हणून MahaIT कडे जमा करेल. २. टप्पा २ वितरणापूर्वी २% आयकर TDS व २% GST TDS वजा केला जातो. ३. हा पोर्टलवरील डिजिटल दस्तऐवज लेखापरीक्षणासाठी जतन करावा."
                : "1. Department remits Gross Amount (Base + 18% GST) to MahaIT under Leg 1. 2. Statutory 2% IT TDS (u/s 194C/194J) & 2% GST TDS (u/s 51) are retained prior to Leg 2 payout. 3. Portal record only — retain for CAG / State AG audit reconciliation."}
            </p>
          </div>

          <div className="sm:col-span-5 text-center sm:text-right">
            <div className="inline-flex flex-col items-center">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700 mb-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {mr ? "डिजिटल पोर्टल नोंद" : "Digitally Generated Record"}
                </span>
              </div>
              <div className="inv-accent-rule w-44 border-b" />
              <p className="inv-ink mt-1 text-[11px] font-bold">
                {mr ? "MahaIT वित्त व लेखा विभाग" : "MahaIT Finance & Accounts"}
              </p>
              <p className="inv-subtle text-[10px]">
                {mr ? "प्राधिकृत अधिकारी" : "Authorised Signatory"}
              </p>
            </div>
          </div>
        </div>

        {/* Footer Contact Strip */}
        <footer className="inv-rule mt-4 grid sm:grid-cols-3 gap-3 border-t pt-3 text-[10px]">
          <div className="flex items-center gap-2">
            <span className="inv-band-dark flex h-5 w-5 shrink-0 items-center justify-center rounded-full">
              <Phone className="h-2.5 w-2.5" />
            </span>
            <div className="min-w-0">
              <p className="inv-ink font-semibold truncate">
                {csp?.contactPhone || "—"}
              </p>
              <p className="inv-subtle truncate">
                {csp?.code ? `CSP Code: ${csp.code}` : "Empanelled CSP"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inv-band-dark flex h-5 w-5 shrink-0 items-center justify-center rounded-full">
              <MapPin className="h-2.5 w-2.5" />
            </span>
            <div className="min-w-0">
              <p className="inv-ink font-semibold truncate">
                {dept?.address || "Mantralaya, Mumbai"}
              </p>
              <p className="inv-subtle truncate">
                {dept?.name || "Government of Maharashtra"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inv-band-dark flex h-5 w-5 shrink-0 items-center justify-center rounded-full">
              <Mail className="h-2.5 w-2.5" />
            </span>
            <div className="min-w-0">
              <p className="inv-ink font-semibold truncate">
                {csp?.contactEmail || "billing@mahait.gov.in"}
              </p>
              <p className="inv-subtle font-mono truncate">
                {inv.workOrder?.workOrderNo || inv.invoiceNo}
              </p>
            </div>
          </div>
        </footer>
      </div>

      {/* Bottom Solid Dark Charcoal Bar */}
      <div className="inv-band-dark h-4 w-full" />
    </article>
  );
}
