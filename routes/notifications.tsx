import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import NotificationsView from "../islands/NotificationsView.tsx";

export const handler = define.handlers({
  GET(ctx) {
    return {
      data: {
        apiBaseUrl: ctx.state.apiBaseUrl,
        initialStoreId: parseInitialStoreIdFromUrl(ctx.url),
      },
    };
  },
});

export default define.page<typeof handler>(
  function NotificationsPage({ data }) {
    return (
      <>
        <Head>
          <title>Notificaciones — Kallpa</title>
        </Head>
        <AppShell
          apiBaseUrl={data.apiBaseUrl}
          currentPath="/notifications"
          pageTitle="Notificaciones"
          pageSubtitle="Alertas automáticas de ventas confirmadas, pagos por Telegram y advertencias de stock bajo."
          initialStoreId={data.initialStoreId}
        >
          <NotificationsView />
        </AppShell>
      </>
    );
  },
);
