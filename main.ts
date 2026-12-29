import { App, staticFiles } from "fresh";
import { type State } from "./utils.ts";
import {
  buildSecurityHeaders,
  getServerApiBaseUrl,
  readRefreshCookie,
} from "./lib/auth/server.ts";

export const app = new App<State>();

app.use(staticFiles());

app.use(async (ctx) => {
  const apiBaseUrl = getServerApiBaseUrl();
  ctx.state.apiBaseUrl = apiBaseUrl;
  ctx.state.hasRefreshCookie = readRefreshCookie(ctx.req) !== null;

  const response = await ctx.next();

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    const securityHeaders = buildSecurityHeaders(apiBaseUrl);
    for (const [key, value] of Object.entries(securityHeaders)) {
      if (!response.headers.has(key)) {
        response.headers.set(key, value);
      }
    }
  }

  return response;
});

app.fsRoutes();
