export type ColorRole = "primary" | "secondary" | "accent" | "outline" | "detail";

export type EnforcementLevel = "strict" | "advisory" | "free";

export type ViewSide = "tampak_depan" | "tampak_belakang";

export type GarmentSize = "S" | "M" | "L" | "XL" | "XXL" | "Standar Utama" | "Standar Menengah" | "Standar Ekonomis";

export interface ColorRoleMap {
  primary: string;
  secondary: string;
  accent: string;
  outline: string;
  detail: string;
}

export interface MotifConstraints {
  enforcementLevel: EnforcementLevel;
  allowRotation: boolean;
  minRotationDeg: number;
  maxRotationDeg: number;
  allowFlipHorizontal: boolean;
  allowFlipVertical: boolean;
  allowUpsideDown: boolean;
  recommendedZones: string[];
  allowedZones: string[];
  forbiddenZones: string[];
  pakemMessage: string;
  peringatanPelanggaran: {
    rotasi?: string;
    flipVertical?: string;
    zona?: string;
  } | null;
}

export interface MotifItem {
  id: string;
  nama: string;
  nama_alternatif?: string[];
  sub_suku: string[];
  kategori: string;
  tingkat_kesakralan: string;
  svg_path: string;
  makna_singkat_ui: string;
  makna_mendalam: string;
  anatomi_visual: string[];
  unsur_geometri_jikt: string;
  default_colors: ColorRoleMap;
  constraints: MotifConstraints;
  referensi: string[];
}

export interface MotifCatalogData {
  metadata: {
    judul: string;
    versi: string;
    jumlah_motif: number;
    cakupan_sub_suku: string[];
    status_hukum_komunal: {
      instrumen_nasional: string;
      unesco: string;
      regulasi_daerah: string;
      lisensi_aset_svg_bintikverse: string;
    };
  };
  motifs: MotifItem[];
}

export interface LimeBaColor {
  id: string;
  urutan: number;
  nama_dayak: string;
  nama_alternatif?: string[];
  nama_indonesia: string;
  nama_inggris: string;
  hex: string;
  hex_alternatif?: string[];
  rgb: string;
  cmyk: string;
  sumber_pigmen_alami: string;
  makna_singkat: string;
  makna_mendalam: string;
  peruntukan_tradisional: string;
  tingkat_sakral: string;
}

export interface FabricBaseColor {
  id: string;
  nama: string;
  hex: string;
  rgb: string;
  cmyk: string;
  status: string;
  catatan: string;
  rekomendasi_warna_motif: string[];
  pasangan_hex_kontras: string[];
}

export interface UiThemeTokens {
  prinsip_desain: string;
  background_utama: string;
  surface_panel: string;
  surface_kartu: string;
  teks_utama: string;
  teks_sekunder: string;
  border_garis: string;
  aksen_interaktif_primer: string;
  peringatan_pakem_info_bg: string;
  peringatan_pakem_info_border: string;
  peringatan_pakem_info_teks: string;
  pelanggaran_pakem_kritis_bg: string;
  pelanggaran_pakem_kritis_border: string;
  pelanggaran_pakem_kritis_teks: string;
  valid_pakem_bg: string;
  valid_pakem_teks: string;
}

export interface ColorPaletteData {
  metadata: {
    judul: string;
    versi: string;
    kurasi_terakhir: string;
    catatan_legal: string;
    referensi_utama: string[];
  };
  lime_ba: LimeBaColor[];
  kain_dasar_benang_bintik: FabricBaseColor[];
  ui_theme_tokens: UiThemeTokens;
}

export interface PakemZoneDef {
  label: string;
  hierarki_kosmos: string;
  jenis_media: string;
  deskripsi: string;
}

export interface CosmologyCombinationRule {
  id: string;
  nama: string;
  motif_atas?: string[];
  motif_tengah?: string[];
  motif_bawah?: string[];
  motif_kombinasi?: string[];
  motif_pengisi?: string[];
  referensi?: string;
  pesan_ui: string;
}

export interface PakemQuotaConfig {
  max_distinct_strict_manual: number;
  autogen_strict_min: number;
  autogen_strict_max: number;
  autogen_advisory_min: number;
  autogen_advisory_max: number;
  autogen_free_min: number;
  autogen_free_max: number;
  autogen_total_min: number;
  autogen_total_max: number;
  pesan_batas_strict: string;
}

export interface PakemIncompatibilityRule {
  id: string;
  nama: string;
  kelompok_a: string[];
  kelompok_b: string[];
  referensi: string;
  alasan_ui: string;
}

export interface AturanPakemData {
  metadata: {
    judul: string;
    versi: string;
    prinsip_validasi: string;
    tingkat_penegakan: Record<EnforcementLevel, string>;
  };
  zona_penempatan: Record<string, PakemZoneDef>;
  aturan_kombinasi_kosmologi: CosmologyCombinationRule[];
  batas_kuota_pakem: PakemQuotaConfig;
  aturan_larangan_gabung_pakem: PakemIncompatibilityRule[];
}

