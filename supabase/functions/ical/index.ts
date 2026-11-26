// Read-only iCalendar feed for iPhone / any calendar app.
// URL: https://<project>.supabase.co/functions/v1/ical?token=<feed token>
// The token is the only key, so treat the link like a password; delete the feed in
// Settings to revoke it.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const DAY = 86_400_000
const toDate = (iso: string) => new Date(iso + 'T00:00:00Z')
const toISO = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (iso: string, n: number) => toISO(new Date(toDate(iso).getTime() + n * DAY))
const diffDays = (a: string, b: string) => Math.round((toDate(a).getTime() - toDate(b).getTime()) / DAY)

function addMonths(iso: string, n: number): string | null {
  const [y, m, d] = iso.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const dt = new Date(Date.UTC(ny, nm - 1, d))
  return dt.getUTCMonth() === nm - 1 ? toISO(dt) : null
}

function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31)
  const dy = ((h + l - 7 * m + 114) % 31) + 1
  return toISO(new Date(Date.UTC(y, mo - 1, dy)))
}

function safeDate(y: number, m: number, d: number): string {
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1) return toISO(new Date(Date.UTC(y, 1, 28)))
  return toISO(dt)
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const ymd = (iso: string) => iso.replaceAll('-', '')
const hm = (t: string) => t.slice(0, 5).replace(':', '') + '00'

// Lines longer than 75 octets must be folded (RFC 5545)
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
    }
    cur += ch
  }
  out.push(cur)
  return out.join('\r\n ')
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Luxembourg',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
]

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token') ?? ''
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response('Not found', { status: 404 })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: feed } = await db.from('calendar_feeds').select('*').eq('token', token).maybeSingle()
  if (!feed) return new Response('Not found', { status: 404 })
  db.from('calendar_feeds').update({ last_used_at: new Date().toISOString() }).eq('token', token).then(() => {})

  const [{ data: events }, { data: exceptions }, { data: holidays }, { data: people }, { data: occasions }] = await Promise.all([
    db.from('events').select('*, event_people(person_id)'),
    db.from('event_exceptions').select('*'),
    db.from('school_holidays').select('*'),
    db.from('people').select('*'),
    db.from('occasions').select('*').eq('active', true),
  ])

  const today = toISO(new Date())
  const from = addDays(today, -60)
  const to = addDays(today, 400)
  const skipped = new Set((exceptions ?? []).map((x) => `${x.event_id}:${x.occurrence_date}`))
  const inHoliday = (d: string) => (holidays ?? []).some((h) => d >= h.start_date && d <= h.end_date)
  const names = (ids: string[]) => ids.map((id) => people?.find((p) => p.id === id)?.name).filter(Boolean).join(', ')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'

  const lines: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Family Hub//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(feed.label)}`, 'X-WR-TIMEZONE:Europe/Luxembourg', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    ...VTIMEZONE,
  ]

  for (const ev of events ?? []) {
    const ids: string[] = ev.event_people.map((p: { person_id: string }) => p.person_id)
    if (feed.person_id && !ids.includes(feed.person_id)) continue
    const span = diffDays(ev.end_date, ev.start_date)
    const until = ev.repeat_until && ev.repeat_until < to ? ev.repeat_until : to
    const starts: string[] = []
    if (ev.recurrence === 'none') starts.push(ev.start_date)
    else {
      for (let n = 0; n < 1000; n++) {
        const d =
          ev.recurrence === 'weekly' ? addDays(ev.start_date, 7 * n)
          : ev.recurrence === 'biweekly' ? addDays(ev.start_date, 14 * n)
          : ev.recurrence === 'monthly' ? addMonths(ev.start_date, n)
          : addMonths(ev.start_date, 12 * n)
        if (d === null) continue
        if (d > until) break
        starts.push(d)
      }
    }
    for (const d of starts) {
      const end = addDays(d, span)
      if (end < from || d > to) continue
      if (skipped.has(`${ev.id}:${d}`)) continue
      if (ev.skip_school_holidays && inHoliday(d)) continue
      const who = names(ids)
      lines.push('BEGIN:VEVENT', `UID:${ev.id}-${d}@familyhub`, `DTSTAMP:${stamp}`)
      lines.push(`SUMMARY:${esc(who && !feed.person_id ? `${ev.title} (${who})` : ev.title)}`)
      if (ev.all_day || !ev.start_time) {
        lines.push(`DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(addDays(end, 1))}`)
      } else {
        lines.push(`DTSTART;TZID=Europe/Luxembourg:${ymd(d)}T${hm(ev.start_time)}`)
        if (ev.end_time) lines.push(`DTEND;TZID=Europe/Luxembourg:${ymd(end)}T${hm(ev.end_time)}`)
        else lines.push('DURATION:PT1H')
      }
      if (ev.notes) lines.push(`DESCRIPTION:${esc(ev.notes)}`)
      lines.push(`CATEGORIES:${esc(ev.category)}`, 'END:VEVENT')
    }
  }

  // Birthdays and celebrations as all-day entries
  for (const o of occasions ?? []) {
    if (feed.person_id && o.person_id && o.person_id !== feed.person_id) continue
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      let d: string | null = null
      if (o.rule === 'fixed') d = safeDate(y, o.month, o.day)
      else if (o.rule === 'easter_offset') d = addDays(easter(y), o.easter_offset)
      else {
        const p = people?.find((x) => x.id === o.person_id)
        if (p?.birth_month) d = safeDate(y, p.birth_month, p.birth_day)
      }
      if (!d || d < from || d > to) continue
      lines.push('BEGIN:VEVENT', `UID:occ-${o.id}-${y}@familyhub`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(`${o.emoji ?? ''} ${o.name}`.trim())}`,
        `DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(addDays(d, 1))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT')
    }
  }

  for (const h of holidays ?? []) {
    if (h.end_date < from || h.start_date > to) continue
    lines.push('BEGIN:VEVENT', `UID:hol-${h.id}@familyhub`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(h.name)}`,
      `DTSTART;VALUE=DATE:${ymd(h.start_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(h.end_date, 1))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'private, max-age=300',
    },
  })
})
