import { handle, ok } from "@/server/lib/response";
import { health } from "@/server/services/release.service";

export const GET = handle(async () => {
  const data = await health();
  return ok(data, data.ok ? 200 : 503);
});
