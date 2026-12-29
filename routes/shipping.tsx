import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import ShippingView from "../islands/ShippingView.tsx";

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

export default define.page<typeof handler>(function ShippingPage({ data }) {
  return (
    <>
      <Head>
        <title>Zonas de envío — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/shipping"
        pageTitle="Zonas de envío"
        pageSubtitle="Configura las tarifas y tiempos estimados de entrega que el asistente ofrece a tus clientes."
        initialStoreId={data.initialStoreId}
      >
        <ShippingView />
      </AppShell>
    </>
  );
});
