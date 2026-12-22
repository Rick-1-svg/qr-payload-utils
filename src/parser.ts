export type ParsedQRPayload =
  | {
      kind: 'whatsapp';
      label: string;
      phone: string;
      message?: string;
      safeHref: string;
      raw: string;
    }
  | {
      kind: 'url';
      label: string;
      safeHref: string;
      hostname: string;
      warnings: string[];
      raw: string;
    }
  | {
      kind: 'wifi';
      label: string;
      ssid: string;
      encryption: string;
      password: string;
      hidden: boolean;
      raw: string;
    }
  | {
      kind: 'vcard';
      label: string;
      fullName: string;
      organization?: string;
      title?: string;
      phone?: string;
      email?: string;
      url?: string;
      address?: string;
      sanitizedVcf: string;
      raw: string;
    }
  | {
      kind: 'email';
      label: string;
      to: string;
      subject?: string;
      body?: string;
      safeHref?: string;
      raw: string;
    }
  | {
      kind: 'sms';
      label: string;
      phone: string;
      message?: string;
      safeHref?: string;
      raw: string;
    }
  | {
      kind: 'phone';
      label: string;
      phone: string;
      safeHref?: string;
      raw: string;
    }
  | {
      kind: 'calendar';
      label: string;
      summary: string;
      start?: string;
      end?: string;
      location?: string;
      description?: string;
      raw: string;
    }
  | {
      kind: 'geo';
      label: string;
      latitude: string;
      longitude: string;
      safeHref: string;
      raw: string;
    }
  | {
      kind: 'crypto';
      label: string;
      currency: 'Bitcoin' | 'Ethereum';
      address: string;
      amount?: string;
      raw: string;
    }
  | {
      kind: 'text';
      label: string;
      unsafeScheme: boolean;
      warnings: string[];
      raw: string;
    };

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
  'qr.ae',
  'qrco.de',
  'lnkd.in',
  'rebrand.ly',
]);

function stripControlChars(input: string): string {
  return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function unescapeZxingValue(val: string): string {
  let out = '';
  for (let i = 0; i < val.length; i++) {
    const ch = val[i];
    if (ch === '\\' && i + 1 < val.length) {
      out += val[i + 1];
      i += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function splitEscapedFields(body: string): string[] {
  const fields: string[] = [];
  let current = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && i + 1 < body.length) {
      current += ch + body[i + 1];
      i += 1;
    } else if (ch === ';') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) fields.push(current);
  return fields;
}

function parseZxingFields(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of splitEscapedFields(body)) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const key = part.slice(0, idx).toUpperCase();
    if (!(key in out)) {
      out[key] = unescapeZxingValue(part.slice(idx + 1));
    }
  }
  return out;
}

