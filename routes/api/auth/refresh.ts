import { define } from "../../../utils.ts";
import {
  buildClearRefreshCookieHeader,
  buildRefreshCookieHeader,
  getServerApiBaseUrl,
  readRefreshCookie,
  verifySameOriginCsrf,
} from "../../../lib/auth/server.ts";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

export const handler = define.handlers({
  async POST(ctx) {
    if (!verifySameOriginCsrf(ctx.req)) {
      return new Response(
        JSON.stringify({ message: "forbidden origin" }),
        { status: 403, headers: JSON_HEADERS },
      );
    }

    const currentRefreshToken = readRefreshCookie(ctx.req);
    if (!currentRefreshToken) {
      return new Response(
        JSON.stringify({ message: "invalid or expired refresh token" }),
        { status: 401, headers: JSON_HEADERS },
      );
    }

    const apiBaseUrl = getServerApiBaseUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    let upstream: Response;
    try {
      upstream = await fetch(`${apiBaseUrl}/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ refresh_token: currentRefreshToken }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return new Response(
        JSON.stringify({ message: "upstream unavailable" }),
        { status: 502, headers: JSON_HEADERS },
      );
    } finally {
      clearTimeout(timer);
    }

    const responseHeaders = new Headers(JSON_HEADERS);
    const requestId = upstream.headers.get("x-request-id");
    if (requestId) {
      responseHeaders.set("X-Request-Id", requestId);
    }

    if (!upstream.ok) {
      if (upstream.status === 401 || upstream.status === 400) {
        responseHeaders.set(
          "Set-Cookie",
          buildClearRefreshCookieHeader(ctx.req),
        );
      }
      return new Response(
        JSON.stringify({ message: "invalid or expired refresh token" }),
        { status: upstream.status, headers: responseHeaders },
      );
    }

    let tokens: unknown;
    try {
      tokens = await upstream.json();
    } catch {
      return new Response(
        JSON.stringify({ message: "internal server error" }),
        { status: 502, headers: responseHeaders },
      );
    }

    if (
      typeof tokens !== "object" ||
      tokens === null ||
      typeof (tokens as { access_token?: unknown }).access_token !== "string" ||
      typeof (tokens as { refresh_token?: unknown }).refresh_token !== "string"
    ) {
      return new Response(
        JSON.stringify({ message: "internal server error" }),
        { status: 502, headers: responseHeaders },
      );
    }

    const { access_token, refresh_token } = tokens as {
      access_token: string;
      refresh_token: string;
    };

    // Always rotate both tokens per docs/API.md
    responseHeaders.set(
      "Set-Cookie",
      buildRefreshCookieHeader(refresh_token, ctx.req),
    );

    return new Response(JSON.stringify({ access_token }), {
      status: 200,
      headers: responseHeaders,
    });
  },
});
