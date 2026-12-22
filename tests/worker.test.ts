import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test, vi } from "vitest";

test("lock screen uses fixed wording and a stable tag, and opens the app", () => {
  const listeners = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn();
  const openWindow = vi.fn();
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: {
      addEventListener: listeners.set.bind(listeners),
      registration: { showNotification },
      clients: { openWindow },
    },
  });
  const id = "50000000-0000-4000-8000-000000000001";
  for (const message of [id, id, "Sensitive household title"]) {
    listeners.get("push")!({
      data: { text: () => message },
      waitUntil: vi.fn(),
    });
  }
  expect(showNotification.mock.calls[0][1].tag).toBe("due-" + id);
  expect(showNotification.mock.calls[0]).toEqual(showNotification.mock.calls[1]);
  expect(JSON.stringify(showNotification.mock.calls)).not.toContain("Sensitive");
  listeners.get("notificationclick")!({
    notification: { close: vi.fn() },
    waitUntil: vi.fn(),
  });
  expect(openWindow).toHaveBeenCalledWith("/");
});
