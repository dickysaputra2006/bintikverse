"use client";

import { useSyncExternalStore } from "react";

let ready = false;
const listeners = new Set<() => void>();

/** Dipanggil kanvas setelah templat pertama tampil (atau gagal dimuat). */
export function markStudioReady() {
  ready = true;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/**
 * Ikut tercetak di HTML statis sehingga langsung terlihat sebelum JavaScript selesai
 * diunduh. Tombol muat ulang muncul lewat CSS, jadi tetap ada walau JavaScript gagal.
 */
export function LoadingScreen() {
  const isReady = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false
  );

  return (
    <div className="loading-screen" data-ready={isReady} role="status" aria-hidden={isReady}>
      <noscript>
        <style>{".loading-screen{display:none}"}</style>
      </noscript>
      <p className="text-2xl font-bold">BintikVerse</p>
      <span className="loading-spinner" aria-hidden="true" />
      <p className="text-sm text-[#52525B]">Sedang menyiapkan studio, mohon tunggu ya…</p>
      {/* Tautan biasa agar berfungsi tanpa JavaScript */}
      <a href="" className="loading-retry">
        Terlalu lama? Muat ulang
      </a>
    </div>
  );
}
