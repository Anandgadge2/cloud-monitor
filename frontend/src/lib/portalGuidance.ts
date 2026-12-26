import type { Role } from "@/types/portal";

export type HelpPageKey =
  | "departments"
  | "projects"
  | "csps"
  | "rateCards"
  | "verification"
  | "requisitions"
  | "operations"
  | "payments";

export interface JourneyStep {
  num: string;
  titleEn: string;
  titleMr: string;
  shortEn: string;
  shortMr: string;
  href: string;
  matchPrefixes: string[];
  roles: Role[];
}

export interface RoleActionStep {
  labelEn: string;
  labelMr: string;
  descEn: string;
  descMr: string;
  href: string;
  ctaEn: string;
  ctaMr: string;
  doneKey?:
    | "hasDepartments"
    | "hasProjects"
    | "hasProviders"
    | "hasRequisitions"
    | "hasWorkOrders"
    | "hasInvoices"
    | "hasDisbursed";
}

export interface RoleGuidance {
  summaryEn: string;
  summaryMr: string;
  steps: RoleActionStep[];
}

export interface PageHelpConfig {
  stepNum?: string;
  titleEn: string;
  titleMr: string;
  whoActsEn: string;
  whoActsMr: string;
  steps: Array<{
    titleEn: string;
    titleMr: string;
    descEn: string;
    descMr: string;
  }>;
  tipEn?: string;
  tipMr?: string;
}

export interface GlossaryItem {
  term: string;
  fullEn: string;
  fullMr: string;
  descEn: string;
  descMr: string;
}

export const HELP_RESET_EVENT = "mahait:reset-help";
export const GETTING_STARTED_KEY = "mahait_getting_started_dismissed";
export const PAGE_HELP_KEY_PREFIX = "mahait_page_help_hidden_";

export function resetAllHelpTips() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GETTING_STARTED_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PAGE_HELP_KEY_PREFIX)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
    window.dispatchEvent(new Event(HELP_RESET_EVENT));
  } catch {
    // ignore storage errors
  }
}

export const PORTAL_JOURNEY: JourneyStep[] = [
  {
    num: "01",
    titleEn: "Departments & Projects",
    titleMr: "विभाग व प्रकल्प नोंदणी",
    shortEn: "Register departments and link sanctioned project budgets.",
    shortMr: "विभाग नोंदवून मंजूर प्रकल्प बजेट जोडा.",
    href: "/dashboard/onboarding/departments",
    matchPrefixes: [
      "/dashboard/onboarding/departments",
      "/dashboard/onboarding/projects",
    ],
    roles: ["MAHAIT_ADMIN", "DEPT_NODAL_OFFICER", "DEPT_APPROVING_AUTH"],
  },
  {
    num: "02",
    titleEn: "Cloud Providers (CSP)",
    titleMr: "क्लाउड सेवा प्रदाता (CSP)",
    shortEn: "Onboard MeitY-empanelled CSPs with 6 required documents.",
    shortMr: "६ अनिवार्य दस्तऐवजांसह CSP नोंदणी करा.",
    href: "/dashboard/onboarding/csps",
    matchPrefixes: [
      "/dashboard/onboarding/csps",
      "/dashboard/onboarding/verification",
    ],
    roles: ["CSP_PROVIDER", "MAHAIT_REVIEWER", "MAHAIT_ADMIN"],
  },
  {
    num: "03",
    titleEn: "Service Rate Cards",
    titleMr: "सेवा दरपत्रके",
    shortEn: "Upload approved SKU prices (INR + 18% GST) for checker approval.",
    shortMr: "मंजूर SKU दरपत्रके (INR + १८% GST) अपलोड करा.",
    href: "/dashboard/onboarding/rate-cards",
    matchPrefixes: ["/dashboard/onboarding/rate-cards"],
    roles: ["CSP_PROVIDER", "MAHAIT_REVIEWER", "MAHAIT_ADMIN"],
  },
  {
    num: "04",
    titleEn: "Requisitions & Work Orders",
    titleMr: "मागण्या व कार्यादेश",
    shortEn: "Build a BoQ request, get reviews, and issue the Work Order PDF.",
    shortMr: "BoQ मागणी तयार करा, मंजुरी घ्या व कार्यादेश PDF जारी करा.",
    href: "/dashboard/requisitions",
    matchPrefixes: ["/dashboard/requisitions"],
    roles: [
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "MAHAIT_REVIEWER",
      "CSP_PROVIDER",
      "MAHAIT_ADMIN",
    ],
  },
  {
    num: "05",
    titleEn: "Monthly Usage & Support",
    titleMr: "मासिक वापर व तक्रारी",
    shortEn: "Upload monthly usage CSV before submitting any invoice.",
    shortMr: "चलन सादर करण्यापूर्वी मासिक वापर CSV अपलोड करा.",
    href: "/dashboard/operations",
    matchPrefixes: ["/dashboard/operations"],
    roles: [
      "CSP_PROVIDER",
      "DEPT_NODAL_OFFICER",
      "MAHAIT_REVIEWER",
      "DEPT_APPROVING_AUTH",
    ],
  },
  {
    num: "06",
    titleEn: "Invoices & Two-Leg Payments",
    titleMr: "चलने व दोन-टप्पे देयके",
    shortEn: "Verify invoice, pay Leg 1 (Dept→MahaIT) and Leg 2 (MahaIT→CSP).",
    shortMr: "चलन पडताळा, टप्पा १ (विभाग→महाआयटी) व टप्पा २ (महाआयटी→CSP) पूर्ण करा.",
    href: "/dashboard/payments",
    matchPrefixes: ["/dashboard/payments"],
    roles: [
      "CSP_PROVIDER",
      "DEPT_NODAL_OFFICER",
      "DEPT_APPROVING_AUTH",
      "MAHAIT_REVIEWER",
      "MAHAIT_FINANCE",
      "MAHAIT_ADMIN",
      "AUDITOR",
    ],
  },
];

