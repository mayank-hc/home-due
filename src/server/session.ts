import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
export async function sessionClient(
  url: string,
  key: string,
  secure: boolean,
  headers: Headers,
) {
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes, extra) {
        for (const [name, value] of Object.entries(extra ?? {}))
          headers.set(name, value);
        for (const { name, value, options } of changes)
          jar.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure,
            path: "/",
          });
      },
    },
  });
}
