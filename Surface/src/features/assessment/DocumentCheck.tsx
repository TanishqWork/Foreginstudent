import styles from './AssessmentPage.module.css'
import { maxStatementCharacters } from './document-check'
import type { inspectStatement } from './document-check'

const statusLabels = {
  waiting: 'Waiting for text',
  complete: 'Checks complete',
  warning: 'Review warnings',
  error: 'Edit before continuing',
}

export default function DocumentCheck({ check, onSeparateLines }: { check: ReturnType<typeof inspectStatement>; onSeparateLines?: () => void }) {
  const { paragraphCount, possibleMissingBreaks, identityFlags, wordLimit, wordsOverLimit, exceedsCharacterLimit } = check
  const hasStatement = paragraphCount > 0
  const hasIdentityWarning = identityFlags.length > 0
  const hasLengthWarning = wordsOverLimit > 0
  const hasLengthError = hasStatement && exceedsCharacterLimit
  let status: keyof typeof statusLabels = hasStatement ? 'complete' : 'waiting'
  if (possibleMissingBreaks || hasIdentityWarning || hasLengthWarning) status = 'warning'
  if (hasLengthError) status = 'error'

  let lengthSummary = 'Add a word limit above to compare.'
  let lengthDetail: string | undefined
  if (wordLimit !== null) {
    lengthSummary = hasLengthWarning ? `${wordsOverLimit.toLocaleString()} ${wordsOverLimit === 1 ? 'word' : 'words'} over the limit` : 'Within the word limit'
    lengthDetail = `Your program limit is ${wordLimit.toLocaleString()} words.`
  }
  if (hasLengthError) {
    lengthSummary = 'Draft exceeds the character limit'
    lengthDetail = `Shorten it to ${maxStatementCharacters.toLocaleString()} characters or fewer.`
  }

  return (
    <section className={styles.health} aria-labelledby="document-check-heading">
      <div className={styles.healthHead}>
        <h2 id="document-check-heading">Document check</h2>
        <span role="status" data-status={status}>{statusLabels[status]}</span>
      </div>
      <dl className={styles.checks}>
        <div data-status={possibleMissingBreaks ? 'warning' : undefined}>
          <dt>Paragraph structure</dt>
          <dd>
            <strong>{hasStatement ? `${paragraphCount.toLocaleString()} ${paragraphCount === 1 ? 'paragraph' : 'paragraphs'} detected` : 'Waiting'}</strong>
            {onSeparateLines && <>
              <small>Use this if each line starts a new paragraph.</small>
              <button type="button" className={styles.paragraphAction} onClick={onSeparateLines}>Treat line breaks as paragraphs</button>
            </>}
          </dd>
        </div>
        <div data-status={hasIdentityWarning ? 'warning' : undefined}>
          <dt>Header and identity details</dt>
          <dd>
            <strong>{hasStatement ? hasIdentityWarning ? `Possible ${identityFlags.join(', ')}` : 'Common patterns checked' : 'Waiting'}</strong>
            {hasStatement && <small>{hasIdentityWarning ? 'Review the draft and remove identifying details and headings.' : 'Review the header for your name, address, or application ID.'}</small>}
          </dd>
        </div>
        <div data-status={hasLengthError ? 'error' : hasLengthWarning ? 'warning' : undefined}>
          <dt>Draft length</dt>
          <dd>
            <strong>{hasStatement ? lengthSummary : 'Waiting'}</strong>
            {hasStatement && lengthDetail && <small>{lengthDetail}</small>}
          </dd>
        </div>
      </dl>
    </section>
  )
}
