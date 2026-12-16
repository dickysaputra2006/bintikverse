import fs from "fs/promises";
import path from "path";
import type {
  AturanPakemData,
  BintikDataset,
  ColorPaletteData,
  MotifCatalogData,
  PolaPakaianData,
} from "@/types/bintik";

const DATA_ROOT = path.resolve(process.cwd(), "data");

async function readJsonFile<T>(filename: string): Promise<T> {
  const fullPath = path.join(DATA_ROOT, filename);
  const raw = await fs.readFile(fullPath, "utf-8");
  return JSON.parse(raw) as T;
}

/**
 * Memuat seluruh dataset resmi BintikVerse langsung dari folder /data di root proyek.
 */
export async function loadBintikDataset(): Promise<BintikDataset> {
  const [motifsData, colorPalettes, aturanPakem, polaPakaian] = await Promise.all([
    readJsonFile<MotifCatalogData>("filosofi_motif.json"),
    readJsonFile<ColorPaletteData>("color_palettes.json"),
    readJsonFile<AturanPakemData>("aturan_pakem.json"),
    readJsonFile<PolaPakaianData>("pola_pakaian.json"),
  ]);

  // Di GitHub Pages aset ada di bawah /nama-repo, sedangkan fetch dan <img> tidak
  // otomatis memakai basePath, jadi awalan ditambahkan di sini sekali saja.
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  for (const motif of motifsData.motifs) motif.svg_path = base + motif.svg_path;
  for (const template of polaPakaian.templates) {
    for (const view of Object.values(template.tampilan)) view.svg_path = base + view.svg_path;
  }

  return {
    motifsData,
    colorPalettes,
    aturanPakem,
    polaPakaian,
  };
}
