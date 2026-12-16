export interface DimensionCm {
  widthCm: number;
  heightCm: number;
  centerXCm: number;
  centerYCm: number;
}

/**
 * Mengonversi nilai piksel di kanvas ke satuan sentimeter riil
 * berdasarkan faktor kalibrasi pxPerCm templat pakaian/kain.
 */
export function pxToCm(px: number, pxPerCm: number): number {
  if (!Number.isFinite(px) || !Number.isFinite(pxPerCm) || pxPerCm <= 0) {
    return 0;
  }
  return Math.round((px / pxPerCm) * 10) / 10;
}

/**
 * Mengonversi sentimeter ke piksel kanvas.
 */
export function cmToPx(cm: number, pxPerCm: number): number {
  if (!Number.isFinite(cm) || !Number.isFinite(pxPerCm) || pxPerCm <= 0) {
    return 0;
  }
  return Math.round(cm * pxPerCm);
}

/**
 * Menghitung dimensi dan posisi pusat objek motif dalam satuan cm
 * untuk ditampilkan di inspektor dan Cetak Biru Produksi.
 */
export function computeObjectDimensionsCm(
  boundsPx: { left: number; top: number; width: number; height: number },
  pxPerCm: number
): DimensionCm {
  const cx = boundsPx.left + boundsPx.width / 2;
  const cy = boundsPx.top + boundsPx.height / 2;
  return {
    widthCm: pxToCm(boundsPx.width, pxPerCm),
    heightCm: pxToCm(boundsPx.height, pxPerCm),
    centerXCm: pxToCm(cx, pxPerCm),
    centerYCm: pxToCm(cy, pxPerCm),
  };
}

/**
 * Mengonversi kode HEX (#RRGGBB) menjadi string RGB dan CMYK estimasi
 * apabila pengguna memakai warna kustom di luar daftar Lime Ba.
 */
export function hexToRgbAndCmyk(hex: string): { rgb: string; cmyk: string } {
  const cleaned = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return { rgb: "0, 0, 0", cmyk: "0, 0, 0, 100" };
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);

  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const k = 1 - Math.max(rf, gf, bf);
  if (k >= 0.999) {
    return { rgb: `${r}, ${g}, ${b}`, cmyk: "0, 0, 0, 100" };
  }
  const c = Math.round(((1 - rf - k) / (1 - k)) * 100);
  const m = Math.round(((1 - gf - k) / (1 - k)) * 100);
  const y = Math.round(((1 - bf - k) / (1 - k)) * 100);
  const kv = Math.round(k * 100);

  return {
    rgb: `${r}, ${g}, ${b}`,
    cmyk: `${c}, ${m}, ${y}, ${kv}`,
  };
}
