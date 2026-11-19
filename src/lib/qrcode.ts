import QRCode from 'qrcode';

export interface QrOptions {
  size?: number;
  darkColor?: string;
  lightColor?: string;
}

export function generateQrSvg(text: string, options: QrOptions = {}): string {
  const size = options.size || 160;
  const dark = options.darkColor || '#18181b';
  const light = options.lightColor || '#ffffff';

  let result = '';
  // QRCode.toString executes synchronously when callback is provided for text payloads
  QRCode.toString(
    text || ' ',
    {
      type: 'svg',
      width: size,
      margin: 1,
      color: {
        dark,
        light,
      },
    },
    (err, svg) => {
      if (!err && svg) {
        result = svg;
      }
    }
  );

  return result;
}
