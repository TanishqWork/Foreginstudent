import { statementTypes } from './data.ts'

// Match the limits in Depth's AssessmentRequest schema.
export const maxStatementCharacters = 60_000
export const maxProgramWordLimit = 20_000

const statementTitles = new Set([
  ...statementTypes.filter((type) => type.value !== 'other').map((type) => type.label.toLowerCase()),
  'sop', 'personal history statement', 'diversity statement', 'scholarship essay', 'fellowship essay',
])

const emailAddress = /[\p{L}\p{N}._%+-]@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.[\p{L}]{2,}/u
const phoneNumber = /\+\d(?:[ .()-]*\d){7,14}(?![ .()-]*\d)|(?<!\w)(?:\(\d{3}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}(?!\w)/u
const identityLabel = /^[ \t]*(?:(?:full |applicant )?name|(?:mailing |home )?address|(?:application|applicant|student) (?:id|number)|e-?mail(?: address)?|(?:mobile|phone|telephone)(?: number)?)[ \t]*:[ \t]*\S/imu

export function inspectStatement(statement: string, programWordLimit: string) {
  const text = statement.trim()
  // Match the report's ss-unicode-v1 word and paragraph counts.
  const wordCount = statement.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0
  const paragraphCount = statement.split(/\r?\n[ \t]*\r?\n/u).filter((paragraph) => paragraph.trim()).length
  const limit = Number(programWordLimit)
  const wordLimit = Number.isInteger(limit) && limit > 0 && limit <= maxProgramWordLimit ? limit : null

  const firstLine = text.split(/\r?\n/u, 1)[0].trim().replace(/[ \t]+/gu, ' ').replace(/\s*:$/u, '').toLowerCase()
  const identityFlags = []
  if (statementTitles.has(firstLine)) identityFlags.push('document title')
  if (emailAddress.test(text)) identityFlags.push('email address')
  if (phoneNumber.test(text)) identityFlags.push('phone number')
  if (identityLabel.test(text)) identityFlags.push('labeled identity details')

  return {
    wordCount,
    paragraphCount,
    possibleMissingBreaks: paragraphCount === 1 && text.includes('\n'),
    identityFlags,
    wordLimit,
    wordsOverLimit: wordLimit === null ? 0 : Math.max(0, wordCount - wordLimit),
    exceedsCharacterLimit: statement.length > maxStatementCharacters && [...statement].length > maxStatementCharacters,
  }
}
