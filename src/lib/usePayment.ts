import { useCallback, useEffect, useRef, useState } from "react";
import { clearOrderDesign } from "@/lib/designStorage";

const API = (process.env.NEXT_PUBLIC_PAYMENT_API ?? "").replace(/\/+$/, "");
const STORAGE_KEY = "bintikverse-order";
const POLL_MS = 3000;
const POLL_MAX_MS = 15000;
const REQUEST_TIMEOUT_MS = 30000;
/** QRIS Midtrans berlaku 15 menit; lewat dari ini dialog tidak dibuka otomatis lagi. */
const RESUME_WINDOW_MS = 20 * 60_000;

export interface PaymentOrder {
  orderId: string;
  amount: number;
  qrUrl: string;
  createdAt?: number;
}

type StatusOutcome = "paid" | "ended" | "pending" | "error";

export function parseOrder(raw: string | null): PaymentOrder | null {
  try {
    const data = JSON.parse(raw ?? "null");
    const isValid =
      typeof data?.orderId === "string" &&
      Number.isFinite(data.amount) &&
      typeof data.qrUrl === "string" &&
      /^https?:/.test(data.qrUrl);
    return isValid ? data : null;
  } catch {
    return null;
  }
}

function loadOrder(): PaymentOrder | null {
  try {
    return parseOrder(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Ada pembayaran baru-baru ini, misalnya tab ditutup Android saat pembeli membuka e-wallet. */
export function hasRecentOrder(): boolean {
  const order = loadOrder();
  return Boolean(order?.createdAt && Date.now() - order.createdAt < RESUME_WINDOW_MS);
}

function storeOrder(order: PaymentOrder | null) {
  try {
    if (order) localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Penyimpanan ditolak browser: transaksi tetap berjalan selama halaman terbuka.
  }
}

async function request(path: string, init?: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(API + path, { ...init, signal: controller.signal });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pembayaran QRIS lewat Worker. Transaksi disimpan di browser agar pembeli yang sudah
 * membayar tidak kehilangan akses saat dialog tertutup atau halaman dimuat ulang.
 */
export function usePayment(isOpen: boolean) {
  const [order, setOrder] = useState<PaymentOrder | null>(() => (isOpen ? loadOrder() : null));
  const [isPaid, setIsPaid] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const orderIdRef = useRef(order?.orderId ?? null);
  const isCreatingRef = useRef(false);
  const pendingCheckRef = useRef<{ orderId: string; result: Promise<StatusOutcome> } | null>(null);

  const forget = useCallback(() => {
    storeOrder(null);
    clearOrderDesign();
    orderIdRef.current = null;
    setOrder(null);
    setIsPaid(false);
  }, []);

  const createQr = useCallback(async (): Promise<boolean> => {
    // Ref, bukan state: ketukan ganda di HP datang sebelum React sempat menonaktifkan tombol.
    if (isCreatingRef.current || orderIdRef.current) return false;
    isCreatingRef.current = true;
    setIsCreating(true);
    setMessage(null);
    try {
      const data = await request("/charge", { method: "POST" });
      const next: PaymentOrder = {
        orderId: data.order_id,
        amount: data.amount,
        qrUrl: data.qr_url,
        createdAt: Date.now(),
      };
      storeOrder(next);
      orderIdRef.current = next.orderId;
      setOrder(next);
      return true;
    } catch {
      setMessage("QR belum bisa dibuat. Periksa koneksi internet lalu coba lagi.");
      return false;
    } finally {
      isCreatingRef.current = false;
      setIsCreating(false);
    }
  }, []);

  const orderId = order?.orderId ?? null;

  const readStatus = useCallback((): Promise<StatusOutcome> => {
    if (!orderId) return Promise.resolve("error");
    if (pendingCheckRef.current?.orderId === orderId) return pendingCheckRef.current.result;

    const run = async (): Promise<StatusOutcome> => {
      try {
        const { status } = await request(`/status?order_id=${encodeURIComponent(orderId)}`);
        // Jawaban untuk transaksi lama tidak boleh menghapus transaksi yang baru.
        if (orderIdRef.current !== orderId) return "error";
        setMessage(null);
        if (status === "paid") {
          setIsPaid(true);
          return "paid";
        }
        if (status === "ended") {
          forget();
          setMessage("QR sudah kedaluwarsa atau ditolak. Silakan buat QR baru.");
          return "ended";
        }
        return "pending";
      } catch {
        // Gangguan jaringan bukan berarti gagal bayar: transaksi tetap disimpan.
        if (orderIdRef.current === orderId) {
          setMessage("Belum bisa mengecek status. Akan dicoba lagi otomatis.");
        }
        return "error";
      } finally {
        pendingCheckRef.current = null;
      }
    };
    const result = run();
    pendingCheckRef.current = { orderId, result };
    return result;
  }, [forget, orderId]);

  const checkStatus = useCallback(async () => {
    setIsChecking(true);
    const outcome = await readStatus();
    setIsChecking(false);
    if (outcome === "pending") {
      setMessage("Pembayaran belum diterima. Halaman ini tetap mengecek otomatis.");
    }
  }, [readStatus]);

  // Satu permintaan pada satu waktu. Berhenti saat halaman di latar belakang (pembeli membuka
  // aplikasi e-wallet) dan langsung mengecek lagi begitu kembali.
  useEffect(() => {
    if (!isOpen || !orderId || isPaid) return;
    let isActive = true;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (isActive && !document.hidden) timer = setTimeout(poll, delay);
    };
    const poll = async () => {
      const outcome = await readStatus();
      failures = outcome === "error" ? failures + 1 : 0;
      schedule(Math.min(POLL_MAX_MS, POLL_MS * 2 ** failures));
    };
    const resume = () => {
      failures = 0;
      schedule(0);
    };

    schedule(0);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", resume);
    return () => {
      isActive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("online", resume);
    };
  }, [isOpen, isPaid, orderId, readStatus]);

  return {
    isConfigured: API !== "",
    order,
    isPaid,
    isCreating,
    isChecking,
    message,
    createQr,
    checkStatus,
    forget,
  };
}
