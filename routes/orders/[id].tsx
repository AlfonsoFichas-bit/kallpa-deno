import { Head } from "fresh/runtime";
import { define } from "../../utils.ts";
import { parseInitialStoreIdFromUrl } from "../../lib/route_helpers.ts";
import AppShell from "../../islands/AppShell.tsx";
import OrderDetailView from "../../islands/OrderDetailView.tsx";
import { ErrorState } from "../../components/States.tsx";

export const handler = define.handlers({
  GET(ctx) {
    const parsedId = Number(ctx.params.id);
    const validId = Number.isInteger(parsedId) && parsedId > 0
      ? parsedId
      : null;
    return {
      data: {
        apiBaseUrl: ctx.state.apiBaseUrl,
        initialStoreId: parseInitialStoreIdFromUrl(ctx.url),
        orderId: validId,
      },
    };
  },
});

export default define.page<typeof handler>(function OrderDetailPage({ data }) {
  return (
    <>
      <Head>
        <title>
          {data.orderId
            ? `Pedido #${data.orderId} — Kallpa`
            : "Pedido — Kallpa"}
        </title>
      </Head>
      <AppShell
        apiBaseUrl={data.apiBaseUrl}
        currentPath="/orders"
        pageTitle={data.orderId ? `Pedido #${data.orderId}` : "Pedido inválido"}
        initialStoreId={data.initialStoreId}
      >
        {data.orderId ? <OrderDetailView orderId={data.orderId} /> : (
          <ErrorState
            title="Identificador de pedido inválido"
            message="El número de pedido en la dirección debe ser un entero positivo."
            backHref="/orders"
            backLabel="Volver a pedidos"
          />
        )}
      </AppShell>
    </>
  );
});
