"use client";
import { useTranslations } from "next-intl";
import { useCopy } from "@/components/layout/LandingNavbar";
import { Guide } from "@/components/layout/Guide";
export default function Compliance() {
  const c = useCopy(),
    t = useTranslations("roles");
  return (
    <Guide
      title={c("Access & compliance", "प्रवेश व अनुपालन")}
      description={c(
        "Your assigned role determines what you can view or change. Use your own account and report unexpected access to your portal administrator.",
        "भूमिकेनुसार नोंदी पाहण्याचे आणि बदलण्याचे अधिकार ठरतात. स्वतःचे खाते वापरा आणि अनपेक्षित प्रवेशाबाबत प्रशासकाला कळवा.",
      )}
      items={[
        [
          t("DEPT_NODAL_OFFICER"),
          c(
            "Manage department projects and submit cloud requisitions using approved rates.",
            "विभागाचे प्रकल्प व्यवस्थापित करा आणि मंजूर दरांनुसार मागण्या सादर करा.",
          ),
        ],
        [
          t("DEPT_APPROVING_AUTH"),
          c(
            "Review department requests, confirm delivery and record remittances to MahaIT.",
            "विभागाच्या मागण्या तपासा, सेवा वितरणाची पुष्टी करा आणि महाआयटीला पाठवलेली रक्कम नोंदवा.",
          ),
        ],
        [
          t("CSP_PROVIDER"),
          c(
            "Maintain provider documents and pricing. View assigned orders and submit invoices.",
            "प्रदात्याची कागदपत्रे आणि दर अद्ययावत ठेवा. नियुक्त कार्यादेश पहा आणि चलने सादर करा.",
          ),
        ],
        [
          t("MAHAIT_REVIEWER"),
          c(
            "Check technical requirements and pricing. Approve, reject or request clarification.",
            "तांत्रिक आवश्यकता आणि दर तपासा. मंजुरी द्या, नकार द्या किंवा स्पष्टीकरण मागवा.",
          ),
        ],
        [
          t("MAHAIT_FINANCE"),
          c(
            "Sanction requests, issue orders, verify rates and reconcile both payment stages.",
            "मागण्या मंजूर करा, कार्यादेश जारी करा, दर व दोन्ही टप्प्यांची देयके तपासा.",
          ),
        ],
        [
          t("MAHAIT_ADMIN"),
          c(
            "Verify departments, projects and provider records. Review submitted rate cards.",
            "विभाग, प्रकल्प आणि प्रदात्यांच्या नोंदी पडताळा. दरपत्रके तपासा.",
          ),
        ],
        [
          t("AUDITOR"),
          c(
            "Inspect payment records, outstanding balances and audit history. Export reports without modifying transactions.",
            "देयके, थकबाकी आणि लेखापरीक्षण इतिहास तपासा. व्यवहार न बदलता अहवाल निर्यात करा.",
          ),
        ],
      ]}
      href="/#faq"
      action={c("Common questions", "प्रश्नोत्तरे")}
    />
  );
}
