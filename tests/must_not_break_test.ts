import {
  addCents,
  centsToApiDecimal,
  formatMoney,
  isSafeHttpUrl,
  multiplyCentsByQuantity,
  normalizeNonNegativeDecimalInput,
  parseDecimalToCents,
} from "../lib/money.ts";
import {
  decodeAccessToken,
  getRoleCapabilities,
  isClaimsExpired,
} from "../lib/auth/jwt.ts";
import {
  canTransitionOrderStatus,
  type Customer,
  getValidNextOrderStatuses,
  isTerminalOrderStatus,
  type StoreResponse,
} from "../lib/api/types.ts";
import {
  buildCustomerPatchPayload,
  buildStorePatchPayload,
  customerToDraft,
  storeToDraft,
} from "../lib/forms.ts";
import {
  applyAccessToken,
  clearSessionState,
  resetAuthFetchForTesting,
  selectSuperadminStore,
  setAuthFetchForTesting,
  storeSwitchVersionSignal,
  unreadNotificationsCountSignal,
} from "../lib/auth/session.ts";
import {
  resetHttpFetchForTesting,
  setHttpFetchForTesting,
  setUnauthorizedHandler,
} from "../lib/api/client.ts";
import { ordersApi, storesApi } from "../lib/api/endpoints.ts";
import { isApiError, translateApiError } from "../lib/api/errors.ts";

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEquals<T>(actual: T, expected: T, message: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message}\n  expected: ${b}\n  actual:   ${a}`);
  }
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

const FUTURE_EXP = Math.floor(Date.now() / 1000) + 900;

interface TestCase {
  name: string;
  fn: () => void | Promise<void>;
}

const tests: TestCase[] = [
  {
    name:
      "money: exact integer-cents arithmetic prevents 0.1 + 0.2 float drift",
    fn() {
      const a = parseDecimalToCents("0.10");
      const b = parseDecimalToCents("0.20");
      assertEquals(centsToApiDecimal(addCents(a, b)), "0.30", "0.10 + 0.20");

      const base = parseDecimalToCents("220.5");
      const extra = parseDecimalToCents("10");
      const unit = addCents(base, extra);
      const lineTotal = multiplyCentsByQuantity(unit, 3);
      assertEquals(centsToApiDecimal(lineTotal), "691.50", "(220.5+10)*3");

      assertEquals(
        normalizeNonNegativeDecimalInput("220,50"),
        null,
        "Rejects decimal comma",
      );
      assertEquals(
        normalizeNonNegativeDecimalInput("-5.00"),
        null,
        "Rejects negative decimal",
      );
      assertEquals(
        normalizeNonNegativeDecimalInput("15"),
        "15.00",
        "Normalizes integer to 2 decimals",
      );
      assert(
        formatMoney("1250.50", "BOB").includes("1"),
        "Formats BOB currency via Intl",
      );
    },
  },
  {
    name:
      "jwt & roles: decodes valid access token, rejects refresh token, enforces RBAC capabilities",
    fn() {
      const ownerToken = makeFakeJwt({
        user_id: 7,
        store_id: 3,
        role: "store_owner",
        type: "access",
        sub: "7",
        iat: FUTURE_EXP - 900,
        nbf: FUTURE_EXP - 900,
        exp: FUTURE_EXP,
      });
      const claims = decodeAccessToken(ownerToken);
      assert(claims !== null, "Valid store_owner access token decodes");
      assertEquals(claims?.role, "store_owner", "role");
      assertEquals(claims?.store_id, 3, "store_id");
      assert(!isClaimsExpired(claims!), "Not expired");

      const refreshToken = makeFakeJwt({
        user_id: 7,
        store_id: 3,
        role: "store_owner",
        type: "refresh",
        exp: FUTURE_EXP,
      });
      assertEquals(
        decodeAccessToken(refreshToken),
        null,
        "Rejects refresh token in access decoder",
      );

      const agentCaps = getRoleCapabilities("sales_agent");
      assert(!agentCaps.canManageCatalog, "sales_agent cannot manage catalog");
      assert(!agentCaps.canManageStock, "sales_agent cannot manage stock");
      assert(
        !agentCaps.canManageShipping,
        "sales_agent cannot manage shipping",
      );
      assert(!agentCaps.canManageStore, "sales_agent cannot manage store");
      assert(
        !agentCaps.canViewBotTokenPreview,
        "sales_agent cannot view bot token preview",
      );

      const adminCaps = getRoleCapabilities("superadmin");
      assert(adminCaps.isSuperAdmin, "superadmin flag");
      assert(adminCaps.canManageStore, "superadmin can manage store");
    },
  },
  {
    name:
      "order state machine: enforces exact docs/API.md transitions and terminal states",
    fn() {
      assertEquals(
        [...getValidNextOrderStatuses("draft")],
        ["pending_payment", "paid", "cancelled"],
        "draft transitions",
      );
      assertEquals(
        [...getValidNextOrderStatuses("pending_payment")],
        ["paid", "cancelled"],
        "pending_payment transitions",
      );
      assertEquals(
        [...getValidNextOrderStatuses("shipped")],
        ["delivered", "returned"],
        "shipped transitions",
      );
      assert(
        !canTransitionOrderStatus("draft", "delivered"),
        "draft -> delivered forbidden",
      );
      assert(isTerminalOrderStatus("delivered"), "delivered is terminal");
      assert(isTerminalOrderStatus("cancelled"), "cancelled is terminal");
      assert(isTerminalOrderStatus("returned"), "returned is terminal");
      assert(!isTerminalOrderStatus("paid"), "paid is not terminal");
    },
  },
  {
    name:
      "multi-tenant HTTP client: superadmin X-Store-ID rules, store_owner no header, /v1/stores/:id no header",
    async fn() {
      clearSessionState();
      const recorded: Array<{ url: string; headers: Record<string, string> }> =
        [];

      setHttpFetchForTesting((input, init) => {
        const headersObj: Record<string, string> = {};
        new Headers(init?.headers).forEach((v, k) => {
          headersObj[k.toLowerCase()] = v;
        });
        recorded.push({ url: String(input), headers: headersObj });
        if (String(input).includes("/v1/stores/")) {
          const mockStore: StoreResponse = {
            id: 2,
            name: "Tienda Norte",
            slug: "tienda-norte",
            has_bot_token: true,
            bot_token_preview: "***...9999",
            currency: "BOB",
            qr_image_url: null,
            owner_telegram_id: null,
            settings: null,
            is_active: true,
            created_at: "2026-05-01T10:00:00Z",
            updated_at: "2026-05-01T10:00:00Z",
          };
          return Promise.resolve(
            new Response(JSON.stringify(mockStore), { status: 200 }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify([]), { status: 200 }),
        );
      });

      try {
        // 1. superadmin without selected store must fail BEFORE calling fetch
        const superJwt = makeFakeJwt({
          user_id: 1,
          store_id: null,
          role: "superadmin",
          type: "access",
          exp: FUTURE_EXP,
        });
        applyAccessToken(superJwt);

        let threwMissingStore = false;
        try {
          await ordersApi.list("all");
        } catch (err) {
          threwMissingStore = isApiError(err) && err.status === 400;
        }
        assert(
          threwMissingStore,
          "superadmin without store must throw client-side 400",
        );
        assertEquals(
          recorded.length,
          0,
          "No network call allowed when superadmin lacks store context",
        );

        // 2. GET /v1/stores/:id for superadmin must NOT send X-Store-ID
        const store = await storesApi.getById(2);
        assertEquals(recorded.length, 1, "storesApi.getById made 1 call");
        assertEquals(
          recorded[0].headers["x-store-id"],
          undefined,
          "/v1/stores/:id never sends X-Store-ID",
        );

        // 3. Selecting store wipes unread badge, increments version, and attaches X-Store-ID
        unreadNotificationsCountSignal.value = 9;
        const prevVer = storeSwitchVersionSignal.value;
        selectSuperadminStore(store);
        assertEquals(
          unreadNotificationsCountSignal.value,
          0,
          "Store switch wipes previous unread count",
        );
        assertEquals(
          storeSwitchVersionSignal.value,
          prevVer + 1,
          "Store switch bumps version signal",
        );

        await ordersApi.list("all");
        assertEquals(
          recorded[1].headers["x-store-id"],
          "2",
          "superadmin sends X-Store-ID: 2 on /v1/orders",
        );

        // 4. sales_agent / store_owner must NEVER send X-Store-ID
        clearSessionState();
        const agentJwt = makeFakeJwt({
          user_id: 12,
          store_id: 5,
          role: "sales_agent",
          type: "access",
          exp: FUTURE_EXP,
        });
        applyAccessToken(agentJwt);
        await ordersApi.list("all");
        assertEquals(
          recorded[2].headers["x-store-id"],
          undefined,
          "sales_agent never sends X-Store-ID",
        );
      } finally {
        resetHttpFetchForTesting();
        clearSessionState();
      }
    },
  },
  {
    name:
      "idempotency & 401 single-flight refresh: POST /v1/orders sends key, concurrent 401s trigger 1 refresh",
    async fn() {
      clearSessionState();
      setUnauthorizedHandler(() => {});

      const initialToken = makeFakeJwt({
        user_id: 4,
        store_id: 1,
        role: "store_owner",
        type: "access",
        exp: FUTURE_EXP,
      });
      const rotatedToken = makeFakeJwt({
        user_id: 4,
        store_id: 1,
        role: "store_owner",
        type: "access",
        exp: FUTURE_EXP + 900,
      });
      applyAccessToken(initialToken);

      let refreshCalls = 0;
      setAuthFetchForTesting(() => {
        refreshCalls += 1;
        return Promise.resolve(
          new Response(JSON.stringify({ access_token: rotatedToken }), {
            status: 200,
          }),
        );
      });

      let capturedIdempotencyKey: string | null = null;
      setHttpFetchForTesting((input, init) => {
        const headers = new Headers(init?.headers);
        const auth = headers.get("authorization");
        if (auth === `Bearer ${initialToken}`) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ message: "invalid or expired token" }),
              {
                status: 401,
              },
            ),
          );
        }
        if (String(input).includes("/v1/orders") && init?.method === "POST") {
          capturedIdempotencyKey = headers.get("idempotency-key");
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 99,
                store_id: 1,
                customer_id: 20,
                status: "draft",
                payment_method: null,
                subtotal: "100.00",
                delivery_cost: "0",
                total: "100.00",
                delivery_zone_id: null,
                shipping_address: null,
                payment_proof_url: null,
                notes: null,
                idempotency_key: capturedIdempotencyKey,
                created_at: "2026-05-10T10:00:00Z",
                updated_at: "2026-05-10T10:00:00Z",
                items: [],
              }),
              { status: 201 },
            ),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify([]), { status: 200 }),
        );
      });

      try {
        const stableKey = "idem-checkout-123";
        const [listRes, orderRes] = await Promise.all([
          ordersApi.list("all"),
          ordersApi.create(
            {
              customer_id: 20,
              items: [{ product_variant_id: 10, quantity: 2 }],
            },
            stableKey,
          ),
        ]);
        assertEquals(refreshCalls, 1, "Concurrent 401s trigger only 1 refresh");
        assertEquals(listRes.length, 0, "Retried GET succeeded");
        assertEquals(orderRes.id, 99, "Retried POST /v1/orders succeeded");
        assertEquals(
          capturedIdempotencyKey,
          stableKey,
          "Idempotency-Key preserved across 401 retry",
        );
      } finally {
        resetHttpFetchForTesting();
        resetAuthFetchForTesting();
        setUnauthorizedHandler(null);
        clearSessionState();
      }
    },
  },
  {
    name: "differential forms, URL safety, and Spanish error translations",
    fn() {
      const cust: Customer = {
        id: 10,
        store_id: 1,
        telegram_id: 555,
        phone: "77700011",
        email: "ana@tienda.bo",
        full_name: "Ana",
        address: "Calle 1",
        ltv: "250.00",
        status: "active",
        created_at: "2026-05-01T00:00:00Z",
      };
      const custDraft = customerToDraft(cust);
      custDraft.phone = "77799999";
      const custPatch = buildCustomerPatchPayload(cust, custDraft);
      assertEquals(custPatch.error, null, "No error on valid phone update");
      assertEquals(
        custPatch.payload,
        { phone: "77799999" },
        "Only changed phone field sent",
      );

      const clearingEmailDraft = customerToDraft(cust);
      clearingEmailDraft.email = "";
      const badEmailPatch = buildCustomerPatchPayload(cust, clearingEmailDraft);
      assert(
        badEmailPatch.error !== null,
        "Prevents sending empty string in email",
      );

      const store: StoreResponse = {
        id: 1,
        name: "Kallpa",
        slug: "kallpa",
        has_bot_token: true,
        bot_token_preview: "***...1234",
        currency: "BOB",
        qr_image_url: "https://cdn.kallpa.bo/qr.png",
        owner_telegram_id: 999111,
        settings: { existing_flag: true, system_prompt: "Hola" },
        is_active: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: "2026-05-01T00:00:00Z",
      };
      const sDraft = storeToDraft(store);
      sDraft.clear_bot_token = true;
      sDraft.clear_owner_telegram_id = true;
      sDraft.system_prompt = "Vendedor experto";
      const sPatch = buildStorePatchPayload(store, sDraft);
      assertEquals(sPatch.error, null, "Valid store diff");
      assertEquals(
        sPatch.payload,
        {
          bot_token: "",
          owner_telegram_id: 0,
          settings: { existing_flag: true, system_prompt: "Vendedor experto" },
        },
        "Store diff sends exact clear values and preserves other settings",
      );

      assert(!isSafeHttpUrl("javascript:alert(1)"), "Blocks javascript: URL");
      assert(!isSafeHttpUrl("data:text/html,hi"), "Blocks data: URL");
      assert(isSafeHttpUrl("https://cdn.kallpa.bo/qr.png"), "Allows https:");

      const stockMsg = translateApiError(
        409,
        "insufficient stock for variant 10: requested 5, available 2",
      );
      assert(
        stockMsg.includes("#10") && stockMsg.includes("5") &&
          stockMsg.includes("2"),
        "Translates 409 stock detail accurately to Spanish",
      );
    },
  },
];

// Support both Deno.test and direct execution via bun/tsx
const denoGlobal = (globalThis as {
  Deno?: { test: (name: string, fn: () => void | Promise<void>) => void };
}).Deno;

if (denoGlobal?.test) {
  for (const t of tests) {
    denoGlobal.test(t.name, t.fn);
  }
} else {
  let passed = 0;
  for (const t of tests) {
    await t.fn();
    passed += 1;
    console.log(`PASS [${passed}/${tests.length}] ${t.name}`);
  }
  console.log(`\nAll ${passed}/${tests.length} must-not-break checks passed.`);
}
