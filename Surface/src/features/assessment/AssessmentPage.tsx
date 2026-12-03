import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, SubmitEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import SiteHeader from '../landing-page/components/SiteHeader'
import SiteFooter from '../landing-page/components/SiteFooter'
import { ui } from '../landing-page/ui'
import { assessmentPathways, statementTypes } from './data'
import type { PathwayId } from './data'
import styles from './AssessmentPage.module.css'
import { useAuth } from '../account/auth-context'
import { readAssessmentDraft, saveAssessmentDraft } from './draft'
import DiagnosticResult from './diagnostic/DiagnosticResult'
import { DiagnosticResponseError } from './diagnostic/response'
import { FreeAssessmentError, getFreeAssessment, startFreeAssessment, waitForFreeAssessment } from './api'
import type { DiagnosticResponse } from './diagnostic/types'
import { rememberAssessmentId } from '../complete-report/session'
import RecentAssessments from '../history/RecentAssessments'
import { useCycleAccess } from '../payments/use-cycle-access'
import ReviewLoader from './review-loader/ReviewLoader'
import { preloadReviewLoader } from './review-loader/preload'
import DocumentCheck from './DocumentCheck'
import { inspectStatement, maxProgramWordLimit, maxStatementCharacters } from './document-check'
import { addParagraphSpacing, formattedStatementPaste } from './statement-paste'

const preflightSteps = [
  ['Copy from Word or Google Docs', 'This gives the most reliable paragraph structure.'],
  ['Remove the title and heading', 'Do not include “Statement of purpose” or a document title.'],
  ['Remove identity details', 'Do not include your name, email, phone number, address, or application ID.'],
  ['Keep paragraph breaks', 'Use blank lines between paragraphs when copying plain text.'],
] as const

const pasteGuide = [
  ['Open the final Word document', 'Select only the essay body.'],
  ['Copy the body text', 'Exclude the name, address, heading, and page numbers.'],
  ['Paste once', 'Check the paragraph count below the editor.'],
  ['Review the document check', 'Review any warnings before running the assessment.'],
] as const

