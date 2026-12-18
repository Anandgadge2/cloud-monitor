"use client";
import { useState } from "react";
import {
  useResource,
  Retry,
  RowsPlaceholder,
} from "@/components/dashboard/queries";
import { formatINR } from "@/lib/utils";
import { useAppLocale } from "@/i18n/LocaleProvider";
type Row = {
  code: string;
  project: string;
  department: string;
  provider: string;
  committed: string;
  used: string;
  billed: string;
  paid: string;
  pending: number;
  idle: number;
};
export default function Analytics() {
  const query = useResource<{ rows: Row[] }>("/api/analytics");
  const [search, setSearch] = useState("");
  const mr = useAppLocale().locale === "mr";
  const rows = (query.data?.rows ?? []).filter((r) =>
    [r.department, r.provider, r.project, r.code]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const fields = {
    committed: mr ? "करार मूल्य" : "Committed incl. GST",
    used: mr ? "वापर (करापूर्वी)" : "Usage before tax",
    billed: mr ? "एकूण चलन" : "Billed incl. GST",
    paid: mr ? "निव्वळ वितरण" : "Net disbursed",
  };
  const keys = Object.keys(fields) as (keyof typeof fields)[];
  return (
    <div className="pilot space-y-5">
      <h1 className="text-2xl">{mr ? "प्रकल्प खर्च" : "Project spending"}</h1>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={
          mr
            ? "विभाग, प्रकल्प किंवा पुरवठादार"
            : "Filter by department, project or provider"
        }
      />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {keys.map((k) => (
          <article key={k}>
            {fields[k]}
            <strong className="block text-xl mt-3">
              {query.data
                ? formatINR(rows.reduce((sum, r) => sum + Number(r[k]), 0))
                : "—"}
            </strong>
          </article>
        ))}
      </div>
      {query.isError ? (
        <Retry retry={query.refetch} />
      ) : query.isPending ? (
        <RowsPlaceholder />
      ) : (
        !rows.length && (
          <p>{mr ? "कार्यादेश उपलब्ध नाहीत" : "No matching work orders"}</p>
        )
      )}
      {rows.map((r) => {
        const pct =
          Math.round((100 * Number(r.billed)) / Number(r.committed)) || 0;
        return (
          <article key={r.code + r.provider + r.department}>
            <h2>
              {r.project} · {r.code}
            </h2>
            <p>
              {r.department} / {r.provider}
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-4">
              {keys.map((k) => (
                <div key={k}>
                  {fields[k]}
                  <strong className="block">{formatINR(r[k])}</strong>
                </div>
              ))}
            </div>
            <progress
              className="w-full accent-orange-600"
              value={pct}
              max={100}
            />
            <p className={pct >= 80 ? "text-orange-800 font-semibold" : ""}>
              {pct}% {mr ? "चलन झाले" : "of order value invoiced"} · {r.pending}{" "}
              {mr ? "प्रलंबित" : "unsettled"} · {r.idle}{" "}
              {mr ? "शून्य वापर" : "zero-use reports"}
            </p>
          </article>
        );
      })}
    </div>
  );
}
