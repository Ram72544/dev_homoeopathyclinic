import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  checkRateLimitAsync,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { logger } from "@/lib/logger";
import { isSafeImageDataUrl } from "@/lib/patient-history";
import {
  correctClinicalLinesWithRepertory,
  correctClinicalTextWithRepertory,
} from "@/lib/clinical-spellcheck";

export interface ExtractedHandwritingFields {
  patientName?: string;
  phone?: string;
  age?: string;
  diagnosis?: string;
  chiefComplaints?: string;
  prescription?: string;
}

interface CleanWritingResult {
  lines: string[];
  extracted: ExtractedHandwritingFields;
}

const TRANSCRIPTION_PROMPT = `You are a medical handwriting transcription assistant for a homeopathy clinic notepad.
Read ALL handwritten and formatted cursive English/Hinglish clinical notes from top to bottom across the ENTIRE image carefully and return STRICT valid JSON (no markdown fences) with this exact shape:
{
  "lines": ["line 1 of transcribed text", "line 2 ..."],
  "extracted": {
    "patientName": "",
    "phone": "",
    "age": "",
    "diagnosis": "",
    "chiefComplaints": "",
    "prescription": ""
  }
}

Rules:
- Transcribe EVERY single line visible anywhere on the page in exact top-to-bottom reading order — NEVER skip, summarize, or omit older lines above or newer notes written below.
- If part of the image already uses clean cursive script and another part is rough stylus/handwritten notes, combine and transcribe BOTH parts seamlessly as one continuous page in "lines".
- Auto-correct obvious spelling mistakes, dropped letters, and handwriting typos across English medical/clinical words (e.g., "thrist" -> "Thirst", "sleap" -> "Sleep", "headech" -> "Headache", "desier" -> "Desire", "aggravaton" -> "Aggravation", "constipaton" -> "Constipation") and homoeopathic remedy names/potencies (e.g., "Pulsatila" -> "Pulsatilla", "Sulpher" -> "Sulphur", "Lycopodum" -> "Lycopodium", "Nux Vomca" -> "Nux Vomica", "Calc Carb" -> "Calc. Carb.").
- NEVER alter or "correct" patient proper names (e.g., Rahul, Harsh), Indian/Hinglish diet or local terms (e.g., Kaju, Nariyal, Roti, Dahi), numbers/ages/weights/phones, or valid clinical shorthand (N/S, C/O, H/O, O/E, K/C/O, Rx, OD, BD, TDS, 30C, 200C, 1M) — keep those authentic as written.
- Preserve the doctor's clinical notes line-by-line in "lines" with clean spelling, punctuation, and capitalization (for example, if only "Rahul" or "ram" is written, "lines" is ["Rahul"] or ["Ram"] and "extracted.patientName" is that name).
- Look carefully at every handwritten stroke, even loose cursive or single words, and never return empty lines when writing is visible.
- Do not invent symptoms or fields that are not written.
- Leave any field in "extracted" as "" if not clearly present in the writing.
- Return ONLY JSON.`;

function extractJsonObject(raw: string): CleanWritingResult | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
      lines?: unknown;
      extracted?: Record<string, unknown>;
    };

    const lines = Array.isArray(parsed.lines)
      ? parsed.lines
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
      : [];

    const ext = parsed.extracted && typeof parsed.extracted === "object"
      ? parsed.extracted
      : {};

    const cleanStr = (val: unknown) =>
      typeof val === "string" && val.trim() ? val.trim() : undefined;

    const extracted: ExtractedHandwritingFields = {
      patientName: cleanStr(ext.patientName),
      phone: cleanStr(ext.phone),
      age: cleanStr(ext.age),
      diagnosis: cleanStr(ext.diagnosis),
      chiefComplaints: cleanStr(ext.chiefComplaints),
      prescription: cleanStr(ext.prescription),
    };

    if (lines.length === 0 && extracted.patientName) {
      lines.push(extracted.patientName);
    }

    return { lines, extracted };
  } catch {
    return null;
  }
}

async function callOpenAiCompatibleVision(
  endpoint: string,
  token: string,
  model: string,
  imageDataUrl: string
): Promise<string> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: TRANSCRIPTION_PROMPT },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string } | string;
  };

  if (!response.ok) {
    const msg =
      typeof payload.error === "string"
        ? payload.error
        : payload.error?.message || `Vision API returned ${response.status}`;
    throw new Error(msg);
  }

  return payload.choices?.[0]?.message?.content ?? "";
}

