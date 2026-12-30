import { status, suggestions, contextFor, complete } from "@/lib/localModel";
import { validHistory, validProfile, type Packet, type Turn } from "@/lib/stream";
import {
  buildClarifyPrompt,
  isValidSpecialty,
  type SpecialtyId,
} from "@/lib/specialties";
import { classify } from "@/lib/assistant";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  return Response.json(await status(), { headers });
}
function failure(error: string, code: number) {
  return Response.json({ error }, { status: code, headers });
}
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    ![
      "http://" + req.headers.get("host"),
      "https://" + req.headers.get("host"),
    ].includes(origin)
  )
    return failure("origin", 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 70000
  )
    return failure("invalid", 400);
  let body;
  try {
    const raw = await req.text();
    if (raw.length > 30000) return failure("invalid", 400);
    body = JSON.parse(raw);
  } catch {
    return failure("invalid", 400);
  }
  if (![0, 1].includes(body?.lang)) return failure("invalid", 400);
  const l: 0 | 1 = body.lang;
  const specialty: SpecialtyId = isValidSpecialty(body.specialty)
    ? body.specialty
    : "general";
  const profile = validProfile(body.profile);
  const skipClarify = body.skipClarify === true;
  const voiceMode = body.voiceMode === true;
  const controller = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    controller.signal,
    AbortSignal.timeout(120000),
  ]);
  if (body.mode === "suggest") {
    try {
      return Response.json(
        { suggestions: await suggestions(l, signal, undefined, specialty) },
        { headers },
      );
    } catch {
      return failure("offline", 503);
    }
  }
  if (!validHistory(body.messages)) return failure("invalid", 400);
  const messages: Turn[] = body.messages.map(({ role, content }: Turn) => ({
    role,
    content,
  }));
  if (classify(messages.at(-1)!.content) === "emergency")
    return failure("emergency", 409);
  const available = await status();
  if (available.state !== "ready") return failure(available.state, 503);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(out) {
      const send = (v: Packet) => {
        if (!signal.aborted)
          out.enqueue(encoder.encode(JSON.stringify(v) + "\n"));
      };
      try {
        const latestContent = messages.at(-1)!.content;
        const latestKind = classify(latestContent);
        const allowClarify =
          messages.length === 1 &&
          !skipClarify &&
          !voiceMode &&
          latestKind !== "schemes" &&
          latestKind !== "unknown" &&
          latestKind !== "health";
        if (allowClarify) {
          const clarify = buildClarifyPrompt(latestContent, specialty, profile, l);
          if (clarify) {
            const greeting = profile?.name
              ? l
                ? `${profile.name}, बेहतर और सुरक्षित सलाह देने से पहले मैं कुछ छोटी जानकारी लेना चाहता हूँ।`
                : `Hi ${profile.name}, before I share detailed guidance, let me check a couple of quick details.`
              : l
                ? "बेहतर और सुरक्षित सलाह देने से पहले मैं कुछ छोटी जानकारी लेना चाहता हूँ।"
                : "Before I share detailed guidance, let me check a couple of quick details.";
            send({ text: greeting });
            send({ clarify });
            send({ done: true });
            return;
          }
        }

        const ctx = await contextFor(
          messages,
          l,
          (step) => send({ step }),
          specialty,
          profile,
        );
        if (
          ctx.source ||
          ctx.sources?.length ||
          ctx.medicines?.length ||
          ctx.specialistHint ||
          ctx.explain ||
          ctx.warning
        ) {
          send({
            source: ctx.source,
            sources: ctx.sources,
            medicines: ctx.medicines,
            confidence: ctx.confidence,
            specialistHint: ctx.specialistHint,
            explain: ctx.explain,
            warning: ctx.warning,
          });
        }
        send({
          step: l ? "जवाब तैयार हो रहा है…" : "Preparing detailed reply…",
        });
        let answer = "";
        for await (const text of complete(
          messages,
          l,
          ctx,
          signal,
          specialty,
          profile,
          voiceMode,
        )) {
          answer += text;
          send({ text });
        }
        send({ done: true });
        if (!signal.aborted)
          send({
            suggestions: await suggestions(
              l,
              signal,
              [...messages, { role: "assistant", content: answer }],
              specialty,
            ).catch(() => []),
          });
      } catch (error) {
        if (!controller.signal.aborted && !req.signal.aborted)
          out.enqueue(
            encoder.encode(
              JSON.stringify({
                error: signal.aborted
                  ? "timeout"
                  : error instanceof Error && error.message === "missing"
                    ? "missing"
                    : "incomplete",
              }) + "\n",
            ),
          );
      } finally {
        if (!controller.signal.aborted) out.close();
      }
    },
    cancel() {
      controller.abort();
    },
  });
  return new Response(stream, {
    headers: {
      ...headers,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  });
}
