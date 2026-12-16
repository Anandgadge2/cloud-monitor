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
