"use client";

import React, { useEffect, useRef } from "react";
import {
  Copy,
  Download,
  Grid2x2,
  Layers,
  ListTree,
  Minus,
  Palette,
  Plus,
  Redo2,
  RotateCw,
  Shirt,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import type { CanvasObjectItem, GarmentTemplate, ViewSide } from "@/types/bintik";

export type MobilePanel = "motif" | "pola" | "warna" | "desain";

/** Tinggi panel bawah terhadap area kanvas. Sisanya tetap memperlihatkan pakaian. */
export const SHEET_RATIO = 0.56;

const PANEL_TITLES: Record<MobilePanel, string> = {
  motif: "Katalog Motif",
  pola: "Pola & Ukuran",
  warna: "Kain & Latar",
  desain: "Desain",
};

interface MobileHeaderProps {
  template: GarmentTemplate;
  activeView: ViewSide;
  onChangeView: (view: ViewSide) => void;
  frontCount: number;
  backCount: number;
  violationCount: number;
  ctaLabel: string;
  onOpenExportDialog: () => void;
}

export function MobileHeader({
  template,
  activeView,
  onChangeView,
  frontCount,
  backCount,
  violationCount,
  ctaLabel,
  onOpenExportDialog,
}: MobileHeaderProps) {
  const sides = [
    { id: "tampak_depan" as const, label: "Depan", count: frontCount },
    {
      id: "tampak_belakang" as const,
      label: template.id === "lembaran_kain_utuh" ? "Potong" : "Belakang",
      count: backCount,
    },
  ];
  return (
    <header className="z-20 flex shrink-0 items-center justify-between gap-2 border-b border-[#E4E4E7] bg-[#FFFFFF] pb-1.5 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.375rem,env(safe-area-inset-top))]">
      <h1 className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-md bg-[#6B141A] text-xs font-bold tracking-tight text-[#F8F6F0]"
        >
          BV
        </span>
        <span className="visually-hidden min-[400px]:hidden">BintikVerse</span>
        <span className="hidden text-sm font-semibold tracking-tight min-[400px]:inline">
          BintikVerse
        </span>
      </h1>

      <div
        role="group"
        aria-label="Sisi tampilan pola"
        className="flex min-w-0 rounded-lg border border-[#E4E4E7] bg-[#F3F4F6] p-0.5"
      >
        {sides.map((side) => {
          const isActive = side.id === activeView;
          return (
            <button
              key={side.id}
              type="button"
              onClick={() => onChangeView(side.id)}
              aria-pressed={isActive}
              aria-label={`Tampak ${side.label}, ${side.count} motif`}
              className={`flex min-h-10 items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${
                isActive ? "bg-[#18181B] text-[#FAFAFA]" : "text-[#52525B]"
              }`}
            >
              {side.label}
              <span className="font-mono text-[11px] font-medium opacity-75">{side.count}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenExportDialog}
        aria-label={ctaLabel}
        className="relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md bg-[#18181B] px-3 text-xs font-semibold text-[#FAFAFA]"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Cetak
        {violationCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#B91C1C] px-1 text-center text-[11px] leading-5 text-[#FFFFFF]">
            {violationCount}
          </span>
        )}
      </button>
    </header>
  );
}

interface CanvasQuickToolsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  showZoneGuides: boolean;
  onToggleZoneGuides: () => void;
}

/** Undo, Redo, dan panduan zona di sudut atas kanvas: selalu terjangkau, tidak menutupi baju. */
export function CanvasQuickTools({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  showZoneGuides,
  onToggleZoneGuides,
}: CanvasQuickToolsProps) {
  const button = "flex h-11 w-11 items-center justify-center rounded-md disabled:text-[#A1A1AA]";
  const group =
    "pointer-events-auto flex rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] text-[#18181B]";
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-between">
      <div className={group}>
        <button type="button" className={button} onClick={onUndo} disabled={!canUndo} aria-label="Urungkan perubahan">
          <Undo2 className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" className={button} onClick={onRedo} disabled={!canRedo} aria-label="Ulangi perubahan">
          <Redo2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className={group}>
        <button
          type="button"
          className={`${button} ${showZoneGuides ? "bg-[#18181B] text-[#FAFAFA]" : ""}`}
          onClick={onToggleZoneGuides}
          aria-pressed={showZoneGuides}
          aria-label="Panduan zona penempatan"
        >
          <Grid2x2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface SelectionBarProps {
  item: CanvasObjectItem;
  isRotationLocked: boolean;
  onScale: (factor: number) => void;
  onRotate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onDeselect: () => void;
}

/** Muncul di tempat kontrol zoom saat motif dipilih, jadi kanvas tidak berubah ukuran. */
export function SelectionBar({
  item,
  isRotationLocked,
  onScale,
  onRotate,
  onDuplicate,
  onDelete,
  onEdit,
  onDeselect,
}: SelectionBarProps) {
  const actions = [
    { label: "Kecil", aria: "Perkecil motif", icon: Minus, onClick: () => onScale(0.87) },
    { label: "Besar", aria: "Perbesar motif", icon: Plus, onClick: () => onScale(1.15) },
    ...(isRotationLocked
      ? []
      : [{ label: "Putar", aria: "Putar motif 15 derajat", icon: RotateCw, onClick: onRotate }]),
    { label: "Salin", aria: "Duplikat motif", icon: Copy, onClick: onDuplicate },
    { label: "Hapus", aria: "Hapus motif", icon: Trash2, onClick: onDelete },
    { label: "Atur", aria: "Atur warna dan detail motif", icon: SlidersHorizontal, onClick: onEdit },
  ];
  const dot =
    item.validationStatus === "violation"
      ? "bg-[#B91C1C]"
      : item.validationStatus === "advisory"
      ? "bg-[#D97706]"
      : "bg-[#166534]";
  return (
    <div
      role="group"
      aria-label={`Kontrol motif ${item.motifName}`}
      className="absolute inset-x-2 bottom-2 z-10 mx-auto max-w-md rounded-lg border border-[#E4E4E7] bg-[#FFFFFF]"
    >
      <div className="flex items-center gap-2 border-b border-[#E4E4E7] pl-3">
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
        <p className="min-w-0 flex-1 truncate text-xs">
          <span className="font-semibold">{item.motifName}</span>
          <span className="text-[#52525B]"> · {item.primaryZoneLabel}</span>
        </p>
        <button
          type="button"
          onClick={onDeselect}
          aria-label="Selesai mengatur motif"
          className="flex h-10 w-11 shrink-0 items-center justify-center text-[#52525B]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex">
        {actions.map(({ label, aria, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            aria-label={aria}
            className={`flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:bg-[#F3F4F6] ${
              label === "Hapus" ? "text-[#B91C1C]" : "text-[#18181B]"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface BottomSheetProps {
  panel: MobilePanel;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** Panel bawah tanpa latar gelap: pakaian di atasnya tetap terlihat dan bisa disentuh. */
export function BottomSheet({ panel, title, onClose, children }: BottomSheetProps) {
  const sheetRef = useRef<HTMLElement>(null);
  const dragStartRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const moveSheet = (offset: number) => {
    if (sheetRef.current) {
      sheetRef.current.style.transform = offset > 0 ? `translateY(${offset}px)` : "";
    }
  };

  return (
    <section
      ref={sheetRef}
      aria-label={title ?? PANEL_TITLES[panel]}
      style={{ height: `${SHEET_RATIO * 100}%` }}
      className="mobile-sheet absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-2xl flex-col rounded-t-xl border border-b-0 border-[#D4D4D8] bg-[#FFFFFF]"
    >
      <div
        className="relative flex shrink-0 touch-none items-center justify-between border-b border-[#E4E4E7] pl-4 pr-1 pt-1.5"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          dragStartRef.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragStartRef.current !== null) moveSheet(e.clientY - dragStartRef.current);
        }}
        onPointerUp={(e) => {
          if (dragStartRef.current === null) return;
          const distance = e.clientY - dragStartRef.current;
          dragStartRef.current = null;
          moveSheet(0);
          if (distance > 56) onClose();
        }}
        onPointerCancel={() => {
          dragStartRef.current = null;
          moveSheet(0);
        }}
      >
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-[#D4D4D8]"
        />
        <h2 className="min-w-0 truncate text-sm font-semibold">{title ?? PANEL_TITLES[panel]}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel"
          className="flex h-11 w-11 items-center justify-center text-[#52525B]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div key={panel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </section>
  );
}

interface MobileDockProps {
  activePanel: MobilePanel | null;
  onTogglePanel: (panel: MobilePanel) => void;
  onOpenAutoGenerate: () => void;
}

export function MobileDock({ activePanel, onTogglePanel, onOpenAutoGenerate }: MobileDockProps) {
  const item =
    "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium";
  const renderPanel = (panel: MobilePanel, label: string, Icon: typeof Layers) => (
    <button
      type="button"
      onClick={() => onTogglePanel(panel)}
      aria-expanded={activePanel === panel}
      className={`${item} border-t-2 ${
        activePanel === panel
          ? "border-[#6B141A] text-[#6B141A]"
          : "border-transparent text-[#52525B]"
      }`}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <nav
      aria-label="Alat desain"
      className="z-20 flex shrink-0 border-t border-[#E4E4E7] bg-[#FFFFFF] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      {renderPanel("motif", "Motif", Layers)}
      {renderPanel("pola", "Pola", Shirt)}
      <button
        type="button"
        onClick={onOpenAutoGenerate}
        aria-label="Auto-Generate tata letak"
        className={`${item} border-t-2 border-transparent text-[#6B141A]`}
      >
        <Wand2 className="h-5 w-5" aria-hidden="true" />
        Auto
      </button>
      {renderPanel("warna", "Kain", Palette)}
      {renderPanel("desain", "Desain", ListTree)}
    </nav>
  );
}
