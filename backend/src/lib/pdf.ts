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


export interface InstitutionalReportPdfInput {
  title: string;
  subtitle: string;
  generatedBy: string;
  filtersSummary?: string;
  columns: Array<{ label: string; width: number }>;
  rows: string[][];
}

export async function generateInstitutionalReportPdf(
  input: InstitutionalReportPdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Landscape A4 for tabular institutional reports
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;
  const ink = rgb(0.08, 0.04, 0.03);
  const accent = rgb(0.73, 0.28, 0.0);
  const slate = rgb(0.32, 0.36, 0.42);
  const border = rgb(0.82, 0.84, 0.87);
  const headerFill = rgb(0.95, 0.94, 0.92);

  const totalColWidth = input.columns.reduce((s, c) => s + c.width, 0) || 1;
  const colWidths = input.columns.map((c) => (c.width / totalColWidth) * contentWidth);

  const cleanText = (val: unknown, maxLen: number) =>
    String(val ?? '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);

  let pageNum = 0;
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 36;

  const drawHeader = () => {
    pageNum += 1;
    page.drawRectangle({
      x: marginX,
      y: pageHeight - 86,
      width: contentWidth,
      height: 50,
      color: ink,
    });
    page.drawRectangle({
      x: marginX,
      y: pageHeight - 89,
      width: contentWidth,
      height: 3,
      color: accent,
    });
    page.drawText('GOVERNMENT OF MAHARASHTRA  |  MAHAIT CLOUD PORTAL', {
      x: marginX + 12,
      y: pageHeight - 52,
      size: 7.5,
      font: fontBold,
      color: rgb(1, 0.65, 0.4),
    });
    page.drawText(cleanText(input.title, 76), {
      x: marginX + 12,
      y: pageHeight - 70,
      size: 13,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`Page ${pageNum}  |  Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, {
      x: pageWidth - marginX - 210,
      y: pageHeight - 52,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.85, 0.87, 0.9),
    });
    page.drawText(`By: ${cleanText(input.generatedBy, 38)}`, {
      x: pageWidth - marginX - 210,
      y: pageHeight - 68,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.85, 0.87, 0.9),
    });

    y = pageHeight - 104;
    page.drawText(cleanText(input.subtitle, 130), {
      x: marginX,
      y,
      size: 8.5,
      font: fontRegular,
      color: slate,
    });
    if (input.filtersSummary) {
      y -= 12;
      page.drawText(`Filters: ${cleanText(input.filtersSummary, 130)}`, {
        x: marginX,
        y,
        size: 7.5,
        font: fontRegular,
        color: slate,
      });
    }
    y -= 16;

    // Column Header Row
    page.drawRectangle({
      x: marginX,
      y: y - 14,
      width: contentWidth,
      height: 18,
      color: headerFill,
      borderColor: border,
      borderWidth: 0.5,
    });
    let cx = marginX + 6;
    input.columns.forEach((col, i) => {
      page.drawText(cleanText(col.label, 28), {
        x: cx,
        y: y - 8,
        size: 7.5,
        font: fontBold,
        color: ink,
      });
      cx += colWidths[i];
    });
    y -= 20;
  };

  drawHeader();

  if (input.rows.length === 0) {
    page.drawText('No matching records for the selected filters.', {
      x: marginX + 8,
      y: y - 12,
      size: 9,
      font: fontRegular,
      color: slate,
    });
  } else {
    input.rows.forEach((row, rIdx) => {
      if (y < 48) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        page.drawRectangle({
          x: marginX,
          y: y - 12,
          width: contentWidth,
          height: 16,
          color: rgb(0.985, 0.985, 0.982),
        });
      }
      let cx = marginX + 6;
      input.columns.forEach((_col, cIdx) => {
        const maxChars = Math.max(8, Math.floor((colWidths[cIdx] - 8) / 4.2));
        page.drawText(cleanText(row[cIdx] ?? '', maxChars), {
          x: cx,
          y: y - 7,
          size: 7.3,
          font: fontRegular,
          color: ink,
        });
        cx += colWidths[cIdx];
      });
      page.drawLine({
        start: { x: marginX, y: y - 12 },
        end: { x: pageWidth - marginX, y: y - 12 },
        thickness: 0.35,
        color: border,
      });
      y -= 16;
    });
  }

  return pdfDoc.save();
}
