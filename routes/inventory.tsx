import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import InventoryView from "../islands/InventoryView.tsx";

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

export default define.page<typeof handler>(function InventoryPage({ data }) {
  return (
    <>
      <Head>
        <title>Inventario — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/inventory"
        pageTitle="Catálogo e inventario"
        pageSubtitle="Administra los productos, variantes y existencias que consulta en vivo tu asistente de Telegram."
        initialStoreId={data.initialStoreId}
      >
        <InventoryView />
      </AppShell>
    </>
  );
});
