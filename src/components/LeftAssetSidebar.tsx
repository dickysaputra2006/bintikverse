"use client";

import React, { useMemo, useState } from "react";
import { Layers, Palette, Plus, Search, ShieldAlert, Shirt, Sparkles, Wand2 } from "lucide-react";
import type {
  BatikFillLayersConfig,
  BintikPatternStyle,
  FabricBaseColor,
  FabricMaterialOption,
  GarmentTemplate,
  MotifItem,
} from "@/types/bintik";
import { BINTIK_PATTERN_PRESETS } from "@/lib/batikBintikPatterns";

function renderBintikPatternIcon(style: BintikPatternStyle) {
  switch (style) {
    case "cecek_pitu":
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          {[
            [8, 7],
            [20, 13],
          ].map(([cx, cy], i) => (
            <g key={i} fill="#D99B1E">
              <circle cx={cx} cy={cy} r="1.2" />
              <circle cx={cx - 2.6} cy={cy} r="0.8" fill="#F8F6F0" />
              <circle cx={cx + 2.6} cy={cy} r="0.8" fill="#F8F6F0" />
              <circle cx={cx} cy={cy - 2.6} r="0.8" fill="#F8F6F0" />
              <circle cx={cx} cy={cy + 2.6} r="0.8" fill="#F8F6F0" />
            </g>
          ))}
        </svg>
      );
    case "sulur_kalalawit_penuh":
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          <path d="M5 14 Q4 7 10 6 A 3 3 0 1 1 13 10" fill="none" stroke="#D99B1E" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M23 6 Q24 13 18 14 A 3 3 0 1 1 15 10" fill="none" stroke="#F8F6F0" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="14" cy="10" r="1.1" fill="#B91C1C" />
        </svg>
      );
    case "galaran_ombak":
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          {[4, 8, 12, 16, 20, 24].map((x, idx) => (
            <g key={x} fill={idx % 2 === 0 ? "#D99B1E" : "#F8F6F0"}>
              <circle cx={x} cy={6 + Math.sin(idx * 0.9) * 2} r="1" />
              <circle cx={x} cy={14 + Math.sin(idx * 0.9) * 2} r="1" />
            </g>
          ))}
        </svg>
      );
    case "kisi_belah_ketupat":
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          <polygon points="8,4 13,10 8,16 3,10" fill="none" stroke="#D99B1E" strokeWidth="1" />
          <polygon points="20,4 25,10 20,16 15,10" fill="none" stroke="#F8F6F0" strokeWidth="1" />
          <circle cx="8" cy="10" r="1" fill="#F8F6F0" />
          <circle cx="20" cy="10" r="1" fill="#D99B1E" />
        </svg>
      );
    case "serat_benang_tenun":
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          <line x1="6" y1="4" x2="6" y2="8" stroke="#D99B1E" strokeWidth="1.2" />
          <line x1="6" y1="12" x2="6" y2="16" stroke="#D99B1E" strokeWidth="1.2" />
          <circle cx="14" cy="7" r="1.1" fill="#F8F6F0" />
          <circle cx="14" cy="14" r="1.1" fill="#166534" />
          <line x1="22" y1="4" x2="22" y2="8" stroke="#F8F6F0" strokeWidth="1.2" />
          <line x1="22" y1="12" x2="22" y2="16" stroke="#F8F6F0" strokeWidth="1.2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect width="28" height="20" rx="2" fill="#1B1B1E" />
          <circle cx="7" cy="6" r="1.1" fill="#D99B1E" />
          <circle cx="15" cy="6" r="0.9" fill="#F8F6F0" />
          <circle cx="22" cy="6" r="1.1" fill="#166534" />
          <circle cx="11" cy="13" r="1.2" fill="#F8F6F0" />
          <circle cx="19" cy="13" r="1" fill="#B91C1C" />
        </svg>
      );
  }
}

export type LeftTab = "pola" | "motif" | "warna";

export interface BlockedMotifNotice {
  reasonType: "incompatibility" | "strict_quota";
  message: string;
}

