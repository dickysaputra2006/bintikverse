"use client";

import { useEffect } from "react";
import { markStudioReady } from "@/components/LoadingScreen";

/** Menggantikan layar putih bila studio gagal berjalan. Draf desain tersimpan di browser. */
export default function StudioError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
    markStudioReady();
  }, [error]);

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-bold">Studio berhenti mendadak</h1>
      <p className="text-sm text-[#52525B]">
        Desain dan pembayaran Anda tersimpan di browser ini. Muat ulang untuk melanjutkan.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="h-11 rounded-md bg-[#18181B] px-5 text-sm font-semibold text-[#FAFAFA]"
      >
        Muat ulang studio
      </button>
    </main>
  );
}
