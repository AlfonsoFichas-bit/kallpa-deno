import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import StoreSettingsView from "../islands/StoreSettingsView.tsx";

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

export default define.page<typeof handler>(function StorePage({ data }) {
  return (
    <>
      <Head>
        <title>Tienda y Bot — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/store"
        pageTitle="Tienda y Bot de Telegram"
        pageSubtitle="Configura el token del bot, las instrucciones del asistente IA, tu moneda operativa y la imagen QR de cobro."
        initialStoreId={data.initialStoreId}
      >
        <StoreSettingsView />
      </AppShell>
    </>
  );
});
