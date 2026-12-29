import { define } from "../../../utils.ts";
import {
  buildRefreshCookieHeader,
  getServerApiBaseUrl,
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

    let body: unknown;
    try {
      body = await ctx.req.json();
    } catch {
      return new Response(
        JSON.stringify({ message: "invalid request payload" }),
        { status: 400, headers: JSON_HEADERS },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      typeof (body as { email?: unknown }).email !== "string" ||
      typeof (body as { password?: unknown }).password !== "string"
    ) {
      return new Response(
        JSON.stringify({ message: "validation failed" }),
        { status: 400, headers: JSON_HEADERS },
      );
    }

    const email = (body as { email: string }).email.trim();
    const password = (body as { password: string }).password;
    if (!email || !password) {
      return new Response(
        JSON.stringify({ message: "validation failed" }),
        { status: 400, headers: JSON_HEADERS },
      );
    }

    const apiBaseUrl = getServerApiBaseUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    let upstream: Response;
    try {
      upstream = await fetch(`${apiBaseUrl}/v1/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email, password }),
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

    const requestId = upstream.headers.get("x-request-id");
    const responseHeaders = new Headers(JSON_HEADERS);
    if (requestId) {
      responseHeaders.set("X-Request-Id", requestId);
    }

    if (!upstream.ok) {
      let message = "authentication failed";
      try {
        const errData: unknown = await upstream.json();
        if (
          typeof errData === "object" &&
          errData !== null &&
          typeof (errData as { message?: unknown }).message === "string"
        ) {
          message = (errData as { message: string }).message;
        }
      } catch {
        // Keep safe generic message
      }
      return new Response(JSON.stringify({ message }), {
        status: upstream.status,
        headers: responseHeaders,
      });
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

    responseHeaders.set(
      "Set-Cookie",
      buildRefreshCookieHeader(refresh_token, ctx.req),
    );

    // Return ONLY access_token to client memory; refresh_token stays HttpOnly
    return new Response(JSON.stringify({ access_token }), {
      status: 200,
      headers: responseHeaders,
    });
  },
});
