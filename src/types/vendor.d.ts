declare module "jsbarcode" {
  export default function JsBarcode(
    element: HTMLCanvasElement | string,
    data: string,
    options?: Record<string, unknown>,
  ): void;
}

declare module "qrcode" {
  const QRCode: {
    toCanvas: (
      canvas: HTMLCanvasElement,
      text: string,
      options?: Record<string, unknown>,
    ) => Promise<void>;
  };
  export default QRCode;
}
