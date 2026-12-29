import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import { parseInitialStoreIdFromUrl } from "../lib/route_helpers.ts";
import AppShell from "../islands/AppShell.tsx";
import ChatConsole from "../islands/ChatConsole.tsx";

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

export default define.page<typeof handler>(function ChatPage({ data }) {
  return (
    <>
      <Head>
        <title>Chats IA — Kallpa</title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/chat"
        pageTitle="Consola de chats IA"
        pageSubtitle="Controla y prueba cómo el asistente de ventas responde a tus clientes de Telegram, valida stock, crea pedidos y entrega tu QR de cobro."
        initialStoreId={data.initialStoreId}
        primaryActionLabel="Ver pedidos"
        primaryActionHref="/orders"
      >
        <ChatConsole />
      </AppShell>
    </>
  );
});
