import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectStatement, maxStatementCharacters } from '../src/features/assessment/document-check.ts'
import { addParagraphSpacing } from '../src/features/assessment/statement-paste.ts'

test('counts words and paragraphs with the assessment report’s rules', () => {
  const shortDraft = inspectStatement('L’été — co-developed.\r\n \t\r\n東京 and 3.5.', '5')
  assert.equal(shortDraft.wordCount, 6)
  assert.equal(shortDraft.paragraphCount, 2)
  assert.equal(shortDraft.wordsOverLimit, 1)
  assert.equal(shortDraft.possibleMissingBreaks, false)
  assert.equal(inspectStatement('First line.\nSecond line.', '').possibleMissingBreaks, true)
  assert.equal(inspectStatement(' \n\t\n ', '').paragraphCount, 0)
  assert.equal(inspectStatement('One short paragraph.', '').wordLimit, null)
})

test('flags likely headings and identity details without returning the matched text', () => {
  const draft = 'Personal Statement:\nName: Example Student\nExample@school.test\n+91 98765 43210\n\nMy draft.'
  assert.deepEqual(inspectStatement(draft, '').identityFlags, [
    'document title', 'email address', 'phone number', 'labeled identity details',
  ])
  assert.deepEqual(inspectStatement('My personal statement covers 2021–2025 and a 3.5-point improvement.', '').identityFlags, [])
})

test('the statement character ceiling counts Unicode code points', () => {
  const draft = '😀'.repeat(maxStatementCharacters)
  assert.equal(inspectStatement(draft, '').exceedsCharacterLimit, false)
  assert.equal(inspectStatement(`${draft}.`, '').exceedsCharacterLimit, true)
})

test('adding paragraph spacing preserves existing blank lines and the draft wording', () => {
  const original = 'First line.\r\n  Second line.\n \t\nThird line.\nFourth line.'
  const spaced = addParagraphSpacing(original)
  assert.equal(spaced, 'First line.\n\n  Second line.\n \t\nThird line.\n\nFourth line.')
  assert.equal(inspectStatement(spaced, '').paragraphCount, 4)
  assert.equal(addParagraphSpacing(spaced), spaced)
})