export interface FabricMaterialOption {
  id: string;
  nama: string;
  komposisi: string;
  karakteristik: string;
  teknik_pembatikan_cocok: string[];
  estimasi_penyusutan_persen: number;
}

export interface WholeClothStandard {
  id: string;
  nama: string;
  panjang_cm: number;
  lebar_cm: number;
  luas_m2: number;
  peruntukan: string;
}

export interface PlacementZoneBox {
  id: string;
  sisi?: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateViewConfig {
  svg_path: string;
  clip_region_id: string;
  placementZones: PlacementZoneBox[];
}

export interface GarmentSizeChart {
  size: string;
  lebar_dada_cm?: number;
  lingkar_dada_cm?: number;
  panjang_baju_cm?: number;
  lebar_bahu_cm?: number;
  panjang_lengan_cm?: number;
  lebar_cm?: number;
  panjang_cm?: number;
  peruntukan?: string;
}

export interface GarmentTemplate {
  id: string;
  nama: string;
  kategori: string;
  kebutuhan_kain_minimal: string;
  catatan_orientasi: string;
  calibrasi_kanvas: {
    viewBox: string;
    widthPx: number;
    heightPx: number;
    pxPerCm: number;
    ukuran_referensi_kanvas?: string;
    toleransi_jahit_cm?: number;
    dimensi_kain_cm?: {
      panjang_cm: number;
      lebar_cm: number;
    };
    toleransi_penyusutan_persen?: number;
  };
  tampilan: {
    tampak_depan: TemplateViewConfig;
    tampak_belakang: TemplateViewConfig;
  };
  sizeCharts: GarmentSizeChart[];
}

export interface PolaPakaianData {
  metadata: {
    judul: string;
    versi: string;
    catatan_skala_kanvas: string;
    regulasi_penggunaan_asn: string;
  };
  pilihan_bahan_kain: FabricMaterialOption[];
  ukuran_kain_utuh_standar: WholeClothStandard[];
  templates: GarmentTemplate[];
  spesifikasi_cetak_biru_produksi: {
    nama_dokumen: string;
    label_tombol_ui: string;
    alur_pembayaran_simulasi: {
      metode: string;
      harga_rupiah_default: number;
      teks_watermark_pratinjau: string;
    };
    komponen_wajib_ekspor: string[];
  };
}

export interface BintikDataset {
  motifsData: MotifCatalogData;
  colorPalettes: ColorPaletteData;
  aturanPakem: AturanPakemData;
  polaPakaian: PolaPakaianData;
}

export interface CanvasObjectItem {
  instanceId: string;
  motifId: string;
  motifName: string;
  viewSide: ViewSide;
  leftPx: number;
  topPx: number;
  widthPx: number;
  heightPx: number;
  centerXPx?: number;
  centerYPx?: number;
  scaleX?: number;
  scaleY?: number;
  angleDeg: number;
  flipX: boolean;
  flipY: boolean;
  roleColors: ColorRoleMap;
  detectedZones: PlacementZoneBox[];
  primaryZoneLabel: string;
  validationStatus: "ok" | "advisory" | "violation";
  validationMessages: string[];
}

export type BintikPatternStyle =
  | "cecek_half_drop"
  | "cecek_pitu"
  | "sulur_kalalawit_penuh"
  | "galaran_ombak"
  | "kisi_belah_ketupat"
  | "serat_benang_tenun";

export interface BatikFillLayersConfig {
  enableBintikTexture: boolean;
  bintikPattern: BintikPatternStyle;
  enableIsenIsen: boolean;
  enableCrossDiamond: boolean;
  enableTumpalBorder: boolean;
  seed: number;
}

export interface BintikTextureLayerResult {
  svgMarkup: string;
  dotCount: number;
  gridSpacingCm: number;
  minDiameterCm: number;
  maxDiameterCm: number;
  colorsUsed: string[];
  opacityRange: [number, number];
}

export type FillLayerKind =
  | "bintik"
  | "isen_besar"
  | "isen_sedang"
  | "isen_kecil"
  | "silang_ketupat"
  | "tumpal";

export interface FillZoneSummary {
  viewSide: ViewSide;
  zoneId: string;
  zoneLabel: string;
  layerKind: FillLayerKind;
  jenisLabel: string;
  count: number;
  sizeRangeCm: string;
  gridSpacingCm: string;
}

export interface CompositeFillLayersResult {
  svgMarkup: string;
  bintikDotCount: number;
  isenCounts: {
    total: number;
    besar: number;
    sedang: number;
    kecil: number;
  };
  crossDiamondCount: number;
  tumpalTriangleCount: number;
  zoneSummaries: FillZoneSummary[];
  colorsUsed: string[];
}
