// Preserve SKU text in CSV (including leading zeroes). Never accept a partial workbook.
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
  if (book.SheetNames.length !== 1) throw Error("Use one worksheet");
  const sheet = book.Sheets[book.SheetNames[0]];
  const range = XLSX.utils.decode_range(
    sheet["!fullref"] || sheet["!ref"] || "A1",
  );
  if (range.s.r !== 0 || range.s.c !== 0 || range.e.c !== 1 || range.e.r > 500)
    throw Error("Expected skuCode,quantity and 1–500 rows");
  if (Object.keys(sheet).some((key) => !key.startsWith("!") && sheet[key]?.f))
    throw Error("Replace formulas with values");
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
  const codes = rows.map(([code]) => code.trim());
  if (new Set(codes).size !== codes.length) throw Error("Duplicate SKU");
  return rows;
}
