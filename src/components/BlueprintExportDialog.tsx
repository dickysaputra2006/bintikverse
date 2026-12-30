"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  BatikFillLayersConfig,
  FabricBaseColor,
  FabricMaterialOption,
  GarmentTemplate,
  LimeBaColor,
  MotifItem,
} from "@/types/bintik";
import { usePayment } from "@/lib/usePayment";
import {
  exportBlueprintPdf,
  exportCombinedPng,
  type ProductionImages,
} from "@/lib/blueprintExporter";
import { renderPreview, renderProduction, type RenderableDesign } from "@/lib/designRenderer";

interface BlueprintExportDialogProps {
  isOpen: boolean;
  transactionId: string;
  onClose: () => void;
  template: GarmentTemplate;
  selectedSize: string;
  fabricMaterial: FabricMaterialOption;
  baseColor: FabricBaseColor;
  limeBaColors: LimeBaColor[];
  motifs: MotifItem[];
  fillLayersConfig: BatikFillLayersConfig;
  /** Desain langsung dari state studio: sumber jumlah motif, pratinjau, dan ekspor. */
  design: RenderableDesign;
  previewLayerScale: number;
  priceRupiah: number;
  watermarkText: string;
  asnRegulationText: string;
  legalNoticeText: string;
  onOrderCreated: () => void;
}

