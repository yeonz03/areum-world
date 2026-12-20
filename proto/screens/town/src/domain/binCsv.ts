import { z } from "zod";
import type { BinRow } from "./bins";

export const BIN_TIMEOUT_MS = 8000;
export const SEOUL_BBOX = [37.434159, 126.800481, 37.677554, 127.179759] as const;
const header = "type,lat,lon,name,address,detail,sub,agency,phone,baseDate";
const decimal = z.string().trim().regex(/^\d+(?:\.\d+)?$/).transform(Number);
const text = z.string();
const csvRow = z.tuple([
  z.enum(["trash", "battery", "clothes", "medicine"]),
  decimal.pipe(z.number().min(SEOUL_BBOX[0]).max(SEOUL_BBOX[2])),
  decimal.pipe(z.number().min(SEOUL_BBOX[1]).max(SEOUL_BBOX[3])),
  text, text, text, text, text, text, text,
]);

export function parseBinCsv(text: string): BinRow[] {
  const rows: BinRow[] = [];
  const source = text.replace(/^\uFEFF/, "");
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n?|\n|$)/y;
  let columns: string[] = [];
  let first = true;
  while (field.lastIndex < source.length) {
    const start = field.lastIndex;
    const match = field.exec(source);
    if (!match) {
      if (first) return [];
      const end = source.indexOf("\n", start);
      if (end < 0) break;
      field.lastIndex = end + 1;
      columns = [];
      continue;
    }
    columns.push(match[1]?.replace(/""/g, '"') ?? match[2]);
    if (match[3] === ",") {
      if (field.lastIndex < source.length) continue;
      columns.push("");
    }
    if (first) {
      if (columns.length !== 10 || columns.join(",") !== header) return [];
      first = false;
    } else {
      const parsed = csvRow.safeParse(columns);
      if (parsed.success) rows.push(parsed.data);
    }
    columns = [];
  }
  return rows;
}

export async function loadBinCsv(request: typeof fetch = fetch): Promise<BinRow[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BIN_TIMEOUT_MS);
  try {
    const response = await request(`${import.meta.env.BASE_URL}data/bins/seoul-extra.csv`, { signal: controller.signal });
    return response.ok ? parseBinCsv(await response.text()) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
