import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

/** Téléchargement direct du jeu autonome en un seul fichier `.html`. */
export async function GET() {
  try {
    const file = path.join(process.cwd(), "public", "horse-legends.html");
    const html = await readFile(file);
    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-disposition": 'attachment; filename="horse-legends.html"',
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "Le fichier HTML autonome est indisponible." }, { status: 404 });
  }
}
