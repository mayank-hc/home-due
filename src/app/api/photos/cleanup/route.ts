import { cleanup, photoServer } from "../../../../server/photos";
export async function POST(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([0-9a-f-]{36})$/)?.[1];
  if (!token || process.env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  try {
    const server = photoServer();
    const { data, error } = await server.rpc("consume_cleanup_ticket", {
      p_token: token,
    });
    if (error || data !== true) return new Response(null, { status: 403 });
    await cleanup(server);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
