import { define } from "../utils.ts";

export default define.page(function App({ Component }) {
  return (
    <html lang="es">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta
          name="description"
          content="Kallpa — Panel operativo para controlar el asistente de ventas IA en Telegram, pedidos, inventario, clientes y zonas de envío."
        />
        <title>Kallpa — Control de ventas y asistente IA</title>
      </head>
      <body class="bg-canvas text-ink font-sans antialiased min-h-screen selection:bg-accent-soft selection:text-accent">
        <Component />
      </body>
    </html>
  );
});
