import type {
  BarFormat,
  LineKind,
  LogoBox,
  LogoMark,
  Plate,
  ReceiptModel,
  RuleStyle,
  SlipLine,
} from "./types";

const FORMATS = new Set<BarFormat>([
  "CODE128",
  "CODE39",
  "EAN13",
  "EAN8",
  "UPC",
  "UPCE",
  "ITF",
  "QR",
  "NONE",
]);

const MARKS = new Set<LogoMark>(["none", "circle", "diamond", "bars", "wordmark"]);
const RULES = new Set<RuleStyle>(["dashed", "solid", "dotted", "stars"]);
const KINDS = new Set<LineKind>(["item", "modifier", "total", "meta", "text", "rule"]);

export function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim()
    .slice(0, max);
}

export function emptyModel(id = "slip"): ReceiptModel {
  return {
    id,
    merchant: "Untitled slip",
    logoText: "",
    logoMark: "none",
    address: [],
    lines: [],
    barcode: { format: "NONE", value: "", caption: "" },
    footer: [],
    paper: "thermal",
    width: "58",
    headerCase: "upper",
    rule: "dashed",
    confidence: 0,
    repairNotes: [],
    source: "edited",
  };
}

function line(kind: LineKind, left: string, right?: string, emphasis?: boolean): SlipLine {
  return right ? { kind, left, right, emphasis } : { kind, left, emphasis };
}

export const plates: Plate[] = [
  {
    id: "harbor",
    name: "Harbor & Rye",
    place: "Market",
    damage: "Tear through the totals. Barcode still on the paper.",
    tear: "totals",
    model: {
      id: "harbor",
      merchant: "Harbor & Rye Market",
      logoText: "H&R",
      logoMark: "circle",
      address: ["418 Palm Avenue", "San Jose, CA 95110", "(408) 555-0148"],
      lines: [
        line("meta", "DATE", "12/28/26"),
        line("meta", "TIME", "08:14 AM"),
        line("meta", "REG", "04"),
        line("meta", "CASHIER", "M. ELLIS"),
        line("rule", ""),
        line("item", "Sourdough loaf", "6.50"),
        line("item", "Salted butter", "4.25"),
        line("item", "Blood oranges", "5.80"),
        line("modifier", "1.42 lb @ 4.08/lb"),
        line("item", "Oat milk", "4.99"),
        line("item", "Eggs, pasture", "7.50"),
        line("rule", ""),
        line("total", "SUBTOTAL", "29.04"),
        line("total", "TAX 9.125%", "2.65"),
        line("total", "TOTAL", "31.69", true),
        line("rule", ""),
        line("text", "VISA  **** 4291"),
        line("text", "AUTH 084192"),
        line("text", "AID A0000000031010"),
      ],
      barcode: { format: "CODE128", value: "084192773610", caption: "084192773610" },
      footer: ["THANK YOU", "Save this slip"],
      paper: "thermal",
      width: "58",
      headerCase: "upper",
      rule: "dashed",
      confidence: 1,
      repairNotes: [
        "Studio plate. The tear crosses the totals; the twin is the undamaged slip.",
      ],
      source: "sample",
    },
  },
  {
    id: "lumen",
    name: "Lumen Coffee",
    place: "Cafe",
    damage: "The bottom, barcode included, is ripped away.",
    tear: "barcode",
    model: {
      id: "lumen",
      merchant: "Lumen Coffee",
      logoText: "Lumen",
      logoMark: "bars",
      address: ["88 S 1st Street", "San Jose, CA 95113"],
      lines: [
        line("meta", "DATE", "12/29/26"),
        line("meta", "TIME", "2:41 PM"),
        line("meta", "BARISTA", "NOOR"),
        line("meta", "ORDER", "214"),
        line("rule", ""),
        line("item", "Oat latte", "5.75"),
        line("modifier", "extra shot", "0.90"),
        line("item", "Cardamom bun", "4.25"),
        line("rule", ""),
        line("total", "SUBTOTAL", "10.90"),
        line("total", "TAX", "0.99"),
        line("total", "TOTAL", "11.89", true),
        line("rule", ""),
        line("text", "CARD **** 1028"),
      ],
      barcode: { format: "CODE128", value: "LUMN2148841", caption: "LUMN2148841" },
      footer: ["See you tomorrow"],
      paper: "thermal",
      width: "58",
      headerCase: "as-written",
      rule: "dotted",
      confidence: 1,
      repairNotes: ["Studio plate. The bottom of the slip is gone, so the bars cannot be scanned."],
      source: "sample",
    },
  },
  {
    id: "northline",
    name: "Northline",
    place: "Pharmacy",
    damage: "The top of the slip, logo included, is torn away.",
    tear: "corner",
    model: {
      id: "northline",
      merchant: "Northline Pharmacy",
      logoText: "Rx",
      logoMark: "diamond",
      address: ["1901 The Alameda", "San Jose, CA 95126", "Patient copy"],
      lines: [
        line("meta", "DATE", "12/27/26"),
        line("meta", "RX", "104488"),
        line("rule", ""),
        line("item", "Amoxicillin 500mg", "12.40"),
        line("modifier", "qty 21"),
        line("item", "Gauze, sterile", "4.15"),
        line("rule", ""),
        line("total", "INSURANCE", "-8.20"),
        line("total", "YOU PAY", "8.35", true),
      ],
      barcode: { format: "CODE128", value: "RX104488210", caption: "RX104488210" },
      footer: ["Keep out of reach of children"],
      paper: "bond",
      width: "80",
      headerCase: "upper",
      rule: "solid",
      confidence: 1,
      repairNotes: ["Studio plate. The logo is missing from the photograph and redrawn on the twin."],
      source: "sample",
    },
  },
];

