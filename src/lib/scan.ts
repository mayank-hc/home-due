import { paise } from "./items";

export type BillDraft = {
  amount: string;
  due: string;
  biller: string;
  type: string;
};
export type BillScan = {
  draft: BillDraft;
  excerpt: string | null;
  blocked: boolean;
};
const prohibited =
  /\b(?:insurance|policy|insurer|insured|passport|licen[sc]e|aadhaa?r|aadhar|UIDAI|identity|voter|permanent account|PAN card|warranty|driving|registration certificate)\b/i;
const monthNames = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

function dueDate(value: string) {
  const parts = value.toLowerCase().split(/[\s./-]+/);
  if (parts.length !== 3) return "";
  const [d, m, y] =
    parts[0].length === 4 ? [parts[2], parts[1], parts[0]] : parts;
  const month = /^\d+$/.test(m)
    ? Number(m)
    : monthNames.indexOf(m.slice(0, 3)) + 1;
  const date = [y, String(month).padStart(2, "0"), d.padStart(2, "0")].join(
    "-",
  );
  return /^(19|20)\d\d-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().startsWith(date)
    ? date
    : "";
}

const money =
  /^(?:amount due|total payable|amount payable|total amount(?: due| payable)?|net payable|grand total|bill amount|balance due|total)\s*[:=]?\s*(?:INR|Rs\.?|₹)?\s*([0-9OIl,]{1,12}(?:\.[0-9OIl]{1,2})?)(?:\s*\/-)?$/i;
const due =
  /^(?:payment due date|due date|pay by|payment due|last date (?:for|of) payment)\s*[:=-]?\s*((?:[0-9OIl]{1,2}[-./ ](?:[0-9OIl]{1,2}|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[-./ ][0-9OIl]{4})|[0-9OIl]{4}[-./][0-9OIl]{2}[-./][0-9OIl]{2})$/i;

function decimal(raw: string) {
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
      raw,
    )
  )
    return "";
  const value = raw.replaceAll(",", "");
  return paise(value) == null ? "" : value;
}
const single = (values: Set<string>) =>
  values.size === 1 ? [...values][0] : "";

export function parseBill(text: string): BillScan {
  const draft: BillDraft = { amount: "", due: "", biller: "", type: "" };
  if (prohibited.test(text)) return { draft, blocked: true, excerpt: null };
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/\s+/g, " "))
    .filter((l) => l.length > 0 && l.length <= 125);
  const amounts = new Set<string>(),
    dates = new Set<string>();
  for (const line of lines) {
    const a = money.exec(line)?.[1],
      d = due.exec(line)?.[1];
    if (a) amounts.add(a);
    if (d) dates.add(d);
    const named =
      /^(?:biller|merchant|supplier|billed by|provider)\s*[:=-]\s*([a-z][a-z0-9 &.'-]{1,79})$/i.exec(
        line,
      );
    if (named && !draft.biller) draft.biller = named[1];
  }
  draft.type =
    /\b(electricity|water|broadband|internet|gas|mobile|telephone|maintenance|rent|DTH)\b/i.exec(
      text,
    )?.[1] ?? "";
  const amount = single(amounts),
    date = single(dates);
  draft.amount = decimal(amount);
  draft.due = dueDate(date);

  // Reconstruct only known labels and numeric candidates, never caller-supplied prose.
  const labels: string[] = [];
  if (!draft.amount && amount && amount.replace(/\D/g, "").length <= 9)
    labels.push("Amount due: " + amount);
  if (!draft.due && date) labels.push("Due date: " + date);
  const hasBill =
    /\b(?:bill|invoice|receipt|amount due|total payable|payment due date)\b/i.test(
      text,
    );
  const eligible =
    hasBill &&
    amounts.size <= 1 &&
    dates.size <= 1 &&
    ((!draft.amount && labels.some((l) => l.startsWith("Amount"))) ||
      (!draft.due && !!date));
  return {
    draft,
    blocked: false,
    excerpt: eligible ? labels.join("\n") : null,
  };
}

export function safeExcerpt(input: unknown): input is string {
  if (typeof input !== "string" || !input || input.length > 90) return false;
  const result = parseBill("Bill\n" + input);
  return result.excerpt === input && !(result.draft.amount && result.draft.due);
}

export function validateDraft(raw: unknown): BillDraft {
  if (!raw || typeof raw !== "object") throw Error("response");
  const fields = raw as Record<string, unknown>;
  const get = (key: string, max: number) => {
    const v = fields[key];
    if (v === null) return "";
    if (typeof v !== "string" || v.length > max || /[\u0000-\u001f<>]/.test(v))
      throw Error("response");
    return v.trim();
  };
  const amount = get("amount", 15),
    due = get("due_date", 10);
  if ((amount && paise(amount) == null) || (due && dueDate(due) !== due))
    throw Error("response");
  return { amount, due, biller: get("biller", 80), type: get("bill_type", 60) };
}
