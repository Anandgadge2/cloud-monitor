// Preserve SKU text in CSV (including leading zeroes). Never accept a partial workbook.
export interface BoqTemplateSku {
  skuCode: string;
  serviceName?: string;
  unit?: string;
  unitRate?: string;
}

export async function downloadBoqTemplate(
  format: "csv" | "xlsx",
  rateCards: BoqTemplateSku[] = [],
) {
  const sampleRows: [string, string][] =
    rateCards.length > 0
      ? rateCards.slice(0, 3).map((rc) => [rc.skuCode, "1"])
      : [["SKU-EXAMPLE-01", "1"]];

  if (format === "csv") {
    const csvLines = [
      "skuCode,quantity",
      ...sampleRows.map(([code, qty]) => `${code},${qty}`),
    ];
    const blob = new Blob([csvLines.join("\r\n") + "\r\n"], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "boq-template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const XLSX = await import("xlsx");
  const aoa: (string | number)[][] = [
    ["skuCode", "quantity"],
    ...sampleRows.map(([code, qty]) => [code, Number(qty)]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = [{ wch: 24 }, { wch: 12 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "BoQ");
  XLSX.writeFile(book, "boq-template.xlsx");
}

export async function serviceRows(file: File) {
  if (!file.size || file.size > 1000000)
    throw Error("Choose a nonempty file up to 1 MB");
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw Error("Choose CSV or XLSX");
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), {
    type: "array",
    raw: true,
    sheetRows: 502,
    cellFormula: true,
  });
  if (book.SheetNames.length !== 1)
    throw Error("Use exactly one worksheet matching the downloaded template");
  const sheet = book.Sheets[book.SheetNames[0]];
  const range = XLSX.utils.decode_range(
    sheet["!fullref"] || sheet["!ref"] || "A1",
  );
  if (range.s.r !== 0 || range.s.c !== 0 || range.e.c !== 1 || range.e.r > 500)
    throw Error("Expected exactly 2 columns (skuCode, quantity) and 1–500 rows");
  if (Object.keys(sheet).some((key) => !key.startsWith("!") && sheet[key]?.f))
    throw Error("Replace formulas with plain values");
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  const header = rows
    .shift()
    ?.map((h) => String(h).trim())
    .join(",");
  if (header !== "skuCode,quantity" || !rows.length || rows.length > 500)
    throw Error("Header row must be skuCode,quantity with 1–500 data rows");
  const codes = rows.map(([code]) => String(code ?? "").trim());
  if (codes.some((c) => !c))
    throw Error("Empty skuCode found. Fill every row using the template format");
  if (new Set(codes).size !== codes.length)
    throw Error("Duplicate SKU code found in spreadsheet");
  return rows;
}
