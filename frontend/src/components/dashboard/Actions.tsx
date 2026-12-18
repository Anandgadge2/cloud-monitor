"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAppLocale } from "@/i18n/LocaleProvider";
export function useActions() {
  const { locale } = useAppLocale();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const tr = (en: string, mr: string) => (locale === "mr" ? mr : en);
  async function save(path: string, data: object, method = "POST") {
    setBusy(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await response.json();
      if (!response.ok || !json.success)
        throw Error(json.error || "Request failed");
      setMessage(tr("Changes saved", "बदल जतन केले"));
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    tr,
    save,
    busy,
    setMessage,
    message: message && (
      <p className="p-3 bg-orange-50 rounded-xl text-sm" role="status">
        {message}
      </p>
    ),
  };
}
