import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../../worker/midtrans-worker.js";

const env = {
  MIDTRANS_SERVER_KEY: "Mid-server-abc",
  MIDTRANS_ENV: "production",
  PRICE: "25000",
  ALLOWED_ORIGIN: "https://contoh.github.io",
};

function call(path: string, init: RequestInit = {}, override: Partial<typeof env> = {}) {
  return worker.fetch(
    new Request(`https://w.example${path}`, {
      ...init,
      headers: { Origin: "https://contoh.github.io" },
    }),
    { ...env, ...override }
  );
}

function mockMidtrans(body: unknown) {
  const spy = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json(body));
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("worker pembayaran Midtrans", () => {
  const charged = {
    status_code: "201",
    actions: [{ name: "generate-qr-code", url: "https://api.midtrans.com/v2/qris/x/qr-code" }],
  };

  it("membuat QR dengan harga dari server, bukan dari browser", async () => {
    const spy = mockMidtrans(charged);
    const res = await call("/charge", { method: "POST", body: JSON.stringify({ amount: 1 }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.amount).toBe(25000);
    expect(data.order_id).toMatch(/^BV-\d{8}-[A-Z0-9]{8}$/);
    expect(data.qr_url).toContain("/qr-code");
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe("https://api.midtrans.com/v2/charge");
    const sent = JSON.parse(String(init?.body));
    expect(sent.transaction_details.gross_amount).toBe(25000);
    expect(sent.payment_type).toBe("qris");
  });

  it("meneruskan pesan gagal dari Midtrans", async () => {
    mockMidtrans({ status_code: "402", status_message: "Payment channel is not activated." });
    const res = await call("/charge", { method: "POST" });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("not activated");
  });

  it.each([
    ["settlement", "paid"],
    ["pending", "pending"],
    ["expire", "ended"],
    ["deny", "ended"],
  ])("status %s menjadi %s", async (transaction_status, expected) => {
    mockMidtrans({ status_code: "200", transaction_status, gross_amount: "25000.00" });
    const res = await call("/status?order_id=BV-20261216-ABCD1234");
    expect((await res.json()).status).toBe(expected);
  });

  it("menolak order_id asing", async () => {
    const spy = mockMidtrans({});
    const res = await call("/status?order_id=lain-123");
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it("hanya mengizinkan situs sendiri", async () => {
    const ok = await call("/charge", { method: "OPTIONS" });
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe("https://contoh.github.io");
    const res = await call("/charge", { method: "OPTIONS" }, { ALLOWED_ORIGIN: "https://lain.io" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://lain.io");
  });

  it("menolak kunci sandbox di mode production", async () => {
    const spy = mockMidtrans({});
    const res = await call("/charge", { method: "POST" }, { MIDTRANS_SERVER_KEY: "SB-Mid-server-x" });
    expect(res.status).toBe(500);
    expect(spy).not.toHaveBeenCalled();
  });
});