function buildSanitizedVcf(fields: {
  fullName: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  url?: string;
  address?: string;
}): string {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${fields.fullName}`,
    fields.organization ? `ORG:${fields.organization}` : '',
    fields.title ? `TITLE:${fields.title}` : '',
    fields.phone ? `TEL;TYPE=CELL:${fields.phone}` : '',
    fields.email ? `EMAIL;TYPE=WORK:${fields.email}` : '',
    fields.url ? `URL:${fields.url}` : '',
    fields.address ? `ADR;TYPE=WORK:;;${fields.address};;;;` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\r\n');
}

function parseWifiPayload(raw: string): ParsedQRPayload | null {
  if (!/^WIFI:/i.test(raw)) return null;
  const f = parseZxingFields(raw.slice(5));
  return {
    kind: 'wifi',
    label: 'Wi-Fi Network',
    ssid: f.S || '(Unnamed Network)',
    encryption: f.T || 'nopass',
    password: f.P || '',
    hidden: (f.H || '').toLowerCase() === 'true',
    raw,
  };
}

function unfoldLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function parseVcardPayload(raw: string): ParsedQRPayload | null {
  if (!/BEGIN:VCARD/i.test(raw)) return null;
  const lines = unfoldLines(raw);
  let fullName = '';
  let nFallback = '';
  let organization = '';
  let title = '';
  let phone = '';
  let email = '';
  let url = '';
  let address = '';

  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const keyPart = line.slice(0, idx).toUpperCase();
    const key = keyPart.split(';')[0];
    const value = stripControlChars(line.slice(idx + 1).trim());
    if (!value) continue;

    if (key === 'FN' && !fullName) fullName = value;
    else if (key === 'N' && !nFallback) {
      const nParts = value.split(';').map((s) => s.trim()).filter(Boolean);
      if (nParts.length >= 2) nFallback = `${nParts[1]} ${nParts[0]}`.trim();
      else if (nParts.length === 1) nFallback = nParts[0];
    } else if (key === 'ORG' && !organization) organization = value.replace(/;/g, ', ');
    else if (key === 'TITLE' && !title) title = value;
    else if (key === 'TEL' && !phone) phone = value;
    else if (key === 'EMAIL' && !email) email = value;
    else if (key === 'URL' && !url) url = value;
    else if (key === 'ADR' && !address) {
      address = value.split(';').map((s) => s.trim()).filter(Boolean).join(', ');
    }
  }

  const resolvedName = fullName || nFallback || 'Contact Card';
  return {
    kind: 'vcard',
    label: 'vCard Contact',
    fullName: resolvedName,
    organization: organization || undefined,
    title: title || undefined,
    phone: phone || undefined,
    email: email || undefined,
    url: url || undefined,
    address: address || undefined,
    sanitizedVcf: buildSanitizedVcf({ fullName: resolvedName, organization, title, phone, email, url, address }),
    raw,
  };
}

function parseMecardPayload(raw: string): ParsedQRPayload | null {
  if (!/^MECARD:/i.test(raw)) return null;
  const f = parseZxingFields(raw.slice(7));
  const clean = (k: string) => stripControlChars((f[k] || '').trim());
  const fullName = clean('N').replace(',', ' ').trim();
  const phone = clean('TEL');
  const email = clean('EMAIL');
  const url = clean('URL');
  const address = clean('ADR');
  const organization = clean('ORG');
  const resolvedName = fullName || 'MeCard Contact';

  return {
    kind: 'vcard',
    label: 'Contact Card (MeCard)',
    fullName: resolvedName,
    organization: organization || undefined,
    phone: phone || undefined,
    email: email || undefined,
    url: url || undefined,
    address: address || undefined,
    sanitizedVcf: buildSanitizedVcf({ fullName: resolvedName, organization, phone, email, url, address }),
    raw,
  };
}

function parseCalendarPayload(raw: string): ParsedQRPayload | null {
  if (!/BEGIN:VEVENT/i.test(raw) && !/BEGIN:VCALENDAR/i.test(raw)) return null;
  const lines = unfoldLines(raw);
  let summary = '';
  let start = '';
  let end = '';
  let location = '';
  let description = '';

  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase();
    const val = stripControlChars(line.slice(idx + 1).trim());
    if (key === 'SUMMARY' && !summary) summary = val;
    else if (key === 'DTSTART' && !start) start = val;
    else if (key === 'DTEND' && !end) end = val;
    else if (key === 'LOCATION' && !location) location = val;
    else if (key === 'DESCRIPTION' && !description) description = val;
  }

  return {
    kind: 'calendar',
    label: 'Calendar Event',
    summary: summary || 'Untitled Event',
    start: start || undefined,
    end: end || undefined,
    location: location || undefined,
    description: description || undefined,
    raw,
  };
}

function isIpLiteral(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return true;
  if (clean.includes(':')) return true;
  return false;
}

export function parseQRPayload(rawInput: string): ParsedQRPayload {
  const raw = rawInput.trim();

  // 1. Unsafe script/data URI guard
  if (/^(javascript|data|vbscript|file):/i.test(raw)) {
    return {
      kind: 'text',
      label: 'Blocked URI Scheme',
      unsafeScheme: true,
      warnings: [
        'This QR code uses an executable or local URI scheme that was blocked for safety.',
      ],
      raw,
    };
  }

  // 2. Wi-Fi
  const wifi = parseWifiPayload(raw);
  if (wifi) return wifi;

  // 3. vCard / MeCard
  const vcard = parseVcardPayload(raw);
  if (vcard) return vcard;
  const mecard = parseMecardPayload(raw);
  if (mecard) return mecard;

  // 4. Calendar Event
  const cal = parseCalendarPayload(raw);
  if (cal) return cal;

  // 5. Email (mailto: or MATMSG:)
  if (/^mailto:/i.test(raw)) {
    try {
      const parsed = new URL(raw);
      const to = decodeURIComponent(parsed.pathname);
      const subject = parsed.searchParams.get('subject') || undefined;
      const body = parsed.searchParams.get('body') || undefined;
      return {
        kind: 'email',
        label: 'Email Message',
        to: to || '(No recipient)',
        subject,
        body,
        safeHref: to ? raw : undefined,
        raw,
      };
    } catch {
      // fall through
    }
  }
  if (/^MATMSG:/i.test(raw)) {
    const f = parseZxingFields(raw.slice(7));
    const to = f.TO || '';
    const subject = f.SUB || '';
    const body = f.BODY || '';
    const safeHref = to
      ? `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      : undefined;
    return {
      kind: 'email',
      label: 'Email Message',
      to: to || '(No recipient)',
      subject: subject || undefined,
      body: body || undefined,
      safeHref,
      raw,
    };
  }

  // 6. SMS (SMSTO: or sms:)
  if (/^SMSTO:/i.test(raw)) {
    const rest = raw.slice(6);
    const colonIdx = rest.indexOf(':');
    const phone = colonIdx === -1 ? rest : rest.slice(0, colonIdx);
    const message = colonIdx === -1 ? '' : rest.slice(colonIdx + 1);
    const safePhone = phone.replace(/[^0-9+]/g, '');
    return {
      kind: 'sms',
      label: 'SMS Text Message',
      phone: phone || '(No number)',
      message: message || undefined,
      safeHref: safePhone ? `sms:${safePhone}` : undefined,
      raw,
    };
  }
  if (/^sms:/i.test(raw)) {
    const withoutScheme = raw.slice(4);
    const [numPart, queryPart] = withoutScheme.split('?');
    const params = new URLSearchParams(queryPart || '');
    const safePhone = (numPart || '').replace(/[^0-9+]/g, '');
    return {
      kind: 'sms',
      label: 'SMS Text Message',
      phone: numPart || '(No number)',
      message: params.get('body') || undefined,
      safeHref: safePhone ? `sms:${safePhone}` : undefined,
      raw,
    };
  }

  // 7. Phone (tel:)
  if (/^tel:/i.test(raw)) {
    const phone = raw.slice(4).trim();
    const safePhone = phone.replace(/[^0-9+*#]/g, '');
    return {
      kind: 'phone',
      label: 'Phone Call',
      phone: phone || '(No number)',
      safeHref: safePhone ? `tel:${safePhone}` : undefined,
      raw,
    };
  }

  // 8. Geo coordinates
  if (/^geo:/i.test(raw)) {
    const coordsPart = raw.slice(4).split('?')[0].split(';')[0];
    const [lat, lng] = coordsPart.split(',').map((s) => s.trim());
    if (lat && lng && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
      return {
        kind: 'geo',
        label: 'GPS Location',
        latitude: lat,
        longitude: lng,
        safeHref: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`,
        raw,
      };
    }
  }

  // 9. Crypto URIs
  if (/^(bitcoin|ethereum):/i.test(raw)) {
    const isBtc = /^bitcoin:/i.test(raw);
    const withoutScheme = raw.replace(/^(bitcoin|ethereum):/i, '');
    const [address, query] = withoutScheme.split('?');
    const params = new URLSearchParams(query || '');
    return {
      kind: 'crypto',
      label: isBtc ? 'Bitcoin Payment' : 'Ethereum Payment',
      currency: isBtc ? 'Bitcoin' : 'Ethereum',
      address: address || '(Missing address)',
      amount: params.get('amount') || undefined,
      raw,
    };
  }

  // 10. WhatsApp Deep Link (whatsapp:// or wa.me or api.whatsapp.com)
  if (/^whatsapp:\/\/send/i.test(raw)) {
    const query = raw.split('?')[1] || '';
    const params = new URLSearchParams(query);
    const phone = (params.get('phone') || '').replace(/[^0-9]/g, '');
    const message = params.get('text') || undefined;
    if (phone) {
      return {
        kind: 'whatsapp',
        label: 'WhatsApp Chat',
        phone,
        message,
        safeHref: `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ''}`,
        raw,
      };
    }
  }

  // 11. HTTP/HTTPS URL (including wa.me detection)
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const host = parsed.hostname.toLowerCase();

        if (host === 'wa.me' || host === 'api.whatsapp.com') {
          const phone =
            host === 'wa.me'
              ? parsed.pathname.replace(/\//g, '').replace(/[^0-9]/g, '')
              : (parsed.searchParams.get('phone') || '').replace(/[^0-9]/g, '');
          const message = parsed.searchParams.get('text') || undefined;
          if (phone) {
            return {
              kind: 'whatsapp',
              label: 'WhatsApp Chat',
              phone,
              message,
              safeHref: parsed.toString(),
              raw,
            };
          }
        }

        const isHttps = parsed.protocol === 'https:';
        const isIpHost = isIpLiteral(host);
        const hasPunycode = host.split('.').some((label) => label.startsWith('xn--'));
        const isShortener = SHORTENER_HOSTS.has(host.replace(/^www\./, ''));
        const warnings: string[] = [];

        if (!isHttps) {
          warnings.push('Unencrypted HTTP link: traffic is not protected by TLS.');
        }
        if (isIpHost) {
          warnings.push('Direct IP address host: verify the source before opening.');
        }
        if (hasPunycode) {
          warnings.push('Internationalized Punycode domain (xn--): check carefully for lookalike spoofing.');
        }
        if (isShortener) {
          warnings.push('URL shortener link: final destination is hidden behind a redirect.');
        }

        return {
          kind: 'url',
          label: 'Website URL',
          safeHref: parsed.toString(),
          hostname: parsed.hostname,
          warnings,
          raw,
        };
      }
    } catch {
      // fall back to plain text
    }
  }

  return {
    kind: 'text',
    label: 'Plain Text',
    unsafeScheme: false,
    warnings: [],
    raw,
  };
}
