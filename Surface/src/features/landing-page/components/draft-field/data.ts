// Content for the homepage draft field: one MPH draft, shown as a grid of paragraphs.
export const COLS = 8
export const ROWS = 5
export const HOME_TILE = '2,3'

export type TileKind = 'evidence' | 'gap' | 'generic'

export type Tile = {
  key: string
  row: number
  col: number
  kind: TileKind
  /** The sentence a reader would see. */
  text: string
  /** What the student says when standing on it. */
  note: string
}

const evidence: Record<string, { text: string; note: string }> = {
  '1,5': { text: 'I rebuilt the referral log by hand after finding 63 missed appointments in one quarter.', note: 'A number a reader can check.' },
  '2,3': { text: 'For two years I called every patient who missed a referral. Most never got the letter.', note: 'This one’s yours.' },
  '3,0': { text: 'I presented the address-error pattern at the district quality meeting.', note: 'Proof the work went somewhere.' },
  '4,5': { text: 'The clinic changed its outreach script the following month.', note: 'A result, not just effort.' },
}

const gaps: Record<string, string> = {
  '0,2': 'Why this program, and why now?',
  '3,6': 'Which faculty, course, or practicum changes your next step?',
  '4,2': 'What will you do in five years that you can’t do today?',
}

const generic = [
  'I am passionate about improving access to healthcare.',
  'Throughout my career I have developed strong communication skills.',
  'This experience taught me the importance of teamwork.',
  'The program’s rigorous curriculum is the ideal place for my goals.',
  'I have always been fascinated by the intersection of health and policy.',
  'I believe I would be a great fit for your community.',
]

export const tiles: Tile[] = Array.from({ length: ROWS * COLS }, (_, index) => {
  const row = Math.floor(index / COLS)
  const col = index % COLS
  const key = `${row},${col}`
  if (evidence[key]) return { key, row, col, kind: 'evidence', ...evidence[key] }
  if (gaps[key]) return { key, row, col, kind: 'gap', text: gaps[key], note: 'The prompt asks this. The draft doesn’t answer yet.' }
  return { key, row, col, kind: 'generic', text: generic[(row * 3 + col) % generic.length], note: 'True, but anyone could write it.' }
})

export const evidenceCount = tiles.filter((tile) => tile.kind === 'evidence').length
export const gapCount = tiles.filter((tile) => tile.kind === 'gap').length
