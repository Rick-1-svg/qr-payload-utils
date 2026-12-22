# qr-payload-utils

Zero-dependency TypeScript utilities to **encode** QR code payload strings and **safely parse** scanned QR content.

Extracted from the core payload engine powering **[QR Studio Free](https://qrstudiofree.com)** - a free, privacy-first, browser-based QR code generator, batch CSV tool, and scanner with no sign-ups or watermarks.

## Features

- **Zero runtime dependencies** - works in Node.js, browsers, and edge runtimes.
- **Encoder (`encodeQRPayload`)** - handles proper escaping for:
  - Wi-Fi (`WIFI:T:WPA;S:...;P:...;H:...;;`)
  - vCard 3.0 contacts (`BEGIN:VCARD`)
  - RFC 5545 iCalendar events (`BEGIN:VCALENDAR`)
  - SMS (`SMSTO:`), Email (`mailto:`), Phone (`tel:`), WhatsApp (`wa.me`)
  - GPS locations (`geo:` and Google Maps URLs)
  - Bitcoin & Ethereum payment URIs
  - Social profiles, URLs, promo coupons, and plain text
- **Safe Parser (`parseQRPayload`)** - turns raw scanned strings into typed objects with built-in safety checks:
  - Blocks `javascript:`, `data:`, `vbscript:`, and `file:` URI schemes
  - Flags unencrypted `http://`, direct IP hosts, Punycode (`xn--`), and known URL shorteners
  - Parses Wi-Fi, vCard, MeCard, iCalendar, `MATMSG:`, `mailto:`, `SMSTO:`, `sms:`, `tel:`, `geo:`, `whatsapp://`, `wa.me`, Bitcoin, and Ethereum

## Usage

### Encode a QR Payload

```ts
import { encodeQRPayload } from 'qr-payload-utils';

const wifi = encodeQRPayload('wifi', {
  ssid: 'Cafe;Guest:5G',
  password: 'my,password\\1',
  encryption: 'WPA',
  hidden: false,
});
// WIFI:T:WPA;S:Cafe\;Guest\:5G;P:my\,password\\1;H:false;;

const contact = encodeQRPayload('vcard', {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  phone: '+15550199',
});
```

### Safely Parse a Scanned QR Code

```ts
import { parseQRPayload } from 'qr-payload-utils';

const result = parseQRPayload('WIFI:T:WPA;S:Office;P:secret123;H:false;;');

if (result.kind === 'wifi') {
  console.log(result.ssid, result.encryption, result.password);
}

const suspicious = parseQRPayload('https://bit.ly/3example');
// suspicious.kind === 'url'
// suspicious.warnings includes URL shortener warning
```

## Full Visual Web App

Want a ready-to-use UI with custom colors, gradients, logos, PNG/SVG export, batch CSV-to-ZIP generation, and a live browser scanner?

- **[QR Studio Free](https://qrstudiofree.com)** - Main QR generator (31 formats)
- **[Wi-Fi QR Generator](https://qrstudiofree.com/wifi/)**
- **[vCard QR Generator](https://qrstudiofree.com/vcard/)**
- **[Batch CSV QR Generator](https://qrstudiofree.com/batch/)**
- **[Browser QR Scanner](https://qrstudiofree.com/scanner/)**

All generation and scanning runs 100% client-side in your browser. No account or watermark.

## License

MIT - see [LICENSE](LICENSE).