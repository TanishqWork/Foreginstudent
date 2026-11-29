import { useEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { useAuth } from '../account/auth-context'
import { Icon } from '../student/ui'
import { createHumanReviewCheckout, FIELD_LIMITS, formatPrice, HumanReviewError } from './api'
import type { HumanReviewDetails } from './api'

const EMPTY: HumanReviewDetails = { full_name: '', target_program: '', application_deadline: '' }

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

type Props = {
  priceCents: number
  /** Set when continuing or editing an unpaid request, so the same order is reused. */
  requestId?: string
  initial?: HumanReviewDetails
  onClose: () => void
}

export default function HumanReviewForm({ priceCents, requestId, initial, onClose }: Props) {
  const { session } = useAuth()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const orderId = useRef(requestId ?? crypto.randomUUID())
  const operation = useRef<AbortController | null>(null)
  const [details, setDetails] = useState<HumanReviewDetails>(initial ?? EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousFocus = document.activeElement
    dialog.showModal()
    return () => {
      operation.current?.abort()
      dialog.close()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [])

  function update<K extends keyof HumanReviewDetails>(key: K, value: HumanReviewDetails[K]) {
    setDetails((current) => ({ ...current, [key]: value }))
  }

  function closeFromBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !submitting) onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (operation.current) return
    const controller = new AbortController()
    operation.current = controller
    setSubmitting(true)
    setError('')
    try {
      const url = await createHumanReviewCheckout(orderId.current, details, controller.signal)
      if (!controller.signal.aborted) window.location.assign(url)
    } catch (cause) {
      if (controller.signal.aborted) return
      setError(cause instanceof HumanReviewError ? cause.message : 'Checkout could not be opened. Please try again.')
      setSubmitting(false)
    } finally {
      operation.current = null
    }
  }

  const price = formatPrice(priceCents)

  return <dialog
    ref={dialogRef}
    className="st-review-dialog"
    aria-labelledby="human-review-form-title"
    onClick={closeFromBackdrop}
    onCancel={(event) => { event.preventDefault(); if (!submitting) onClose() }}
  >
    <form className="st-review-form" onSubmit={(event) => void submit(event)}>
      <header className="st-review-form-head">
        <div>
          <p className="st-eyebrow">HUMAN REVIEW · {price}</p>
          <h2 id="human-review-form-title">Tell us about your application</h2>
          <p className="st-muted">Your reviewer uses these details to contact you and prepare. They are saved to your account and are not sent to Stripe.</p>
        </div>
        <button className="st-icon-button" type="button" aria-label="Close" onClick={onClose} disabled={submitting}><Icon name="close" size={18}/></button>
      </header>

      <div className="st-review-fields">
        <label className="st-field" htmlFor="hr-full-name">Name
          <input id="hr-full-name" autoComplete="name" required maxLength={FIELD_LIMITS.full_name} value={details.full_name} onChange={(e) => update('full_name', e.target.value)}/>
        </label>
        <label className="st-field" htmlFor="hr-email">Email <small>From your account</small>
          <input id="hr-email" type="email" value={session?.user.email ?? ''} readOnly aria-readonly="true"/>
        </label>
        <label className="st-field" htmlFor="hr-program">Program applying to
          <input id="hr-program" required maxLength={FIELD_LIMITS.target_program} placeholder="MSc Data Science, University of Toronto" value={details.target_program} onChange={(e) => update('target_program', e.target.value)}/>
        </label>
        <label className="st-field" htmlFor="hr-deadline">Deadline
          <input id="hr-deadline" type="date" required min={today()} value={details.application_deadline} onChange={(e) => update('application_deadline', e.target.value)}/>
        </label>
      </div>

      {error && <p className="st-review-error" role="alert">{error}</p>}

      <footer className="st-review-form-foot">
        <span className="st-muted">One-time payment · Secure Stripe checkout · No admission guarantee</span>
        <button className="st-btn st-btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Opening checkout…' : `Continue to payment · ${price}`}
        </button>
      </footer>
    </form>
  </dialog>
}
