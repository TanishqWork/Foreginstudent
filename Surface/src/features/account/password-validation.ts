// Supabase's configured symbol group is ASCII punctuation; spaces and emoji
// may appear in a password but do not satisfy its symbol requirement.
const passwordSymbols = new Set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~")

export interface PasswordRequirement {
  id: 'length' | 'lowercase' | 'uppercase' | 'number' | 'symbol'
  label: string
  /** Phrase used when listing what is still missing. */
  missing: string
  met: boolean
}

/** Evaluate each rule of the configured password policy for live feedback. */
export function passwordRequirements(password: string): PasswordRequirement[] {
  return [
    { id: 'length', label: 'At least 8 characters', missing: 'at least 8 characters', met: [...password].length >= 8 },
    { id: 'lowercase', label: 'A lowercase letter (a–z)', missing: 'a lowercase letter', met: /[a-z]/.test(password) },
    { id: 'uppercase', label: 'An uppercase letter (A–Z)', missing: 'an uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'number', label: 'A number (0–9)', missing: 'a number', met: /[0-9]/.test(password) },
    {
      id: 'symbol', label: 'A symbol, such as ! @ # $ %', missing: 'a symbol',
      met: [...password].some((character) => passwordSymbols.has(character)),
    },
  ]
}

export function passwordTooLong(password: string): boolean {
  return new TextEncoder().encode(password).length > 72
}

/** Match the password contract before sending a recovery update to the API. */
export function passwordResetError(password: string, confirmation: string): string | null {
  if ([...password].length < 8) return 'Use at least 8 characters for your new password.'
  if (passwordTooLong(password)) return 'Your password is too long. Use fewer characters.'
  if (password !== confirmation) return 'The passwords do not match. Enter the same password in both fields.'
  const missing = passwordRequirements(password).filter((rule) => !rule.met).map((rule) => rule.missing)
  if (missing.length > 0) return `Your password needs ${missing.join(', ')}.`
  return null
}
