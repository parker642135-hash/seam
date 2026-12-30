import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from "@zxing/library";
import type { BarFormat } from "./types";

export type DecodedBarcode = { text: string; format: BarFormat };

const HINTS = new Map<DecodeHintType, unknown>();
HINTS.set(DecodeHintType.TRY_HARDER, true);
HINTS.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
]);

function mapFormat(format: BarcodeFormat): BarFormat {
  switch (format) {
    case BarcodeFormat.CODE_39:
      return "CODE39";
    case BarcodeFormat.EAN_13:
      return "EAN13";
    case BarcodeFormat.EAN_8:
      return "EAN8";
    case BarcodeFormat.UPC_A:
      return "UPC";
    case BarcodeFormat.UPC_E:
      return "UPCE";
    case BarcodeFormat.ITF:
      return "ITF";
    case BarcodeFormat.QR_CODE:
      return "QR";
    default:
      return "CODE128";
  }
}

function luminances(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return new Uint8ClampedArray();
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const out = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0, p = 0; i < image.data.length; i += 4, p++) {
    out[p] = (image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114) | 0;
  }
  return out;
}

function tryCanvas(canvas: HTMLCanvasElement): DecodedBarcode | null {
  if (canvas.width < 8 || canvas.height < 8) return null;
  const source = new RGBLuminanceSource(luminances(canvas), canvas.width, canvas.height);
  const readers = [new HybridBinarizer(source), new GlobalHistogramBinarizer(source)];
  const reader = new MultiFormatReader();
  reader.setHints(HINTS);
  for (const binarizer of readers) {
    try {
      const result = reader.decode(new BinaryBitmap(binarizer));
      const text = result.getText().trim();
      if (text) return { text, format: mapFormat(result.getBarcodeFormat()) };
    } catch {
      reader.reset();
    }
  }
  return null;
}

function clone(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d")?.drawImage(canvas, 0, 0);
  return copy;
}

function paintMode(source: HTMLCanvasElement, mode: "contrast" | "threshold"): HTMLCanvasElement {
  const copy = clone(source);
  const ctx = copy.getContext("2d", { willReadFrequently: true });
  if (!ctx) return copy;
  const image = ctx.getImageData(0, 0, copy.width, copy.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    let y = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    if (mode === "contrast") y = Math.min(255, Math.max(0, (y - 140) * 1.8 + 128));
    else y = y > 160 ? 255 : 0;
    data[i] = data[i + 1] = data[i + 2] = y;
  }
  ctx.putImageData(image, 0, 0);
  return copy;
}

function rotate(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const rad = (degrees * Math.PI) / 180;
  const swap = Math.abs(degrees) % 180 === 90;
  const copy = document.createElement("canvas");
  copy.width = swap ? source.height : source.width;
  copy.height = swap ? source.width : source.height;
  const ctx = copy.getContext("2d");
  if (!ctx) return copy;
  ctx.translate(copy.width / 2, copy.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return copy;
}

function cropBottom(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  const h = Math.round(source.height * 0.42);
  copy.width = source.width;
  copy.height = h;
  copy.getContext("2d")?.drawImage(source, 0, source.height - h, source.width, h, 0, 0, source.width, h);
  return copy;
}

export function decodeBarcode(canvas: HTMLCanvasElement): DecodedBarcode | null {
  const attempts = [
    canvas,
    cropBottom(canvas),
    paintMode(canvas, "contrast"),
    paintMode(canvas, "threshold"),
    rotate(canvas, 180),
    rotate(canvas, 90),
    rotate(canvas, -3),
    rotate(canvas, 3),
  ];
  for (const attempt of attempts) {
    const hit = tryCanvas(attempt);
    if (hit) return hit;
  }
  return null;
}
