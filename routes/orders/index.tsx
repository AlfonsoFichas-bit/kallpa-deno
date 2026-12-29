import { Head } from "fresh/runtime";
import { define } from "../../utils.ts";
import { parseInitialStoreIdFromUrl } from "../../lib/route_helpers.ts";
import AppShell from "../../islands/AppShell.tsx";
import OrdersView from "../../islands/OrdersView.tsx";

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

export default define.page<typeof handler>(function OrdersPage({ data }) {
  return (
    <>
      <Head>
        <title>Pedidos — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/orders"
        pageTitle="Pedidos"
        pageSubtitle="Sigue el ciclo completo de los pedidos generados por el asistente de Telegram y los registrados manualmente."
        initialStoreId={data.initialStoreId}
      >
        <OrdersView />
      </AppShell>
    </>
  );
});
