export type LogoMark = "none" | "circle" | "diamond" | "bars" | "wordmark";

export type RuleStyle = "dashed" | "solid" | "dotted" | "stars";

export type BarFormat =
  | "CODE128"
  | "CODE39"
  | "EAN13"
  | "EAN8"
  | "UPC"
  | "UPCE"
  | "ITF"
  | "QR"
  | "NONE";

export type LineKind = "item" | "modifier" | "total" | "meta" | "text" | "rule";

export type SlipLine = {
  kind: LineKind;
  left: string;
  right?: string;
  emphasis?: boolean;
};

export type LogoBox = { x: number; y: number; w: number; h: number };

export type ReceiptModel = {
  id: string;
  merchant: string;
  logoText: string;
  logoMark: LogoMark;
  logoImage?: string;
  address: string[];
  lines: SlipLine[];
  barcode: { format: BarFormat; value: string; caption: string };
  footer: string[];
  paper: "thermal" | "bond";
  width: "58" | "80";
  headerCase: "upper" | "as-written";
  rule: RuleStyle;
  confidence: number;
  repairNotes: string[];
  source: "sample" | "photo" | "edited";
};

export type TearKind = "totals" | "barcode" | "corner" | "none";

export type Plate = {
  id: string;
  name: string;
  place: string;
  damage: string;
  tear: TearKind;
  model: ReceiptModel;
};
