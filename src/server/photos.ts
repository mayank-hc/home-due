import sharp from "sharp";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const photoLimit = 2000000;
export async function cleanPhoto(bytes: Buffer, type: string) {
  if (!bytes.length || bytes.length > photoLimit) throw Error("size");
  const format =
    type === "image/jpeg" ? "jpeg" : type === "image/png" ? "png" : null;
  if (
    !format ||
    (format === "jpeg"
      ? !bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      : !bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
  )
    throw Error("format");
  const image = sharp(bytes, { limitInputPixels: 20000000, failOn: "warning" });
  const metadata = await image.metadata();
  if (
    metadata.format !== format ||
    (metadata.pages ?? 1) > 1 ||
    metadata.width > 10000 ||
    metadata.height > 10000
  )
    throw Error("format");
  // Rebuild from decoded pixels. Sharp omits source metadata by default.
  const result = await image
    .rotate()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 85 })
    .toBuffer();
  if (result.length > photoLimit) throw Error("size");
  return result;
}

export function photoServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.PHOTO_STORAGE_KEY;
  if (!url || !key) throw Error("unavailable");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
export const validPath = (path: unknown): path is string =>
  typeof path === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\.jpg$/.test(path);
export async function cleanup(server: SupabaseClient) {
  const { data, error } = await server.rpc("photo_cleanup", { p_done: null });
  if (error || !Array.isArray(data) || !data.every(validPath))
    throw Error("cleanup");
  if (!data.length) return;
  const result = await server.storage.from("home-photos").remove(data);
  if (result.error) throw Error("purge");
  await Promise.all(
    data.map(async (path) => {
      const { error } = await server.rpc("photo_cleanup", { p_done: path });
      if (error) throw Error("retry");
    }),
  );
}

export async function checkedDownload(
  lookup: () => Promise<string>,
  read: (path: string) => Promise<Blob>,
) {
  const path = await lookup();
  if (!validPath(path)) throw Error("access");
  const file = await read(path);
  if (
    file.size > photoLimit ||
    file.type !== "image/jpeg" ||
    (await lookup()) !== path
  )
    throw Error("access");
  return file;
}
