import type { Item } from "./items";

// The series UUID is random and the sequence survives rescheduling.
export function calendarFile(
  item: Pick<Item, "id" | "sequence" | "due">,
  now = new Date(),
) {
  const start = new Date(item.due + "T00:00:00Z");
  if (
    !/^[a-f0-9-]{36}$/i.test(item.id) ||
    !Number.isSafeInteger(item.sequence) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(item.due) ||
    start.toISOString().slice(0, 10) !== item.due
  )
    throw new Error("Invalid due date");
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  start.setUTCDate(start.getUTCDate() + 1);
  const end =
    start.getUTCFullYear() > 9999
      ? "DURATION:P1D"
      : "DTEND;VALUE=DATE:" +
        start.toISOString().slice(0, 10).replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HomeDue//Reminders//EN",
    "BEGIN:VEVENT",
    "UID:" + item.id + "-" + item.sequence + "@homedue.hostingcultures.com",
    "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + item.due.replaceAll("-", ""),
    end,
    "SUMMARY:HomeDue reminder",
    "CLASS:PRIVATE",
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
export function downloadCalendar(item: Item) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([calendarFile(item)], { type: "text/calendar;charset=utf-8" }),
  );
  link.href = url;
  link.download = "homedue-" + item.due + ".ics";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
