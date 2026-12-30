import type { StudioSnapshot } from "@/lib/designHistory";
import type { BatikFillLayersConfig, BintikDataset, CanvasObjectItem } from "@/types/bintik";

/** Draf untuk tab ini: bertahan saat Android menutup tab di latar belakang. */
const DRAFT_KEY = "bintikverse-draft";
/** Salinan desain yang sedang dibayar: bertahan walau dibuka lagi di tab lain. */
const ORDER_DESIGN_KEY = "bintikverse-order-design";

export interface SavedDesign {
  present: StudioSnapshot;
  fabricId: string;
  baseColorId: string;
  fill: BatikFillLayersConfig;
}

function isUsableItem(item: CanvasObjectItem, side: string, motifIds: Set<string>): boolean {
  return (
    typeof item?.instanceId === "string" &&
    item.viewSide === side &&
    motifIds.has(item.motifId) &&
    [item.leftPx, item.topPx, item.widthPx, item.heightPx, item.angleDeg].every(Number.isFinite) &&
    typeof item.roleColors === "object" &&
    item.roleColors !== null &&
    Array.isArray(item.validationMessages) &&
    Array.isArray(item.detectedZones)
  );
}

/** Data dari penyimpanan browser tidak dipercaya begitu saja: bentuk yang tidak cocok ditolak. */
export function parseSavedDesign(raw: string | null, dataset: BintikDataset): SavedDesign | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as SavedDesign;
    const template = dataset.polaPakaian.templates.find((t) => t.id === data.present.templateId);
    if (!template?.sizeCharts.some((s) => s.size === data.present.selectedSize)) return null;
    if (!dataset.polaPakaian.pilihan_bahan_kain.some((f) => f.id === data.fabricId)) return null;
    const colors = dataset.colorPalettes.kain_dasar_benang_bintik;
    if (!colors.some((c) => c.id === data.baseColorId)) return null;
    if (typeof data.fill?.bintikPattern !== "string" || !Number.isFinite(data.fill.seed)) return null;

    const motifIds = new Set(dataset.motifsData.motifs.map((m) => m.id));
    const { frontItems, backItems } = data.present;
    if (!frontItems.every((i) => isUsableItem(i, "tampak_depan", motifIds))) return null;
    if (!backItems.every((i) => isUsableItem(i, "tampak_belakang", motifIds))) return null;
    return data;
  } catch {
    return null;
  }
}

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string | null) {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // Mode privat atau kuota penuh: desain tetap berjalan, hanya tidak tersimpan.
  }
}

export function loadSavedDesign(dataset: BintikDataset): SavedDesign | null {
  return (
    parseSavedDesign(read(() => sessionStorage, DRAFT_KEY), dataset) ??
    parseSavedDesign(read(() => localStorage, ORDER_DESIGN_KEY), dataset)
  );
}

export function saveDraft(design: SavedDesign) {
  write(() => sessionStorage, DRAFT_KEY, JSON.stringify(design));
}

export function saveOrderDesign(design: SavedDesign) {
  write(() => localStorage, ORDER_DESIGN_KEY, JSON.stringify(design));
}

export function clearOrderDesign() {
  write(() => localStorage, ORDER_DESIGN_KEY, null);
}