export function serialize(model: ReceiptModel): string {
  const head = [
    `merchant: ${model.merchant}`,
    `logo: ${model.logoMark}${model.logoText ? ` ${model.logoText}` : ""}`,
    ...model.address.map((row) => `address: ${row}`),
    `paper: ${model.paper}`,
    `width: ${model.width}`,
    `case: ${model.headerCase}`,
    `rule: ${model.rule}`,
    "",
  ];
  const body = model.lines.map((row) => {
    if (row.kind === "rule") return "rule";
    if (row.kind === "text") return `text: ${row.left}`;
    const prefix =
      row.kind === "modifier"
        ? "mod: "
        : row.kind === "meta"
          ? "meta: "
          : row.kind === "total"
            ? row.emphasis
              ? "em: "
              : "total: "
            : "item: ";
    return row.right ? `${prefix}${row.left} | ${row.right}` : `${prefix}${row.left}`;
  });
  const tail = [
    "",
    `barcode: ${model.barcode.format} | ${model.barcode.value}`,
    model.barcode.caption ? `caption: ${model.barcode.caption}` : "",
    ...model.footer.map((row) => `footer: ${row}`),
  ].filter((row) => row !== "");
  return [...head, ...body, ...tail].join("\n");
}

function splitPair(rest: string): { left: string; right?: string } {
  const pipe = rest.indexOf("|");
  if (pipe === -1) return { left: rest.trim() };
  const left = rest.slice(0, pipe).trim();
  const right = rest.slice(pipe + 1).trim();
  return right ? { left, right } : { left };
}

export function parseScript(script: string, base: ReceiptModel): ReceiptModel {
  const next: ReceiptModel = {
    ...base,
    address: [],
    lines: [],
    footer: [],
    source: "edited",
    logoImage: base.logoImage,
  };
  let sawMerchant = false;

  for (const raw of script.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row || row.startsWith("#")) continue;
    const lower = row.toLowerCase();
    const take = (label: string) => row.slice(label.length).trim();

    if (lower.startsWith("merchant:")) {
      next.merchant = clip(take("merchant:"), 80) || next.merchant;
      sawMerchant = true;
    } else if (lower.startsWith("logo:")) {
      const bits = take("logo:").split(/\s+/);
      const mark = bits[0]?.toLowerCase() as LogoMark;
      next.logoMark = MARKS.has(mark) ? mark : "wordmark";
      next.logoText = clip(bits.slice(MARKS.has(mark) ? 1 : 0).join(" "), 40);
    } else if (lower.startsWith("address:")) {
      const value = clip(take("address:"), 80);
      if (value && next.address.length < 6) next.address.push(value);
    } else if (lower.startsWith("paper:")) {
      next.paper = take("paper:").toLowerCase() === "bond" ? "bond" : "thermal";
    } else if (lower.startsWith("width:")) {
      next.width = take("width:").startsWith("80") ? "80" : "58";
    } else if (lower.startsWith("case:")) {
      next.headerCase = take("case:").toLowerCase() === "as-written" ? "as-written" : "upper";
    } else if (lower.startsWith("rule:")) {
      const rule = take("rule:").toLowerCase() as RuleStyle;
      if (RULES.has(rule)) next.rule = rule;
    } else if (lower === "rule" || lower === "-" || lower === "---") {
      next.lines.push({ kind: "rule", left: "" });
    } else if (lower.startsWith("barcode:")) {
      const pair = splitPair(take("barcode:"));
      const format = pair.left.toUpperCase() as BarFormat;
      next.barcode = {
        format: FORMATS.has(format) ? format : "CODE128",
        value: clip(pair.right ?? "", 80),
        caption: next.barcode.caption,
      };
    } else if (lower.startsWith("caption:")) {
      next.barcode = { ...next.barcode, caption: clip(take("caption:"), 80) };
    } else if (lower.startsWith("footer:")) {
      const value = clip(take("footer:"), 90);
      if (value && next.footer.length < 6) next.footer.push(value);
    } else if (lower.startsWith("text:")) {
      next.lines.push({ kind: "text", left: clip(take("text:"), 90) });
    } else {
      let kind: LineKind = "item";
      let rest = row;
      let emphasis = false;
      const prefixed: Array<[string, LineKind, boolean]> = [
        ["em:", "total", true],
        ["total:", "total", false],
        ["mod:", "modifier", false],
        ["meta:", "meta", false],
        ["item:", "item", false],
      ];
      for (const [label, nextKind, em] of prefixed) {
        if (lower.startsWith(label)) {
          kind = nextKind;
          emphasis = em;
          rest = row.slice(label.length).trim();
          break;
        }
      }
      if (!KINDS.has(kind)) kind = "item";
      const pair = splitPair(rest);
      if (!pair.left && !pair.right) continue;
      if (next.lines.length >= 80) continue;
      next.lines.push({
        kind,
        left: clip(pair.left, 80),
        right: pair.right ? clip(pair.right, 24) : undefined,
        emphasis,
      });
    }
  }

  if (!sawMerchant) next.merchant = base.merchant;
  if (!next.barcode.caption && next.barcode.value) next.barcode.caption = next.barcode.value;
  return next;
}

