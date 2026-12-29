import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import DashboardView from "../islands/DashboardView.tsx";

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

export default define.page<typeof handler>(function HomePage({ data }) {
  return (
    <>
      <Head>
        <title>Resumen — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/"
        pageTitle="Resumen operativo"
        pageSubtitle="Vista en tiempo real de tus ventas, pedidos generados por el asistente de Telegram y alertas de inventario."
        initialStoreId={data.initialStoreId}
        primaryActionLabel="Consola de chat IA"
        primaryActionHref="/chat"
      >
        <DashboardView />
      </AppShell>
    </>
  );
});
