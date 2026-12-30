"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Info,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  CanvasObjectItem,
  ColorRole,
  CosmologyCombinationRule,
  FabricBaseColor,
  FabricMaterialOption,
  GarmentTemplate,
  LimeBaColor,
  MotifItem,
} from "@/types/bintik";
import { computeObjectDimensionsCm } from "@/lib/unitConverter";
import { evaluateCosmologyHierarchy } from "@/lib/pakemEngine";

interface RightInspectorSidebarProps {
  template: GarmentTemplate;
  selectedSize: string;
  fabricMaterial: FabricMaterialOption;
  baseColor: FabricBaseColor;
  limeBaColors: LimeBaColor[];
  motifs: MotifItem[];
  allCanvasItems: CanvasObjectItem[];
  selectedItem: CanvasObjectItem | null;
  cosmologyRules: CosmologyCombinationRule[];
  asnRegulationText: string;
  onUpdateAngle: (angleDeg: number) => void;
  onUpdateScaleFactor: (factor: number) => void;
  onToggleFlipX: () => void;
  onToggleFlipY: () => void;
  onChangeRoleColor: (role: ColorRole, hex: string) => void;
  onResetMotifColors: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onFocusItem: (instanceId: string, viewSide: CanvasObjectItem["viewSide"]) => void;
  /** Hanya di HP: tombol yang di desktop berada di toolbar atas. */
  onClearSide?: () => void;
}

const COLOR_ROLE_LABELS: Array<{ role: ColorRole; label: string }> = [
  { role: "primary", label: "Warna Utama" },
  { role: "secondary", label: "Sekunder / Ornamen" },
  { role: "accent", label: "Aksen" },
  { role: "outline", label: "Kontur / Klowong" },
  { role: "detail", label: "Isian / Bintik Cecek" },
];

