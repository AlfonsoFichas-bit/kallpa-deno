import { Head } from "fresh/runtime";
import { define } from "../utils.ts";
import LoginForm from "../islands/LoginForm.tsx";

export const handler = define.handlers({
  GET(ctx) {
    const nextParam = ctx.url.searchParams.get("next") ?? "/";
    return {
      data: {
        apiBaseUrl: ctx.state.apiBaseUrl,
        nextPath: nextParam,
      },
    };
  },
});

export default define.page<typeof handler>(function LoginPage({ data }) {
  return (
    <>
      <Head>
        <title>Iniciar sesión — Kallpa</title>
      </Head>
      <LoginForm apiBaseUrl={data.apiBaseUrl} nextPath={data.nextPath} />
    </>
  );
});
