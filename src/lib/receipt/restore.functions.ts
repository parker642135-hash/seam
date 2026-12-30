import { createServerFn } from "@tanstack/react-start";
import { modelFromVision, readLogoBox } from "./model";
import type { LogoBox, ReceiptModel } from "./types";

export type RestoreResult =
  | { ok: true; model: ReceiptModel; logoBox: LogoBox | null }
  | { ok: false; error: string; notReceipt?: boolean };

const PROMPT = `You are a paper conservator. A photograph of a damaged, ripped, creased, or incomplete receipt (or similar retail slip) is attached. Rebuild it as JSON only. Copy every visible character in order. Do not redesign it as a modern invoice.

Rules:
- Preserve column roles: descriptions on the left, amounts on the right, headers and footers centered, modifiers indented under their item.
- Where a tear removes glyphs, infer a character only when the remainder makes it unambiguous (a sum that only one digit completes). Otherwise put ■ in that spot and say so in repairNotes.
- Do not invent a merchant, items, prices, or a barcode. If this is not a receipt or label, return {"notReceipt": true, "note": "short reason"}.
- logoBox is the logo's bounding box as fractions of image width and height: {"x","y","w","h"} between 0 and 1. Use null if there is no logo or it is too torn to crop.
- barcode.value is the human-readable digits under the bars, or "" if you cannot read them. Do not guess a barcode. A separate decoder may supply digits.
- confidence is 0 to 1 for the whole transcription.

Return this shape:
{
  "merchant": "",
  "logoText": "",
  "logoMark": "none|circle|diamond|bars|wordmark",
  "logoBox": null,
  "address": [],
  "lines": [{"kind":"meta|item|modifier|total|text|rule","left":"","right":"","emphasis":false}],
  "barcode": {"format":"CODE128|CODE39|EAN13|EAN8|UPC|UPCE|ITF|QR|NONE","value":"","caption":""},
  "footer": [],
  "paper": "thermal|bond",
  "width": "58|80",
  "headerCase": "upper|as-written",
  "rule": "dashed|solid|dotted|stars",
  "confidence": 0,
  "repairNotes": []
}`;

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("The reader did not return a slip.");
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

async function complete(apiKey: string, image: string, barcode: string | null, jsonMode: boolean) {
  const hint = barcode
    ? `\n\nA barcode decoder read this from the photo: ${barcode}. Use it as barcode.value when the printed digits agree or are torn. If the printed digits clearly contradict it, keep the printed digits and mention the conflict.`
    : "\n\nNo barcode was decoded from the photo. Leave barcode.value empty if you cannot see the digits.";

  const body: Record<string, unknown> = {
    model: "grok-4.5",
    max_tokens: 3500,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: PROMPT + hint },
          { type: "image_url", image_url: { url: image } },
        ],
      },
    ],
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  return fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
}

export const restoreReceipt = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = (input ?? {}) as { image?: unknown; barcode?: unknown };
    if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) {
      throw new Error("Choose a photo of the slip.");
    }
    if (data.image.length > 2_200_000) throw new Error("That photo is too large. Try again closer to the slip.");
    const barcode = typeof data.barcode === "string" ? data.barcode.trim().slice(0, 80) : null;
    return { image: data.image, barcode };
  })
  .handler(async ({ data }): Promise<RestoreResult> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return {
        ok: false,
        error: "The reader is unavailable here. You can still type the slip and redraw the barcode.",
      };
    }

    let response = await complete(apiKey, data.image, data.barcode, true);
    if (response.status === 400) response = await complete(apiKey, data.image, data.barcode, false);
    if (!response.ok) {
      return { ok: false, error: "The reader couldn't finish this photo. You can type the slip by hand." };
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = payload.choices?.[0]?.message?.content ?? "";
    let parsed: unknown;
    try {
      parsed = parseJson(text);
    } catch {
      return { ok: false, error: "The reader returned an unreadable slip. Try the photo again, or type it." };
    }

    const model = modelFromVision(parsed, data.barcode);
    if ("notReceipt" in model) {
      return { ok: false, notReceipt: true, error: model.note };
    }
    if (model.lines.length === 0 && !model.barcode.value) {
      return { ok: false, error: "Nothing on this photo could be copied. Try a closer shot, or type the slip." };
    }
    return { ok: true, model, logoBox: readLogoBox(parsed) };
  });
