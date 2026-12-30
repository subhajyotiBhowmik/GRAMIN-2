import { database, loadCsvDataset, search } from "@/lib/axiom/csvDatasetEngine";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    q = p.get("q") || "",
    level = p.get("level") || "",
    page = Number(p.get("page") || 0);
  if (
    q.length > 200 ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 100000 ||
    !["", "State", "Central"].includes(level)
  )
    return Response.json({ error: "Invalid query" }, { status: 400 });
  const db = process.env.GRAMIN_SCHEME_SOURCE === "supabase";
  try {
    const rows = db ? await database() : loadCsvDataset();
    return Response.json(
      {
        ...search(rows, q, level, page),
        source: db ? "Supabase" : "updated_data.csv",
      },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  } catch {
    return Response.json({ error: "Source unavailable" }, { status: 503 });
  }
}