interface LeftAssetSidebarProps {
  /** Diisi di HP: hanya isi satu tab yang dirender, di dalam panel bawah. */
  sheetTab?: LeftTab;
  templates: GarmentTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  selectedSize: string;
  onChangeSize: (size: string) => void;
  fabricMaterials: FabricMaterialOption[];
  selectedFabricId: string;
  onChangeFabric: (fabricId: string) => void;
  motifs: MotifItem[];
  onAddMotif: (motifId: string) => void;
  blockedMotifReasons?: Record<string, BlockedMotifNotice>;
  onOpenAutoGenerate: () => void;
  fabricColors: FabricBaseColor[];
  selectedBaseColorId: string;
  onSelectBaseColor: (colorId: string) => void;
  fillLayersConfig: BatikFillLayersConfig;
  onUpdateFillLayersConfig: (next: Partial<BatikFillLayersConfig>) => void;
}

const PAKEM_FILTERS = [
  { id: "semua", label: "Semua" },
  { id: "utama", label: "Pakem Utama" },
  { id: "pendukung", label: "Pendukung" },
  { id: "fleksibel", label: "Fleksibel" },
];

export function LeftAssetSidebar({
  sheetTab,
  templates,
  selectedTemplateId,
  onSelectTemplate,
  selectedSize,
  onChangeSize,
  fabricMaterials,
  selectedFabricId,
  onChangeFabric,
  motifs,
  onAddMotif,
  blockedMotifReasons,
  onOpenAutoGenerate,
  fabricColors,
  selectedBaseColorId,
  onSelectBaseColor,
  fillLayersConfig,
  onUpdateFillLayersConfig,
}: LeftAssetSidebarProps) {
  const [selectedTab, setActiveTab] = useState<LeftTab>("motif");
  const activeTab = sheetTab ?? selectedTab;
  const [searchQuery, setSearchQuery] = useState("");
  const [subSukuFilter, setSubSukuFilter] = useState("semua");

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId) ?? templates[0];

  const filteredMotifs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return motifs.filter((m) => {
      const matchQuery =
        !q ||
        m.nama.toLowerCase().includes(q) ||
        m.sub_suku.some((s) => s.toLowerCase().includes(q)) ||
        m.kategori.toLowerCase().includes(q);
      if (!matchQuery) return false;

      if (subSukuFilter === "semua") return true;
      if (subSukuFilter === "utama") {
        return m.constraints.enforcementLevel === "strict";
      }
      if (subSukuFilter === "pendukung") {
        return m.constraints.enforcementLevel === "advisory";
      }
      if (subSukuFilter === "fleksibel") {
        return m.constraints.enforcementLevel === "free";
      }
      return m.sub_suku.some((s) => s.toLowerCase().includes(subSukuFilter));
    });
  }, [motifs, searchQuery, subSukuFilter]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, current: LeftTab) => {
    const order: LeftTab[] = ["pola", "motif", "warna"];
    const idx = order.indexOf(current);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = order[(idx + 1) % order.length];
      setActiveTab(next);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = order[(idx - 1 + order.length) % order.length];
      setActiveTab(prev);
    }
  };

  return (
    <aside
      aria-label="Katalog aset dan pola pakaian"
      className="flex w-full shrink-0 flex-col bg-[#FFFFFF] lg:w-[290px] lg:border-r lg:border-[#E4E4E7]"
    >
      {/* Navigasi Tab Kiri */}
      <div
        role="tablist"
        aria-label="Kategori aset studio"
        className="hidden grid-cols-3 lg:grid border-b border-[#E4E4E7] bg-[#F3F4F6] p-1"
      >
        <button
          id="tab-pola"
          type="button"
          role="tab"
          aria-selected={activeTab === "pola"}
          aria-controls="panel-pola"
          onClick={() => setActiveTab("pola")}
          onKeyDown={(e) => handleTabKeyDown(e, "pola")}
          className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] text-xs font-medium transition-colors duration-150 ${
            activeTab === "pola"
              ? "border border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B]"
              : "border border-transparent text-[#52525B] hover:text-[#18181B]"
          }`}
        >
          <Shirt className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Pola Baju</span>
        </button>

        <button
          id="tab-motif"
          type="button"
          role="tab"
          aria-selected={activeTab === "motif"}
          aria-controls="panel-motif"
          onClick={() => setActiveTab("motif")}
          onKeyDown={(e) => handleTabKeyDown(e, "motif")}
          className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] text-xs font-medium transition-colors duration-150 ${
            activeTab === "motif"
              ? "border border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B]"
              : "border border-transparent text-[#52525B] hover:text-[#18181B]"
          }`}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Motif ({motifs.length})</span>
        </button>

        <button
          id="tab-warna"
          type="button"
          role="tab"
          aria-selected={activeTab === "warna"}
          aria-controls="panel-warna"
          onClick={() => setActiveTab("warna")}
          onKeyDown={(e) => handleTabKeyDown(e, "warna")}
          className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[5px] text-xs font-medium transition-colors duration-150 ${
            activeTab === "warna"
              ? "border border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B]"
              : "border border-transparent text-[#52525B] hover:text-[#18181B]"
          }`}
        >
          <Palette className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Warna Kain</span>
        </button>
      </div>

      {/* Konten Tab */}
      <div className="flex-1 lg:overflow-y-auto p-3">
        {/* PANEL 1: POLA BAJU */}
        {activeTab === "pola" && (
          <div id="panel-pola" role="tabpanel" aria-labelledby="tab-pola" className="space-y-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
                Pilih Pola Baju atau Kain
              </h2>
              <p className="mt-1 text-xs text-[#52525B]">
                Templat dikalibrasi ke skala konveksi Indonesia untuk perhitungan Cetak Biru Produksi.
              </p>
            </div>

            <div className="space-y-2">
              {templates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onSelectTemplate(tpl.id)}
                    aria-pressed={isSelected}
                    className={`flex w-full items-start gap-3 rounded-md border p-2.5 text-left transition-colors duration-150 ${
                      isSelected
                        ? "border-[#18181B] bg-[#F3F4F6]"
                        : "border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#FAFAFA]"
                    }`}
                  >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded border border-[#E4E4E7] bg-[#FAFAFA] p-1">
                      <img
                        src={tpl.tampilan.tampak_depan.svg_path}
                        alt={tpl.nama}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#18181B]">{tpl.nama}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#52525B]">
                        Kebutuhan: {tpl.kebutuhan_kain_minimal}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pemilih Ukuran & Bahan untuk layar kecil/tablet (duplikasi aksesibilitas di panel pola) */}
            <div className="space-y-2 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-2.5 lg:hidden">
              <div>
                <label htmlFor="side-select-size" className="block text-[11px] font-medium text-[#52525B]">
                  Ukuran Standar
                </label>
                <select
                  id="side-select-size"
                  value={selectedSize}
                  onChange={(e) => onChangeSize(e.target.value)}
                  className="mt-1 h-11 w-full rounded border border-[#E4E4E7] bg-[#FFFFFF] px-2 text-base text-[#18181B]"
                >
                  {activeTemplate.sizeCharts.map((s) => (
                    <option key={s.size} value={s.size}>
                      {s.size}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="side-select-fabric" className="block text-[11px] font-medium text-[#52525B]">
                  Jenis Bahan Kain
                </label>
                <select
                  id="side-select-fabric"
                  value={selectedFabricId}
                  onChange={(e) => onChangeFabric(e.target.value)}
                  className="mt-1 h-11 w-full rounded border border-[#E4E4E7] bg-[#FFFFFF] px-2 text-base text-[#18181B]"
                >
                  {fabricMaterials.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* PANEL 2: MOTIF DAYAK */}
        {activeTab === "motif" && (
          <div id="panel-motif" role="tabpanel" aria-labelledby="tab-motif" className="space-y-3">
            {/* Tombol Pintas Auto-Generate Pakar */}
            <button
              type="button"
              onClick={onOpenAutoGenerate}
              className="flex w-full items-center justify-between gap-2 rounded-md border border-[#18181B] bg-[#FAFAFA] px-3 py-2 text-left transition-colors duration-150 hover:bg-[#18181B] hover:text-[#FAFAFA] group"
            >
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#18181B] group-hover:text-[#FAFAFA]">
                  <Wand2 className="h-3.5 w-3.5 text-[#6B141A] group-hover:text-[#FACC15]" aria-hidden="true" />
                  <span>Auto-Generate Pakar Batik</span>
                </span>
                <span className="mt-0.5 block text-[10px] leading-tight text-[#52525B] group-hover:text-[#D4D4D8]">
                  Pilih motif &amp; susun otomatis depan–belakang sesuai pakem
                </span>
              </div>
            </button>

            <div>
              <label htmlFor="cari-motif" className="sr-only text-xs lg:not-sr-only font-semibold uppercase tracking-wide text-[#52525B]">
                Katalog Motif Benang Bintik
              </label>
              <div className="relative mt-1.5">
                <Search
                  className="pointer-events-none absolute left-2.5 top-[15px] h-3.5 w-3.5 lg:top-2.5 text-[#71717A]"
                  aria-hidden="true"
                />
                <input
                  id="cari-motif"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Batang Garing atau motif pendukung..."
                  className="h-11 w-full rounded-md border border-[#E4E4E7] bg-[#FAFAFA] pl-8 pr-2.5 text-base lg:h-8 lg:text-xs text-[#18181B] placeholder:text-[#71717A]"
                />
              </div>
            </div>

            {/* Filter Tingkat Pakem */}
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter pakem utama atau motif pendukung">
              {PAKEM_FILTERS.map((f) => {
                const active = subSukuFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSubSukuFilter(f.id)}
                    aria-pressed={active}
                    className={`min-h-11 rounded border px-3 py-0.5 text-xs lg:min-h-[26px] lg:px-2 lg:text-[11px] font-medium transition-colors duration-150 ${
                      active
                        ? "border-[#18181B] bg-[#18181B] text-[#FAFAFA]"
                        : "border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B] hover:border-[#A1A1AA] hover:text-[#18181B]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <p className="hidden text-[11px] text-[#52525B] lg:block">
              Klik atau seret motif ke kanvas pakaian.
            </p>

            {/* Grid Kartu Motif */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-2">
              {filteredMotifs.map((motif) => {
                const level = motif.constraints.enforcementLevel;
                const blocked = blockedMotifReasons?.[motif.id];
                const badgeText = blocked
                  ? blocked.reasonType === "incompatibility"
                    ? "Tidak Cocok"
                    : "Batas Pakem"
                  : level === "strict"
                  ? "Pakem Ketat"
                  : level === "advisory"
                  ? "Saran Pakem"
                  : "Bebas";
                const badgeClass = blocked
                  ? "bg-[#FEF2F2] text-[#991B1B] border-[#F87171]"
                  : level === "strict"
                  ? "bg-[#FEE2E2] text-[#7F1D1D] border-[#FECACA]"
                  : level === "advisory"
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  : "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]";

                return (
                  <div
                    key={motif.id}
                    draggable={!sheetTab}
                    title={blocked ? blocked.message : motif.makna_singkat_ui}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/x-bintik-motif", motif.id);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    className={`group flex flex-col justify-between rounded-md border p-2 transition-colors duration-150 ${
                      blocked
                        ? "border-[#FCA5A5] bg-[#FEF2F2]/40 opacity-80 hover:border-[#EF4444]"
                        : "border-[#E4E4E7] bg-[#FFFFFF] hover:border-[#A1A1AA]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onAddMotif(motif.id)}
                      className="flex flex-1 flex-col text-left"
                      aria-label={`Tambahkan motif ${motif.nama} ke kanvas`}
                    >
                      <div className="flex h-20 w-full items-center lg:h-24 justify-center rounded bg-[#F3F4F6] p-2">
                        <img
                          src={motif.svg_path}
                          alt={motif.nama}
                          loading="lazy"
                          decoding="async"
                          className="max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-[1.03]"
                        />
                      </div>
                      <span className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight text-[#18181B]">
                        {motif.nama}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-[10px] text-[#52525B]">
                        {motif.sub_suku[0]}
                      </span>
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#F3F4F6] pt-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${badgeClass}`}
                      >
                        {blocked || level === "strict" ? (
                          <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                        {badgeText}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddMotif(motif.id)}
                        aria-label={
                          blocked
                            ? `Lihat alasan mengapa ${motif.nama} tidak dapat digabung`
                            : `Sisipkan ${motif.nama}`
                        }
                        className={`hidden h-6 w-6 items-center justify-center rounded border lg:inline-flex ${
                          blocked
                            ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B] hover:bg-[#B91C1C] hover:text-white"
                            : "border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:bg-[#18181B] hover:text-[#FAFAFA]"
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredMotifs.length === 0 && (
              <p className="rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-4 text-center text-xs text-[#52525B]">
                Tidak ada motif yang cocok dengan pencarian Anda.
              </p>
            )}
          </div>
        )}

        {/* PANEL 3: WARNA KAIN DASAR & LAPISAN POLA PENGISI */}
        {activeTab === "warna" && (
          <div id="panel-warna" role="tabpanel" aria-labelledby="tab-warna" className="flex flex-col gap-3">
            {/* Kontrol 4 Lapisan Pengisi Benang Bintik */}
            <div className="order-last space-y-2 lg:order-none rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-2.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[#52525B]">
                Lapisan Pola Pengisi &amp; Border
              </h2>
              {[
                {
                  key: "enableBintikTexture" as const,
                  label: "Lapisan Latar Bintik (Cecek Half-Drop)",
                  desc: "Titik canting 0,15–0,4 cm multi-warna harmonis sesuai kain dasar.",
                },
                {
                  key: "enableIsenIsen" as const,
                  label: "Isen-Isen Bajakah Kalalawit (3 Ukuran)",
                  desc: "Pengisi 1–5 cm pola diagonal, otomatis menjaga jarak aman ≥ 1,5 cm dari STRICT.",
                },
                {
                  key: "enableCrossDiamond" as const,
                  label: "Silang & Belah Ketupat Pembatas",
                  desc: "Garis geometris 0,08 cm di sisi plaket, garis yoke & atas kelim.",
                },
                {
                  key: "enableTumpalBorder" as const,
                  label: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
                  desc: "Tumpal berulang kelim bawah depan–belakang dan ujung manset lengan.",
                },
              ].map((layerOpt) => (
                <label
                  key={layerOpt.key}
                  className="flex cursor-pointer items-start gap-2 rounded border border-[#E4E4E7]/80 bg-[#FFFFFF] p-2 text-xs text-[#18181B]"
                >
                  <input
                    type="checkbox"
                    checked={fillLayersConfig[layerOpt.key]}
                    onChange={(e) =>
                      onUpdateFillLayersConfig({ [layerOpt.key]: e.target.checked })
                    }
                    className="mt-0.5 h-5 w-5 rounded border-[#D4D4D8] accent-[#18181B] lg:h-3.5 lg:w-3.5"
                  />
                  <span className="min-w-0 flex-1">
                    <strong className="block text-[11px] font-semibold text-[#18181B]">
                      {layerOpt.label}
                    </strong>
                    <span className="mt-0.5 block text-[10px] leading-snug text-[#52525B]">
                      {layerOpt.desc}
                    </span>
                  </span>
                </label>
              ))}

              {/* Pemilih 6 Templat Jenis Motif Latar Bintik */}
              {fillLayersConfig.enableBintikTexture && (
                <div className="space-y-1.5 border-t border-[#E4E4E7] pt-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#52525B]">
                    Pilih Jenis Motif Latar Bintik ({BINTIK_PATTERN_PRESETS.length})
                  </span>
                  <div
                    role="group"
                    aria-label="Variasi templat motif latar bintik"
                    className="grid grid-cols-1 gap-1.5"
                  >
                    {BINTIK_PATTERN_PRESETS.map((preset) => {
                      const active = fillLayersConfig.bintikPattern === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateFillLayersConfig({ bintikPattern: preset.id })
                          }
                          aria-pressed={active}
                          title={preset.deskripsiSingkat}
                          className={`flex items-center gap-2 min-h-11 rounded border px-2 py-1.5 text-left transition-colors lg:min-h-0 ${
                            active
                              ? "border-[#18181B] bg-[#FFFFFF] ring-1 ring-[#18181B]"
                              : "border-[#E4E4E7] bg-[#FFFFFF]/70 hover:bg-[#FFFFFF]"
                          }`}
                        >
                          {renderBintikPatternIcon(preset.id)}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-semibold text-[#18181B]">
                              {preset.nama}
                            </span>
                            <span className="block truncate text-[10px] text-[#52525B]">
                              {preset.deskripsiSingkat}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
                Warna Dasar Kain Benang Bintik
              </h2>
              <p className="mt-1 text-xs text-[#52525B]">
                Kain Benang Bintik Kalteng berciri warna dasar tegas dengan kontras motif Lime Ba.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {fabricColors.map((col) => {
                const isSelected = col.id === selectedBaseColorId;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => onSelectBaseColor(col.id)}
                    aria-pressed={isSelected}
                    className={`flex w-full items-start gap-2.5 rounded-md border p-2.5 text-left transition-colors duration-150 ${
                      isSelected
                        ? "border-[#18181B] bg-[#F3F4F6]"
                        : "border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#FAFAFA]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 h-7 w-7 shrink-0 rounded border border-[#D4D4D8]"
                      style={{ backgroundColor: col.hex }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#18181B]">{col.nama}</span>
                        <span className="font-mono text-[10px] text-[#52525B]">{col.hex}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#52525B]">{col.catatan}</p>
                      <div className="mt-1.5 flex items-center gap-1">
                        <span className="text-[10px] text-[#52525B]">Kontras ideal:</span>
                        {col.pasangan_hex_kontras.map((hx) => (
                          <span
                            key={hx}
                            className="inline-block h-3 w-3 rounded-full border border-[#D4D4D8]"
                            style={{ backgroundColor: hx }}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
