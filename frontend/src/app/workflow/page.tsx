"use client";
import { useCopy } from "@/components/layout/LandingNavbar";
import { Guide } from "@/components/layout/Guide";
export default function Workflow() {
  const c = useCopy();
  return (
    <Guide
      title={c("From request to payment", "मागणीपासून देयकापर्यंत")}
      description={c(
        "Follow a project through four stages, from registration to the final transfer to the provider.",
        "नोंदणीपासून सेवा प्रदात्याच्या अंतिम देयकापर्यंत प्रकल्पाचे चार टप्पे पहा.",
      )}
      items={[
        [
          c("Register a project", "प्रकल्प नोंदणी"),
          c(
            "The department records its DDO code, tax details and sanctioned project budget. Providers submit verification documents and rate cards for MahaIT approval.",
            "विभाग डीडीओ कोड, कर तपशील आणि मंजूर निधी नोंदवतो. प्रदाते महाआयटीच्या मंजुरीसाठी कागदपत्रे आणि दरपत्रके सादर करतात.",
          ),
        ],
        [
          c("Submit the requisition", "मागणी सादर करा"),
          c(
            "The nodal officer selects services, quantities and duration. The department checks the budget and approves the request before MahaIT reviews the specifications and rates.",
            "नोडल अधिकारी सेवा, प्रमाण आणि कालावधी निवडतो. विभाग निधी तपासून मंजुरी देतो. त्यानंतर महाआयटी तपशील व दर तपासते.",
          ),
        ],
        [
          c("Issue the work order", "कार्यादेश जारी करा"),
          c(
            "MahaIT finance sanctions the request. The order amount is applied to the project budget and a PDF work order becomes available for download.",
            "महाआयटी वित्त विभाग मंजुरी देतो. कार्यादेशाची रक्कम प्रकल्पाच्या निधीत नोंदवली जाते आणि पीडीएफ कार्यादेश उपलब्ध होतो.",
          ),
        ],
        [
          c("Settle the invoice", "चलनाचे देयक पूर्ण करा"),
          c(
            "The provider submits an invoice against the order. After delivery approval, the department records its transfer to MahaIT. Finance records the net payment to the provider with a separate transaction reference.",
            "प्रदाता कार्यादेशानुसार चलन सादर करतो. सेवा मंजुरीनंतर विभाग महाआयटीकडे जमा केलेली रक्कम नोंदवतो. वित्त विभाग प्रदात्याच्या निव्वळ देयकाचा स्वतंत्र व्यवहार क्रमांक नोंदवतो.",
          ),
        ],
      ]}
      href="/login"
      action={c("Sign in", "लॉगिन")}
    />
  );
}
