import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import CustomersView from "../islands/CustomersView.tsx";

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

export default define.page<typeof handler>(function CustomersPage({ data }) {
  return (
    <>
      <Head>
        <title>Clientes — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/customers"
        pageTitle="Clientes y prospectos"
        pageSubtitle="Directorio sincronizado con Telegram ordenado por valor histórico de compras (LTV)."
        initialStoreId={data.initialStoreId}
      >
        <CustomersView />
      </AppShell>
    </>
  );
});
