"use client";

import React from "react";
import { Check, AlertTriangle, Clock } from "lucide-react";
import type { PaymentLedgerStatus, RequisitionStatus } from "@/types/portal";

interface Step {
  label: string;
  labelMr: string;
}

const REQ_STEPS: Step[] = [
  { label: "Dept Review", labelMr: "विभागीय पुनरावलोकन" },
  { label: "MahaIT Tech & Rate Check", labelMr: "MahaIT तांत्रिक व दर तपासणी" },
  { label: "Dept Sanction", labelMr: "विभागीय मंजुरी" },
  { label: "Work Order", labelMr: "कार्यादेश" },
];

const INV_STEPS: Step[] = [
  { label: "Submitted", labelMr: "सादर" },
  { label: "Receipt OK", labelMr: "सेवा पुष्टी" },
  { label: "Rates OK", labelMr: "दर तपासणी" },
  { label: "Approved", labelMr: "पेमेंट मंजूर" },
  { label: "Leg 1 Paid", labelMr: "टप्पा १ भरणा" },
  { label: "Leg 2 Settled", labelMr: "टप्पा २ वितरण" },
];

function getReqInfo(status: RequisitionStatus, mr: boolean) {
  switch (status) {
    case "DRAFT":
      return {
        index: 0,
        next: mr
          ? "पुढील पाऊल: नोडल अधिकाऱ्याने विभागीय पुनरावलोकनासाठी सादर करावे"
          : "Next: Nodal officer submits requisition for Dept Review",
      };
    case "SUBMITTED_TO_APPROVING_AUTH":
      return {
        index: 0,
        next: mr
          ? "प्रतीक्षेत: विभागीय पुनरावलोकन व मंजुरी (Dept Approving Authority)"
          : "Waiting on: Dept Review & approval (Dept Approving Authority)",
      };
    case "DEPT_APPROVED":
      return {
        index: 1,
        next: mr
          ? "प्रतीक्षेत: MahaIT तांत्रिक व दर तपासणी"
          : "Waiting on: MahaIT Tech & Rate Check (technical scrutiny & CSP recommendation)",
      };
    case "MAHAIT_SCRUTINY":
      return {
        index: 1,
        warn: true,
        next: mr
          ? "स्पष्टीकरण हवे: नोडल अधिकाऱ्याने उत्तर देऊन पुन्हा सादर करावे"
          : "Action needed: Clarification requested — Dept must reply & resubmit",
      };
    case "RECOMMENDED_TO_CSP":
      return {
        index: 1,
        next: mr
          ? "प्रतीक्षेत: शिफारस केलेले CSP दरपत्रक (Quotation) सादर करतील"
          : "Waiting on: MahaIT Tech & Rate Check — CSP(s) submitting quotation",
      };
    case "QUOTATION_SUBMITTED":
      return {
        index: 2,
        next: mr
          ? "प्रतीक्षेत: विभाग कोटेशन तपासून स्वीकारेल व मंजुरी देईल"
          : "Waiting on: Dept Sanction — review & accept preferred CSP quotation",
      };
    case "QUOTATION_ACCEPTED":
      return {
        index: 2,
        next: mr
          ? "तयार: विभागीय मंजुरी पूर्ण करून कार्यादेश (Work Order) जारी करा"
          : "Ready: Dept Sanction complete — issue Work Order PDF & lock budget",
      };
    case "TECH_APPROVED":
    case "FINANCE_SANCTIONED":
      return {
        index: 2,
        next: mr
          ? "प्रतीक्षेत: अंतिम विभागीय मंजुरी व कार्यादेश जारी करणे"
          : "Waiting on: Dept Sanction to issue Work Order PDF & lock budget",
      };
    case "WORK_ORDER_ISSUED":
      return {
        index: 4,
        done: true,
        next: mr
          ? "पूर्ण: कार्यादेश जारी झाला व बजेट लॉक झाले (आता वापर व देयक सादर करा)"
          : "Complete: Work Order PDF issued & budget locked — ready for usage & invoice",
      };
    case "REJECTED":
      return {
        index: 1,
        rejected: true,
        next: mr ? "नाकारलेले: विनंती बंद झाली आहे" : "Closed: Requisition was rejected",
      };
  }
}

