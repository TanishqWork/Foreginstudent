import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import StatementLoader from '../shared/StatementLoader'
import { formatDateTime } from '../history/format'
import { Badge, EmptyState, PageHeading } from '../student/ui'
import { formatPrice, getHumanReviews, HumanReviewError } from './api'
import type { HumanReviewDetails, HumanReviewItem, HumanReviewList } from './api'
import HumanReviewForm from './HumanReviewForm'

const CONFIRM_POLL_MS = 2_500
const CONFIRM_WINDOW_MS = 30_000

type FormState = { requestId?: string; initial?: HumanReviewDetails }
type Notice = 'success' | 'cancelled' | null

const STATUS = {
  paid: { label: 'Paid', tone: 'green' },
  awaiting_payment: { label: 'Awaiting payment', tone: 'amber' },
  refunded: { label: 'Refunded', tone: 'violet' },
} as const

function formatDeadline(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(year, month - 1, day))
}

function ReviewCard({ item, onContinue, canPay }: { item: HumanReviewItem; onContinue: () => void; canPay: boolean }) {
  const status = STATUS[item.status]
  const { details } = item
  return <article className="st-review-card" aria-labelledby={`review-${item.request_id}`}>
    <div className="st-review-card-top">
      <Badge tone={status.tone}>{status.label}</Badge>
      <h3 id={`review-${item.request_id}`}>{details.target_program}</h3>
      {item.amount_cents !== null && <strong className="st-review-amount">{formatPrice(item.amount_cents, item.currency ?? 'USD')}</strong>}
    </div>
    <dl className="st-review-facts">
      <div><dt>Name</dt><dd>{details.full_name}</dd></div>
      <div><dt>Email</dt><dd>{item.email}</dd></div>
      <div><dt>Deadline</dt><dd>{formatDeadline(details.application_deadline)}</dd></div>
      <div><dt>Submitted</dt><dd>{formatDateTime(item.submitted_at)}</dd></div>
      <div><dt>Paid</dt><dd>{item.paid_at ? formatDateTime(item.paid_at) : 'Not yet'}</dd></div>
      <div><dt>Confirmation email</dt><dd>{item.confirmation_sent_at
        ? <>Sent {formatDateTime(item.confirmation_sent_at)} <span aria-hidden="true">✓</span></>
        : item.status === 'paid' ? 'Pending' : item.status === 'refunded' ? '—' : 'After payment'}</dd></div>
    </dl>
    <footer className="st-review-card-foot">
      <span className="st-muted">Reference {item.reference}{item.status === 'paid' ? ' · Your reviewer will contact you by email.' : ''}</span>
      {item.status === 'awaiting_payment' && canPay && <button className="st-btn st-btn-primary" type="button" onClick={onContinue}>Review details and pay</button>}
    </footer>
  </article>
}

export default function HumanReviewPage() {
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState<HumanReviewList | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [notice] = useState<Notice>(() => {
    const value = params.get('review')
    return value === 'success' || value === 'cancelled' ? value : null
  })
  const wantsForm = useRef(params.get('review') === 'start')
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((current) => current + 1), [])

  // The query string only carries a one-time signal; keep the address clean.
  useEffect(() => {
    if (!params.has('review')) return
    const next = new URLSearchParams(params)
    next.delete('review')
    setParams(next, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    const controller = new AbortController()
    const started = Date.now()
    let timer: number | undefined

    async function load() {
      try {
        const current = await getHumanReviews(controller.signal)
        if (controller.signal.aborted) return
        setList(current)
        setError('')
        if (wantsForm.current && current.price_cents !== null) {
          wantsForm.current = false
          setForm({})
        }
        const latest = current.items[0]
        if (notice === 'success' && (!latest || latest.status === 'awaiting_payment'
          || (latest.status === 'paid' && !latest.confirmation_sent_at)) && Date.now() - started < CONFIRM_WINDOW_MS) {
          timer = window.setTimeout(() => { void load() }, CONFIRM_POLL_MS)
        }
      } catch (cause) {
        if (controller.signal.aborted) return
        setError(cause instanceof HumanReviewError ? cause.message : 'Your human review requests could not be loaded.')
      }
    }

    void load()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [notice, revision])

  const price = list?.price_cents ?? null
  const latest = list?.items[0]

  return <section className="st-review-page" aria-labelledby="human-review-heading">
    <title>Human review | Statement Studio</title>
    <PageHeading
      eyebrow="EXPERT REVIEW"
      title="Human review"
      description="A detailed strategic, structural, and line-level review of your statement by a person. Your requests, payments, and confirmations stay here."
      actions={price !== null && <button className="st-btn st-btn-primary" type="button" onClick={() => setForm({})}>New request · {formatPrice(price)}</button>}
    />

    {notice === 'success' && list && (latest?.status === 'awaiting_payment' || !latest
      ? <p className="st-review-notice" role="status">Checking your payment with Stripe… <button className="st-text-link" type="button" onClick={reload}>Check again</button></p>
      : <p className={`st-review-notice${latest.status === 'paid' ? ' is-success' : ''}`} role="status">Checkout complete. Your payment and confirmation email status are shown below.</p>)}
    {notice === 'cancelled' && <p className="st-review-notice" role="status">Checkout cancelled. Your details are saved below, so you can pay whenever you’re ready.</p>}
    {list && price === null && <p className="st-review-notice" role="status">Human review checkout is not available right now. Your saved requests are still listed below.</p>}

    {!list && !error ? <div className="st-history-loading" role="status"><StatementLoader/>Opening your human reviews…</div>
      : error && !list ? <EmptyState title="Human review is unavailable" description={error}><button className="st-btn st-btn-secondary" type="button" onClick={reload}>Try again</button></EmptyState>
        : list && list.items.length === 0 ? <EmptyState title="No human review requests yet" description="Tell us about your application, pay once through Stripe, and a reviewer will contact you by email.">
          {price !== null && <button className="st-btn st-btn-primary" type="button" onClick={() => setForm({})}>Request a human review · {formatPrice(price)}</button>}
        </EmptyState>
          : <div className="st-review-list">{list?.items.map((item) => <ReviewCard
            key={item.request_id}
            item={item}
            canPay={price !== null}
            onContinue={() => setForm({ requestId: item.request_id, initial: item.details })}
          />)}</div>}

    {form && price !== null && <HumanReviewForm
      key={form.requestId ?? 'new'}
      priceCents={price}
      requestId={form.requestId}
      initial={form.initial}
      onClose={() => setForm(null)}
    />}
  </section>
}
