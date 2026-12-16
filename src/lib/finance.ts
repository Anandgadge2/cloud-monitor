import Decimal from 'decimal.js';

// Configure Decimal.js for financial precision
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = Decimal.Value;

export function toDecimal(value: DecimalInput): Decimal {
  if (value instanceof Decimal) {
    return value;
  }
  if (typeof value === 'object' && value !== null && 'toString' in value) {
    return new Decimal(String(value));
  }
  return new Decimal(value);
}

export function round2(value: DecimalInput): Decimal {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function formatMoney(value: DecimalInput): string {
  return round2(value).toFixed(2);
}

/**
 * Project available budget = sanctionedBudget - utilizedBudget
 */
export function calcAvailableBudget(
  sanctionedBudget: DecimalInput,
  utilizedBudget: DecimalInput
): Decimal {
  return round2(toDecimal(sanctionedBudget).sub(toDecimal(utilizedBudget)));
}

export interface RequisitionLineItemInput {
  skuCode: string;
  serviceName: string;
  quantity: number | string;
  unitRate: DecimalInput;
}

export interface ComputedRequisitionLineItem {
  skuCode: string;
  serviceName: string;
  quantity: number;
  unitRate: string;
  monthlySubtotal: string;
}

export interface RequisitionFinancials {
  lineItems: ComputedRequisitionLineItem[];
  estimatedMonthlyCost: string;
  durationMonths: number;
  totalEstimatedCost: string;
  gstAmount: string;
  grandTotal: string;
}

/**
 * Requisition total = estimatedMonthly * durationMonths
 * GST = 18% on totalEstimatedCost (rounded HALF_UP to 2 decimal places)
 */
export function calcRequisitionFinancials(
  items: RequisitionLineItemInput[],
  durationMonths: number,
  gstRatePercent: DecimalInput = '18.00'
): RequisitionFinancials {
  let monthlySum = new Decimal(0);

  const computedItems: ComputedRequisitionLineItem[] = items.map((item) => {
    const qty = toDecimal(item.quantity);
    const rate = round2(item.unitRate);
    const subtotal = round2(qty.mul(rate));
    monthlySum = monthlySum.add(subtotal);

    return {
      skuCode: item.skuCode,
      serviceName: item.serviceName,
      quantity: Number(item.quantity),
      unitRate: rate.toFixed(2),
      monthlySubtotal: subtotal.toFixed(2),
    };
  });

  const estimatedMonthly = round2(monthlySum);
  const totalEstimated = round2(estimatedMonthly.mul(durationMonths));
  const gstFraction = toDecimal(gstRatePercent).div(100);
  const gstAmount = round2(totalEstimated.mul(gstFraction));
  const grandTotal = round2(totalEstimated.add(gstAmount));

  return {
    lineItems: computedItems,
    estimatedMonthlyCost: estimatedMonthly.toFixed(2),
    durationMonths,
    totalEstimatedCost: totalEstimated.toFixed(2),
    gstAmount: gstAmount.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
}

export interface InvoiceFinancials {
  baseAmount: string;
  gstAmount: string;
  grossAmount: string;
  itTdsAmount: string;
  gstTdsAmount: string;
  totalTdsDeducted: string;
  netPayableToCsp: string;
}

/**
 * Leg 2 TDS calculation:
 * - 18% GST on baseAmount
 * - 2% Income Tax TDS on baseAmount
 * - 2% GST TDS on baseAmount
 * - netPayableToCsp = baseAmount + gstAmount - tdsDeducted
 * All rounded to 2 decimal places with Decimal.ROUND_HALF_UP.
 */
export function calcInvoiceFinancials(
  baseAmountInput: DecimalInput,
  gstRatePercent: DecimalInput = '18.00'
): InvoiceFinancials {
  const baseAmount = round2(baseAmountInput);
  const gstFraction = toDecimal(gstRatePercent).div(100);
  const gstAmount = round2(baseAmount.mul(gstFraction));
  const grossAmount = round2(baseAmount.add(gstAmount));

  const itTdsAmount = round2(baseAmount.mul('0.02'));
  const gstTdsAmount = round2(baseAmount.mul('0.02'));
  const totalTdsDeducted = round2(itTdsAmount.add(gstTdsAmount));
  const netPayableToCsp = round2(baseAmount.add(gstAmount).sub(totalTdsDeducted));

  return {
    baseAmount: baseAmount.toFixed(2),
    gstAmount: gstAmount.toFixed(2),
    grossAmount: grossAmount.toFixed(2),
    itTdsAmount: itTdsAmount.toFixed(2),
    gstTdsAmount: gstTdsAmount.toFixed(2),
    totalTdsDeducted: totalTdsDeducted.toFixed(2),
    netPayableToCsp: netPayableToCsp.toFixed(2),
  };
}
