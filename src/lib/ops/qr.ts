import 'server-only';
import QRCode from 'qrcode';

/** A QR code as an SVG data URL (shown in an <img>, which the page's content policy allows). */
export async function qrDataUrl(text: string): Promise<string> {
  const svg = await QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#1f2a24', light: '#ffffff' } });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
