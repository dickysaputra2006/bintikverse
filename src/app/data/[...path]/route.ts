import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const DATA_ROOT = path.resolve(process.cwd(), "data");

const MIME_BY_EXT: Record<string, string> = {
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

export const dynamic = "force-static";
export const dynamicParams = false;

/** Daftar aset yang dibuat menjadi berkas statis saat build. */
export async function generateStaticParams(): Promise<{ path: string[] }[]> {
  const entries = await fs.readdir(DATA_ROOT, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && MIME_BY_EXT[path.extname(e.name).toLowerCase()])
    .map((e) => ({
      path: path.relative(DATA_ROOT, path.join(e.parentPath, e.name)).split(path.sep),
    }));
}

/**
 * Menayangkan aset SVG dan JSON langsung dari folder /data di root proyek
 * agar penambahan motif atau templat baru tidak membutuhkan duplikasi ke /public.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path: segments } = await context.params;
  const resolvedPath = path.resolve(DATA_ROOT, ...segments);
  const relative = path.relative(DATA_ROOT, resolvedPath);
  const contentType = MIME_BY_EXT[path.extname(resolvedPath).toLowerCase()];

  if (relative.startsWith("..") || path.isAbsolute(relative) || !contentType) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const content = await fs.readFile(resolvedPath);
  return new NextResponse(content, {
    status: 200,
    headers: { "Content-Type": contentType },
  });
}