function getInvInfo(status: PaymentLedgerStatus, mr: boolean) {
  switch (status) {
    case "INVOICE_SUBMITTED":
      return {
        index: 1,
        next: mr
          ? "प्रतीक्षेत: नोडल अधिकारी सेवा प्राप्त झाल्याची पुष्टी करेल"
          : "Waiting on: Dept Nodal Officer (Confirm service receipt)",
      };
    case "DELIVERY_CONFIRMED":
      return {
        index: 2,
        next: mr
          ? "प्रतीक्षेत: MahaIT परीक्षक दर व वापर तपासेल"
          : "Waiting on: MahaIT Technical Reviewer (Verify rates against usage)",
      };
    case "MATCHED":
      return {
        index: 3,
        next: mr
          ? "प्रतीक्षेत: विभाग मान्यता अधिकारी पेमेंट मंजूर करेल"
          : "Waiting on: Dept Approving Authority (Approve for payment)",
      };
    case "APPROVED_FOR_PAYMENT":
      return {
        index: 4,
        next: mr
          ? "प्रतीक्षेत: विभाग MahaIT कडे टप्पा १ (Gross) रक्कम पाठवून UTR नोंदवेल"
          : "Waiting on: Department to transfer Gross amount to MahaIT & record Leg 1 UTR",
      };
    case "DEPT_PAID_TO_MAHAIT":
      return {
        index: 5,
        next: mr
          ? "प्रतीक्षेत: MahaIT वित्त विभाग ४% TDS वजा करून CSP ला टप्पा २ रक्कम देईल"
          : "Waiting on: MahaIT Finance to deduct 4% TDS & record Leg 2 UTR to CSP",
      };
    case "MAHAIT_DISBURSED_TO_CSP":
      return {
        index: 6,
        done: true,
        next: mr
          ? "पूर्ण: दोन्ही टप्पे पूर्ण होऊन CSP ला निधी वितरित झाला आहे"
          : "Settled: Both Leg 1 & Leg 2 payments are complete",
      };
    case "DISPUTED":
      return {
        index: 1,
        warn: true,
        next: mr
          ? "आक्षेप: CSP ने दुरुस्त चलन/पुराव्यासह पुन्हा सादर करावे"
          : "Disputed: CSP must attach corrected invoice evidence & resubmit",
      };
  }
}

function StepBar({
  steps,
  activeIndex,
  done,
  warn,
  rejected,
  nextText,
  mr,
}: {
  steps: Step[];
  activeIndex: number;
  done?: boolean;
  warn?: boolean;
  rejected?: boolean;
  nextText: string;
  mr: boolean;
}) {
  return (
    <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {steps.map((step, i) => {
          const isCompleted = done || i < activeIndex;
          const isCurrent = !done && i === activeIndex;
          return (
            <React.Fragment key={step.label}>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                    isCompleted
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                        ? rejected
                          ? "bg-rose-600 text-white"
                          : warn
                            ? "bg-amber-500 text-white"
                            : "bg-[#b94700] text-white ring-4 ring-orange-100"
                        : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isCompleted ? <Check className="w-3 h-3" /> : i + 1}
                </span>
                <span
                  className={`text-[11px] font-semibold whitespace-nowrap ${
                    isCompleted
                      ? "text-emerald-800"
                      : isCurrent
                        ? rejected
                          ? "text-rose-700"
                          : warn
                            ? "text-amber-800"
                            : "text-[#190e09]"
                        : "text-slate-400"
                  }`}
                >
                  {mr ? step.labelMr : step.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`h-0.5 flex-1 min-w-[14px] rounded-full ${
                    isCompleted ? "bg-emerald-500" : "bg-slate-200"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      <div
        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
          done
            ? "bg-emerald-100/70 text-emerald-900"
            : rejected
              ? "bg-rose-100/80 text-rose-800"
              : warn
                ? "bg-amber-100/80 text-amber-900"
                : "bg-orange-100/70 text-[#7c2d12]"
        }`}
      >
        {warn || rejected ? (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        ) : done ? (
          <Check className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Clock className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{nextText}</span>
      </div>
    </div>
  );
}

export function RequisitionStepper({
  status,
  locale,
}: {
  status: RequisitionStatus;
  locale: string;
}) {
  const mr = locale === "mr";
  const info = getReqInfo(status, mr);
  return (
    <StepBar
      steps={REQ_STEPS}
      activeIndex={info.index}
      done={info.done}
      warn={info.warn}
      rejected={info.rejected}
      nextText={info.next}
      mr={mr}
    />
  );
}

export function InvoiceStepper({
  status,
  locale,
}: {
  status: PaymentLedgerStatus;
  locale: string;
}) {
  const mr = locale === "mr";
  const info = getInvInfo(status, mr);
  return (
    <StepBar
      steps={INV_STEPS}
      activeIndex={info.index}
      done={info.done}
      warn={info.warn}
      nextText={info.next}
      mr={mr}
    />
  );
}
