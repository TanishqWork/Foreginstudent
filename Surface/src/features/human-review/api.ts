export type HumanReviewDetails = {
  full_name: string
  target_program: string
  /** YYYY-MM-DD */
  application_deadline: string
}

export type HumanReviewStatus = 'awaiting_payment' | 'paid' | 'refunded'

export type HumanReviewItem = {
  request_id: string
  reference: string
  status: HumanReviewStatus
  details: HumanReviewDetails
  email: string
  amount_cents: number | null
  currency: string | null
  submitted_at: string
  paid_at: string | null
  confirmation_sent_at: string | null
}

export type HumanReviewList = {
  price_cents: number | null
  items: HumanReviewItem[]
}

export const FIELD_LIMITS = { full_name: 200, target_program: 200 } as const

export class HumanReviewError extends Error {
  readonly status: number

  constructor(message: string, status = 0) {
    super(message)
    this.name = 'HumanReviewError'
    this.status = status
  }
}

const UNREADABLE = 'Your human review requests could not be displayed.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function optionalDate(value: unknown): value is string | null {
  return value === null || isDate(value)
}

function parseDetails(value: unknown): HumanReviewDetails {
  if (!isRecord(value)) throw new HumanReviewError(UNREADABLE)
  const { full_name, target_program, application_deadline } = value
  if (typeof full_name !== 'string' || typeof target_program !== 'string') throw new HumanReviewError(UNREADABLE)
  if (typeof application_deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(application_deadline)) throw new HumanReviewError(UNREADABLE)
  return { full_name, target_program, application_deadline }
}

function parseItem(value: unknown): HumanReviewItem {
  if (!isRecord(value)) throw new HumanReviewError(UNREADABLE)
  const { request_id, reference, status, details, email, amount_cents, currency, submitted_at, paid_at, confirmation_sent_at } = value
  if (typeof request_id !== 'string' || !request_id || typeof reference !== 'string' || typeof email !== 'string') throw new HumanReviewError(UNREADABLE)
  if (status !== 'awaiting_payment' && status !== 'paid' && status !== 'refunded') throw new HumanReviewError(UNREADABLE)
  if (amount_cents !== null && (typeof amount_cents !== 'number' || !Number.isInteger(amount_cents) || amount_cents < 0)) throw new HumanReviewError(UNREADABLE)
  if (currency !== null && (typeof currency !== 'string' || currency.length !== 3)) throw new HumanReviewError(UNREADABLE)
  if (!isDate(submitted_at) || !optionalDate(paid_at) || !optionalDate(confirmation_sent_at)) throw new HumanReviewError(UNREADABLE)
  return {
    request_id, reference, status, details: parseDetails(details), email,
    amount_cents, currency, submitted_at, paid_at, confirmation_sent_at,
  }
}

async function request(path: string, options: RequestInit, signal?: AbortSignal): Promise<Record<string, unknown>> {
  let response: Response
  const timeout = AbortSignal.timeout(20_000)
  try {
    response = await fetch(`/api/payments/human-review${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new HumanReviewError('We could not reach Statement Studio. Check your connection and try again.')
  }
  if (!response.ok) {
    const message = response.status === 409
      ? 'This request is already paid. Start a new request to book another review.'
      : response.status === 422
        ? 'Some details are missing or too long. Check the form and try again.'
        : response.status === 503
          ? 'Human review checkout is not available right now. Please try again later.'
          : 'Human review is unavailable right now. Please try again.'
    throw new HumanReviewError(message, response.status)
  }
  let body: unknown
  try { body = await response.json() } catch { throw new HumanReviewError(UNREADABLE) }
  if (!isRecord(body)) throw new HumanReviewError(UNREADABLE)
  return body
}

export async function getHumanReviews(signal?: AbortSignal): Promise<HumanReviewList> {
  const { price_cents, items } = await request('', {}, signal)
  if (price_cents !== null && (typeof price_cents !== 'number' || !Number.isInteger(price_cents) || price_cents <= 0)) throw new HumanReviewError(UNREADABLE)
  if (!Array.isArray(items)) throw new HumanReviewError(UNREADABLE)
  return { price_cents, items: items.map(parseItem) }
}

export async function createHumanReviewCheckout(requestId: string, details: HumanReviewDetails, signal?: AbortSignal): Promise<string> {
  const { url } = await request('/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: requestId, details }),
  }, signal)
  if (typeof url !== 'string' || !url.startsWith('https://checkout.stripe.com/')) throw new HumanReviewError('Checkout could not be opened. Please try again.')
  return url
}

export function formatPrice(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100)
}
