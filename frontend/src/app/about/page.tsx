"use client";
import { useCopy } from "@/components/layout/LandingNavbar";
import { Guide } from "@/components/layout/Guide";
export default function About() {
  const c = useCopy();
  return (
    <Guide
      title={c("About MahaIT Cloud", "महाआयटी क्लाउड परिचय")}
      description={c(
        "Maharashtra Information Technology Corporation (MahaIT) connects state departments with cloud service providers and coordinates procurement and payments.",
        "महाराष्ट्र माहिती तंत्रज्ञान महामंडळ राज्य विभागांना क्लाउड सेवा प्रदात्यांशी जोडते आणि खरेदी व देयकांचा समन्वय करते.",
      )}
      items={[
        [
          c("For departments", "विभागांसाठी"),
          c(
            "Register projects and sanctioned budgets. Compare approved service rates, prepare requests and track spending against each project.",
            "प्रकल्प आणि मंजूर निधीची नोंद करा. मंजूर दरांची तुलना करा, मागण्या तयार करा आणि प्रकल्पनिहाय खर्च तपासा.",
          ),
        ],
        [
          c("For cloud providers", "क्लाउड प्रदात्यांसाठी"),
          c(
            "Submit your MeitY empanelment certificate, identity documents and rate cards. Once approved, review assigned orders and submit invoices.",
            "MeitY नोंदणी प्रमाणपत्र, ओळख कागदपत्रे आणि दरपत्रके सादर करा. मंजुरीनंतर कार्यादेश तपासा व चलने सादर करा.",
          ),
        ],
        [
          c("For reviewers", "पुनरावलोकन अधिकाऱ्यांसाठी"),
          c(
            "Check quantities, pricing and project approvals before a request goes to finance. Return incomplete requests for clarification.",
            "वित्त विभागाकडे पाठवण्यापूर्वी परिमाण, किंमत व प्रकल्प मंजुरी तपासा. अपूर्ण मागण्या स्पष्टीकरणासाठी परत पाठवा.",
          ),
        ],
        [
          c("For finance and audit", "वित्त आणि लेखापरीक्षणासाठी"),
          c(
            "Connect work orders to invoices and trace the two transfers separately. Review outstanding amounts and export records.",
            "कार्यादेश आणि चलने जोडा आणि दोन्ही व्यवहार स्वतंत्रपणे तपासा. थकबाकी पहा आणि नोंदी निर्यात करा.",
          ),
        ],
      ]}
      href="/workflow"
      action={c("See how it works", "कार्यपद्धती पहा")}
    />
  );
}
