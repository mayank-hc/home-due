import { test, expect } from "vitest";
import ICAL from "ical.js";
import { calendarFile } from "../src/lib/calendar";

test("private all-day calendar dates, stable per occurrence across edits", () => {
  const item = {
    id: "40000000-0000-4000-8000-000000000001",
    sequence: 2,
    due: "2028-02-29",
    title: "Private",
    amount: 12345,
  };
  const parse = (s: string) =>
    new ICAL.Event(
      new ICAL.Component(ICAL.parse(s)).getFirstSubcomponent("vevent")!,
    );
  const file = calendarFile(item);
  const event = parse(file);
  expect(event.startDate.isDate).toBe(true);
  expect(event.startDate.toString()).toBe("2028-02-29");
  expect(event.endDate.toString()).toBe("2028-03-01");
  expect(file).not.toMatch(/Private|12345/);
  expect(file).toContain("CLASS:PRIVATE\r\n");
  const moved = parse(calendarFile({ ...item, due: "2028-12-31" }));
  expect(moved.uid).toBe(event.uid);
  expect(moved.endDate.toString()).toBe("2029-01-01");
  expect(parse(calendarFile({ ...item, sequence: 3 })).uid).not.toBe(event.uid);
  expect(() => calendarFile({ ...item, due: "2028-02-31" })).toThrow();
});
