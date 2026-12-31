import { useEffect, useRef, useState } from "react";
import { Camera, Copy, Download, PenLine, Upload } from "lucide-react";
import { decodeBarcode, type DecodedBarcode } from "@/lib/receipt/decode";
import { cropLogo, imageFromFile, photograph, renderSlip } from "@/lib/receipt/draw";
import { emptyModel, parseScript, plainText, plates, serialize } from "@/lib/receipt/model";
import { restoreReceipt } from "@/lib/receipt/restore.functions";
import type { Plate, ReceiptModel } from "@/lib/receipt/types";

type Origin = "photo" | "redrawn" | "typed";
type Status = "idle" | "reading" | "ready" | "failed";

function pause() {
  const reduce =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return new Promise((resolve) => setTimeout(resolve, reduce ? 0 : 680));
}

function slug(value: string) {
  const clean = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return clean || "seam-receipt";
}

export function Studio() {
  const [activeId, setActiveId] = useState(plates[0]?.id ?? "");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [damage, setDamage] = useState(plates[0]?.damage ?? "");
  const [fromUser, setFromUser] = useState(false);
  const [twinUrl, setTwinUrl] = useState<string | null>(null);
  const [model, setModel] = useState<ReceiptModel | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [decoded, setDecoded] = useState<DecodedBarcode | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [editing, setEditing] = useState(false);
  const [script, setScript] = useState("");
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<"both" | "photo" | "twin">("both");
  const seq = useRef(0);
  const editSeq = useRef(0);
  const modelRef = useRef<ReceiptModel | null>(null);

  useEffect(() => {
    const first = plates[0];
    if (first) void presentPlate(first, false);
    // The bench paints once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function remember(next: ReceiptModel | null) {
    modelRef.current = next;
    setModel(next);
  }

  async function paintTwin(next: ReceiptModel, ticket: number) {
    const canvas = await renderSlip(next, 2);
    if (ticket !== seq.current && ticket !== editSeq.current) return null;
    return canvas.toDataURL("image/png");
  }

  async function presentPlate(plate: Plate, restore: boolean) {
    const ticket = ++seq.current;
    setFromUser(false);
    setActiveId(plate.id);
    setDamage(plate.damage);
    setError(null);
    setEditing(false);
    setCopied(false);
    setView("both");
    setDecoded(null);
    setOrigin(null);
    remember(null);
    setTwinUrl(null);
    setStatus(restore ? "reading" : "idle");
    try {
      const slip = await renderSlip(plate.model, 2);
      if (ticket !== seq.current) return;
      const shot = await photograph(slip, plate.tear);
      if (ticket !== seq.current) return;
      setPhotoUrl(shot.url);
      const hit = decodeBarcode(shot.slip) ?? decodeBarcode(shot.canvas);
      if (ticket !== seq.current) return;
      setDecoded(hit);
      if (!restore) {
        setStatus("idle");
        return;
      }
      await pause();
      if (ticket !== seq.current) return;
      const next: ReceiptModel = { ...plate.model, lines: plate.model.lines.map((row) => ({ ...row })), source: "sample" };
      remember(next);
      setScript(serialize(next));
      setOrigin(hit ? "photo" : "redrawn");
      const url = await renderSlip(next, 2).then((canvas) => canvas.toDataURL("image/png"));
      if (ticket !== seq.current) return;
      setTwinUrl(url);
      setStatus("ready");
    } catch {
      if (ticket !== seq.current) return;
      setStatus("failed");
      setError("This plate couldn't be drawn. Try another one.");
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const ticket = ++seq.current;
    setFromUser(true);
    setActiveId("");
    setDamage("Your photograph");
    setError(null);
    setEditing(false);
    setCopied(false);
    remember(null);
    setTwinUrl(null);
    setDecoded(null);
    setOrigin(null);
    setStatus("reading");
    setView("both");
    try {
      const image = await imageFromFile(file);
      if (ticket !== seq.current) return;
      setPhotoUrl(image.dataUrl);
      const hit = decodeBarcode(image.canvas);
      if (ticket !== seq.current) return;
      setDecoded(hit);
      const result = await restoreReceipt({
        data: { image: image.dataUrl, barcode: hit?.text ?? null },
      });
      if (ticket !== seq.current) return;

      if (!result.ok) {
        const starter = emptyModel("photo");
        starter.merchant = hit ? "Recovered slip" : "Untitled slip";
        starter.repairNotes = [result.error];
        if (hit) {
          starter.barcode = { format: hit.format, value: hit.text, caption: hit.text };
          starter.repairNotes.push("The barcode was read from the photo. Type the lines above it.");
          setOrigin("photo");
        }
        remember(starter);
        setScript(serialize(starter));
        setEditing(true);
        setError(result.error);
        const url = await paintTwin(starter, ticket);
        if (url) setTwinUrl(url);
        setStatus("failed");
        return;
      }

      let next = result.model;
      if (hit) {
        next = {
          ...next,
          barcode: {
            format: hit.format,
            value: hit.text,
            caption:
              next.barcode.caption && !next.barcode.caption.includes("■")
                ? next.barcode.caption
                : hit.text,
          },
        };
        setOrigin("photo");
      } else if (next.barcode.value) {
        setOrigin("redrawn");
      }
      if (result.logoBox) {
        const cropped = cropLogo(image.canvas, result.logoBox);
        if (cropped) next = { ...next, logoImage: cropped };
      }
      remember(next);
      setScript(serialize(next));
      const url = await paintTwin(next, ticket);
      if (ticket !== seq.current) return;
      if (url) setTwinUrl(url);
      setStatus("ready");
    } catch {
      if (ticket !== seq.current) return;
      setStatus("failed");
      setError("That photo couldn't be opened. Try a JPG or PNG.");
    }
  }

  function onScript(value: string) {
    setScript(value);
    const base = modelRef.current;
    if (!base) return;
    const ticket = ++editSeq.current;
    const next = parseScript(value, base);
    if (next.barcode.value !== base.barcode.value || next.barcode.format !== base.barcode.format) {
      setOrigin("typed");
    }
    remember(next);
    void renderSlip(next, 2).then((canvas) => {
      if (ticket !== editSeq.current) return;
      setTwinUrl(canvas.toDataURL("image/png"));
    });
  }

  async function download() {
    const current = modelRef.current;
    if (!current) return;
    const canvas = await renderSlip(current, 3);
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${slug(current.merchant)}.png`;
    link.click();
  }

  async function copyText() {
    const current = modelRef.current;
    if (!current) return;
    const text = plainText(current);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Couldn't copy automatically. The slip is in the editor.");
      setEditing(true);
    }
  }

  const reading = status === "reading";
  const showTwin = Boolean(twinUrl);
  const barcodeLine = barcodeCopy(decoded, origin, model);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-4 py-8 pb-28 sm:px-6 sm:py-12">
      <header className="flex items-baseline justify-between gap-4">
        <p className="font-display text-2xl font-semibold leading-none tracking-tight">Seam</p>
        <p className="text-sm text-mute">Receipt conservation</p>
      </header>

      <section className="flex max-w-2xl flex-col gap-4">
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          Copy a torn receipt, whole.
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-mute">
          Photograph a ripped, creased, or incomplete slip. Seam keeps the alignment, the type, the
          logo, and the barcode, then redraws a clean twin you can correct by hand.
        </p>
        <div className="flex flex-wrap gap-3">
          <label className="btn btn-copper">
            <Camera size={18} aria-hidden />
            Photograph
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => {
                void onFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <label className="btn btn-quiet">
            <Upload size={18} aria-hidden />
            Upload
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={(event) => {
                void onFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium tracking-wide text-mute">Studio plates</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {plates.map((plate) => (
            <button
              key={plate.id}
              type="button"
              className="plate"
              data-active={activeId === plate.id}
              onClick={() => void presentPlate(plate, false)}
            >
              <span className="text-base font-medium">{plate.name}</span>
              <span className="text-sm text-mute">
                {plate.place} · {plate.damage}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4" aria-live="polite">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight">On the bench</h2>
            <p className="text-sm text-mute">{damage}</p>
          </div>
          <div className="flex gap-2" role="tablist" aria-label="Compare">
            {(
              [
                ["both", "Both"],
                ["photo", "Photo"],
                ["twin", "Twin"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                className={view === id ? "btn btn-ghost" : "btn btn-quiet"}
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className={view === "both" ? "grid items-start gap-6 md:grid-cols-2" : "grid gap-6"}>
          {view !== "twin" && (
            <figure className="flex flex-col gap-2">
              <figcaption className="text-sm text-mute">Photograph</figcaption>
              <div className={reading ? "photo-frame scanning" : "photo-frame"}>
                {photoUrl ? (
                  <img src={photoUrl} alt="Torn receipt on the bench" className="h-auto w-full" />
                ) : (
                  <div className="flex min-h-64 items-center justify-center px-6 text-center text-sm text-mute">
                    Setting a torn plate on the bench.
                  </div>
                )}
              </div>
            </figure>
          )}
          {view !== "photo" && (
            <figure className="flex flex-col gap-2">
              <figcaption className="text-sm text-mute">Digital twin</figcaption>
              <div className="flex justify-center rounded-md border border-line bg-bed-raised px-4 py-6">
                {showTwin ? (
                  <img
                    src={twinUrl ?? undefined}
                    alt="Clean digital copy of the receipt"
                    className="h-auto w-full max-w-sm"
                  />
                ) : (
                  <p className="max-w-xs py-16 text-center text-sm leading-relaxed text-mute">
                    {reading
                      ? "Reading the tear, the columns, and the bars."
                      : "The twin appears here, aligned the way the slip was printed."}
                  </p>
                )}
              </div>
            </figure>
          )}
        </div>

        {barcodeLine && <p className="text-sm leading-relaxed text-paper">{barcodeLine}</p>}
        {error && <p className="text-sm leading-relaxed text-copper">{error}</p>}
        {model && model.repairNotes.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm leading-relaxed text-mute">
            {model.repairNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        {model && model.source === "photo" && (
          <p className="text-sm text-mute">
            Confidence {Math.round(model.confidence * 100)}%. Correct anything the tear hid.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          {!fromUser && (status === "idle" || status === "failed") && (
            <button
              type="button"
              className="btn btn-copper"
              disabled={!photoUrl}
              onClick={() => {
                const plate = plates.find((item) => item.id === activeId) ?? plates[0];
                if (plate) void presentPlate(plate, true);
              }}
            >
              Restore this plate
            </button>
          )}
          <button type="button" className="btn btn-quiet" disabled={!model} onClick={() => void download()}>
            <Download size={18} aria-hidden />
            Download PNG
          </button>
          <button type="button" className="btn btn-quiet" disabled={!model} onClick={() => void copyText()}>
            <Copy size={18} aria-hidden />
            {copied ? "Copied" : "Copy text"}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={!model}
            onClick={() => setEditing((open) => !open)}
          >
            <PenLine size={18} aria-hidden />
            {editing ? "Close editor" : "Correct a line"}
          </button>
        </div>

        {editing && model && (
          <div className="flex flex-col gap-2">
            <label className="text-sm text-mute" htmlFor="slip-script">
              Slip. Amounts stay to the right of a vertical bar.
            </label>
            <textarea
              id="slip-script"
              className="slip-editor"
              value={script}
              spellCheck={false}
              onChange={(event) => onScript(event.target.value)}
            />
            <p className="text-sm leading-relaxed text-mute">
              merchant, address, item, mod, meta, total, em, text, rule, barcode, footer. Example:
              item: Oat latte | 5.75
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

function barcodeCopy(
  decoded: DecodedBarcode | null,
  origin: Origin | null,
  model: ReceiptModel | null,
): string | null {
  if (!model && decoded) return `Barcode read from the photograph: ${decoded.text}`;
  if (!model || !origin) return null;
  if (origin === "photo" && decoded) {
    return `Barcode read from the photograph and redrawn so it scans: ${decoded.format} ${decoded.text}`;
  }
  if (origin === "redrawn" && model.barcode.value) {
    return `The bars were too torn to scan. The twin redraws ${model.barcode.format} ${model.barcode.value}.`;
  }
  if (origin === "typed" && model.barcode.value) {
    return `Barcode set by you: ${model.barcode.format} ${model.barcode.value}`;
  }
  if (model.barcode.value) return `Barcode on the twin: ${model.barcode.format} ${model.barcode.value}`;
  return "No barcode on this slip yet. Add one in the editor.";
}
