# Seam

Photograph a ripped, creased, or incomplete receipt and rebuild a digital twin: the same alignment, type, logo, and barcode.

The running app is the Seam bench in the Grok preview. This repository is the source for that bench: the studio, the slip renderer, the barcode reader, and the photo transcription.

## What it does

- Puts a torn slip on the bench (three studio plates, or your own photo).
- Reads surviving barcodes in the browser, including nicked and low-contrast bars.
- Asks a vision model to transcribe every line it can see, without inventing a merchant or a price. Torn glyphs stay marked.
- Redraws a thermal or bond slip: columns, rules, logo crop, and a fresh barcode that scans.
- Lets you correct any line, then download a PNG or copy the text.

Studio plates are known originals with a tear punched through them, so you can see a whole copy even when the bars or the totals are gone. Your own photos are transcribed from the picture.

## Slip editor

```
merchant: Lumen Coffee
item: Oat latte | 5.75
mod: extra shot | 0.90
em: TOTAL | 11.89
barcode: CODE128 | LUMN2148841
```

Prefixes: `merchant`, `address`, `item`, `mod`, `meta`, `total`, `em`, `text`, `rule`, `barcode`, `footer`.

## Libraries

- `@zxing/library` reads barcodes that are still partly on the paper.
- `jsbarcode` redraws linear barcodes. `qrcode` redraws QR codes.
