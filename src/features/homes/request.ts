type RequestData = Record<string, unknown>;
class HomeError extends Error {}
export async function request(body: RequestData) {
  const response = await fetch("/api/homes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new HomeError(result.message);
  return result.data;
}
export function message(error: unknown) {
  return error instanceof HomeError
    ? error.message
    : "Check your connection and refresh.";
}