export function plainText(model: ReceiptModel): string {
  const width = model.width === "80" ? 42 : 32;
  const merchant =
    model.headerCase === "upper" ? model.merchant.toUpperCase() : model.merchant;
  const rows = [merchant, ...model.address, ""];
  for (const row of model.lines) {
    if (row.kind === "rule") {
      rows.push(model.rule === "stars" ? "*".repeat(Math.min(width, 24)) : "-".repeat(width));
      continue;
    }
    if (row.kind === "text" || !row.right) {
      rows.push(row.left);
      continue;
    }
    const gap = Math.max(1, width - row.left.length - row.right.length);
    rows.push(`${row.left}${" ".repeat(gap)}${row.right}`);
  }
  if (model.barcode.value) rows.push("", model.barcode.value);
  rows.push(...model.footer);
  return rows.join("\n");
}

export function modelFromVision(raw: unknown, barcodeHint: string | null): ReceiptModel | { notReceipt: true; note: string } {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (data.notReceipt === true) {
    return { notReceipt: true, note: clip(data.note ?? data.repairNotes, 180) || "This does not look like a receipt." };
  }

  const model = emptyModel("photo");
  model.source = "photo";
  model.merchant = clip(data.merchant, 80) || "Recovered slip";
  model.logoText = clip(data.logoText, 40);
  const mark = clip(data.logoMark, 20) as LogoMark;
  model.logoMark = MARKS.has(mark) ? mark : "none";
  model.address = Array.isArray(data.address)
    ? data.address.map((row) => clip(row, 80)).filter(Boolean).slice(0, 6)
    : [];
  model.paper = data.paper === "bond" ? "bond" : "thermal";
  model.width = data.width === "80" || data.width === 80 ? "80" : "58";
  model.headerCase = data.headerCase === "as-written" ? "as-written" : "upper";
  const rule = clip(data.rule, 20) as RuleStyle;
  model.rule = RULES.has(rule) ? rule : "dashed";
  model.confidence = Math.max(0, Math.min(1, Number(data.confidence) || 0));
  model.footer = Array.isArray(data.footer)
    ? data.footer.map((row) => clip(row, 90)).filter(Boolean).slice(0, 6)
    : [];
  model.repairNotes = Array.isArray(data.repairNotes)
    ? data.repairNotes.map((row) => clip(row, 240)).filter(Boolean).slice(0, 6)
    : [];

  if (Array.isArray(data.lines)) {
    for (const entry of data.lines) {
      if (!entry || typeof entry !== "object" || model.lines.length >= 80) continue;
      const row = entry as Record<string, unknown>;
      const kind = clip(row.kind, 20) as LineKind;
      if (!KINDS.has(kind)) continue;
      model.lines.push({
        kind,
        left: clip(row.left, 80),
        right: row.right ? clip(row.right, 24) : undefined,
        emphasis: row.emphasis === true,
      });
    }
  }

  const barcode = (data.barcode && typeof data.barcode === "object" ? data.barcode : {}) as Record<string, unknown>;
  const format = clip(barcode.format, 20).toUpperCase() as BarFormat;
  const value = clip(barcode.value, 80);
  model.barcode = {
    format: FORMATS.has(format) ? format : value || barcodeHint ? "CODE128" : "NONE",
    value: value || clip(barcodeHint, 80),
    caption: clip(barcode.caption, 80) || value || clip(barcodeHint, 80),
  };
  if (barcodeHint && (!value || value.includes("■"))) {
    model.barcode.value = clip(barcodeHint, 80);
    model.barcode.caption = model.barcode.caption.includes("■")
      ? model.barcode.value
      : model.barcode.caption || model.barcode.value;
    model.repairNotes.push("Barcode digits were taken from the photo decoder, not guessed.");
  }

  return model;
}

export function readLogoBox(raw: unknown): LogoBox | null {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const box = data.logoBox;
  if (!box || typeof box !== "object") return null;
  const b = box as Record<string, unknown>;
  const x = Number(b.x);
  const y = Number(b.y);
  const w = Number(b.w);
  const h = Number(b.h);
  if (![x, y, w, h].every((n) => Number.isFinite(n))) return null;
  if (w < 0.04 || h < 0.02 || w > 1 || h > 0.5) return null;
  return {
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
    w: Math.min(1, w),
    h: Math.min(1, h),
  };
}
