import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface WorkOrderPdfInput {
  workOrderNo: string;
  requisitionNo: string;
  issuedAt: Date;
  validFrom: Date;
  validTo: Date;
  departmentName: string;
  departmentCode: string;
  departmentGstin?: string | null;
  projectName: string;
  projectCode: string;
  cspName: string;
  cspCode: string;
  meityEmpanelmentNo: string;
  cspGstin?: string | null;
  title: string;
  durationMonths: number;
  sanctionedAmount: string;
  gstAmount: string;
  totalContractValue: string;
  lineItems: Array<{
    skuCode: string;
    serviceName: string;
    quantity: number;
    unitRate: string;
    monthlySubtotal: string;
  }>;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function generateWorkOrderPdf(
  input: WorkOrderPdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const navy = rgb(0.06, 0.16, 0.36);
  const slate = rgb(0.25, 0.3, 0.38);
  const dark = rgb(0.1, 0.1, 0.12);
  const borderGray = rgb(0.82, 0.85, 0.9);
  const bgTint = rgb(0.95, 0.97, 1.0);

  let y = height - 48;

  // Header Banner
  page.drawRectangle({
    x: 40,
    y: y - 58,
    width: width - 80,
    height: 68,
    color: navy,
  });

  page.drawText('GOVERNMENT OF MAHARASHTRA', {
    x: 56,
    y: y - 14,
    size: 10,
    font: fontBold,
    color: rgb(0.85, 0.9, 1),
  });
  page.drawText('Maharashtra Information Technology Corporation (MahaIT)', {
    x: 56,
    y: y - 32,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText('UNIFIED CLOUD SERVICES WORK ORDER', {
    x: 56,
    y: y - 49,
    size: 10,
    font: fontRegular,
    color: rgb(0.9, 0.94, 1),
  });

  y -= 82;

  // Work Order Metadata Box
  page.drawRectangle({
    x: 40,
    y: y - 56,
    width: width - 80,
    height: 60,
    color: bgTint,
    borderColor: borderGray,
    borderWidth: 1,
  });

  page.drawText(`Work Order No: ${input.workOrderNo}`, {
    x: 52,
    y: y - 14,
    size: 11,
    font: fontBold,
    color: navy,
  });
  page.drawText(`Requisition Ref: ${input.requisitionNo}`, {
    x: 320,
    y: y - 14,
    size: 10,
    font: fontRegular,
    color: dark,
  });
  page.drawText(`Issued Date: ${formatDate(input.issuedAt)}`, {
    x: 52,
    y: y - 32,
    size: 10,
    font: fontRegular,
    color: dark,
  });
  page.drawText(
    `Validity: ${formatDate(input.validFrom)} to ${formatDate(input.validTo)} (${input.durationMonths} months)`,
    {
      x: 320,
      y: y - 32,
      size: 10,
      font: fontRegular,
      color: dark,
    }
  );
  page.drawText(`Subject: ${input.title.slice(0, 78)}`, {
    x: 52,
    y: y - 48,
    size: 9.5,
    font: fontBold,
    color: slate,
  });

  y -= 78;

  // Department & Project + CSP Details
  const drawSectionHeader = (label: string, yPos: number) => {
    page.drawText(label, {
      x: 40,
      y: yPos,
      size: 10.5,
      font: fontBold,
      color: navy,
    });
    page.drawLine({
      start: { x: 40, y: yPos - 4 },
      end: { x: width - 40, y: yPos - 4 },
      thickness: 0.75,
      color: borderGray,
    });
  };

  drawSectionHeader('1. PROCURING DEPARTMENT & PROJECT', y);
  y -= 18;
  page.drawText(`Department: ${input.departmentName} (${input.departmentCode})`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 14;
  page.drawText(
    `Project: ${input.projectName} (${input.projectCode})   |   Dept GSTIN: ${input.departmentGstin || 'N/A'}`,
    {
      x: 40,
      y,
      size: 9.5,
      font: fontRegular,
      color: dark,
    }
  );

  y -= 26;
  drawSectionHeader('2. EMPANELLED CLOUD SERVICE PROVIDER (CSP)', y);
  y -= 18;
  page.drawText(`Provider: ${input.cspName} (${input.cspCode})`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 14;
  page.drawText(
    `MeitY Empanelment No: ${input.meityEmpanelmentNo}   |   CSP GSTIN: ${input.cspGstin || 'N/A'}`,
    {
      x: 40,
      y,
      size: 9.5,
      font: fontRegular,
      color: dark,
    }
  );

  y -= 26;
  drawSectionHeader('3. SANCTIONED BILL OF QUANTITIES (MONTHLY RECURRING)', y);
  y -= 18;

  // Table header
  page.drawRectangle({
    x: 40,
    y: y - 4,
    width: width - 80,
    height: 18,
    color: bgTint,
  });
  page.drawText('SKU Code', { x: 46, y, size: 8.5, font: fontBold, color: navy });
  page.drawText('Service Description', { x: 150, y, size: 8.5, font: fontBold, color: navy });
  page.drawText('Qty', { x: 375, y, size: 8.5, font: fontBold, color: navy });
  page.drawText('Unit Rate', { x: 415, y, size: 8.5, font: fontBold, color: navy });
  page.drawText('Monthly (INR)', { x: 485, y, size: 8.5, font: fontBold, color: navy });

  y -= 18;
  const maxItems = Math.min(input.lineItems.length, 10);
  for (let i = 0; i < maxItems; i++) {
    const item = input.lineItems[i];
    page.drawText(item.skuCode.slice(0, 18), {
      x: 46,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    page.drawText(item.serviceName.slice(0, 40), {
      x: 150,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    page.drawText(String(item.quantity), {
      x: 378,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    page.drawText(item.unitRate, {
      x: 415,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    page.drawText(item.monthlySubtotal, {
      x: 485,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    y -= 15;
  }

  y -= 12;
  drawSectionHeader('4. FINANCIAL SANCTION SUMMARY (INR)', y);
  y -= 18;
  page.drawText(`Sanctioned Base Value (${input.durationMonths} months): INR ${input.sanctionedAmount}`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 14;
  page.drawText(`Applicable GST (18%): INR ${input.gstAmount}`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 16;
  page.drawText(`Total Sanctioned Contract Value: INR ${input.totalContractValue}`, {
    x: 40,
    y,
    size: 11,
    font: fontBold,
    color: navy,
  });

  y -= 28;
  drawSectionHeader('5. STANDARD TERMS & CONDITIONS (MAHAIT / GOVT. OF MAHARASHTRA)', y);
  y -= 16;
  const terms = [
    '1. Services must adhere to MeitY Cloud Empanelment SLA (>= 99.95% uptime) and CERT-In security guidelines.',
    '2. All data residency must remain strictly within India Tier-III/IV MeitY-accredited data centers.',
    '3. Invoices shall be raised monthly against this Work Order via the MahaIT Unified Cloud Portal.',
    '4. Two-Leg Settlement: Leg 1 remittance by Department to MahaIT; Leg 2 disbursement by MahaIT to CSP.',
    '5. Statutory deductions (2% Income Tax TDS u/s 194C/194J & 2% GST TDS u/s 51) apply on base invoice value.',
  ];
  for (const term of terms) {
    page.drawText(term, {
      x: 40,
      y,
      size: 8.2,
      font: fontRegular,
      color: slate,
    });
    y -= 13;
  }

  // Footer
  page.drawLine({
    start: { x: 40, y: 60 },
    end: { x: width - 40, y: 60 },
    thickness: 0.5,
    color: borderGray,
  });
  page.drawText(
    'This is a digitally generated Work Order from the MahaIT Unified Cloud Services Management & Payment Portal.',
    {
      x: 40,
      y: 44,
      size: 8,
      font: fontRegular,
      color: slate,
    }
  );

  return pdfDoc.save();
}

export interface PaymentAdvicePdfInput {
  adviceNo: string;
  invoiceNo: string;
  workOrderNo: string;
  departmentName: string;
  departmentCode: string;
  departmentGstin?: string | null;
  projectName: string;
  projectCode: string;
  cspName: string;
  cspCode: string;
  meityEmpanelmentNo: string;
  cspGstin?: string | null;
  billingPeriodStart: Date;
  billingPeriodEnd: Date;
  baseAmount: string;
  gstAmount: string;
  grossAmount: string;
  itTdsAmount: string;
  gstTdsAmount: string;
  netPayableToCsp: string;
  status: string;
  deptPaymentRef?: string | null;
  deptPaidAmount?: string | null;
  deptPaidAt?: Date | null;
  mahaitDisbursementRef?: string | null;
  mahaitDisbursedAmount?: string | null;
  mahaitDisbursedAt?: Date | null;
  disputeReason?: string | null;
}

export async function generatePaymentAdvicePdf(
  input: PaymentAdvicePdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const navy = rgb(0.06, 0.16, 0.36);
  const slate = rgb(0.25, 0.3, 0.38);
  const dark = rgb(0.1, 0.1, 0.12);
  const borderGray = rgb(0.82, 0.85, 0.9);
  const bgTint = rgb(0.95, 0.97, 1.0);
  const emerald = rgb(0.04, 0.42, 0.28);

  let y = height - 48;

  // Header Banner
  page.drawRectangle({
    x: 40,
    y: y - 58,
    width: width - 80,
    height: 68,
    color: navy,
  });

  page.drawText('GOVERNMENT OF MAHARASHTRA', {
    x: 56,
    y: y - 14,
    size: 10,
    font: fontBold,
    color: rgb(0.85, 0.9, 1),
  });
  page.drawText('Maharashtra Information Technology Corporation (MahaIT)', {
    x: 56,
    y: y - 32,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText('PAYMENT ADVICE & TWO-LEG SETTLEMENT STATEMENT', {
    x: 56,
    y: y - 49,
    size: 10,
    font: fontRegular,
    color: rgb(0.9, 0.94, 1),
  });

  y -= 82;

  // Metadata Box
  page.drawRectangle({
    x: 40,
    y: y - 56,
    width: width - 80,
    height: 60,
    color: bgTint,
    borderColor: borderGray,
    borderWidth: 1,
  });

  page.drawText(`Advice No: ${input.adviceNo}`, {
    x: 52,
    y: y - 14,
    size: 11,
    font: fontBold,
    color: navy,
  });
  page.drawText(`Invoice No: ${input.invoiceNo}`, {
    x: 320,
    y: y - 14,
    size: 10,
    font: fontBold,
    color: dark,
  });
  page.drawText(`Work Order No: ${input.workOrderNo}`, {
    x: 52,
    y: y - 32,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  page.drawText(
    `Billing Period: ${formatDate(input.billingPeriodStart)} to ${formatDate(input.billingPeriodEnd)}`,
    {
      x: 320,
      y: y - 32,
      size: 9.5,
      font: fontRegular,
      color: dark,
    }
  );
  page.drawText(`Ledger Status: ${input.status}`, {
    x: 52,
    y: y - 48,
    size: 9.5,
    font: fontBold,
    color: slate,
  });

  y -= 78;

  const drawSectionHeader = (label: string, yPos: number) => {
    page.drawText(label, {
      x: 40,
      y: yPos,
      size: 10.5,
      font: fontBold,
      color: navy,
    });
    page.drawLine({
      start: { x: 40, y: yPos - 4 },
      end: { x: width - 40, y: yPos - 4 },
      thickness: 0.75,
      color: borderGray,
    });
  };

  drawSectionHeader('1. PROCURING DEPARTMENT & PROJECT', y);
  y -= 18;
  page.drawText(`Department: ${input.departmentName} (${input.departmentCode})`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 14;
  page.drawText(
    `Project: ${input.projectName} (${input.projectCode})   |   Dept GSTIN: ${input.departmentGstin || 'N/A'}`,
    {
      x: 40,
      y,
      size: 9.5,
      font: fontRegular,
      color: dark,
    }
  );

  y -= 26;
  drawSectionHeader('2. EMPANELLED CLOUD SERVICE PROVIDER (CSP)', y);
  y -= 18;
  page.drawText(`Provider: ${input.cspName} (${input.cspCode})`, {
    x: 40,
    y,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  y -= 14;
  page.drawText(
    `MeitY Empanelment No: ${input.meityEmpanelmentNo}   |   CSP GSTIN: ${input.cspGstin || 'N/A'}`,
    {
      x: 40,
      y,
      size: 9.5,
      font: fontRegular,
      color: dark,
    }
  );

  y -= 28;
  drawSectionHeader('3. STATUTORY BREAKDOWN & TWO-LEG SETTLEMENT (INR)', y);
  y -= 18;

  const drawRow = (
    label: string,
    value: string,
    options?: { bold?: boolean; highlight?: boolean; color?: ReturnType<typeof rgb> }
  ) => {
    if (options?.highlight) {
      page.drawRectangle({
        x: 40,
        y: y - 4,
        width: width - 80,
        height: 18,
        color: bgTint,
      });
    }
    const font = options?.bold ? fontBold : fontRegular;
    const textColor = options?.color ?? dark;
    page.drawText(label, { x: 48, y, size: 9.5, font, color: textColor });
    page.drawText(value, { x: 410, y, size: 9.5, font, color: textColor });
    y -= 19;
  };

  drawRow('Base Cloud Usage Amount', `INR ${input.baseAmount}`);
  drawRow('GST (18% of Base Amount)', `INR ${input.gstAmount}`);
  drawRow(
    'Gross Invoice Amount (Leg 1: Dept -> MahaIT)',
    `INR ${input.grossAmount}`,
    { bold: true, highlight: true, color: navy }
  );
  drawRow('Less: Income Tax TDS (2% of Base u/s 194C/194J)', `- INR ${input.itTdsAmount}`);
  drawRow('Less: GST TDS (2% of Base u/s 51)', `- INR ${input.gstTdsAmount}`);
  drawRow(
    'Net Payable to CSP (Leg 2: MahaIT -> CSP)',
    `INR ${input.netPayableToCsp}`,
    { bold: true, highlight: true, color: emerald }
  );

  y -= 14;
  drawSectionHeader('4. SETTLEMENT TRACKING & UTR REFERENCES', y);
  y -= 18;

  const leg1Status = input.deptPaymentRef ? 'PAID' : 'PENDING';
  page.drawText(`Leg 1 (Department -> MahaIT): ${leg1Status}`, {
    x: 40,
    y,
    size: 9.5,
    font: fontBold,
    color: input.deptPaymentRef ? emerald : slate,
  });
  y -= 14;
  page.drawText(
    `UTR / Ref: ${input.deptPaymentRef || 'Pending'}   |   Amount: ${input.deptPaidAmount ? `INR ${input.deptPaidAmount}` : 'N/A'}   |   Date: ${input.deptPaidAt ? formatDate(input.deptPaidAt) : 'N/A'}`,
    {
      x: 40,
      y,
      size: 9,
      font: fontRegular,
      color: dark,
    }
  );

  y -= 24;
  const leg2Status = input.mahaitDisbursementRef
    ? 'PAID'
    : input.status === 'DISPUTED'
      ? 'ON HOLD / DISPUTED'
      : 'PENDING';
  page.drawText(`Leg 2 (MahaIT -> CSP): ${leg2Status}`, {
    x: 40,
    y,
    size: 9.5,
    font: fontBold,
    color: input.mahaitDisbursementRef ? emerald : slate,
  });
  y -= 14;
  page.drawText(
    `UTR / Ref: ${input.mahaitDisbursementRef || 'Pending'}   |   Amount: ${input.mahaitDisbursedAmount ? `INR ${input.mahaitDisbursedAmount}` : 'N/A'}   |   Date: ${input.mahaitDisbursedAt ? formatDate(input.mahaitDisbursedAt) : 'N/A'}`,
    {
      x: 40,
      y,
      size: 9,
      font: fontRegular,
      color: dark,
    }
  );

  if (input.disputeReason) {
    y -= 22;
    page.drawText(`Hold / Dispute Reason: ${input.disputeReason.slice(0, 120)}`, {
      x: 40,
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.68, 0.12, 0.12),
    });
  }

  y -= 32;
  drawSectionHeader('5. AUDIT & COMPLIANCE NOTES', y);
  y -= 16;
  const notes = [
    '1. This Payment Advice authorizes Leg 1 remittance from the Department to MahaIT for the verified billing period.',
    '2. Statutory TDS deductions (2% IT TDS and 2% GST TDS on base value) are retained by MahaIT prior to Leg 2 payout.',
    '3. Retain this document for CAG / State AG audit reconciliation against the referenced Work Order and Invoice.',
  ];
  for (const note of notes) {
    page.drawText(note, {
      x: 40,
      y,
      size: 8.2,
      font: fontRegular,
      color: slate,
    });
    y -= 13;
  }

  // Footer
  page.drawLine({
    start: { x: 40, y: 60 },
    end: { x: width - 40, y: 60 },
    thickness: 0.5,
    color: borderGray,
  });
  page.drawText(
    'This is a digitally generated Payment Advice from the MahaIT Unified Cloud Services Management & Payment Portal.',
    {
      x: 40,
      y: 44,
      size: 8,
      font: fontRegular,
      color: slate,
    }
  );

  return pdfDoc.save();
}
