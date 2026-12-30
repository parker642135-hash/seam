import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import type { LogoBox, LogoMark, ReceiptModel, RuleStyle, TearKind } from "./types";

const INK = "#1c1712";
const MUTE = "#5e574e";
const THERMAL = "#f6f1e6";
const BOND = "#fbfbf8";

function hash(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

export async function ensureFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load("600 20px 'IBM Plex Sans'"),
    document.fonts.load("400 13px 'IBM Plex Sans'"),
    document.fonts.load("400 13px 'IBM Plex Mono'"),
    document.fonts.load("600 16px 'IBM Plex Mono'"),
    document.fonts.load("560 22px Fraunces"),
  ]);
  await document.fonts.ready;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = src;
  });
}

async function makeBarcode(model: ReceiptModel, width: number): Promise<HTMLCanvasElement | null> {
  const { format, value } = model.barcode;
  if (!value || format === "NONE") return null;
  const canvas = document.createElement("canvas");
  try {
    if (format === "QR") {
      await QRCode.toCanvas(canvas, value, {
        margin: 0,
        width: Math.min(180, width),
        color: { dark: INK, light: "#00000000" },
      });
      return canvas;
    }
    JsBarcode(canvas, value, {
      format,
      displayValue: false,
      margin: 0,
      height: 74,
      width: 2,
      background: "transparent",
      lineColor: INK,
    });
    return canvas;
  } catch {
    return null;
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > max && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: LogoMark,
  text: string,
  cx: number,
  y: number,
): number {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  if (mark === "circle") {
    ctx.beginPath();
    ctx.arc(cx, y + 18, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = "600 12px 'IBM Plex Sans'";
    ctx.textAlign = "center";
    ctx.fillText(text || "•", cx, y + 22);
    return 44;
  }
  if (mark === "diamond") {
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx + 16, y + 16);
    ctx.lineTo(cx, y + 32);
    ctx.lineTo(cx - 16, y + 16);
    ctx.closePath();
    ctx.stroke();
    ctx.font = "600 11px 'IBM Plex Sans'";
    ctx.textAlign = "center";
    ctx.fillText(text || "Rx", cx, y + 20);
    return 40;
  }
  if (mark === "bars") {
    const heights = [22, 30, 16, 26];
    heights.forEach((h, i) => {
      ctx.fillRect(cx - 18 + i * 10, y + 30 - h, 5, h);
    });
    return 38;
  }
  if (mark === "wordmark" && text) {
    ctx.font = "560 22px Fraunces";
    ctx.textAlign = "center";
    ctx.fillText(text, cx, y + 22);
    return 32;
  }
  return 0;
}

function drawRule(
  ctx: CanvasRenderingContext2D,
  style: RuleStyle,
  x: number,
  y: number,
  width: number,
) {
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1;
  if (style === "stars") {
    ctx.font = "400 11px 'IBM Plex Mono'";
    ctx.textAlign = "center";
    ctx.fillText("* * * * * * * * * *", x + width / 2, y);
    return;
  }
  ctx.beginPath();
  ctx.setLineDash(style === "solid" ? [] : style === "dotted" ? [1, 3] : [3, 3]);
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function paperColor(model: ReceiptModel): string {
  return model.paper === "bond" ? BOND : THERMAL;
}

export async function renderSlip(model: ReceiptModel, scale = 2): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const logicalW = model.width === "80" ? 460 : 360;
  const pad = 26;
  const inner = logicalW - pad * 2;
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("canvas");

  const logo = model.logoImage ? await loadImage(model.logoImage).catch(() => null) : null;
  const barcode = await makeBarcode(model, inner);

  type Block =
    | { kind: "logo" }
    | { kind: "center"; text: string; font: string; size: number; color: string }
    | { kind: "left"; text: string; font: string; size: number; color: string }
    | { kind: "rule" }
    | { kind: "pair"; left: string; right: string; font: string; size: number; emphasis: boolean; indent: boolean }
    | { kind: "barcode" }
    | { kind: "gap"; n: number };

  const blocks: Block[] = [];
  if (logo || model.logoMark !== "none") blocks.push({ kind: "logo" });
  const merchant = model.headerCase === "upper" ? model.merchant.toUpperCase() : model.merchant;
  blocks.push({ kind: "center", text: merchant, font: "600 18px 'IBM Plex Sans'", size: 18, color: INK });
  for (const row of model.address) {
    blocks.push({ kind: "center", text: row, font: "400 12px 'IBM Plex Sans'", size: 12, color: INK });
  }
  blocks.push({ kind: "gap", n: 8 });

  for (const row of model.lines) {
    if (row.kind === "rule") {
      blocks.push({ kind: "rule" });
      continue;
    }
    if (row.kind === "text" || !row.right) {
      if (row.kind === "modifier") {
        blocks.push({
          kind: "left",
          text: row.left,
          font: "400 12px 'IBM Plex Mono'",
          size: 12,
          color: MUTE,
        });
      } else {
        blocks.push({
          kind: "center",
          text: row.left,
          font: "400 12px 'IBM Plex Sans'",
          size: 12,
          color: INK,
        });
      }
      continue;
    }
    const emphasis = row.emphasis === true;
    blocks.push({
      kind: "pair",
      left: row.left,
      right: row.right,
      font: emphasis ? "600 14px 'IBM Plex Mono'" : "400 13px 'IBM Plex Mono'",
      size: emphasis ? 14 : 13,
      emphasis,
      indent: row.kind === "modifier",
    });
  }

  if (barcode) {
    blocks.push({ kind: "gap", n: 10 }, { kind: "barcode" });
    if (model.barcode.caption) {
      blocks.push({
        kind: "center",
        text: model.barcode.caption,
        font: "400 12px 'IBM Plex Mono'",
        size: 12,
        color: INK,
      });
    }
  }
  blocks.push({ kind: "gap", n: 6 });
  for (const row of model.footer) {
    blocks.push({ kind: "center", text: row, font: "400 11px 'IBM Plex Sans'", size: 11, color: MUTE });
  }
  blocks.push({ kind: "gap", n: 16 });

  let y = 22;
  const heights: number[] = [];
  for (const block of blocks) {
    let h = 0;
    if (block.kind === "logo") {
      if (logo) {
        const ratio = logo.width / logo.height;
        const w = Math.min(inner, 86 * ratio);
        h = w / ratio + 8;
      } else h = drawMark(measure, model.logoMark, model.logoText, 0, -9999) || 0;
      if (h === 0 && model.logoMark !== "none") h = 40;
    } else if (block.kind === "center" || block.kind === "left") {
      measure.font = block.font;
      h = wrap(measure, block.text, inner).length * (block.size + 5);
    } else if (block.kind === "rule") h = 14;
    else if (block.kind === "pair") h = block.size + 8;
    else if (block.kind === "barcode") {
      h = barcode ? barcodeSize(barcode, inner, model.barcode.format === "QR").dh + 8 : 0;
    }
    else h = block.n;
    heights.push(h);
    y += h;
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(Math.max(y, 80) * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(scale, scale);
  ctx.fillStyle = paperColor(model);
  ctx.fillRect(0, 0, logicalW, y);

  if (model.paper === "thermal") {
    ctx.fillStyle = "rgba(28,23,18,0.035)";
    for (let band = 0; band < y; band += 3) {
      if (hash(band) % 5 === 0) ctx.fillRect(0, band, logicalW, 1);
    }
  }

  let cursor = 22;
  blocks.forEach((block, index) => {
    const h = heights[index] ?? 0;
    ctx.fillStyle = INK;
    ctx.textBaseline = "alphabetic";
    if (block.kind === "logo") {
      if (logo) {
        const ratio = logo.width / logo.height;
        const w = Math.min(inner, 86 * ratio);
        const lh = w / ratio;
        ctx.drawImage(logo, (logicalW - w) / 2, cursor, w, lh);
      } else {
        drawMark(ctx, model.logoMark, model.logoText, logicalW / 2, cursor);
      }
    } else if (block.kind === "center" || block.kind === "left") {
      ctx.font = block.font;
      ctx.fillStyle = block.color;
      const rows = wrap(ctx, block.text, inner - (block.kind === "left" ? 12 : 0));
      rows.forEach((row, i) => {
        const baseline = cursor + block.size + i * (block.size + 5);
        if (block.kind === "left") {
          ctx.textAlign = "left";
          ctx.fillText(row, pad + 12, baseline);
        } else {
          ctx.textAlign = "center";
          ctx.fillText(row, logicalW / 2, baseline);
        }
      });
    } else if (block.kind === "rule") {
      drawRule(ctx, model.rule, pad, cursor + 6, inner);
    } else if (block.kind === "pair") {
      ctx.font = block.font;
      ctx.fillStyle = INK;
      const rightW = ctx.measureText(block.right).width + 12;
      let left = block.left;
      const maxLeft = inner - rightW - (block.indent ? 12 : 0);
      if (ctx.measureText(left).width > maxLeft) {
        while (left.length > 1 && ctx.measureText(`${left}…`).width > maxLeft) left = left.slice(0, -1);
        left = `${left}…`;
      }
      ctx.textAlign = "left";
      ctx.fillText(left, pad + (block.indent ? 12 : 0), cursor + block.size);
      ctx.textAlign = "right";
      ctx.fillText(block.right, logicalW - pad, cursor + block.size);
    } else if (block.kind === "barcode" && barcode) {
      const { dw, dh } = barcodeSize(barcode, inner, model.barcode.format === "QR");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(barcode, (logicalW - dw) / 2, cursor, dw, dh);
      ctx.imageSmoothingEnabled = true;
    }
    cursor += h;
  });

  return canvas;
}

function barcodeSize(barcode: HTMLCanvasElement, inner: number, square: boolean) {
  const maxH = square ? 150 : 78;
  const aspect = barcode.width / Math.max(1, barcode.height);
  let dh = Math.min(maxH, barcode.height);
  let dw = dh * aspect;
  if (dw > inner) {
    dw = inner;
    dh = dw / Math.max(0.01, aspect);
  }
  return { dw, dh };
}

function tearPath(ctx: CanvasRenderingContext2D, w: number, h: number, tear: TearKind) {
  const jag = (x0: number, x1: number, y: number, amp: number, seed: number) => {
    const pts: Array<[number, number]> = [];
    let i = 0;
    for (let x = x0; x <= x1; x += 16) {
      const j = ((hash(seed + i * 13) % 1000) / 1000 - 0.5) * 2 * amp;
      pts.push([x, y + j]);
      i += 1;
    }
    pts.push([x1, y]);
    return pts;
  };

  ctx.beginPath();
  if (tear === "totals") {
    const top = jag(-8, w + 8, h * 0.58, 10, 4);
    const bottom = jag(-8, w + 8, h * 0.74, 12, 9).reverse();
    top.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    bottom.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    return;
  }
  if (tear === "barcode") {
    const top = jag(-16, w + 16, h * 0.6, 18, 11);
    top.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.lineTo(w + 16, h + 16);
    ctx.lineTo(-16, h + 16);
    ctx.closePath();
    return;
  }
  if (tear === "corner") {
    const edge = jag(-16, w + 16, h * 0.22, 14, 8);
    ctx.moveTo(-16, -16);
    ctx.lineTo(w + 16, -16);
    for (let i = edge.length - 1; i >= 0; i--) {
      const point = edge[i];
      if (point) ctx.lineTo(point[0], point[1]);
    }
    ctx.closePath();
  }
}

function paintBed(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#4a433c";
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 14) {
    const shade = 40 + (hash(x) % 28);
    ctx.fillStyle = `rgba(${shade}, ${shade - 6}, ${shade - 12}, 0.35)`;
    ctx.fillRect(x, 0, 7, h);
  }
}

export async function photograph(
  slip: HTMLCanvasElement,
  tear: TearKind,
): Promise<{ url: string; canvas: HTMLCanvasElement; slip: HTMLCanvasElement }> {
  const punched = document.createElement("canvas");
  punched.width = slip.width;
  punched.height = slip.height;
  const pctx = punched.getContext("2d");
  if (!pctx) return { url: slip.toDataURL("image/jpeg", 0.9), canvas: slip, slip };
  pctx.drawImage(slip, 0, 0);
  if (tear !== "none") {
    pctx.save();
    pctx.strokeStyle = "rgba(255,255,255,0.28)";
    pctx.lineWidth = 2;
    pctx.beginPath();
    pctx.moveTo(slip.width * 0.08, slip.height * 0.4);
    pctx.lineTo(slip.width * 0.92, slip.height * 0.46);
    pctx.stroke();
    pctx.restore();

    pctx.save();
    pctx.lineWidth = 2;
    pctx.strokeStyle = "rgba(40,28,18,0.45)";
    tearPath(pctx, slip.width, slip.height, tear);
    pctx.stroke();
    pctx.globalCompositeOperation = "destination-out";
    pctx.fill();
    pctx.restore();
  }

  const padX = 70;
  const padY = 86;
  const bed = document.createElement("canvas");
  bed.width = punched.width + padX * 2;
  bed.height = punched.height + padY * 2;
  const ctx = bed.getContext("2d");
  if (!ctx) return { url: punched.toDataURL("image/jpeg", 0.9), canvas: punched, slip: punched };
  paintBed(ctx, bed.width, bed.height);
  const angle = tear === "barcode" ? -0.055 : tear === "corner" ? 0.04 : -0.028;
  ctx.save();
  ctx.translate(bed.width / 2, bed.height / 2);
  ctx.rotate(angle);
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  ctx.drawImage(punched, -punched.width / 2, -punched.height / 2);
  ctx.restore();

  const flat = document.createElement("canvas");
  flat.width = punched.width;
  flat.height = punched.height;
  const flatCtx = flat.getContext("2d");
  if (!flatCtx) return { url: bed.toDataURL("image/jpeg", 0.9), canvas: bed, slip: punched };
  flatCtx.fillStyle = "#cfc6b8";
  flatCtx.fillRect(0, 0, flat.width, flat.height);
  flatCtx.drawImage(punched, 0, 0);
  return { url: bed.toDataURL("image/jpeg", 0.9), canvas: bed, slip: flat };
}

export function cropLogo(image: CanvasImageSource & { width: number; height: number }, box: LogoBox): string | null {
  const sx = Math.round(box.x * image.width);
  const sy = Math.round(box.y * image.height);
  const sw = Math.round(box.w * image.width);
  const sh = Math.round(box.h * image.height);
  if (sw < 8 || sh < 8) return null;
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas.toDataURL("image/png");
}

export async function imageFromFile(file: File): Promise<{ dataUrl: string; canvas: HTMLCanvasElement }> {
  const raw = await loadImage(await fileToUrl(file));
  const max = 1280;
  const scale = Math.min(1, max / Math.max(raw.width, raw.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(raw.width * scale));
  canvas.height = Math.max(1, Math.round(raw.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(raw, 0, 0, canvas.width, canvas.height);
  let quality = 0.82;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length > 1_700_000 && quality > 0.45) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }
  return { dataUrl, canvas };
}

function fileToUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("file"));
    reader.readAsDataURL(file);
  });
}
