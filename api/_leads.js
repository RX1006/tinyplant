// /api/_leads.js
// Shared helpers for the lead flow. Files starting with "_" are not deployed
// as their own endpoints, so this is only imported by the other functions.
//
// Environment variables (Vercel > Project Settings > Environment Variables):
//   RESEND_API_KEY      - already set
//   RESEND_AUDIENCE_ID  - already set
//   LEAD_NOTIFY_EMAIL   - NEW: where lead alerts go (your inbox)
//   LEAD_FROM_EMAIL     - NEW (optional): sender, must be on a domain verified in Resend.
//                         Default: "TinyPlantCo <hello@tinyplantco.com>"
//   BOOKING_URL         - NEW (optional): Calendly / Cal.com link offered to hot leads
//   SITE_URL            - optional, default https://www.tinyplantco.com

export const SITE_URL = process.env.SITE_URL || 'https://www.tinyplantco.com';
export const FROM = process.env.LEAD_FROM_EMAIL || 'TinyPlantCo <hello@tinyplantco.com>';
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Sends one email through Resend. Never throws: a failed email should not
// break the visitor's form submission. Returns true when Resend accepted it.
export async function sendEmail({ to, subject, html, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) {
    console.error('sendEmail skipped: missing RESEND_API_KEY or recipient');
    return false;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    if (!r.ok) console.error('Resend send error:', await r.text());
    return r.ok;
  } catch (err) {
    console.error('Resend send failed:', err);
    return false;
  }
}

// Rough Greater New York delivery area by ZIP prefix:
// north/central NJ (070-079, 088-089), NYC + Long Island (100-119),
// Westchester/Rockland (105-109 included above), Fairfield County CT (068-069).
export function inDeliveryArea(zip) {
  const z = String(zip || '').trim().slice(0, 3);
  if (!/^\d{3}$/.test(z)) return false;
  const n = Number(z);
  return (n >= 70 && n <= 79) || n === 88 || n === 89 || (n >= 100 && n <= 119) || n === 68 || n === 69;
}

// Lead score. Points, then hot / warm / cold.
//   +2 event is 3-10 weeks away (the sweet spot for made-to-order)
//   +1 event is 10-20 days away (doable as a rush) or 10-16 weeks away
//   +1 in the local delivery area (or seed kits, which ship anywhere)
//   +1 20+ guests
//   +1 wedding / bridal shower / corporate event (bigger orders)
//   +1 budget of $8+ per guest
//   hot >= 5, warm >= 3, otherwise cold
export function scoreLead(d) {
  let points = 0;
  const reasons = [];
  const days = d.date ? Math.round((new Date(d.date + 'T12:00:00') - new Date()) / 86400000) : null;

  if (days !== null) {
    if (days >= 21 && days <= 70) { points += 2; reasons.push(`event in ${days} days`); }
    else if ((days >= 10 && days < 21) || (days > 70 && days <= 112)) { points += 1; reasons.push(`event in ${days} days`); }
    else reasons.push(days < 10 ? `only ${days} days out` : `${days} days out`);
  } else reasons.push('no date');

  const local = inDeliveryArea(d.zip);
  if (local || d.favorType === 'Seed kits') { points += 1; reasons.push(local ? 'local' : 'seed kits ship'); }
  else reasons.push('outside delivery area');

  const guests = Number(d.guests) || 0;
  if (guests >= 20) { points += 1; reasons.push(`${guests} guests`); }

  if (/wedding|bridal|corporate|company/i.test(d.occasion || '')) { points += 1; reasons.push('high-value occasion'); }

  const budget = Number(String(d.budget || '').replace(/[^\d.]/g, '')) || 0;
  if (budget >= 8) { points += 1; reasons.push(`$${budget}/guest`); }

  const tier = points >= 5 ? 'hot' : points >= 3 ? 'warm' : 'cold';
  return { tier, points, days, local, reasons };
}

// Simple branded email wrapper.
export function emailShell(inner) {
  return `<div style="font-family:Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1F2A24;line-height:1.55;font-size:15px">
  <div style="font-weight:800;font-size:18px;color:#07B261;margin-bottom:18px">TinyPlantCo</div>
  ${inner}
  <p style="color:#8A948D;font-size:12px;margin-top:28px">Made-to-order tiny plant party favors for any celebration.<br><a href="${SITE_URL}" style="color:#8A948D">tinyplantco.com</a></p>
</div>`;
}

export function button(href, label) {
  return `<p style="margin:22px 0"><a href="${href}" style="background:#07B261;color:#fff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:999px;display:inline-block">${label}</a></p>`;
}
