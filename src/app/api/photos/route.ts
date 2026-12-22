import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "../../../server/session";
import {
  photoServer,
  cleanPhoto,
  photoLimit,
  checkedDownload,
  cleanup,
  validPath,
} from "../../../server/photos";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function POST(req: NextRequest) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const reply = (status: number, message: string, data?: unknown) =>
    NextResponse.json({ message, data }, { status, headers });
  const invalid = () =>
    reply(400, "Choose a valid JPEG or PNG photo up to 2 MB.");
  if (
    req.headers.get("origin") !==
    req.nextUrl.protocol + "//" + req.headers.get("host")
  )
    return reply(403, "Request refused.");
  const home = req.headers.get("x-home") ?? "",
    item = req.headers.get("x-item") ?? "",
    seq = Number(req.headers.get("x-sequence")),
    photo = req.headers.get("x-photo"),
    action = req.headers.get("x-action") ?? "";
  if (
    !uuid.test(home) ||
    !uuid.test(item) ||
    !Number.isSafeInteger(seq) ||
    seq < 1 ||
    seq > 2147483647 ||
    !["list", "upload", "open", "remove"].includes(action) ||
    (["open", "remove"].includes(action)
      ? !photo || !uuid.test(photo)
      : photo !== null)
  )
    return invalid();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !process.env.PHOTO_STORAGE_KEY)
    return reply(503, "Photo storage isn’t configured yet.");
  try {
    const db = await sessionClient(
      url,
      key,
      req.nextUrl.protocol === "https:",
      headers,
    );
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user?.email_confirmed_at) return reply(401, "Sign in again.");
    const server = photoServer();
    const { data: ticket, error } = await server.rpc("photo_ticket", {
      p_user: user.id,
    });
    if (error || !ticket) throw Error("configuration");
    async function authorize(
      operation: string,
      target = photo,
      bytes: number | null = null,
    ) {
      const { data, error } = await db.rpc("photo_action", {
        p_ticket: ticket,
        p_action: operation,
        p_home: home,
        p_item: item,
        p_seq: seq,
        p_photo: target,
        p_bytes: bytes,
      });
      if (error)
        throw Error(error.message === "photo_limit" ? "limit" : "access");
      return data;
    }
    const bucket = server.storage.from("home-photos");
    if (action === "list") return reply(200, "", await authorize("list"));
    if (action === "open") {
      const file = await checkedDownload(
        async () => (await authorize("open")).path,
        async (path) => {
          const { data, error } = await bucket.download(path);
          if (error || !data) throw Error("download");
          return data;
        },
      );
      headers.set("Content-Type", "image/jpeg");
      headers.set("Content-Disposition", 'inline; filename="photo.jpg"');
      return new Response(file, { headers });
    }
    if (action === "remove") {
      await authorize("remove");
      await cleanup(server).catch(() => {}); // The cron retries retained purge entries.
      return reply(200, "Photo removed.");
    }
    if (
      !req.body ||
      Number(req.headers.get("content-length")) > photoLimit ||
      req.headers.get("x-confirm-photo") !== "yes"
    )
      return invalid();
    await authorize("can_upload");
    let bytes: Buffer;
    try {
      const reader = req.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.length;
        if (size > photoLimit) {
          await reader.cancel();
          return invalid();
        }
        chunks.push(chunk.value);
      }
      bytes = await cleanPhoto(
        Buffer.concat(chunks),
        req.headers.get("content-type") ?? "",
      );
    } catch {
      return invalid();
    }
    const reservation = await authorize("reserve", null, bytes.length);
    if (!validPath(reservation.path)) throw Error("storage");
    const upload = await bucket.upload(reservation.path, bytes, {
      contentType: "image/jpeg",
      cacheControl: "0",
      upsert: false,
    });
    if (upload.error) throw Error("upload");
    await authorize("finish", reservation.id);
    return reply(200, "Photo saved.");
  } catch (e) {
    if (e instanceof Error && e.message === "limit")
      return reply(
        409,
        "Photo storage is full. Ask the Owner to remove old photos or try later. Manual entry still works.",
      );
    if (e instanceof Error && e.message === "access")
      return reply(
        403,
        "Photo unavailable. Check your membership and refresh.",
      );
    return reply(503, "Couldn’t complete the photo request. Try again later.");
  }
}
