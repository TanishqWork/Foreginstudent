import { useEffect, useRef } from 'react'
import styles from './DraftField.module.css'
import StudentFigure from './StudentFigure'
import { HOME_TILE, tiles } from './data'
import { startDraftField } from './controller'

const kindClass = { evidence: styles.ev, gap: styles.gap, generic: '' } as const

/** A draft shown as an isometric field of paragraphs; a reading pass lifts the ones that make the case. */
export default function DraftField() {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    return startDraftField(root, styles, reduced)
  }, [])

  return (
    <div ref={rootRef} className={styles.field} aria-hidden="true">
      <p className={styles.status} data-df="status"><i /><span data-df="status-text">Reading the draft against the prompt…</span></p>

      <div className={styles.wrap} data-df="wrap">
        <div className={styles.plane} data-df="plane">
          {tiles.map((tile) => (
            <div
              key={tile.key}
              className={`${styles.tile} ${kindClass[tile.kind]} ${tile.key === HOME_TILE ? styles.home : ''}`}
              data-key={tile.key}
              data-kind={tile.kind}
              data-d={tile.row + tile.col}
            >
              <i className={`${styles.side} ${styles.sideA}`} />
              <i className={`${styles.side} ${styles.sideB}`} />
              <div className={styles.face}><span /><span /><span /><span /><span /></div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.student} data-df="student">
        <div className={styles.hop} data-df="hop"><StudentFigure /></div>
        <span className={styles.callout} data-df="callout">This one’s yours.</span>
      </div>

      <div className={styles.tip} data-df="tip">
        <b data-df="tip-label" />
        <q data-df="tip-quote" />
        <small data-df="tip-note" />
      </div>
    </div>
  )
}