export function BlueprintExportDialog({
  isOpen,
  transactionId,
  onClose,
  template,
  selectedSize,
  fabricMaterial,
  baseColor,
  limeBaColors,
  motifs,
  fillLayersConfig,
  design,
  previewLayerScale,
  priceRupiah,
  watermarkText,
  asnRegulationText,
  legalNoticeText,
  onOrderCreated,
}: BlueprintExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOutsideRef = useRef(false);

  const paymentPanelRef = useRef<HTMLDivElement>(null);
  const productionRef = useRef<Promise<ProductionImages> | null>(null);

  const [previews, setPreviews] = useState<{ front: string | null; back: string | null }>({
    front: null,
    back: null,
  });
  const [previewFailed, setPreviewFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const hasDownloadedRef = useRef(false);
  const payment = usePayment(isOpen);
  const { isPaid, order } = payment;
  const orderId = order?.orderId ?? transactionId;
  const { forget } = payment;

  // Setelah ada unduhan, menutup dialog lewat cara apa pun mengunci kembali, agar
  // pembeli berikutnya tidak ikut mendapat akses gratis.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const lockAfterDownload = () => {
      if (!hasDownloadedRef.current) return;
      hasDownloadedRef.current = false;
      forget();
    };
    dialog.addEventListener("close", lockAfterDownload);
    return () => dialog.removeEventListener("close", lockAfterDownload);
  }, [forget]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Sinkronkan native <dialog> dengan state React tanpa merender custom backdrop palsu
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!isOpen) {
      if (dialog.open) dialog.close();
      return;
    }

    if (!dialog.open) {
      dialog.showModal();
    }
  }, [isOpen]);

  // Pratinjau ringan, satu sisi per giliran, setelah dialog tampil. Selama belum lunas hanya
  // versi berwatermark yang pernah dibuat; gambar produksi baru dirender saat diunduh.
  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;
    const urls: string[] = [];

    const run = async () => {
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (isCancelled) return;
      setPreviewFailed(false);
      setPreviews({ front: null, back: null });
      for (const [key, side] of [
        ["front", "tampak_depan"],
        ["back", "tampak_belakang"],
      ] as const) {
        const watermark = isPaid ? null : watermarkText;
        const blob = await renderPreview(design, side, watermark, previewLayerScale);
        if (isCancelled) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setPreviews((prev) => ({ ...prev, [key]: url }));
      }
    };
    run().catch(() => {
      if (!isCancelled) setPreviewFailed(true);
    });

    return () => {
      isCancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [design, isOpen, isPaid, previewLayerScale, retry, watermarkText]);

  useEffect(() => {
    productionRef.current = null;
  }, [design]);

  // Begitu QR jadi, bawa ke layar: di HP panel ini berada di bawah pratinjau.
  const hasOrder = Boolean(order);
  useEffect(() => {
    if (hasOrder) paymentPanelRef.current?.scrollIntoView({ block: "nearest" });
  }, [hasOrder, isPaid]);

  // Reset returnValue saat dialog ditutup lewat Escape, closedby="any", atau tombol
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    const isOutsideDialog = (e: PointerEvent) => {
      // Selama ada transaksi, ketukan di luar dialog tidak menutupnya.
      if (e.target !== dialog || dialog.getAttribute("closedby") !== "any") return false;
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerStartedOutsideRef.current = isOutsideDialog(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pointerStartedOutsideRef.current && isOutsideDialog(e)) {
        dialog.close("backdrop");
      }
      pointerStartedOutsideRef.current = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  const { items } = design;
  const frontCount = items.filter((i) => i.viewSide === "tampak_depan").length;
  const violationCount = items.filter((i) => i.validationStatus === "violation").length;
  const formattedPrice = `Rp ${(order?.amount ?? priceRupiah).toLocaleString("id-ID")}`;
  const isPreviewReady = Boolean(previews.front && previews.back);
  const isExporting = isExportingPdf || isExportingPng;

  const handlePay = async () => {
    if (!isPreviewReady) return;
    if (await payment.createQr()) onOrderCreated();
  };

  const loadProductionImages = (): Promise<ProductionImages> => {
    productionRef.current ??= (async () => {
      const front = await renderProduction(design, "tampak_depan");
      const back = await renderProduction(design, "tampak_belakang");
      return { front, back };
    })();
    productionRef.current.catch(() => {
      productionRef.current = null;
    });
    return productionRef.current;
  };

  const handleDownloadPdf = async () => {
    if (!isPaid || isExporting) return;
    setIsExportingPdf(true);
    setStatusMessage("Menyiapkan gambar resolusi tinggi dan menyusun PDF…");
    try {
      await exportBlueprintPdf({
        transactionId: orderId,
        template,
        selectedSize,
        fabricMaterial,
        baseColor,
        limeBaColors,
        motifs,
        items,
        fillLayersConfig,
        images: await loadProductionImages(),
        asnRegulationText,
        legalNoticeText,
      });
      hasDownloadedRef.current = true;
      setStatusMessage("Dokumen Cetak Biru Produksi (PDF A4) berhasil diunduh.");
    } catch {
      setStatusMessage("PDF gagal dibuat. Pembayaran Anda tetap tersimpan, silakan coba lagi.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!isPaid || isExporting) return;
    setIsExportingPng(true);
    setStatusMessage("Menyiapkan gambar resolusi tinggi…");
    try {
      await exportCombinedPng({
        images: await loadProductionImages(),
        template,
        selectedSize,
        baseColor,
        transactionId: orderId,
      });
      hasDownloadedRef.current = true;
      setStatusMessage("Mockup PNG resolusi tinggi berhasil diunduh.");
    } catch {
      setStatusMessage("PNG gagal dibuat. Pembayaran Anda tetap tersimpan, silakan coba lagi.");
    } finally {
      setIsExportingPng(false);
    }
  };

  const sides = [
    { key: "front", label: "Tampak Depan", src: previews.front, count: frontCount },
    { key: "back", label: "Tampak Belakang", src: previews.back, count: items.length - frontCount },
  ];

  return (
    <dialog
      ref={dialogRef}
      closedby={order ? "closerequest" : "any"}
      aria-labelledby="blueprint-dialog-title"
      className="studio-dialog m-auto w-[min(920px,calc(100vw-2rem))] max-h-[90vh] overflow-y-auto rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-0 text-[#18181B] shadow-2xl"
    >
      {/* Tajuk Dialog */}
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E4E4E7] bg-[#FFFFFF] px-4 py-2.5 md:px-5 md:py-3.5">
        <div className="min-w-0">
          <h2 id="blueprint-dialog-title" className="text-base font-bold text-[#18181B]">
            {isPaid
              ? "Lisensi Produksi Aktif — Cetak Biru BintikVerse"
              : "Pratinjau & Lisensi Cetak Biru Produksi"}
          </h2>
          <p className="mt-0.5 text-xs text-[#52525B]">
            {template.nama} · Ukuran {selectedSize} · Bahan {fabricMaterial.nama} ·{" "}
            <span className="font-mono">{orderId}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close("cancel")}
          aria-label="Tutup dialog pratinjau ekspor"
          className="inline-flex h-11 w-11 shrink-0 lg:h-9 lg:w-9 items-center justify-center rounded-md border border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] transition-colors duration-150 hover:bg-[#F3F4F6]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Isi Dialog */}
      <div className="space-y-3 p-3 md:space-y-4 md:p-5">
        {/* Peringatan bila desain masih menyimpan pelanggaran pakem ketat */}
        {violationCount > 0 && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-[#B91C1C] bg-[#FEE2E2] p-3 text-xs text-[#7F1D1D]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Catatan Pakem Budaya ({violationCount} motif perlu disesuaikan)
              </p>
              <p className="mt-0.5 leading-snug">
                Desain masih memiliki penempatan yang melanggar aturan pakem ketat. Anda tetap dapat meninjau atau mengekspornya sebagai draf, dan status pakem akan tercatat pada lembar Cetak Biru Produksi.
              </p>
            </div>
          </div>
        )}

        {items.length === 0 && (
          <p className="rounded-md border border-[#FDE68A] bg-[#FEF3C7] p-3 text-xs text-[#92400E]">
            Belum ada motif utama pada desain ini. Cetak biru hanya akan berisi latar kain.
          </p>
        )}

        {previewFailed && (
          <button
            type="button"
            className="min-h-11 w-full rounded-md border border-[#B91C1C] bg-[#FFFFFF] p-3 text-left text-sm text-[#B91C1C]"
            onClick={() => setRetry((n) => n + 1)}
          >
            Pratinjau gagal disiapkan, jadi pembayaran dikunci dulu. Ketuk untuk mencoba lagi.
          </button>
        )}

        {/* Pratinjau Tampak Depan & Tampak Belakang */}
        <div className="grid grid-cols-2 gap-2 md:gap-3">
          {sides.map((side) => (
            <figure
              key={side.key}
              className="min-w-0 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-2 md:p-3"
            >
              <div className="flex aspect-[900/740] items-center justify-center overflow-hidden rounded border border-[#E4E4E7] bg-[#FFFFFF]">
                {side.src ? (
                  <img
                    src={side.src}
                    alt={`Pratinjau desain ${side.label.toLowerCase()}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="px-2 text-center text-xs text-[#52525B]">
                    {previewFailed ? "Gambar belum tersedia" : "Menyiapkan pratinjau…"}
                  </span>
                )}
              </div>
              <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs">
                <span className="font-semibold text-[#18181B]">{side.label}</span>
                <span className="font-mono text-[11px] text-[#52525B]">{side.count} motif</span>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Panel Pembayaran QRIS (Midtrans) atau Tombol Unduh Terbuka */}
        {!isPaid ? (
          <div
            ref={paymentPanelRef}
            className="grid grid-cols-1 gap-4 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-3 md:grid-cols-[auto_1fr] md:p-4"
          >
            <div className={`${order ? "flex" : "hidden md:flex"} flex-col items-center rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3`}>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#18181B]">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>QRIS</span>
              </div>
              {order ? (
                <>
                  <img
                    src={order.qrUrl}
                    alt={`Kode QRIS untuk transaksi ${order.orderId}`}
                    className="h-56 w-56 object-contain"
                  />
                  <a
                    href={order.qrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex min-h-11 items-center px-3 text-xs underline text-[#52525B] md:min-h-0 md:text-[11px]"
                  >
                    Perbesar QR
                  </a>
                  <p className="max-w-60 text-center text-xs leading-snug text-[#52525B] lg:hidden">
                    Bayar dari HP ini? Screenshot QR, lalu pilih “scan dari galeri” di aplikasi
                    pembayaran. Setelah bayar, kembali ke halaman ini.
                  </p>
                  <span className="mt-1 font-mono text-[11px] text-[#52525B]">{order.orderId}</span>
                </>
              ) : (
                <div className="flex h-56 w-56 items-center justify-center px-3 text-center text-xs text-[#52525B]">
                  QR muncul setelah tombol bayar ditekan.
                </div>
              )}
            </div>

            {/* Rincian Paket Lisensi Produksi */}
            <div className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#18181B]">
                    Buka Lisensi Cetak Biru Produksi (PDF A4 & PNG Resolusi Tinggi)
                  </h3>
                  <span className="font-mono text-base font-bold text-[#18181B]">
                    {formattedPrice}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-[#52525B]">
                  <li>• Menghapus watermark pratinjau pada mockup Tampak Depan & Belakang.</li>
                  <li>• Menghasilkan PDF A4 Cetak Biru untuk penjahit & perajin Batik Benang Bintik.</li>
                  <li>• Mencantumkan koordinat presisi (cm), kode HEX / RGB / CMYK Lime Ba, ukuran pakaian, & kartu filosofi motif.</li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3">
                <p role="status" className="text-[11px] text-[#52525B]">
                  {!payment.isConfigured
                    ? "Pembayaran belum disetel."
                    : payment.message ??
                      (order
                        ? "Menunggu pembayaran. Halaman ini terbuka otomatis setelah lunas."
                        : "Bayar dengan GoPay, DANA, m-banking, atau aplikasi QRIS lain.")}
                </p>
                <button
                  type="button"
                  onClick={order ? payment.checkStatus : handlePay}
                  disabled={
                    !payment.isConfigured ||
                    payment.isCreating ||
                    payment.isChecking ||
                    (!order && !isPreviewReady)
                  }
                  className="inline-flex h-11 w-full items-center justify-center gap-1.5 md:h-9 md:w-auto rounded-md bg-[#18181B] px-4 text-xs font-semibold text-[#FAFAFA] transition-colors duration-150 hover:bg-[#27272A] disabled:opacity-50"
                >
                  {order || payment.isCreating ? (
                    <RefreshCw
                      className={`h-4 w-4 ${
                        payment.isCreating || payment.isChecking ? "animate-spin" : ""
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {order
                      ? payment.isChecking
                        ? "Mengecek…"
                        : "Cek Status"
                      : payment.isCreating
                      ? "Membuat QR…"
                      : isPreviewReady || previewFailed
                      ? "Bayar dengan QRIS"
                      : "Menyiapkan pratinjau…"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={paymentPanelRef}
            className="space-y-3 rounded-md border border-[#BBF7D0] bg-[#DCFCE7] p-4 text-[#166534]"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-bold">
                  Lisensi Produksi Aktif — Watermark Telah Dihapus
                </h3>
                <p role="status" className="mt-0.5 text-xs leading-snug">
                  {statusMessage ??
                    `Pembayaran diterima (${orderId}). Unduhan tanpa watermark sudah terbuka.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExporting}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md bg-[#18181B] px-4 text-xs font-semibold text-[#FAFAFA] transition-colors duration-150 hover:bg-[#27272A] disabled:opacity-50 md:h-9 md:w-auto"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>{isExportingPdf ? "Memproses PDF…" : "Unduh Cetak Biru Produksi (PDF A4)"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isExporting}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 md:h-9 md:w-auto rounded-md border border-[#18181B] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#18181B] transition-colors duration-150 hover:bg-[#F3F4F6] disabled:opacity-50"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                <span>{isExportingPng ? "Memproses PNG…" : "Unduh Mockup PNG High-Res"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  payment.forget();
                  dialogRef.current?.close("done");
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-1 md:ml-auto md:h-9 md:w-auto rounded-md border border-[#E4E4E7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#18181B] hover:bg-[#F3F4F6]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Selesai (kunci lagi)</span>
              </button>
            </div>
          </div>
        )}

        {/* Catatan Hukum & Ekspresi Budaya Tradisional */}
        <p className="rounded border border-[#E4E4E7] bg-[#FAFAFA] p-2.5 text-[11px] leading-snug text-[#52525B]">
          {legalNoticeText} {asnRegulationText}
        </p>
      </div>
    </dialog>
  );
}
