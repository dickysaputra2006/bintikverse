/**
 * Perantara pembayaran BintikVerse untuk Cloudflare Workers.
 * Server Key Midtrans hanya tersimpan di sini, tidak pernah di situs GitHub Pages.
 *
 * Variabel (Settings > Variables and Secrets):
 *   MIDTRANS_SERVER_KEY  (Secret)  Server Key Midtrans
 *   MIDTRANS_ENV                   "production" atau "sandbox"
 *   PRICE                          harga rupiah, contoh 25000
 *   ALLOWED_ORIGIN                 contoh https://usernamekamu.github.io
 *   PAYMENT_TYPE         (opsional) "qris" (bawaan) atau "gopay"
 */

const ORDER_ID = /^BV-\d{8}-[A-Z0-9]{8}$/;

function createOrderId() {
  const date = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  return `BV-${date}-${suffix}`;
}

export default {
  async fetch(request, env) {
    const headers = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
    };
    const reply = (body, status = 200) => Response.json(body, { status, headers });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    const production = env.MIDTRANS_ENV === "production";
    const key = (env.MIDTRANS_SERVER_KEY || "").trim();
    const price = Number(env.PRICE);
    if (!key || !Number.isInteger(price) || price <= 0) {
      return reply({ error: "Worker belum disetel: periksa MIDTRANS_SERVER_KEY dan PRICE." }, 500);
    }
    if (production && key.startsWith("SB-")) {
      return reply({ error: "Server Key Sandbox dipakai di mode production." }, 500);
    }

    const base = production ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
    const midtrans = async (path, init = {}) => {
      const res = await fetch(base + path, {
        ...init,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Basic ${btoa(`${key}:`)}`,
        },
      });
      return res.json();
    };

    const url = new URL(request.url);
    try {
      if (url.pathname === "/charge" && request.method === "POST") {
        const orderId = createOrderId();
        const type = env.PAYMENT_TYPE === "gopay" ? "gopay" : "qris";
        const data = await midtrans("/v2/charge", {
          method: "POST",
          body: JSON.stringify({
            payment_type: type,
            transaction_details: { order_id: orderId, gross_amount: price },
            ...(type === "qris" ? { qris: { acquirer: "gopay" } } : {}),
          }),
        });
        const qr = data.actions?.find((a) => a.name === "generate-qr-code");
        if (data.status_code !== "201" || !qr) {
          return reply({ error: data.status_message || "Midtrans menolak transaksi." }, 502);
        }
        return reply({ order_id: orderId, amount: price, qr_url: qr.url });
      }

      if (url.pathname === "/status" && request.method === "GET") {
        const orderId = url.searchParams.get("order_id") || "";
        if (!ORDER_ID.test(orderId)) return reply({ error: "order_id tidak valid." }, 400);

        const data = await midtrans(`/v2/${orderId}/status`);
        const state = data.transaction_status;
        if (state === "settlement" || state === "capture") return reply({ status: "paid" });
        if (state === "expire" || state === "deny" || state === "cancel") {
          return reply({ status: "ended" });
        }
        if (state === "pending") return reply({ status: "pending" });
        return reply({ error: data.status_message || "Status belum bisa dibaca." }, 502);
      }

      return reply({ error: "Tidak ditemukan." }, 404);
    } catch {
      return reply({ error: "Tidak bisa menghubungi Midtrans. Coba lagi." }, 502);
    }
  },
};