export const ROLE_GUIDANCE: Record<Role, RoleGuidance> = {
  DEPT_NODAL_OFFICER: {
    summaryEn:
      "You set up your department's cloud projects, raise service requests (BoQ), confirm service delivery, and reply to MahaIT queries.",
    summaryMr:
      "तुम्ही विभागाचे प्रकल्प नोंदवता, क्लाउड सेवा मागण्या (BoQ) तयार करता, सेवा मिळाल्याची पुष्टी करता आणि महाआयटीच्या प्रश्नांना उत्तरे देता.",
    steps: [
      {
        labelEn: "Add or check your project",
        labelMr: "प्रकल्प जोडा किंवा तपासा",
        descEn: "Make sure an approved project with budget is ready before requesting cloud services.",
        descMr: "मागणीपूर्वी मंजूर बजेट असलेला प्रकल्प तयार असल्याची खात्री करा.",
        href: "/dashboard/onboarding/projects",
        ctaEn: "Projects",
        ctaMr: "प्रकल्प",
        doneKey: "hasProjects",
      },
      {
        labelEn: "Create a cloud requisition",
        labelMr: "क्लाउड मागणी तयार करा",
        descEn: "Pick services from approved rate cards, set duration, and submit for department review.",
        descMr: "मंजूर दरपत्रकातून सेवा निवडा, कालावधी भरा आणि विभागीय मंजुरीसाठी पाठवा.",
        href: "/dashboard/requisitions",
        ctaEn: "Requisitions",
        ctaMr: "मागण्या",
        doneKey: "hasRequisitions",
      },
      {
        labelEn: "Confirm service receipt",
        labelMr: "सेवा प्राप्तीची पुष्टी करा",
        descEn: "After the CSP uploads a monthly invoice, verify usage and confirm receipt to move payment forward.",
        descMr: "CSP ने मासिक चलन सादर केल्यानंतर वापर तपासून सेवा प्राप्तीची पुष्टी करा.",
        href: "/dashboard/payments?status=INVOICE_SUBMITTED",
        ctaEn: "Invoices",
        ctaMr: "चलने",
        doneKey: "hasInvoices",
      },
    ],
  },
  DEPT_APPROVING_AUTH: {
    summaryEn:
      "You approve department projects and cloud requisitions, issue Work Orders, approve invoices, and record Leg 1 payment to MahaIT.",
    summaryMr:
      "तुम्ही प्रकल्प व मागण्या मंजूर करता, कार्यादेश जारी करता, चलने मंजूर करता आणि महाआयटीकडे टप्पा १ भरणा नोंदवता.",
    steps: [
      {
        labelEn: "Approve pending projects",
        labelMr: "प्रलंबित प्रकल्प मंजूर करा",
        descEn: "Check budget head, DDO code, and validity dates in the Approvals Queue.",
        descMr: "मंजुरी रांगेत अर्थसंकल्प शीर्ष, DDO कोड व वैधता दिनांक तपासा.",
        href: "/dashboard/onboarding/verification",
        ctaEn: "Approvals",
        ctaMr: "मंजुरी",
      },
      {
        labelEn: "Review requests & issue Work Order",
        labelMr: "मागणी तपासा व कार्यादेश द्या",
        descEn: "Forward requisitions for MahaIT review, accept CSP quotes, and issue Work Order PDFs.",
        descMr: "मागण्या महाआयटीकडे पाठवा, दरपत्रक स्वीकारा आणि कार्यादेश PDF जारी करा.",
        href: "/dashboard/requisitions",
        ctaEn: "Requisitions",
        ctaMr: "मागण्या",
        doneKey: "hasWorkOrders",
      },
      {
        labelEn: "Approve & record Leg 1 transfer",
        labelMr: "मंजुरी व टप्पा १ भरणा नोंदवा",
        descEn: "Approve matched invoices and enter the bank UTR for Department → MahaIT remittance.",
        descMr: "पडताळलेली चलने मंजूर करा आणि विभाग → महाआयटी बँक UTR नोंदवा.",
        href: "/dashboard/payments?status=APPROVED_FOR_PAYMENT",
        ctaEn: "Payments",
        ctaMr: "देयके",
      },
    ],
  },
  CSP_PROVIDER: {
    summaryEn:
      "You complete provider onboarding, upload SKU rate cards, submit quotations, report monthly usage CSVs, and raise GST invoices.",
    summaryMr:
      "तुम्ही प्रदाता नोंदणी, SKU दरपत्रके, कोटेशन, मासिक वापर CSV आणि GST चलने सादर करता.",
    steps: [
      {
        labelEn: "Complete onboarding & 6 docs",
        labelMr: "नोंदणी व ६ दस्तऐवज पूर्ण करा",
        descEn: "Upload MeitY cert, KYC, agreement, bank mandate, security cert, and data residency.",
        descMr: "MeitY प्रमाणपत्र, KYC, करारनामा, बँक मँडेट, सुरक्षा प्रमाणपत्र व डेटा रेसिडेन्सी अपलोड करा.",
        href: "/dashboard/onboarding/csps",
        ctaEn: "CSP Profile",
        ctaMr: "CSP नोंदणी",
        doneKey: "hasProviders",
      },
      {
        labelEn: "Upload approved rate card CSV",
        labelMr: "दरपत्रक CSV अपलोड करा",
        descEn: "Publish SKU prices in INR with GST% separately for MahaIT checker approval.",
        descMr: "महाआयटी मंजुरीसाठी INR व GST% स्वतंत्र दर्शवून SKU दरपत्रक अपलोड करा.",
        href: "/dashboard/onboarding/rate-cards",
        ctaEn: "Rate Cards",
        ctaMr: "दरपत्रके",
      },
      {
        labelEn: "Submit quotes & monthly usage",
        labelMr: "कोटेशन व मासिक वापर सादर करा",
        descEn: "Respond to recommended requisitions, then log monthly SKU usage CSV before invoicing.",
        descMr: "शिफारस केलेल्या मागण्यांना कोटेशन द्या आणि चलनापूर्वी मासिक वापर CSV अपलोड करा.",
        href: "/dashboard/operations",
        ctaEn: "Usage",
        ctaMr: "वापर",
      },
      {
        labelEn: "Submit GST invoice PDF",
        labelMr: "GST चलन PDF सादर करा",
        descEn: "Raise your invoice against an active Work Order and track Leg 1 & Leg 2 payouts.",
        descMr: "सक्रिय कार्यादेशानुसार चलन सादर करा व दोन्ही टप्प्यांच्या देयकाचा मागोवा घ्या.",
        href: "/dashboard/payments",
        ctaEn: "Invoices",
        ctaMr: "चलने",
        doneKey: "hasInvoices",
      },
    ],
  },
  MAHAIT_REVIEWER: {
    summaryEn:
      "You verify CSP documents and rate cards (as Checker), run technical scrutiny on requisitions, and match invoice rates against usage.",
    summaryMr:
      "तुम्ही CSP दस्तऐवज व दरपत्रकांची पडताळणी करता, मागण्यांची तांत्रिक छाननी करता आणि चलन दरांची वापराशी जुळणी करता.",
    steps: [
      {
        labelEn: "Clear the Approvals Queue",
        labelMr: "मंजुरी रांग पूर्ण करा",
        descEn: "Verify submitted departments, projects, and all 6 compliance docs for each CSP.",
        descMr: "विभाग, प्रकल्प आणि प्रत्येक CSP चे ६ अनुपालन दस्तऐवज तपासा.",
        href: "/dashboard/onboarding/verification",
        ctaEn: "Approvals",
        ctaMr: "मंजुरी",
      },
      {
        labelEn: "Approve SKU rate cards",
        labelMr: "SKU दरपत्रके मंजूर करा",
        descEn: "Review uploaded cloud pricing sheets before departments can use them in BoQs.",
        descMr: "विभागांनी BoQ मध्ये वापरण्यापूर्वी अपलोड केलेली दरपत्रके मंजूर करा.",
        href: "/dashboard/onboarding/rate-cards",
        ctaEn: "Rate Cards",
        ctaMr: "दरपत्रके",
      },
      {
        labelEn: "Scrutinize requisitions & quotes",
        labelMr: "मागण्यांची तांत्रिक छाननी करा",
        descEn: "Check specs and recommend empaneled CSPs, or ask the department for clarification.",
        descMr: "तपशील तपासून योग्य CSP सुचवा किंवा स्पष्टीकरण मागा.",
        href: "/dashboard/requisitions?status=DEPT_APPROVED",
        ctaEn: "Requisitions",
        ctaMr: "मागण्या",
      },
      {
        labelEn: "Match invoice rates vs usage",
        labelMr: "चलन दर व वापर जुळवा",
        descEn: "Verify confirmed invoices against contracted Work Order rates and monthly CSV usage.",
        descMr: "पुष्टी झालेल्या चलनांची कार्यादेश दर व मासिक वापर CSV शी जुळणी करा.",
        href: "/dashboard/payments?status=DELIVERY_CONFIRMED",
        ctaEn: "Payments",
        ctaMr: "देयके",
      },
    ],
  },
  MAHAIT_FINANCE: {
    summaryEn:
      "You monitor Leg 1 receipts from departments, deduct 4% statutory TDS (2% IT + 2% GST), and record Leg 2 payouts to CSPs.",
    summaryMr:
      "तुम्ही विभागांकडून मिळालेला टप्पा १ भरणा पाहता, ४% वैधानिक TDS (२% IT + २% GST) वजा करता आणि CSP ला टप्पा २ वितरण नोंदवता.",
    steps: [
      {
        labelEn: "Review Leg 1 paid invoices",
        labelMr: "टप्पा १ भरलेली चलने तपासा",
        descEn: "Check Department → MahaIT bank UTR references awaiting disbursement.",
        descMr: "वितरणासाठी प्रलंबित असलेले विभाग → महाआयटी UTR संदर्भ तपासा.",
        href: "/dashboard/payments?status=DEPT_PAID_TO_MAHAIT",
        ctaEn: "Pending Leg 2",
        ctaMr: "प्रलंबित टप्पा २",
      },
      {
        labelEn: "Verify TDS math & disburse Leg 2",
        labelMr: "TDS गणना तपासून टप्पा २ द्या",
        descEn: "Confirm 2% IT TDS + 2% GST TDS on base amount and record the CSP bank UTR.",
        descMr: "मूळ रकमेवर २% आयकर TDS + २% GST TDS तपासा आणि CSP बँक UTR नोंदवा.",
        href: "/dashboard/guide",
        ctaEn: "TDS Calculator",
        ctaMr: "TDS कॅल्क्युलेटर",
        doneKey: "hasDisbursed",
      },
      {
        labelEn: "Audit aging & settlement logs",
        labelMr: "विलंब व लेखापरीक्षण तपासा",
        descEn: "Track overdue invoices and export Excel/CSV reconciliation reports.",
        descMr: "प्रलंबित चलने पहा आणि Excel/CSV अहवाल निर्यात करा.",
        href: "/dashboard/audit",
        ctaEn: "Audit Logs",
        ctaMr: "लेखापरीक्षण",
      },
    ],
  },
  MAHAIT_ADMIN: {
    summaryEn:
      "You oversee the full portal setup, invite users, configure roles & permissions, and monitor every step from onboarding to settlement.",
    summaryMr:
      "तुम्ही संपूर्ण पोर्टल सेटअप, वापरकर्ता आमंत्रणे, भूमिका व परवानग्या आणि नोंदणीपासून देयकापर्यंत प्रत्येक टप्प्याचे निरीक्षण करता.",
    steps: [
      {
        labelEn: "Set up Departments & Projects",
        labelMr: "विभाग व प्रकल्प नोंदवा",
        descEn: "Register departments individually or via CSV, then link budgets and DDO codes.",
        descMr: "विभाग एक-एक करून किंवा CSV ने नोंदवा, नंतर बजेट व DDO कोड जोडा.",
        href: "/dashboard/onboarding",
        ctaEn: "Onboarding Hub",
        ctaMr: "नोंदणी केंद्र",
        doneKey: "hasDepartments",
      },
      {
        labelEn: "Approve pending records & CSPs",
        labelMr: "प्रलंबित नोंदी व CSP मंजूर करा",
        descEn: "Note: Maker-checker requires a second officer to approve records you created.",
        descMr: "टीप: Maker-Checker नियमानुसार तुम्ही तयार केलेल्या नोंदी दुसऱ्या अधिकाऱ्याने मंजूर कराव्यात.",
        href: "/dashboard/onboarding/verification",
        ctaEn: "Approvals",
        ctaMr: "मंजुरी",
      },
      {
        labelEn: "Invite users & manage roles",
        labelMr: "वापरकर्ते आमंत्रित करा व भूमिका",
        descEn: "Send sign-in invites and configure dynamic role permissions across teams.",
        descMr: "लॉगिन आमंत्रणे पाठवा आणि विविध संघांसाठी भूमिका व परवानग्या ठरवा.",
        href: "/dashboard/users",
        ctaEn: "Users",
        ctaMr: "वापरकर्ते",
      },
      {
        labelEn: "Monitor end-to-end flow",
        labelMr: "संपूर्ण प्रक्रियेवर लक्ष ठेवा",
        descEn: "View live counts across all 6 deliverables and test two-leg TDS calculations.",
        descMr: "सर्व ६ टप्प्यांची थेट स्थिती पहा आणि TDS गणना तपासा.",
        href: "/dashboard/guide",
        ctaEn: "Flow Guide",
        ctaMr: "कार्यप्रणाली",
      },
    ],
  },
  AUDITOR: {
    summaryEn:
      "You have read-only statutory access to inspect budgets, Work Orders, two-leg payment UTRs, disputed invoices, and immutable audit logs.",
    summaryMr:
      "तुम्हाला बजेट, कार्यादेश, दोन-टप्पे पेमेंट UTR, विवादित चलने आणि अपरिवर्तनीय लेखापरीक्षण नोंदी पाहण्याचा केवळ वाचन अधिकार आहे.",
    steps: [
      {
        labelEn: "Inspect Aging & Audit Logs",
        labelMr: "विलंब व लेखापरीक्षण नोंदी पहा",
        descEn: "Filter actions by user, date, or entity and export Excel/CSV reports for review.",
        descMr: "वापरकर्ता, दिनांक किंवा नोंदीनुसार गाळणी करा आणि Excel/CSV अहवाल निर्यात करा.",
        href: "/dashboard/audit",
        ctaEn: "Audit Logs",
        ctaMr: "लेखापरीक्षण",
      },
      {
        labelEn: "Check disputed & pending payments",
        labelMr: "विवादित व प्रलंबित देयके तपासा",
        descEn: "Verify both Leg 1 (Dept→MahaIT) and Leg 2 (MahaIT→CSP) UTR references and TDS math.",
        descMr: "टप्पा १ व टप्पा २ चे UTR संदर्भ आणि TDS गणना पडताळून पहा.",
        href: "/dashboard/payments?status=DISPUTED",
        ctaEn: "Payments",
        ctaMr: "देयके",
      },
      {
        labelEn: "Review budget utilization",
        labelMr: "बजेट वापर आढावा घ्या",
        descEn: "Spot departments approaching 80%+ committed budget in Analytics.",
        descMr: "८०% पेक्षा जास्त बजेट वापरलेले विभाग विश्लेषणात पहा.",
        href: "/dashboard/analytics",
        ctaEn: "Analytics",
        ctaMr: "विश्लेषण",
      },
    ],
  },
};

