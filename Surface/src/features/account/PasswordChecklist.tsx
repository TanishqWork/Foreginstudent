import { passwordRequirements, passwordTooLong } from './password-validation'

interface PasswordChecklistProps {
  id: string
  password: string
  title: string
  /** When provided, adds a live "passwords match" row for confirmation fields. */
  confirmation?: string
}

function Row({ met, label }: { met: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-2 ${met ? 'text-emerald-700' : 'text-muted'}`}>
      <span
        aria-hidden="true"
        className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full border text-[.6rem] font-bold leading-none ${met ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-navy/25 bg-white'}`}
      >
        {met ? '✓' : ''}
      </span>
      <span>{label}<span className="sr-only">{met ? ' — done' : ' — not yet'}</span></span>
    </li>
  )
}

/** Live, non-authoritative feedback; Supabase Auth still decides acceptance. */
export default function PasswordChecklist({ id, password, title, confirmation }: PasswordChecklistProps) {
  const rules = passwordRequirements(password)
  const tooLong = passwordTooLong(password)
  return (
    <div className="grid gap-1.5 rounded-lg border border-navy/10 bg-canvas px-3.5 py-3 text-[.75rem] leading-[1.5]" id={id}>
      <p className="m-0 font-semibold text-navy">{title}</p>
      <ul className="m-0 grid list-none gap-1 p-0">
        {rules.map((rule) => <Row key={rule.id} met={rule.met} label={rule.label} />)}
        {confirmation !== undefined && (
          <Row met={password.length > 0 && password === confirmation} label="Both passwords match" />
        )}
      </ul>
      {tooLong && <p className="m-0 text-red-700">This password is too long. Use fewer characters.</p>}
    </div>
  )
}
