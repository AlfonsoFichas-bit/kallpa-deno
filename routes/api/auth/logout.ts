import { define } from "../../../utils.ts";
import {
  buildClearRefreshCookieHeader,
  verifySameOriginCsrf,
} from "../../../lib/auth/server.ts";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

export const handler = define.handlers({
  POST(ctx) {
    if (!verifySameOriginCsrf(ctx.req)) {
      return new Response(
        JSON.stringify({ message: "forbidden origin" }),
        { status: 403, headers: JSON_HEADERS },
      );
    }

    const headers = new Headers(JSON_HEADERS);
    headers.set("Set-Cookie", buildClearRefreshCookieHeader(ctx.req));

    return new Response(JSON.stringify({ message: "signed out" }), {
      status: 200,
      headers,
    });
  },
});
