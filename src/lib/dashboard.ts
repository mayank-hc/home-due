import { type Item, todayIST } from "./items";
export function dashboard(items: Item[], today = todayIST()) {
  const month = today.slice(0, 7);
  let scheduled = BigInt(0),
    paid = BigInt(0),
    missing = 0;
  const overdue: Item[] = [],
    upcoming: Item[] = [],
    done: Item[] = [];
  for (const item of items) {
    if (item.due.slice(0, 7) === month) {
      if (item.amount === null) missing++;
      else scheduled += BigInt(item.amount);
    }
    if (item.paidOn?.slice(0, 7) === month && item.paid !== null)
      paid += BigInt(item.paid);
    if (item.status === "done") done.push(item);
    else if (item.due < today) overdue.push(item);
    else upcoming.push(item);
  }
  return { scheduled, paid, missing, overdue, upcoming, done };
}
export function rupees(value: number | bigint) {
  const total = BigInt(value);
  const whole = total / BigInt(100),
    fraction = total % BigInt(100);
  return (
    "₹" +
    whole.toLocaleString("en-IN") +
    (fraction ? "." + String(fraction).padStart(2, "0") : "")
  );
}