function AssessmentScreen({ initialPathway, embedded, cycleActive }: { initialPathway: PathwayId; embedded: boolean; cycleActive: boolean }) {
  const Content = embedded ? 'section' : 'main'
  const IntakeHeading = embedded ? 'h2' : 'h1'
  const navigate = useNavigate()
  const { session } = useAuth()
  const [searchParams] = useSearchParams()
  const savedAssessmentId = searchParams.get('assessment')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const statementRef = useRef<HTMLTextAreaElement>(null)
  const confirmationRef = useRef<HTMLDivElement>(null)
  const loaderHeadingRef = useRef<HTMLHeadingElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const [savedDraft] = useState(readAssessmentDraft)
  const [pending, setPending] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [generationSeconds, setGenerationSeconds] = useState<number | null>(null)
  const requestStartedRef = useRef(0)
  const runRef = useRef<AbortController | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<DiagnosticResponse | null>(null)
  const initialProfile = assessmentPathways.find((item) => item.id === initialPathway)!
  const [context, setContext] = useState(savedDraft?.context ?? {
    pathway: initialPathway,
    degree: initialProfile.degrees[0],
    statementType: 'statement_of_purpose',
    field: '',
    applicantType: 'international',
    institution: '',
    program: '',
    wordLimit: '',
    reviewGoal: initialProfile.goals[0].value,
  })
  const [prompt, setPrompt] = useState(savedDraft?.prompt ?? '')
  const [statement, setStatement] = useState(savedDraft?.statement ?? '')
  const profile = assessmentPathways.find((item) => item.id === context.pathway)!
  const statementType = statementTypes.find((item) => item.value === context.statementType)!
  const documentCheck = inspectStatement(statement, context.wordLimit)
  const spacedStatement = addParagraphSpacing(statement)
  const { paragraphCount, wordCount, wordLimit, exceedsCharacterLimit } = documentCheck
  const hasStatement = paragraphCount > 0
  const statementError = !hasStatement ? 'Paste your statement to continue.' : exceedsCharacterLimit ? `Shorten your statement to ${maxStatementCharacters.toLocaleString()} characters or fewer.` : ''
  const essentialsComplete = 2 + Number(Boolean(context.field.trim())) + Number(!statementError)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  // Leaving the page stops polling; the saved assessment still finishes on the server.
  useEffect(() => () => runRef.current?.abort(), [])

  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => setElapsedSeconds(Math.floor((performance.now() - requestStartedRef.current) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [pending])

  // Fetch the animation chunk ahead of time so the loader starts instantly on submit.
  useEffect(() => {
    if (embedded && session) preloadReviewLoader()
  }, [embedded, session])

  // The loader replaces the form: bring it into view; on failure, return to the error.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (pending) {
        window.scrollTo({ top: 0, behavior: 'instant' })
        loaderHeadingRef.current?.focus({ preventScroll: true })
      } else if (error) {
        errorRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [pending, error])

  useEffect(() => {
    if (!embedded || searchParams.get('resume') !== '1') return
    const frame = requestAnimationFrame(() => {
      confirmationRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
      confirmationRef.current?.querySelector('button')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [embedded, searchParams])

  useEffect(() => {
    if (!embedded || !session || !savedAssessmentId) return
    const controller = new AbortController()
    void getFreeAssessment(savedAssessmentId, controller.signal).then((state) => {
      if (controller.signal.aborted) return
      setError('')
      if (state.status === 'ready' && state.assessment) {
        setGenerationSeconds(state.generation_seconds)
        rememberAssessmentId(session.user.id, state.assessment_id)
        setResult(state.assessment)
      } else if (state.status === 'failed') {
        setError(state.error ?? 'This saved assessment could not finish. You can run it again.')
      } else {
        setError('This assessment is still being reviewed. Check history again shortly.')
      }
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'This saved assessment could not be opened.')
    })
    return () => controller.abort()
  }, [embedded, savedAssessmentId, session])

  function updateContext(name: Exclude<keyof typeof context, 'pathway'>, value: string) {
    setContext((current) => ({ ...current, [name]: value }))
  }

  function updateStatement(value: string) {
    statementRef.current?.setCustomValidity('')
    setStatement(value)
  }

  function pasteStatement(event: ClipboardEvent<HTMLTextAreaElement>) {
    const plainText = event.clipboardData.getData('text/plain').replace(/\r\n?/gu, '\n')
    const formatted = formattedStatementPaste(event.clipboardData.getData('text/html'), plainText)
    if (formatted === null || formatted === plainText) return

    event.preventDefault()
    const editor = event.currentTarget
    editor.setRangeText(formatted, editor.selectionStart, editor.selectionEnd, 'end')
    updateStatement(editor.value)
  }

  function separateStatementLines() {
    updateStatement(spacedStatement)
    statementRef.current?.focus({ preventScroll: true })
  }

  function selectPathway(pathway: PathwayId) {
    const nextProfile = assessmentPathways.find((item) => item.id === pathway)!
    setContext((current) => ({
      ...current,
      pathway,
      degree: nextProfile.degrees[0],
      reviewGoal: nextProfile.goals[0].value,
    }))
  }

  async function runAssessment(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    statementRef.current?.setCustomValidity(statementError)
    if (!event.currentTarget.reportValidity()) return
    setError('')
    try { saveAssessmentDraft({ context, prompt, statement }) }
    catch { setError('Your browser cannot preserve this draft during sign-in. Keep a copy of your statement before continuing.'); return }
    if (!embedded || !session) {
      navigate(session ? '/dashboard/assessment?resume=1' : '/account?next=%2Fdashboard%2Fassessment%3Fresume%3D1')
      return
    }
    requestStartedRef.current = performance.now()
    setElapsedSeconds(0)
    setGenerationSeconds(null)
    setPending(true)
    setResult(null)
    runRef.current?.abort()
    const run = new AbortController()
    runRef.current = run
    try {
      // POST saves the assessment and starts the review; the result is read back from the saved record.
      const started = await startFreeAssessment({ statement_text: statement, statement_type: context.statementType, degree: context.degree, field: context.field, pathway: context.pathway, applicant_type: context.applicantType, target_institution: context.institution || null, target_program: context.program || null, application_prompt: prompt || null, word_limit: context.wordLimit ? Number(context.wordLimit) : null, review_goal: context.reviewGoal }, run.signal)
      const finished = await waitForFreeAssessment(started.assessment_id, { signal: run.signal })
      if (run.signal.aborted) return
      setGenerationSeconds(finished.generation_seconds ?? (performance.now() - requestStartedRef.current) / 1000)
      rememberAssessmentId(session.user.id, finished.assessment_id)
      setResult(finished.assessment)
    } catch (cause) {
      if (run.signal.aborted) return
      if (cause instanceof FreeAssessmentError && cause.status === 401) { navigate('/account?next=%2Fdashboard%2Fassessment%3Fresume%3D1'); return }
      if (cause instanceof DiagnosticResponseError) {
        console.warn('Diagnostic response rejected at field:', cause.field)
      }
      setError(cause instanceof Error
        ? cause.message
        : 'The assessment could not finish. Check your connection and try again. Your draft is still here.')
    }
    finally { if (runRef.current === run) setPending(false) }
  }

  if (result) {
    return (
      <div className={`${styles.page} ${embedded ? styles.embedded : ''}`}>
        <title>Diagnostic findings | Statement Studio</title>
        {!embedded && <SiteHeader />}
        <Content className={styles.shell} id="main" aria-labelledby={!embedded ? 'diagnostic-heading' : undefined}>
          <DiagnosticResult response={result} generationSeconds={generationSeconds} cycleActive={cycleActive} embedded={embedded} onStartAnother={() => {
            setResult(null)
            requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: false }))
          }} />
        </Content>
        {!embedded && <SiteFooter />}
      </div>
    )
  }

  if (pending) {
    return (
      <div className={`${styles.page} ${embedded ? styles.embedded : ''}`}>
        <title>Reviewing your statement | Statement Studio</title>
        {!embedded && <SiteHeader />}
        <Content className={`${styles.shell} ${styles.pendingMain}`} id="main" aria-labelledby={!embedded ? 'review-loader-heading' : undefined}>
          <ReviewLoader elapsedSeconds={elapsedSeconds} headingRef={loaderHeadingRef} />
        </Content>
        {!embedded && <SiteFooter />}
      </div>
    )
  }

  return (
    <div className={`${styles.page} ${embedded ? styles.embedded : ''}`}>
      <title>Free assessment | Statement Studio</title>
      <meta name="description" content="Set your application context and paste your statement, then sign in to continue with Statement Studio." />
      {!embedded && <SiteHeader />}
      <Content className={styles.shell} id="main" aria-labelledby="assessment-heading">
          {embedded && <RecentAssessments />}
        <div className={styles.hero}>
          <div className={styles.intro}>
            <Link className={styles.back} to="/">Return to product overview</Link>
            {!embedded && <p className={styles.overline}>Free assessment</p>}
            <IntakeHeading className={styles.introTitle} ref={headingRef} id="assessment-heading" tabIndex={-1}>Set the context. Paste the statement as it was written.</IntakeHeading>
            <p>Statement Studio evaluates the draft against its purpose, degree, program, and writing standard. A personal statement, research statement, and statement of purpose should not be assessed in the same way.</p>
          </div>
          <aside className={styles.summary} aria-label="Assessment readiness summary">
            <div className={styles.summaryHead}>
              <span>Assessment readiness</span>
              <strong id="intake-progress-label">{essentialsComplete} of 4 essentials complete</strong>
            </div>
            <div className={styles.progress} aria-hidden="true"><span style={{ width: `${essentialsComplete * 25}%` }} /></div>
            <dl>
              <div><dt>Pathway</dt><dd>{profile.title}</dd></div>
              <div><dt>Statement type</dt><dd>{statementType.label}</dd></div>
              <div><dt>Prompt</dt><dd>{prompt.trim() ? 'Added' : 'Optional · not added'}</dd></div>
              <div><dt>Draft structure</dt><dd>{hasStatement ? `${paragraphCount.toLocaleString()} ${paragraphCount === 1 ? 'paragraph' : 'paragraphs'}` : 'Waiting for draft'}</dd></div>
            </dl>
          </aside>
        </div>

        <form className={styles.workspace} id="assessment-form" autoComplete="off" noValidate onSubmit={(event) => void runAssessment(event)}>
          <div className={styles.formColumn}>
            <fieldset className={styles.formSection}>
              <legend><span>01</span>Select the specialist pathway</legend>
              <p className={styles.sectionIntro}>This determines which degree and field standards are applied.</p>
              <div className={styles.pathways}>
                {assessmentPathways.map((pathway) => (
                  <label key={pathway.id}>
                    <input type="radio" name="pathway" value={pathway.id} checked={context.pathway === pathway.id} onChange={() => selectPathway(pathway.id)} />
                    <span><b>{pathway.index}</b><strong>{pathway.title}</strong><small>{pathway.description}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.formSection}>
              <legend><span>02</span>Define the application context</legend>
              <p className={styles.sectionIntro}>The selected statement type changes the scoring criteria and report language.</p>
              <div className={styles.fieldGrid}>
                <label className={styles.field}><span>Degree</span><select id="degree" value={context.degree} onChange={(event) => updateContext('degree', event.target.value)} required>{profile.degrees.map((degree) => <option key={degree}>{degree}</option>)}</select></label>
                <label className={styles.field}><span>Statement type</span><select id="statement-type" value={context.statementType} onChange={(event) => updateContext('statementType', event.target.value)} aria-describedby="statement-type-note" required>{statementTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select><small id="statement-type-note">{statementType.focus}.</small></label>
                <label className={styles.field}><span>{profile.fieldLabel}</span><input id="field" type="text" placeholder={profile.fieldPlaceholder} value={context.field} onChange={(event) => updateContext('field', event.target.value)} required /></label>
                <label className={styles.field}><span>Applicant type</span><select id="applicant-type" value={context.applicantType} onChange={(event) => updateContext('applicantType', event.target.value)}><option value="international">International applicant</option><option value="domestic">Domestic applicant</option><option value="unsure">Prefer not to specify</option></select></label>
                <label className={styles.field}><span>Target institution <em className={styles.optional}>Optional</em></span><input id="institution" type="text" placeholder="Johns Hopkins University" value={context.institution} onChange={(event) => updateContext('institution', event.target.value)} /></label>
                <label className={styles.field}><span>Target program <em className={styles.optional}>Optional</em></span><input id="program" type="text" placeholder="MPH and MBA dual degree" value={context.program} onChange={(event) => updateContext('program', event.target.value)} /></label>
                <label className={styles.field}><span>Word limit <em className={styles.optional}>Optional</em></span><input id="word-limit" type="number" min={1} max={maxProgramWordLimit} placeholder="800" value={context.wordLimit} onChange={(event) => updateContext('wordLimit', event.target.value)} /></label>
                <label className={styles.field}><span>Review objective</span><select id="review-goal" value={context.reviewGoal} onChange={(event) => updateContext('reviewGoal', event.target.value)}>{profile.goals.map((goal) => <option key={goal.value} value={goal.value}>{goal.label}</option>)}</select></label>
              </div>
            </fieldset>

            <fieldset className={styles.formSection}>
              <legend><span>03</span>Add the program prompt</legend>
              <div className={styles.optionalHead}>
                <div><strong id="prompt-label">Exact application prompt</strong><span>Highly recommended</span></div>
                <p>Paste the wording exactly as the program provides it. This allows Statement Studio to assess whether the draft answers every part of the question.</p>
              </div>
              <label className={styles.field}>
                <span className="sr-only">Exact application prompt</span>
                <textarea id="prompt" rows={5} placeholder="Example: Describe your preparation, professional goals, and reasons for selecting this program." value={prompt} onChange={(event) => setPrompt(event.target.value)} aria-describedby="prompt-status" />
                <small id="prompt-status">{prompt.trim() ? 'Program prompt added.' : 'No prompt added. The draft can still be assessed.'}</small>
              </label>
            </fieldset>

            <fieldset className={styles.formSection}>
              <legend><span>04</span>Paste the statement</legend>
              <div className={styles.preflight}>
                {preflightSteps.map(([title, copy], index) => <div key={title}><span>{String(index + 1).padStart(2, '0')}</span><strong>{title}</strong><small>{copy}</small></div>)}
              </div>
              <div className={styles.pasteWorkspace}>
                <div className={styles.pasteToolbar}>
                  <div><strong>Statement document</strong><small>Paste from Word or Google Docs to keep paragraph spacing.</small></div>
                  <div>
                    <button type="button" onClick={() => updateStatement(statement.replace(/\r\n?/gu, '\n').replace(/[\t ]+\n/gu, '\n').replace(/\n{3,}/gu, '\n\n').trim())}>Tidy paragraph spacing</button>
                    <button type="button" onClick={() => { updateStatement(''); statementRef.current?.focus() }}>Clear</button>
                  </div>
                </div>
                <label className={`${styles.field} ${styles.document}`}>
                  <span className="sr-only">Statement</span>
                  <textarea ref={statementRef} id="statement" rows={12} placeholder="Paste your statement here." value={statement} onChange={(event) => updateStatement(event.target.value)} onPaste={pasteStatement} aria-describedby="word-count" required />
                  <small className={styles.wordCount}><span id="word-count">{wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}</span><span>{wordLimit === null ? '' : `${wordLimit.toLocaleString()}-word limit`}</span></small>
                </label>
              </div>
              <DocumentCheck check={documentCheck} onSeparateLines={spacedStatement !== statement ? separateStatementLines : undefined} />
            </fieldset>

            <div className={styles.privacy}>
              <strong>Privacy and assessment standard</strong>
              <p>Your pending draft stays in this browser tab. Remove passport, visa, financial, or other highly sensitive information before you submit. The assessment does not estimate admission chances.</p>
            </div>
            <div ref={confirmationRef} className={styles.submit}>
              <button disabled={pending} className={`${ui.button} ${ui.primary} min-h-[52px] cursor-pointer px-6 tracking-[-.01em] disabled:opacity-60`} id="run-assessment" type="submit">{pending ? 'Reviewing your statement…' : embedded && session ? 'Confirm and run assessment' : 'Run free assessment'}</button>
              <div><strong>{hasStatement ? 'Review your information before continuing.' : 'Paste your statement to begin.'}</strong><small>{embedded && session ? 'When you confirm, we send your draft and application context to an external provider for automated assessment.' : 'Sign in to continue with your assessment.'}</small></div>
            </div>
            {error && <p ref={errorRef} className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
          </div>

          <aside className={styles.guideColumn}>
            <div className={styles.guide}>
              <p className={styles.overline}>Paste guide</p>
              <h2>Give the assessment a clean document.</h2>
              <p>Statement Studio reads the writing itself. Headers, addresses, document titles, and broken paragraph formatting can distort the analysis.</p>
              <ol>{pasteGuide.map(([title, copy], index) => <li key={title}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{title}</strong><small>{copy}</small></div></li>)}</ol>
              <div className={styles.guideNote}><strong>What is preserved</strong><p>Paragraph breaks, sentence order, punctuation, and wording are preserved. Font, margins, bold text, and other visual formatting are not needed for the assessment.</p></div>
            </div>
          </aside>
        </form>
      </Content>
      {!embedded && <SiteFooter />}
    </div>
  )
}

export default function AssessmentPage({ embedded = false, cycleActive = false }: { embedded?: boolean; cycleActive?: boolean }) {
  const [searchParams] = useSearchParams()
  const { session } = useAuth()
  const standaloneCycle = useCycleAccess(false, !embedded && Boolean(session))
  const initialPathway = assessmentPathways.find((pathway) => pathway.id === searchParams.get('pathway'))?.id ?? 'health'
  return <AssessmentScreen key={initialPathway} initialPathway={initialPathway} embedded={embedded} cycleActive={cycleActive || (!embedded && Boolean(session) && standaloneCycle.access?.status === 'active')} />
}