export function RightInspectorSidebar({
  template,
  selectedSize,
  fabricMaterial,
  baseColor,
  limeBaColors,
  motifs,
  allCanvasItems,
  selectedItem,
  cosmologyRules,
  asnRegulationText,
  onUpdateAngle,
  onUpdateScaleFactor,
  onToggleFlipX,
  onToggleFlipY,
  onChangeRoleColor,
  onResetMotifColors,
  onBringForward,
  onSendBackward,
  onDuplicateSelected,
  onDeleteSelected,
  onFocusItem,
  onClearSide,
}: RightInspectorSidebarProps) {
  const [showDeepPhilosophy, setShowDeepPhilosophy] = useState(false);

  const selectedMotif = selectedItem
    ? motifs.find((m) => m.id === selectedItem.motifId) ?? null
    : null;

  const pxPerCm = template.calibrasi_kanvas.pxPerCm;

  const sizeSpec =
    template.sizeCharts.find((s) => s.size === selectedSize) ?? template.sizeCharts[0];

  const frontCosmology = evaluateCosmologyHierarchy(
    allCanvasItems
      .filter((i) => i.viewSide === "tampak_depan")
      .map((i) => ({ motifId: i.motifId, centerY: i.topPx + i.heightPx / 2 })),
    cosmologyRules
  );

  // Tampilan IDLE (tidak ada motif dipilih) -> Ringkasan Studio + Edukasi 5 Warna Lime Ba
  if (!selectedItem || !selectedMotif) {
    return (
      <aside
        aria-label="Ringkasan desain dan palet Lime Ba"
        className="flex w-full shrink-0 flex-col gap-3 lg:overflow-y-auto border-[#E4E4E7] bg-[#FFFFFF] p-3.5 lg:w-[320px] lg:border-l"
      >
        <div className="hidden rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-3 lg:block">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            Inspektor Kontekstual
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
            Klik salah satu motif di kanvas untuk mengatur ukuran riil (cm), pewarnaan{" "}
            <span className="font-medium text-[#18181B]">Lime Ba</span>, dan membaca Kartu
            Filosofi lengkapnya.
          </p>
        </div>

        {/* Ringkasan Spesifikasi Produksi Aktif */}
        <div className="order-2 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3 lg:order-none">
          <h3 className="text-xs font-semibold text-[#18181B]">Spesifikasi Pola Aktif</h3>
          <dl className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#52525B]">Templat</dt>
              <dd className="text-right font-medium text-[#18181B]">{template.nama}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#52525B]">Ukuran ({sizeSpec.size})</dt>
              <dd className="font-mono text-[11px] font-medium text-[#18181B]">
                {sizeSpec.lebar_dada_cm
                  ? `LD ${sizeSpec.lebar_dada_cm} × P ${sizeSpec.panjang_baju_cm} cm`
                  : `${sizeSpec.panjang_cm} × ${sizeSpec.lebar_cm} cm`}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#52525B]">Bahan Kain</dt>
              <dd className="text-right font-medium text-[#18181B]">{fabricMaterial.nama}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#52525B]">Kain Dasar</dt>
              <dd className="flex items-center gap-1.5 font-medium text-[#18181B]">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-sm border border-[#D4D4D8]"
                  style={{ backgroundColor: baseColor.hex }}
                />
                {baseColor.nama}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#52525B]">Kebutuhan Bahan</dt>
              <dd className="text-right text-[11px] text-[#18181B]">
                {template.kebutuhan_kain_minimal}
              </dd>
            </div>
          </dl>
        </div>

        {/* Daftar Lapisan Motif yang Sudah Ditempatkan */}
        <div className="rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#18181B]">
              Daftar Motif ({allCanvasItems.length})
            </h3>
          </div>
          {allCanvasItems.length === 0 ? (
            <p className="mt-2 text-xs text-[#52525B]">
              Belum ada motif di kanvas. Pilih motif dari katalog untuk memulai.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {allCanvasItems.map((item) => (
                <li key={item.instanceId}>
                  <button
                    type="button"
                    onClick={() => onFocusItem(item.instanceId, item.viewSide)}
                    className="flex w-full items-center justify-between gap-2 rounded border border-[#E4E4E7] bg-[#FAFAFA] min-h-11 px-2.5 py-1.5 text-left text-xs lg:min-h-0 transition-colors duration-150 hover:border-[#18181B]"
                  >
                    <div className="min-w-0">
                      <span className="block truncate font-medium text-[#18181B]">
                        {item.motifName}
                      </span>
                      <span className="block text-[10px] text-[#52525B]">
                        {item.viewSide === "tampak_depan" ? "Depan" : "Belakang"} ·{" "}
                        {item.primaryZoneLabel}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        item.validationStatus === "violation"
                          ? "bg-[#FEE2E2] text-[#7F1D1D]"
                          : item.validationStatus === "advisory"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#DCFCE7] text-[#166534]"
                      }`}
                    >
                      {item.validationStatus === "violation"
                        ? "Melanggar"
                        : item.validationStatus === "advisory"
                        ? "Saran"
                        : "Sesuai"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {onClearSide && (
            <button
              type="button"
              onClick={onClearSide}
              className="mt-2 h-11 w-full rounded border border-[#E4E4E7] text-xs font-medium text-[#B91C1C]"
            >
              Bersihkan motif di sisi ini
            </button>
          )}
        </div>

        {/* Evaluasi Kosmologi Gabungan */}
        {frontCosmology.length > 0 && (
          <div className="space-y-1.5">
            {frontCosmology.map((c) => (
              <div
                key={c.ruleId}
                className={`rounded-md border p-2.5 text-xs ${
                  c.status === "aligned"
                    ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
                    : "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]"
                }`}
              >
                <div className="flex items-start gap-1.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <p className="leading-snug">{c.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Referensi Lima Warna Tradisional Dayak (Lime Ba) */}
        <div className="order-3 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3 lg:order-none">
          <h3 className="text-xs font-semibold text-[#18181B]">
            5 Warna Tradisional Dayak (Lime Ba)
          </h3>
          <ul className="mt-2 space-y-2">
            {limeBaColors.map((lb) => (
              <li key={lb.id} className="flex items-start gap-2 text-[11px]">
                <span
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 rounded-sm border border-[#D4D4D8]"
                  style={{ backgroundColor: lb.hex }}
                />
                <div>
                  <span className="font-semibold text-[#18181B]">
                    {lb.nama_dayak} ({lb.nama_indonesia})
                  </span>
                  <p className="text-[#52525B] leading-snug">{lb.makna_singkat}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Catatan Regulasi Daerah Kalteng */}
        <p className="order-4 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-2.5 text-[11px] leading-snug text-[#52525B] lg:order-none">
          {asnRegulationText}
        </p>
      </aside>
    );
  }

  // Tampilan AKTIF -> Inspektor Motif Terpilih + Kontrol Transformasi + Pewarnaan + Kartu Filosofi
  const dimsCm = computeObjectDimensionsCm(
    {
      left: selectedItem.leftPx,
      top: selectedItem.topPx,
      width: selectedItem.widthPx,
      height: selectedItem.heightPx,
    },
    pxPerCm
  );

  const isStrict = selectedMotif.constraints.enforcementLevel === "strict";
  const flipYLocked = !selectedMotif.constraints.allowFlipVertical && isStrict;
  const flipXLocked = !selectedMotif.constraints.allowFlipHorizontal && isStrict;

  return (
    <aside
      aria-label="Inspektor motif dan kartu filosofi"
      className="flex w-full shrink-0 flex-col gap-3 lg:overflow-y-auto border-[#E4E4E7] bg-[#FFFFFF] p-3.5 lg:w-[320px] lg:border-l"
    >
      {/* Judul & Status Pakem */}
      <div className="border-b border-[#E4E4E7] pb-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B] leading-tight">
              {selectedMotif.nama}
            </h2>
            <p className="mt-0.5 text-[11px] text-[#52525B]">
              {selectedMotif.sub_suku.join(" · ")}
            </p>
          </div>
          <span
            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
              selectedItem.validationStatus === "violation"
                ? "border-[#FECACA] bg-[#FEE2E2] text-[#7F1D1D]"
                : selectedItem.validationStatus === "advisory"
                ? "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]"
                : "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
            }`}
          >
            {selectedItem.validationStatus === "violation"
              ? "Pakem Dibatasi"
              : selectedItem.validationStatus === "advisory"
              ? "Saran Pakem"
              : "Sesuai Pakem"}
          </span>
        </div>

        {/* Ukuran Riil & Zona */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 rounded border border-[#E4E4E7] bg-[#FAFAFA] p-2 text-[11px]">
          <div>
            <span className="block text-[10px] text-[#52525B]">Ukuran Riil</span>
            <span className="font-mono font-semibold text-[#18181B]">
              {dimsCm.widthCm} × {dimsCm.heightCm} cm
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-[#52525B]">Zona Terdeteksi</span>
            <span className="block truncate font-semibold text-[#18181B]">
              {selectedItem.primaryZoneLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Kotak Peringatan / Kepatuhan Pakem */}
      {selectedItem.validationMessages.length > 0 ? (
        <div
          role="status"
          className={`rounded-md border p-2.5 text-xs ${
            selectedItem.validationStatus === "violation"
              ? "border-[#B91C1C] bg-[#FEE2E2] text-[#7F1D1D]"
              : "border-[#D97706] bg-[#FEF3C7] text-[#92400E]"
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              {selectedItem.validationMessages.map((msg, i) => (
                <p key={i} className="leading-snug font-medium">
                  {msg}
                </p>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-[#E4E4E7] bg-[#F3F4F6] p-2.5 text-xs text-[#18181B]">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" aria-hidden="true" />
            <p className="leading-snug text-[#52525B]">
              {selectedMotif.constraints.pakemMessage}
            </p>
          </div>
        </div>
      )}

      {/* Kontrol Ukuran, Rotasi Terkunci, Pencerminan & Layer */}
      <div className="space-y-3 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#18181B]">Pengaturan Posisi & Bentuk</h3>
          <span className="font-mono text-[11px] text-[#52525B]">{selectedItem.angleDeg}°</span>
        </div>

        {/* Kontrol Rotasi */}
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="slider-rotasi" className="font-medium text-[#52525B]">
              Sudut Rotasi
            </label>
            {isStrict && !selectedMotif.constraints.allowUpsideDown && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#7F1D1D]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Terkunci {selectedMotif.constraints.minRotationDeg}° s.d.{" "}
                {selectedMotif.constraints.maxRotationDeg}°
              </span>
            )}
          </div>
          <input
            id="slider-rotasi"
            type="range"
            min={
              isStrict && !selectedMotif.constraints.allowUpsideDown
                ? selectedMotif.constraints.minRotationDeg
                : -180
            }
            max={
              isStrict && !selectedMotif.constraints.allowUpsideDown
                ? selectedMotif.constraints.maxRotationDeg
                : 180
            }
            step={1}
            value={selectedItem.angleDeg}
            onChange={(e) => onUpdateAngle(Number(e.target.value))}
            className="mt-1 h-11 w-full accent-[#18181B] lg:h-auto"
          />
        </div>

        {/* Tombol Skala Cepat */}
        <div>
          <span className="block text-[11px] font-medium text-[#52525B]">Ubah Skala Cepat</span>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateScaleFactor(0.85)}
              className="h-11 rounded border lg:h-7 border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#18181B] hover:bg-[#F3F4F6]"
            >
              -15% Kecil
            </button>
            <button
              type="button"
              onClick={() => onUpdateAngle(0)}
              className="h-11 rounded border lg:h-7 border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#18181B] hover:bg-[#F3F4F6]"
            >
              Tegak (0°)
            </button>
            <button
              type="button"
              onClick={() => onUpdateScaleFactor(1.15)}
              className="h-11 rounded border lg:h-7 border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#18181B] hover:bg-[#F3F4F6]"
            >
              +15% Besar
            </button>
          </div>
        </div>

        {/* Tombol Flip & Layer */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleFlipX}
            aria-disabled={flipXLocked}
            aria-pressed={selectedItem.flipX}
            className={`inline-flex h-11 items-center lg:h-8 justify-center gap-1.5 rounded border text-xs font-medium transition-colors duration-150 ${
              flipXLocked
                ? "border-[#E4E4E7] bg-[#F3F4F6] text-[#A1A1AA] cursor-not-allowed"
                : selectedItem.flipX
                ? "border-[#18181B] bg-[#18181B] text-[#FAFAFA]"
                : "border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B] hover:bg-[#F3F4F6]"
            }`}
          >
            {flipXLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Cermin H</span>
          </button>

          <button
            type="button"
            onClick={onToggleFlipY}
            aria-disabled={flipYLocked}
            aria-pressed={selectedItem.flipY}
            className={`inline-flex h-11 items-center lg:h-8 justify-center gap-1.5 rounded border text-xs font-medium transition-colors duration-150 ${
              flipYLocked
                ? "border-[#E4E4E7] bg-[#F3F4F6] text-[#A1A1AA] cursor-not-allowed"
                : selectedItem.flipY
                ? "border-[#18181B] bg-[#18181B] text-[#FAFAFA]"
                : "border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B] hover:bg-[#F3F4F6]"
            }`}
          >
            {flipYLocked ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <FlipVertical2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{flipYLocked ? "Pakem Kunci" : "Cermin V"}</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 border-t border-[#F3F4F6] pt-2">
          <button
            type="button"
            onClick={onBringForward}
            aria-label="Naikkan lapisan motif"
            className="inline-flex h-11 items-center lg:h-8 justify-center rounded border border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSendBackward}
            aria-label="Turunkan lapisan motif"
            className="inline-flex h-11 items-center lg:h-8 justify-center rounded border border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            aria-label="Duplikat motif ini"
            className="inline-flex h-11 items-center lg:h-8 justify-center rounded border border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            aria-label="Hapus motif terpilih"
            className="inline-flex h-11 items-center lg:h-8 justify-center rounded border border-[#FECACA] bg-[#FEE2E2] text-[#7F1D1D] hover:bg-[#FECACA]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Pewarnaan Motif Berbasis Lime Ba */}
      <div className="space-y-2.5 rounded-md border border-[#E4E4E7] bg-[#FFFFFF] p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#18181B]">Pewarnaan Motif (Lime Ba)</h3>
          <button
            type="button"
            onClick={onResetMotifColors}
            className="inline-flex min-h-11 items-center gap-1 px-2 text-[11px] font-medium text-[#52525B] lg:min-h-0 lg:px-0 hover:text-[#18181B]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="space-y-2">
          {COLOR_ROLE_LABELS.map(({ role, label }) => {
            const currentHex = selectedItem.roleColors[role];
            const inputId = `color-input-${role}`;
            return (
              <div key={role} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <label htmlFor={inputId} className="text-[11px] font-medium text-[#52525B]">
                  {label}
                </label>
                <div className="flex items-center gap-2 lg:gap-1">
                  {limeBaColors.map((lb) => {
                    const active = currentHex.toLowerCase() === lb.hex.toLowerCase();
                    return (
                      <button
                        key={lb.id}
                        type="button"
                        onClick={() => onChangeRoleColor(role, lb.hex)}
                        aria-label={`Ubah ${label} ke warna ${lb.nama_dayak} (${lb.nama_indonesia})`}
                        aria-pressed={active}
                        className={`h-9 w-9 rounded-full border lg:h-5 lg:w-5 transition-transform duration-150 ${
                          active
                            ? "scale-110 border-2 border-[#18181B]"
                            : "border-[#D4D4D8] hover:scale-105"
                        }`}
                        style={{ backgroundColor: lb.hex }}
                      />
                    );
                  })}
                  <input
                    id={inputId}
                    type="color"
                    value={currentHex}
                    onChange={(e) => onChangeRoleColor(role, e.target.value)}
                    aria-label={`Warna kustom untuk ${label}`}
                    className="h-9 w-9 cursor-pointer lg:h-6 lg:w-6 rounded border border-[#E4E4E7] bg-transparent p-0"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* KARTU FILOSOFI & REFERENSI BUDAYA */}
      <article className="space-y-2.5 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-[#18181B]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-[#18181B]">Kartu Filosofi Budaya</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#52525B]">
            <ShieldCheck className="h-3 w-3 text-[#166534]" aria-hidden="true" />
            Terverifikasi
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[#18181B]">{selectedMotif.makna_singkat_ui}</p>

        <div className="rounded border border-[#E4E4E7] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] text-[#52525B]">
          <span className="font-semibold text-[#18181B]">Unsur Geometri (JIKT): </span>
          {selectedMotif.unsur_geometri_jikt}
        </div>

        {/* Pengungkap Makna Mendalam & Anatomi (ARIA Accordion sesuai pedoman aksesibilitas) */}
        <div>
          <button
            type="button"
            aria-expanded={showDeepPhilosophy}
            aria-controls="deep-philosophy-content"
            onClick={() => setShowDeepPhilosophy((v) => !v)}
            className="flex w-full items-center justify-between rounded border border-[#E4E4E7] bg-[#FFFFFF] min-h-11 px-2.5 py-1.5 text-left text-xs font-medium lg:min-h-0 text-[#18181B] hover:bg-[#F3F4F6]"
          >
            <span>Anatomi Visual, Makna Mendalam &amp; Rujukan</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                showDeepPhilosophy ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {showDeepPhilosophy && (
            <div
              id="deep-philosophy-content"
              className="mt-2 space-y-2 rounded border border-[#E4E4E7] bg-[#FFFFFF] p-2.5 text-[11px] leading-relaxed text-[#52525B]"
            >
              <p className="text-[#18181B]">{selectedMotif.makna_mendalam}</p>

              <div>
                <h4 className="font-semibold text-[#18181B]">Anatomi Motif:</h4>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {selectedMotif.anatomi_visual.map((part, idx) => (
                    <li key={idx}>{part}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-semibold text-[#18181B]">Sumber Pustaka:</h4>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[10px]">
                  {selectedMotif.referensi.map((ref, idx) => (
                    <li key={idx}>{ref}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </article>
    </aside>
  );
}
