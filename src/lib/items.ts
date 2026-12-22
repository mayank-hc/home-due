export const kinds = {
  bill: "Bill",
  service: "Service",
  warranty: "Warranty",
  document: "Document",
  insurance: "Insurance",
};
export const units = ["days", "months", "years"] as const;
export type Item = {
  sequence?: number;
  latest?: boolean;
  estimated?: boolean;
  insurer?: string | null;
  cover?: number | null;
  id: string;
  version: number;
  kind: keyof typeof kinds;
  title: string;
  subject: string | null;
  due: string;
  amount: number | null;
  count: number | null;
  unit: (typeof units)[number] | null;
  basis: "completion" | "fixed" | null;
  status: "open" | "done";
  completed: string | null;
  paid: number | null;
  paidOn: string | null;
};
export function todayIST() {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 10);
}
export function paise(value: unknown) {
  if (value === "") return null;
  if (typeof value !== "string" || !/^\d{1,12}(\.\d{1,2})?$/.test(value))
    return undefined;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
function date(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= "1900-01-01" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}
export function itemValues(change: unknown, input: unknown) {
  if (change === "delete") return {};
  if (!input || typeof input !== "object") return;
  const fields = input as Record<string, unknown>;
  if (change === "complete") {
    const paid = paise(fields.paid);
    if (paid === undefined) return;
    if (paid === null) return { paid: null, paidOn: null };
    if (!date(fields.paidOn) || fields.paidOn > todayIST()) return;
    return { paid, paidOn: fields.paidOn };
  }
  if (change !== "edit" && change !== "create") return;
  const { title, kind, subject, due, unit, count } = fields;
  const amount = paise(fields.amount);
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 100 ||
    typeof subject !== "string" ||
    subject.length > 80 ||
    typeof kind !== "string" ||
    !Object.hasOwn(kinds, kind) ||
    !date(due) ||
    amount === undefined
  )
    return;
  if (
    unit !== "" &&
    (!units.some((u) => u === unit) ||
      typeof count !== "string" ||
      !/^[1-9]\d{0,2}$/.test(count))
  )
    return;
  return {
    kind,
    title: title.trim(),
    subject: subject.trim(),
    due,
    amount,
    unit: unit || null,
    count: unit ? Number(count) : null,
  };
}
