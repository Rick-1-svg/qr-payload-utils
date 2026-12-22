import type { QRTypeId } from './types.js';

export function encodeQRPayload(type: QRTypeId, data: Record<string, any>): string {
  switch (type) {
    case 'text': {
      const txt = (data.text ?? '').toString();
      if (!txt.trim()) {
        return 'Enter text to generate QR code';
      }
      return txt;
    }

    case 'url':
    case 'pdf':
    case 'image':
    case 'audio':
    case 'video':
    case 'drive':
    case 'spotify':
    case 'youtube':
    case 'linkedin':
    case 'facebook':
    case 'multilink':
    case 'review':
    case 'appstore':
    case 'feedback': {
      let rawUrl = (data.url || data.placeUrl || '').trim();
      if (!rawUrl) return 'https://qrstudiofree.com';
      if (!/^https?:\/\//i.test(rawUrl)) {
        rawUrl = 'https://' + rawUrl;
      }
      return rawUrl;
    }

    case 'vcard': {
      const fn = `${data.firstName || ''} ${data.lastName || ''}`.trim();
      const n = `${data.lastName || ''};${data.firstName || ''};;;`;
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${fn || 'Contact'}`,
        `N:${n}`,
      ];
      if (data.organization) lines.push(`ORG:${data.organization}`);
      if (data.title) lines.push(`TITLE:${data.title}`);
      if (data.phone) lines.push(`TEL;TYPE=CELL:${data.phone}`);
      if (data.email) lines.push(`EMAIL;TYPE=WORK:${data.email}`);
      if (data.url) lines.push(`URL:${data.url}`);
      if (data.address) lines.push(`ADR;TYPE=WORK:;;${data.address};;;;`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }

    case 'wifi': {
      const ssid = (data.ssid || '').replace(/([\\;,:"])/g, '\\$1');
      const password = (data.password || '').replace(/([\\;,:"])/g, '\\$1');
      const enc = data.encryption || 'WPA';
      const hidden = data.hidden ? 'true' : 'false';
      return `WIFI:T:${enc};S:${ssid};P:${password};H:${hidden};;`;
    }

    case 'whatsapp': {
      const cleanPhone = (data.phone || '').replace(/[^0-9+]/g, '').replace(/^\+/, '');
      const msg = encodeURIComponent(data.message || '');
      return `https://wa.me/${cleanPhone}${msg ? `?text=${msg}` : ''}`;
    }

    case 'sms': {
      const phone = (data.phone || '').replace(/[^0-9+]/g, '');
      const msg = data.message || '';
      return `SMSTO:${phone}:${msg}`;
    }

    case 'email': {
      const to = (data.email || '').trim();
      const subject = encodeURIComponent(data.subject || '');
      const body = encodeURIComponent(data.body || '');
      return `mailto:${to}?subject=${subject}&body=${body}`;
    }

    case 'phone': {
      const clean = (data.phone || '').trim();
      return `tel:${clean}`;
    }

    case 'telegram': {
      const user = (data.username || '').replace(/^@/, '').trim();
      return `https://t.me/${user}`;
    }

    case 'discord': {
      return (data.inviteUrl || 'https://discord.gg').trim();
    }

    case 'instagram': {
      const user = (data.username || '').replace(/^@/, '').trim();
      return `https://instagram.com/${user}`;
    }

    case 'twitter': {
      const user = (data.username || '').replace(/^@/, '').trim();
      return `https://x.com/${user}`;
    }

    case 'snapchat': {
      const user = (data.username || '').trim();
      return `https://www.snapchat.com/add/${user}`;
    }

    case 'event': {
      const title = (data.title || 'Calendar Event').replace(/([\\;,])/g, '\\$1');
      const loc = (data.location || '').replace(/([\\;,])/g, '\\$1');
      const notes = (data.notes || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');

      // Helper to format ISO or datetime-local string to iCalendar local floating time (YYYYMMDDTHHMMSS)
      const formatIcalDate = (dStr?: string, defaultHourOffset = 0) => {
        if (dStr && typeof dStr === 'string' && dStr.includes('T')) {
          const clean = dStr.replace(/[-:]/g, '');
          if (clean.length === 13) return clean + '00';
          if (clean.length >= 15) return clean.slice(0, 15);
        }

        // Fallback to today + offset
        const d = new Date();
        d.setHours(d.getHours() + defaultHourOffset);
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
      };

      const start = formatIcalDate(data.startDate, 1);
      const end = formatIcalDate(data.endDate, 2);

      // RFC 5545 iCalendar standard formatted with CRLF (\r\n) for universal iOS and Android calendar recognition
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//QR Studio//EN',
        'BEGIN:VEVENT',
        `SUMMARY:${title}`,
        loc ? `LOCATION:${loc}` : '',
        notes ? `DESCRIPTION:${notes}` : '',
        `DTSTART:${start}`,
        `DTEND:${end}`,
        'END:VEVENT',
        'END:VCALENDAR',
      ].filter(Boolean);

      return lines.join('\r\n');
    }

    case 'coupon': {
      const code = (data.code || '').trim();
      const disc = (data.discount || '').trim();
      const terms = (data.terms || '').trim();
      const rawUrl = (data.url || '').trim();

      if (rawUrl) {
        let cleanUrl = rawUrl;
        if (!/^https?:\/\//i.test(cleanUrl)) {
          cleanUrl = 'https://' + cleanUrl;
        }
        const separator = cleanUrl.includes('?') ? '&' : '?';
        const params: string[] = [];
        if (code) params.push(`coupon=${encodeURIComponent(code)}`);
        if (disc) params.push(`discount=${encodeURIComponent(disc)}`);
        return params.length > 0 ? `${cleanUrl}${separator}${params.join('&')}` : cleanUrl;
      }

      if (!code && !disc) {
        return 'PROMO COUPON: Enter code to generate';
      }

      return `COUPON: ${code || 'SPECIAL'}${disc ? ` (${disc})` : ''}${terms ? `\nTerms: ${terms}` : ''}`;
    }

    case 'location': {
      const directUrl = (data.mapUrl || '').trim();
      if (directUrl && /^https?:\/\//i.test(directUrl)) {
        return directUrl;
      }
      const lat = (data.latitude || '').trim();
      const lng = (data.longitude || '').trim();
      const label = (data.label || '').trim();

      if (lat && lng) {
        if (data.format === 'geo') {
          return `geo:${lat},${lng}?q=${lat},${lng}${label ? `(${encodeURIComponent(label)})` : ''}`;
        }
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
      }

      if (label) {
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
      }

      return data.format === 'geo'
        ? 'geo:0,0?q=0,0'
        : 'https://www.google.com/maps/search/?api=1&query=0,0';
    }

    case 'bitcoin': {
      const addr = (data.address || '').trim();
      if (!addr) {
        return 'bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
      }
      const amt = (data.amount || '').trim();
      const label = encodeURIComponent((data.label || '').trim());
      const msg = encodeURIComponent((data.message || '').trim());
      let uri = `bitcoin:${addr}`;
      const params: string[] = [];
      if (amt && !isNaN(Number(amt))) params.push(`amount=${amt}`);
      if (label) params.push(`label=${label}`);
      if (msg) params.push(`message=${msg}`);
      if (params.length > 0) uri += `?${params.join('&')}`;
      return uri;
    }

    case 'ethereum': {
      let addr = (data.address || '').trim();
      if (!addr) {
        return 'ethereum:0x0000000000000000000000000000000000000000';
      }
      if (!addr.startsWith('0x') && /^[0-9a-fA-F]{40}$/.test(addr)) {
        addr = '0x' + addr;
      }
      const amt = (data.amount || '').trim();
      let uri = `ethereum:${addr}`;
      if (amt && !isNaN(Number(amt))) {
        uri += `?amount=${amt}`;
      }
      return uri;
    }

    default:
      return 'https://qrstudiofree.com';
  }
}