export const PAGE_HELP: Record<HelpPageKey, PageHelpConfig> = {
  departments: {
    stepNum: "01",
    titleEn: "How to register Departments",
    titleMr: "विभाग नोंदणी कशी करावी",
    whoActsEn: "Created by MahaIT Admin · Approved by a second Reviewer/Admin",
    whoActsMr: "महाआयटी प्रशासक नोंदवतो · दुसरा समीक्षक/प्रशासक मंजूर करतो",
    steps: [
      {
        titleEn: "Add single or CSV",
        titleMr: "एक विभाग किंवा CSV अपलोड",
        descEn: "Use Register Department for one unit, or Bulk Import (CSV) for multiple departments at once.",
        descMr: "एका विभागासाठी नोंदणी बटण किंवा अनेक विभागांसाठी CSV आयात वापरा.",
      },
      {
        titleEn: "Include tax & budget details",
        titleMr: "कर व बजेट तपशील भरा",
        descEn: "Enter department code, allocated budget, nodal officer email, GSTIN, and TAN if available.",
        descMr: "विभाग कोड, बजेट, नोडल अधिकारी ईमेल, GSTIN व TAN नोंदवा.",
      },
      {
        titleEn: "Wait for Checker approval",
        titleMr: "Checker मंजुरीची प्रतीक्षा",
        descEn: "A different officer approves the department in Approvals Queue before projects can go live.",
        descMr: "दुसऱ्या अधिकाऱ्याने मंजूर केल्यावर विभाग प्रकल्पांसाठी सक्रिय होतो.",
      },
    ],
    tipEn: "Maker-Checker rule: You cannot approve a department record that you created yourself.",
    tipMr: "Maker-Checker नियम: तुम्ही स्वतः तयार केलेली विभाग नोंद स्वतः मंजूर करू शकत नाही.",
  },
  projects: {
    stepNum: "01",
    titleEn: "How to set up Projects",
    titleMr: "प्रकल्प कसे तयार करावेत",
    whoActsEn: "Created by Nodal Officer or Admin · Approved by Approving Auth / MahaIT",
    whoActsMr: "नोडल अधिकारी/प्रशासक तयार करतो · मंजुरी अधिकारी/महाआयटी मंजूर करतो",
    steps: [
      {
        titleEn: "Pick an approved department",
        titleMr: "मंजूर विभाग निवडा",
        descEn: "Every project must belong to a registered government department.",
        descMr: "प्रत्येक प्रकल्प नोंदणीकृत शासकीय विभागाशी जोडलेला असावा.",
      },
      {
        titleEn: "Enter budget head & DDO code",
        titleMr: "अर्थसंकल्प शीर्ष व DDO कोड",
        descEn: "Set the sanctioned budget, DDO code, and validity end date accurately.",
        descMr: "मंजूर बजेट, DDO कोड व वैधता समाप्ती दिनांक अचूक भरा.",
      },
      {
        titleEn: "Get approved before requisitions",
        titleMr: "मागणीपूर्वी मंजुरी घ्या",
        descEn: "Only Approved projects can be selected when raising cloud requisitions.",
        descMr: "केवळ मंजूर प्रकल्पांसाठीच क्लाउड मागणी नोंदवता येते.",
      },
    ],
  },
  csps: {
    stepNum: "02",
    titleEn: "How to onboard a Cloud Provider (CSP)",
    titleMr: "क्लाउड सेवा प्रदाता (CSP) नोंदणी कशी करावी",
    whoActsEn: "Submitted by CSP or Admin · Verified by MahaIT Reviewer/Admin",
    whoActsMr: "CSP किंवा प्रशासक सादर करतो · महाआयटी समीक्षक तपासतो",
    steps: [
      {
        titleEn: "Fill company & MeitY info",
        titleMr: "कंपनी व MeitY माहिती भरा",
        descEn: "Provide PAN, GSTIN, MeitY empanelment number, and contact details.",
        descMr: "PAN, GSTIN, MeitY क्रमांक व संपर्क तपशील द्या.",
      },
      {
        titleEn: "Upload all 6 mandatory docs",
        titleMr: "सर्व ६ अनिवार्य दस्तऐवज अपलोड करा",
        descEn: "MeitY cert, KYC, signed Agreement (+expiry), Bank Mandate, Security cert, and Data Residency.",
        descMr: "MeitY प्रमाणपत्र, KYC, करारनामा (वैधतेसह), बँक मँडेट, सुरक्षा प्रमाणपत्र व डेटा रेसिडेन्सी.",
      },
      {
        titleEn: "Track expiry & approval",
        titleMr: "मुदत व मंजुरीचा मागोवा घ्या",
        descEn: "Incomplete or expired agreements cannot be approved until updated.",
        descMr: "अपूर्ण किंवा कालबाह्य करार अद्यतनित केल्याशिवाय मंजूर होत नाहीत.",
      },
    ],
  },
  rateCards: {
    stepNum: "03",
    titleEn: "How Service Rate Cards work",
    titleMr: "सेवा दरपत्रके कशी काम करतात",
    whoActsEn: "Uploaded by CSP or Admin · Approved by a second MahaIT officer",
    whoActsMr: "CSP/प्रशासक अपलोड करतो · दुसरा महाआयटी अधिकारी मंजूर करतो",
    steps: [
      {
        titleEn: "Select the Cloud Provider",
        titleMr: "क्लाउड प्रदाता निवडा",
        descEn: "Choose a CSP from the list to view or update its SKU catalogue.",
        descMr: "SKU सूची पाहण्यासाठी किंवा अद्यतनित करण्यासाठी CSP निवडा.",
      },
      {
        titleEn: "Upload prices in CSV",
        titleMr: "CSV मध्ये दर अपलोड करा",
        descEn: "List SKU code, category, unit, INR base rate, and GST% separately (e.g. 18%).",
        descMr: "SKU कोड, प्रकार, एकक, INR मूळ दर आणि GST% (उदा. १८%) स्वतंत्र द्या.",
      },
      {
        titleEn: "Approve every SKU rate",
        titleMr: "प्रत्येक SKU दर मंजूर करा",
        descEn: "A second officer approves each rate before departments can add it to a BoQ.",
        descMr: "दुसऱ्या अधिकाऱ्याने मंजूर केल्यानंतरच विभाग BoQ मध्ये दर वापरू शकतात.",
      },
    ],
  },
  verification: {
    stepNum: "02",
    titleEn: "How the Approvals Queue works",
    titleMr: "मंजुरी रांग कशी काम करते",
    whoActsEn: "Action by MahaIT Admin/Reviewer & Dept Approving Auth",
    whoActsMr: "महाआयटी प्रशासक/समीक्षक व विभाग मंजुरी अधिकारी",
    steps: [
      {
        titleEn: "Inspect details & docs",
        titleMr: "तपशील व दस्तऐवज तपासा",
        descEn: "Check budget/tax fields for departments & projects, and open all 6 docs for CSPs.",
        descMr: "विभाग/प्रकल्पासाठी बजेट व कर, तर CSP साठी सर्व ६ दस्तऐवज उघडून पहा.",
      },
      {
        titleEn: "Add clear remarks",
        titleMr: "स्पष्ट शेरा नोंदवा",
        descEn: "Write a short reason before clicking Reject so the submitter knows what to fix.",
        descMr: "नाकारण्यापूर्वी सुधारण्यासाठी स्पष्ट कारण लिहा.",
      },
      {
        titleEn: "Approve or Reject",
        titleMr: "मंजूर किंवा नाकारा",
        descEn: "Approved items immediately unlock the next stage (projects, rate cards, or requisitions).",
        descMr: "मंजूर नोंदी पुढील टप्प्यासाठी लगेच उपलब्ध होतात.",
      },
    ],
    tipEn: "Because of Maker-Checker rules, records you created must be approved by a different officer.",
    tipMr: "Maker-Checker नियमानुसार तुम्ही तयार केलेल्या नोंदी दुसऱ्या अधिकाऱ्याने मंजूर करणे आवश्यक आहे.",
  },
  requisitions: {
    stepNum: "04",
    titleEn: "How Requisitions & Work Orders work",
    titleMr: "मागण्या व कार्यादेश प्रक्रिया",
    whoActsEn: "Dept Nodal → Dept Approver → MahaIT Reviewer → CSP Quote → Work Order",
    whoActsMr: "नोडल अधिकारी → विभागीय मंजुरी → महाआयटी छाननी → CSP कोटेशन → कार्यादेश",
    steps: [
      {
        titleEn: "Build BoQ (Tab 1)",
        titleMr: "BoQ तयार करा (टॅब १)",
        descEn: "Select an approved project and CSP, add SKU items (or upload sheet), and submit.",
        descMr: "मंजूर प्रकल्प व CSP निवडा, SKU सेवा जोडा आणि मागणी सादर करा.",
      },
      {
        titleEn: "Review & quote (Tab 2)",
        titleMr: "छाननी व कोटेशन (टॅब २)",
        descEn: "Approving Auth sends to MahaIT, MahaIT recommends CSPs, and CSPs submit quotations.",
        descMr: "मंजुरी अधिकारी महाआयटीकडे पाठवतात, महाआयटी CSP सुचवते व CSP कोटेशन देतात.",
      },
      {
        titleEn: "Issue Work Order (Tab 3)",
        titleMr: "कार्यादेश PDF जारी करा (टॅब ३)",
        descEn: "Accept the best quote and issue the Work Order PDF — this locks the project budget.",
        descMr: "योग्य कोटेशन स्वीकारून कार्यादेश PDF जारी करा — बजेट आपोआप लॉक होते.",
      },
    ],
    tipEn: "Every requisition card shows a live step bar telling you exactly who needs to act next.",
    tipMr: "प्रत्येक मागणी कार्डवरील स्टेप बार तुम्हाला पुढे कोणाची कृती आहे ते स्पष्ट दाखवतो.",
  },
  operations: {
    stepNum: "05",
    titleEn: "How Monthly Usage & Service Issues work",
    titleMr: "मासिक वापर व सेवा तक्रारी कशा काम करतात",
    whoActsEn: "CSP uploads usage CSV · All roles can view & track SLA issues",
    whoActsMr: "CSP वापर CSV अपलोड करतो · सर्व भूमिका SLA तक्रारी पाहू शकतात",
    steps: [
      {
        titleEn: "Pick Work Order & month",
        titleMr: "कार्यादेश व महिना निवडा",
        descEn: "Select the active Work Order and billing date range (e.g., This Month / Last Month).",
        descMr: "सक्रिय कार्यादेश आणि बिलिंग कालावधी (उदा. चालू किंवा मागील महिना) निवडा.",
      },
      {
        titleEn: "Upload SKU usage CSV",
        titleMr: "SKU वापर CSV अपलोड करा",
        descEn: "Include every contracted SKU, even if usage is 0 — required before submitting an invoice.",
        descMr: "वापर शून्य असला तरी सर्व करारबद्ध SKU समाविष्ट करा — चलनापूर्वी हे अनिवार्य आहे.",
      },
      {
        titleEn: "Log or resolve issues",
        titleMr: "तक्रारी नोंदवा किंवा सोडवा",
        descEn: "Use the Service Issues tab to track downtime or SLA concerns against any Work Order.",
        descMr: "कोणत्याही कार्यादेशावरील डाउनटाईम किंवा SLA तक्रारींसाठी सेवा तक्रारी टॅब वापरा.",
      },
    ],
  },
  payments: {
    stepNum: "06",
    titleEn: "How Invoices & Two-Leg Payments work",
    titleMr: "चलने व दोन-टप्पे पेमेंट प्रक्रिया",
    whoActsEn: "CSP → Nodal (Receipt) → MahaIT (Rates) → Dept (Leg 1) → Finance (Leg 2)",
    whoActsMr: "CSP → नोडल (पुष्टी) → महाआयटी (दर) → विभाग (टप्पा १) → वित्त (टप्पा २)",
    steps: [
      {
        titleEn: "Submit & verify invoice",
        titleMr: "चलन सादर व पडताळणी",
        descEn: "CSP uploads signed PDF. Nodal confirms receipt, MahaIT matches rates, Dept approves.",
        descMr: "CSP PDF अपलोड करतो. नोडल पुष्टी, महाआयटी दर जुळणी व विभाग मंजुरी देतो.",
      },
      {
        titleEn: "Leg 1: Dept → MahaIT",
        titleMr: "टप्पा १: विभाग → महाआयटी",
        descEn: "Department pays the Gross amount (Base + 18% GST) and records the bank UTR.",
        descMr: "विभाग एकूण रक्कम (मूळ + १८% GST) भरून बँक UTR नोंदवतो.",
      },
      {
        titleEn: "Leg 2: MahaIT → CSP",
        titleMr: "टप्पा २: महाआयटी → CSP",
        descEn: "MahaIT Finance deducts 2% IT TDS + 2% GST TDS and records the CSP payout UTR.",
        descMr: "महाआयटी वित्त २% आयकर TDS + २% GST TDS वजा करून CSP चा UTR नोंदवते.",
      },
    ],
    tipEn: "Need to double-check GST or TDS math? Open ? Help in the top bar or try the live calculator in Flow Guide.",
    tipMr: "GST किंवा TDS गणना तपासायची आहे का? वरच्या ? मदत बटणावर किंवा कार्यप्रणाली कॅल्क्युलेटरवर क्लिक करा.",
  },
};

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    term: "BoQ",
    fullEn: "Bill of Quantities",
    fullMr: "परिमाणपत्र (Bill of Quantities)",
    descEn: "A list of cloud services (VMs, storage, databases), their quantities, unit rates, and duration that forms your requisition.",
    descMr: "मागणीमध्ये जोडलेल्या क्लाउड सेवा (VM, स्टोरेज, डेटाबेस), त्यांचे प्रमाण, दर आणि कालावधी यांची यादी.",
  },
  {
    term: "CSP",
    fullEn: "Cloud Service Provider",
    fullMr: "क्लाउड सेवा प्रदाता",
    descEn: "A MeitY-empanelled vendor supplying cloud hosting, storage, or managed services to government departments.",
    descMr: "शासकीय विभागांना क्लाउड होस्टिंग, संचयन किंवा व्यवस्थापित सेवा देणारा MeitY-नोंदणीकृत प्रदाता.",
  },
  {
    term: "Work Order (WO)",
    fullEn: "Official Purchase Authorization",
    fullMr: "अधिकृत कार्यादेश",
    descEn: "The signed PDF issued after final sanction. Issuing a Work Order locks the project budget automatically.",
    descMr: "अंतिम मंजुरीनंतर जारी होणारे स्वाक्षरीकृत PDF. कार्यादेश जारी होताच प्रकल्प बजेट लॉक होते.",
  },
  {
    term: "Leg 1 / Leg 2",
    fullEn: "Two-Leg Payment Flow",
    fullMr: "दोन-टप्पे पेमेंट प्रवाह",
    descEn: "Leg 1 is the Department paying MahaIT (Base + 18% GST). Leg 2 is MahaIT paying the CSP after deducting 4% TDS.",
    descMr: "टप्पा १: विभाग महाआयटीला एकूण रक्कम (मूळ + १८% GST) देतो. टप्पा २: महाआयटी ४% TDS वजा करून CSP ला देते.",
  },
  {
    term: "UTR",
    fullEn: "Unique Transaction Reference",
    fullMr: "युनिक ट्रान्झॅक्शन रेफरन्स",
    descEn: "The bank transfer receipt number (NEFT/RTGS) recorded to prove payment on Leg 1 and Leg 2.",
    descMr: "टप्पा १ व टप्पा २ मधील बँक भरण्याचा पुरावा म्हणून नोंदवला जाणारा NEFT/RTGS क्रमांक.",
  },
  {
    term: "IT TDS & GST TDS",
    fullEn: "Statutory Tax Deductions (2% + 2%)",
    fullMr: "वैधानिक कर वजावट (२% + २%)",
    descEn: "Mandatory government deductions calculated on the base invoice amount (before 18% GST) during Leg 2 settlement.",
    descMr: "टप्पा २ दरम्यान मूळ चलन रकमेवर (GST वगळून) केली जाणारी २% आयकर व २% GST TDS वजावट.",
  },
  {
    term: "Maker-Checker",
    fullEn: "Two-Officer Approval Rule",
    fullMr: "द्वि-अधिकारी मंजुरी नियम",
    descEn: "For transparency, the officer who creates a department, project, or rate card cannot be the same officer who approves it.",
    descMr: "पारदर्शकतेसाठी जो अधिकारी नोंद तयार करतो, तो स्वतः तिला मंजुरी देऊ शकत नाही; दुसऱ्या अधिकाऱ्याची मंजुरी लागते.",
  },
  {
    term: "DDO Code",
    fullEn: "Drawing & Disbursing Officer Code",
    fullMr: "आहरण व संवितरण अधिकारी कोड",
    descEn: "The treasury identifier linking a government project to its authorized budget account.",
    descMr: "शासकीय प्रकल्पाला त्याच्या अधिकृत अर्थसंकल्प खात्याशी जोडणारा कोषागार ओळख क्रमांक.",
  },
];
