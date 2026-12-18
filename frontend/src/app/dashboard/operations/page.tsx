"use client";
import { useState } from "react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { usePagedList } from "@/components/dashboard/PagedList";
import {
  useOptions,
  RowsPlaceholder,
  Retry,
} from "@/components/dashboard/queries";
import { useActions } from "@/components/dashboard/Actions";
import { formatINR } from "@/lib/utils";
type Order = {
  id: string;
  workOrderNo: string;
  requisition?: {
    lineItems?: {
      skuCode: string;
      serviceName: string;
      quantity: number;
      unitRate: string;
    }[];
  };
};
type Usage = {
  id: string;
  workOrder: Order;
  start: string;
  end: string;
  amount: string;
  items: { skuCode: string; quantity: string; amount: string }[];
  invoice?: { invoiceNo: string; status: string };
};
type Ticket = {
  id: string;
  workOrder: Order;
  subject: string;
  description: string;
  resolution?: string;
};
export default function Operations() {
  const { user } = useDashboardUser();
  const { tr, save, busy, message, setMessage } = useActions();
  const [support, setSupport] = useState(false);
  const [id, select] = useState("");
  const [q, search] = useState("");
  const [items, setItems] = useState<{ skuCode: string; quantity: string }[]>(
    [],
  );
  const canReport =
    user.role === "CSP_PROVIDER" ||
    (user.id.startsWith("demo-") && user.role === "MAHAIT_ADMIN");
  const canCreate = support
    ? canReport ||
      user.role === "DEPT_NODAL_OFFICER" ||
      user.role === "MAHAIT_REVIEWER"
    : canReport;
  const orders = useOptions<Order>(
    canCreate ? "/api/work-orders?view=options" : null,
    "workOrders",
  );
  const current = orders.items.find((o) => o.id === id);
  const list = usePagedList<Usage>(support ? null : "/api/usage", "usage", q);
  const tickets = usePagedList<Ticket>(
    support ? "/api/tickets" : null,
    "tickets",
  );
  const view = support ? tickets : list;
  async function upload(file?: File) {
    setItems([]);
    setMessage("");
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error("1 MB maximum");
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        sheetRows: 502,
      });
      const sheet = book.Sheets[book.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
      });
      if (
        rows.shift()?.join(",") !== "skuCode,quantity" ||
        !rows.length ||
        rows.length > 500
      )
        throw Error("Expected skuCode,quantity and 1–500 rows");
      const parsed = rows.map(([skuCode, quantity]) => ({
        skuCode: skuCode?.trim(),
        quantity: quantity?.trim(),
      }));
      if (
        parsed.some((x) => !x.skuCode || !/^\d+(\.\d{1,6})?$/.test(x.quantity))
      )
        throw Error("Invalid SKU or quantity");
      setItems(parsed);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Invalid file");
    }
  }
  return (
    <div className="pilot space-y-5">
      <h1 className="text-2xl">
        {tr("Monthly usage & service issues", "मासिक वापर आणि सेवा तक्रारी")}
      </h1>
      <div className="flex gap-2 flex-wrap">
        {[tr("Usage", "वापर"), tr("Service issues", "तक्रारी")].map(
          (label, i) => (
            <button
              key={i}
              aria-pressed={support === !!i}
              onClick={() => {
                setSupport(!!i);
                setMessage("");
                setItems([]);
              }}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {orders.isError && <Retry retry={orders.refetch} />}
      {canCreate && (
        <form
          key={String(support)}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            if (
              await save(
                support ? "tickets" : "usage",
                support ? data : { ...data, items },
              )
            ) {
              form.reset();
              select("");
              setItems([]);
            }
          }}
        >
          <label>
            {tr("Work order", "कार्यादेश")}
            <select
              required
              name="workOrderId"
              value={id}
              onChange={(e) => {
                select(e.target.value);
                setItems([]);
              }}
            >
              <option value="">—</option>
              {orders.items.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.workOrderNo}
                </option>
              ))}
            </select>
          </label>
          {support ? (
            <>
              <label>
                {tr("Subject", "विषय")}
                <input required minLength={3} name="subject" />
              </label>
              <label>
                {tr("What went wrong?", "तक्रारीचा तपशील")}
                <textarea required minLength={5} name="description" />
              </label>
            </>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                {["start", "end"].map((key, i) => (
                  <label key={key}>
                    {i ? tr("Period end", "अखेर") : tr("Period start", "सुरुवात")}
                    <input required name={key} type="date" />
                  </label>
                ))}
              </div>
              <p>
                {tr(
                  "One report per order per calendar month. Include all SKUs, using zero for idle services. Saving again replaces an unbilled or disputed month.",
                  "प्रत्येक कार्यादेशासाठी दर महिन्याला एक अहवाल द्या. न वापरलेल्या सेवेसाठी शून्य लिहा. पुन्हा जतन केल्यास प्रलंबित किंवा विवादित अहवाल बदलेल.",
                )}
              </p>
              {current && (
                <>
                  <a
                    className="underline"
                    download="usage.csv"
                    href={
                      "data:text/csv;charset=utf-8," +
                      encodeURIComponent(
                        "skuCode,quantity\n" +
                          (current.requisition?.lineItems ?? [])
                            .map(
                              (i) =>
                                '"' + i.skuCode.replaceAll('"', '""') + '",0',
                            )
                            .join("\n"),
                      )
                    }
                  >
                    {tr("Download CSV template", "CSV नमुना")}
                  </a>
                  {current.requisition?.lineItems?.map((i) => (
                    <p key={i.skuCode}>
                      {i.skuCode} · {i.serviceName} · ≤ {i.quantity} ×{" "}
                      {formatINR(i.unitRate)}
                    </p>
                  ))}
                </>
              )}
              <label>
                CSV / XLSX
                <input
                  key={id}
                  type="file"
                  required
                  accept=".csv,.xlsx"
                  onChange={(e) => upload(e.target.files?.[0])}
                />
              </label>
              {items.map((x, i) => (
                <span key={i}>
                  {x.skuCode} · {x.quantity}
                </span>
              ))}
            </>
          )}
          <button disabled={busy || (!support && !items.length)}>
            {tr("Submit", "सादर करा")}
          </button>
        </form>
      )}
      {message}
      {!support && (
        <input
          placeholder={tr("Search by work order", "कार्यादेश शोधा")}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {view.loading ? (
        <RowsPlaceholder />
      ) : (
        !view.failed &&
        !view.items.length && <p>{tr("No records yet", "नोंदी उपलब्ध नाहीत")}</p>
      )}
      {support
        ? tickets.items.map((x) => (
            <article key={x.id}>
              <strong>
                {x.workOrder.workOrderNo} · {x.subject}
              </strong>
              <p>{x.description}</p>
              {x.resolution ? (
                <p>
                  {tr("Resolved", "निराकरण")} · {x.resolution}
                </p>
              ) : user.role === "MAHAIT_REVIEWER" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save(
                      "tickets/" + x.id,
                      Object.fromEntries(new FormData(e.currentTarget)),
                      "PATCH",
                    );
                  }}
                >
                  <textarea name="resolution" required minLength={5} />
                  <button disabled={busy}>
                    {tr("Resolve", "निराकरण करा")}
                  </button>
                </form>
              ) : (
                tr("Open", "प्रलंबित")
              )}
            </article>
          ))
        : list.items.map((x) => (
            <article key={x.id}>
              <strong>
                {x.workOrder.workOrderNo} · {formatINR(x.amount)}
              </strong>
              <p>
                {x.start.slice(0, 10)} – {x.end.slice(0, 10)} ·{" "}
                {x.invoice?.invoiceNo ?? tr("Unbilled", "चलन नाही")}
              </p>
              {x.items.map((i) => (
                <p key={i.skuCode}>
                  {i.skuCode} · {i.quantity} · {formatINR(i.amount)}
                </p>
              ))}
            </article>
          ))}
      {view.controls}
    </div>
  );
}