async function callDirectGeminiVision(
  apiKey: string,
  imageDataUrl: string
): Promise<string> {
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid image data URL");
  }
  const [, mimeType, base64Data] = match;

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: TRANSCRIPTION_PROMPT },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  const payload = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      payload.error?.message || `Gemini API returned ${response.status}`
    );
  }

  return payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  try {
    if (!verifySameOrigin(req)) {
      auditSecurityEvent("CSRF_BLOCKED", {
        route: "/api/admin/clean-writing",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await verifySessionToken(token);
    if (!session) {
      auditSecurityEvent("UNAUTHORIZED_ACCESS", {
        route: "/api/admin/clean-writing",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const rate = await checkRateLimitAsync(
      `clean-writing:${session.jti}:${ip}`,
      20,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      auditSecurityEvent("RATE_LIMIT_TRIGGERED", {
        route: "/api/admin/clean-writing",
        ip,
      });
      return NextResponse.json(
        { ok: false, error: "AI Refine rate limit reached. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            ...ADMIN_NO_STORE_HEADERS,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      imageDataUrl?: unknown;
    };
    const imageDataUrl =
      typeof body.imageDataUrl === "string" ? body.imageDataUrl.trim() : "";

    if (!isSafeImageDataUrl(imageDataUrl)) {
      return NextResponse.json(
        { ok: false, error: "Missing valid PNG/JPEG/WEBP imageDataUrl" },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const explicitGatewayKey = process.env.AI_GATEWAY_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;
    const oidcToken = process.env.VERCEL_OIDC_TOKEN;
    const geminiKey =
      process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const openAiKey = process.env.OPENAI_API_KEY;

    const attempts: Array<() => Promise<string>> = [];
    if (explicitGatewayKey) {
      attempts.push(() =>
        callOpenAiCompatibleVision(
          "https://ai-gateway.vercel.sh/v1/chat/completions",
          explicitGatewayKey,
          "google/gemini-2.5-flash",
          imageDataUrl
        )
      );
    }
    if (groqKey) {
      const runGroq = async () => {
        try {
          return await callOpenAiCompatibleVision(
            "https://api.groq.com/openai/v1/chat/completions",
            groqKey,
            "qwen/qwen3.8-27b",
            imageDataUrl
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (/429|rate.?limit|timeout|fetch/i.test(msg)) {
            await new Promise((r) => setTimeout(r, 1200));
            return callOpenAiCompatibleVision(
              "https://api.groq.com/openai/v1/chat/completions",
              groqKey,
              "qwen/qwen3.8-27b",
              imageDataUrl
            );
          }
          throw err;
        }
      };
      attempts.push(runGroq);
    }
    if (!groqKey && geminiKey) {
      attempts.push(() => callDirectGeminiVision(geminiKey, imageDataUrl));
    }
    if (openAiKey) {
      attempts.push(() =>
        callOpenAiCompatibleVision(
          "https://api.openai.com/v1/chat/completions",
          openAiKey,
          "gpt-4o-mini",
          imageDataUrl
        )
      );
    }
    if (!groqKey && !explicitGatewayKey && oidcToken) {
      attempts.push(() =>
        callOpenAiCompatibleVision(
          "https://ai-gateway.vercel.sh/v1/chat/completions",
          oidcToken,
          "google/gemini-2.5-flash",
          imageDataUrl
        )
      );
    }

    if (attempts.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Configure GROQ_API_KEY, AI_GATEWAY_API_KEY, or GEMINI_API_KEY to enable AI Refine.",
        },
        { status: 503, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    let rawText = "";
    let firstError: Error | null = null;
    for (const runAttempt of attempts) {
      try {
        rawText = await runAttempt();
        firstError = null;
        break;
      } catch (err) {
        if (!firstError) {
          firstError =
            err instanceof Error ? err : new Error("Vision request failed");
        }
      }
    }

    if (firstError) {
      throw firstError;
    }

    const parsed = extractJsonObject(rawText);
    if (!parsed || parsed.lines.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Could not recognize clear handwriting in the note. Try writing slightly larger and click Refine again.",
        },
        { status: 422, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    let verifiedLines = parsed.lines;
    const verifiedExtracted: ExtractedHandwritingFields = {
      ...parsed.extracted,
    };

    try {
      verifiedLines = correctClinicalLinesWithRepertory(parsed.lines);
      if (verifiedExtracted.diagnosis) {
        verifiedExtracted.diagnosis = correctClinicalTextWithRepertory(
          verifiedExtracted.diagnosis
        );
      }
      if (verifiedExtracted.chiefComplaints) {
        verifiedExtracted.chiefComplaints = correctClinicalTextWithRepertory(
          verifiedExtracted.chiefComplaints
        );
      }
      if (verifiedExtracted.prescription) {
        verifiedExtracted.prescription = correctClinicalTextWithRepertory(
          verifiedExtracted.prescription
        );
      }
    } catch {
      logger.warn("Repertory spellcheck skipped during Refine", "clean-writing");
    }

    auditSecurityEvent("CLEAN_WRITING_RUN", {
      ip,
      lineCount: verifiedLines.length,
    });

    return NextResponse.json(
      {
        ok: true,
        lines: verifiedLines,
        extracted: verifiedExtracted,
      },
      { headers: ADMIN_NO_STORE_HEADERS }
    );
  } catch (error) {
    logger.error("Handwriting cleanup failed", "clean-writing", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Failed to clean handwritten notes. Please try again.",
      },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
