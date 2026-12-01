import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react'
import { fmt } from '../lib/dates'
import { FR_MONTHS, STATUS_FR, monthDays, useFinance } from '../lib/finance'

/** Printable two-month work sheet, same layout as the old HoFi "Fiche de travail" */
export default function Fiche() {
  const [params, setParams] = useSearchParams()
  const { data } = useFinance()
  const from = params.get('from') ?? new Date().toISOString().slice(0, 7)
  let [y, m] = from.split('-').map(Number)
  if (m % 2 === 0) m -= 1 // periods are Jan/Feb, Mar/Apr, ...
  const ym1 = `${y}-${String(m).padStart(2, '0')}`
  const ym2 = `${y}-${String(m + 1).padStart(2, '0')}`
  const go = (n: number) => {
    let ny = y, nm = m + n
    if (nm < 1) { nm += 12; ny-- } else if (nm > 12) { nm -= 12; ny++ }
    setParams({ from: `${ny}-${String(nm).padStart(2, '0')}` })
  }
  const days = data ? [...monthDays(data, ym1), ...monthDays(data, ym2)] : []

  return (
    <div className="page narrow">
      <div className="toolbar no-print">
        <Link to="/finances?tab=cleaning" className="back"><ChevronLeft size={16} /> Finances</Link>
        <div className="month-nav">
          <button className="icon-btn" onClick={() => go(-2)} aria-label="Previous period"><ChevronLeft size={16} /></button>
          <strong>{FR_MONTHS[m - 1]} / {FR_MONTHS[m]} {y}</strong>
          <button className="icon-btn" onClick={() => go(2)} aria-label="Next period"><ChevronRight size={16} /></button>
        </div>
        <button className="btn primary" onClick={() => window.print()}><Printer size={16} /> Print / PDF</button>
      </div>
      <table className="fiche">
        <thead><tr><th colSpan={5}>Fiche de Travail</th></tr></thead>
        <tbody>
          <tr><td className="lbl">Année :</td><td colSpan={4}>{y}</td></tr>
          <tr><td className="lbl">Mois :</td><td colSpan={4}>{FR_MONTHS[m - 1]} / {FR_MONTHS[m]}</td></tr>
          <tr className="hdr"><td>Date</td><td>Arrivée</td><td>Départ</td><td>Signature 1</td><td>Signature 2</td></tr>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{fmt(d.date)}</td>
              {d.status === 'worked' ? (
                <><td /><td /><td /><td /></>
              ) : (
                <><td colSpan={2} className="off">{STATUS_FR[d.status]}{d.holidayName && d.status === 'public_holiday' ? ` (${d.holidayName})` : ''}</td><td /><td /></>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!data && <p className="muted no-print">Loading…</p>}
    </div>
  )
}
