"use client";

import React from "react";
import {
  Download,
  Eye,
  Grid2x2,
  Redo2,
  RotateCcw,
  Undo2,
  Wand2,
} from "lucide-react";
import type {
  FabricMaterialOption,
  GarmentTemplate,
  ViewSide,
} from "@/types/bintik";

interface TopToolbarProps {
  template: GarmentTemplate;
  selectedSize: string;
  onChangeSize: (size: string) => void;
  fabricMaterials: FabricMaterialOption[];
  selectedFabricId: string;
  onChangeFabric: (fabricId: string) => void;
  activeView: ViewSide;
  onChangeView: (view: ViewSide) => void;
  showZoneGuides: boolean;
  onToggleZoneGuides: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetView: () => void;
  onOpenAutoGenerate: () => void;
  onOpenExportDialog: () => void;
  motifCountTotal: number;
  violationCount: number;
  ctaLabel: string;
}

export function TopToolbar({
  template,
  selectedSize,
  onChangeSize,
  fabricMaterials,
  selectedFabricId,
  onChangeFabric,
  activeView,
  onChangeView,
  showZoneGuides,
  onToggleZoneGuides,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetView,
  onOpenAutoGenerate,
  onOpenExportDialog,
  motifCountTotal,
  violationCount,
  ctaLabel,
}: TopToolbarProps) {
  return (
    <header className="relative lg:sticky lg:top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] bg-[#FFFFFF] px-4 py-2.5">
      {/* Identitas Studio */}
      <div className="flex items-center gap-3">
        <a
          href="#main-studio-canvas"
          className="visually-hidden rounded border border-[#18181B] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#18181B]"
        >
          Lewati ke kanvas desain
        </a>
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E4E4E7] bg-[#6B141A] text-xs font-bold tracking-tight text-[#F8F6F0]"
          >
            BV
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-[#18181B] leading-none">
              BintikVerse
            </h1>
            <p className="mt-0.5 text-[11px] text-[#52525B] leading-none">
              Fokus Pakem Batang Garing
            </p>
          </div>
        </div>

        <span className="hidden h-5 w-px bg-[#E4E4E7] xl:inline-block" aria-hidden="true" />

        {/* Ukuran & Bahan */}
        <div className="hidden items-center gap-2 lg:flex">
          <div className="flex items-center gap-1.5">
            <label htmlFor="select-size" className="text-xs font-medium text-[#52525B]">
              Ukuran
            </label>
            <select
              id="select-size"
              value={selectedSize}
              onChange={(e) => onChangeSize(e.target.value)}
              className="h-8 max-w-[126px] rounded-md border border-[#E4E4E7] bg-[#FAFAFA] px-2 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:border-[#A1A1AA]"
            >
              {template.sizeCharts.map((s) => (
                <option key={s.size} value={s.size}>
                  {s.size}
                  {s.lebar_dada_cm ? ` (LD ${s.lebar_dada_cm} cm)` : s.panjang_cm ? ` (${s.panjang_cm}×${s.lebar_cm} cm)` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="select-fabric" className="text-xs font-medium text-[#52525B]">
              Bahan
            </label>
            <select
              id="select-fabric"
              value={selectedFabricId}
              onChange={(e) => onChangeFabric(e.target.value)}
              className="h-8 max-w-[120px] rounded-md border border-[#E4E4E7] bg-[#FAFAFA] px-2 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:border-[#A1A1AA]"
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

      {/* Switch Tampak Depan / Belakang */}
      <div
        role="group"
        aria-label="Sisi tampilan pola"
        className="inline-flex rounded-md border border-[#E4E4E7] bg-[#F3F4F6] p-0.5"
      >
        <button
          type="button"
          onClick={() => onChangeView("tampak_depan")}
          aria-pressed={activeView === "tampak_depan"}
          className={`min-h-[30px] rounded-[5px] px-3 text-xs font-medium transition-colors duration-150 ${
            activeView === "tampak_depan"
              ? "bg-[#FFFFFF] text-[#18181B] border border-[#E4E4E7]"
              : "text-[#52525B] hover:text-[#18181B] border border-transparent"
          }`}
        >
          Tampak Depan
        </button>
        <button
          type="button"
          onClick={() => onChangeView("tampak_belakang")}
          aria-pressed={activeView === "tampak_belakang"}
          className={`min-h-[30px] rounded-[5px] px-3 text-xs font-medium transition-colors duration-150 ${
            activeView === "tampak_belakang"
              ? "bg-[#FFFFFF] text-[#18181B] border border-[#E4E4E7]"
              : "text-[#52525B] hover:text-[#18181B] border border-transparent"
          }`}
        >
          {template.id === "lembaran_kain_utuh" ? "Peta Potong" : "Tampak Belakang"}
        </button>
      </div>

      {/* Kontrol Kanvas & Tombol Ekspor */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenAutoGenerate}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#6B141A]/35 bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#6B141A] transition-colors duration-150 hover:border-[#6B141A] hover:bg-[#6B141A] hover:text-[#FAFAFA]"
        >
          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Auto-Generate</span>
        </button>

        <button
          type="button"
          onClick={onToggleZoneGuides}
          aria-pressed={showZoneGuides}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 ${
            showZoneGuides
              ? "border-[#18181B] bg-[#18181B] text-[#FAFAFA]"
              : "border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:bg-[#F3F4F6]"
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Panduan Zona</span>
        </button>

        <div className="hidden items-center gap-1 sm:flex">
          <button
            type="button"
            onClick={onUndo}
            aria-disabled={!canUndo}
            onKeyDown={(e) => {
              if (!canUndo && (e.key === "Enter" || e.key === " ")) e.preventDefault();
            }}
            aria-label="Urungkan perubahan"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E4E4E7] transition-colors duration-150 ${
              canUndo
                ? "bg-[#FFFFFF] text-[#18181B] hover:bg-[#F3F4F6]"
                : "bg-[#F3F4F6] text-[#A1A1AA] cursor-not-allowed"
            }`}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            aria-disabled={!canRedo}
            onKeyDown={(e) => {
              if (!canRedo && (e.key === "Enter" || e.key === " ")) e.preventDefault();
            }}
            aria-label="Ulangi perubahan"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E4E4E7] transition-colors duration-150 ${
              canRedo
                ? "bg-[#FFFFFF] text-[#18181B] hover:bg-[#F3F4F6]"
                : "bg-[#F3F4F6] text-[#A1A1AA] cursor-not-allowed"
            }`}
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetView}
            aria-label="Bersihkan sisi kanvas aktif"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#52525B] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Reset</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenExportDialog}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#18181B] bg-[#18181B] px-3 text-xs font-medium text-[#FAFAFA] transition-colors duration-150 hover:bg-[#27272A]"
        >
          {motifCountTotal > 0 ? (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{ctaLabel}</span>
          {violationCount > 0 && (
            <span className="ml-0.5 rounded bg-[#B91C1C] px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {violationCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
