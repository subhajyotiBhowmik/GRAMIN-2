export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL";
const DEFAULT_MODEL_ID = "eleven_flash_v2_5";

function unavailable(code = 503) {
  return Response.json(
    { error: "unavailable" },
    { status: code, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    ![
      "http://" + req.headers.get("host"),
      "https://" + req.headers.get("host"),
    ].includes(origin)
  ) {
    return Response.json({ error: "origin" }, { status: 403 });
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return unavailable(503);

  let body: { text?: unknown; lang?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > 8000) return Response.json({ error: "invalid" }, { status: 400 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const lang = body.lang === 1 ? 1 : body.lang === 0 ? 0 : -1;
  if (lang === -1 || typeof body.text !== "string") {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const cleaned = body.text
    .replace(/[*_`#>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1500);
  if (!cleaned) return Response.json({ error: "invalid" }, { status: 400 });

  const voiceId =
    (lang
      ? process.env.ELEVENLABS_VOICE_ID_HI
      : process.env.ELEVENLABS_VOICE_ID_EN
    )?.trim() || DEFAULT_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_MODEL_ID;

  try {
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(20000)]);
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: cleaned,
          model_id: modelId,
          ...(modelId.includes("v2_5")
            ? { language_code: lang ? "hi" : "en" }
            : {}),
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.75,
          },
        }),
        signal,
      },
    );
    if (!res.ok || !res.body) return unavailable(503);
    return new Response(res.body, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return unavailable(503);
  }
}
