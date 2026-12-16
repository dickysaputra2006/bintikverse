import { useCallback, useEffect, useState } from "react";

const API = (process.env.NEXT_PUBLIC_PAYMENT_API ?? "").replace(/\/+$/, "");
const STORAGE_KEY = "bintikverse-order";

export interface PaymentOrder {
  orderId: string;
  amount: number;
  qrUrl: string;
}

function loadOrder(): PaymentOrder | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

async function request(path: string, init?: RequestInit) {
  const res = await fetch(API + path, init);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

/**
 * Pembayaran QRIS lewat Worker. Transaksi disimpan di browser agar pembeli yang sudah
 * membayar tidak kehilangan akses saat dialog tertutup atau halaman dimuat ulang.
 */
export function usePayment(isOpen: boolean) {
  const [order, setOrder] = useState<PaymentOrder | null>(() => (isOpen ? loadOrder() : null));
  const [isPaid, setIsPaid] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const forget = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setOrder(null);
    setIsPaid(false);
  }, []);

  const createQr = async () => {
    setIsCreating(true);
    setMessage(null);
    try {
      const data = await request("/charge", { method: "POST" });
      const next = { orderId: data.order_id, amount: data.amount, qrUrl: data.qr_url };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setOrder(next);
    } catch {
      setMessage("QR belum bisa dibuat. Periksa koneksi internet lalu coba lagi.");
    } finally {
      setIsCreating(false);
    }
  };

  const checkStatus = useCallback(async () => {
    if (!order) return;
    try {
      const { status } = await request(`/status?order_id=${encodeURIComponent(order.orderId)}`);
      if (status === "paid") {
        setIsPaid(true);
        setMessage(null);
      } else if (status === "ended") {
        forget();
        setMessage("QR sudah kedaluwarsa atau ditolak. Silakan buat QR baru.");
      }
    } catch {
      // Gangguan jaringan bukan berarti gagal bayar: transaksi tetap disimpan.
      setMessage("Belum bisa mengecek status. Akan dicoba lagi otomatis.");
    }
  }, [order, forget]);

  useEffect(() => {
    if (!isOpen || !order || isPaid) return;
    const first = setTimeout(checkStatus, 0);
    const timer = setInterval(checkStatus, 3000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isOpen, order, isPaid, checkStatus]);

  return {
    isConfigured: API !== "",
    order,
    isPaid,
    isCreating,
    message,
    createQr,
    checkStatus,
    forget,
  };
}
