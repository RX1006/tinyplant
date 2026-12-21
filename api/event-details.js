// /api/event-details.js
// Receives the "Tell us about your event" form, scores the lead, emails the
// lead to you (LEAD_NOTIFY_EMAIL) and sends the visitor a short reply.
// Hot leads also get your booking link (BOOKING_URL) if it is set.

import { EMAIL_REGEX, esc, sendEmail, scoreLead, emailShell, button } from './_leads.js';

const FIELDS = ['email', 'name', 'occasion', 'date', 'guests', 'favorType', 'zip', 'budget', 'tagText', 'notes'];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = req.body || {};

  // Spam trap: real people never fill the hidden "website" field.
  if (body.website) return res.status(200).json({ success: true });

  const d = {};
  for (const f of FIELDS) d[f] = typeof body[f] === 'string' ? body[f].trim().slice(0, 1000) : '';

  if (!EMAIL_REGEX.test(d.email)) return res.status(400).json({ error: 'A valid email address is required.' });
  if (!d.occasion || !d.date) return res.status(400).json({ error: 'Please tell us the occasion and the date.' });

  const s = scoreLead(d);
  const label = { hot: 'HOT', warm: 'Warm', cold: 'Cold' }[s.tier];

  // 1) Alert to you
  const rows = [
    ['Score', `${label} (${s.points} pts): ${s.reasons.join(', ')}`],
    ['Name', d.name], ['Email', d.email], ['Occasion', d.occasion], ['Date', d.date],
    ['Guests', d.guests], ['Favor type', d.favorType], ['ZIP', d.zip], ['Budget / guest', d.budget],
    ['Tag text', d.tagText], ['Notes', d.notes],
  ].filter(([, v]) => v);
  const table = rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#8A948D;vertical-align:top">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('');

  await sendEmail({
    to: process.env.LEAD_NOTIFY_EMAIL,
    replyTo: d.email,
    subject: `[${label}] ${d.occasion} · ${d.date} · ${d.guests || '?'} guests${d.zip ? ' · ' + d.zip : ''}`,
    html: emailShell(`<p><strong>New event request.</strong> Reply to this email to answer ${esc(d.name || d.email)} directly.</p><table style="font-size:14px;border-collapse:collapse">${table}</table>`),
  });

  // 2) Reply to the visitor
  const first = esc((d.name || '').split(' ')[0]) || 'there';
  const booking = process.env.BOOKING_URL;
  const offerCall = s.tier === 'hot' && booking;
  await sendEmail({
    to: d.email,
    subject: 'Got your event details 🌱',
    html: emailShell(`<p>Hi ${first},</p>
<p>Thanks for telling us about your ${esc(d.occasion.toLowerCase())} on ${esc(d.date)}. I'll put together favor ideas for you and be in touch within 24 hours, usually sooner.</p>
${offerCall ? `<p>Want to talk it through now? Grab a quick 15-minute call:</p>${button(booking, 'Book a 15-minute call')}` : ''}
<p>If anything changes, just reply to this email.</p>
<p>RX<br>Founder, TinyPlantCo</p>`),
  });

  return res.status(200).json({ success: true, tier: s.tier, booking: offerCall ? booking : null });
}
