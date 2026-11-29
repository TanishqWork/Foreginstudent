import { founderProfiles } from '../homepage.data'

type ProfileId = (typeof founderProfiles)[number]['id']

function ProfileIcon({ id }: { id: ProfileId }) {
  if (id === 'linkedin') {
    return <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/></svg>
  }
  if (id === 'youtube') {
    return <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z"/></svg>
  }
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.6 3.9 5.8 3.9 9.5s-1.3 6.9-3.9 9.5c-2.6-2.6-3.9-5.8-3.9-9.5S9.4 5.1 12 2.5Z"/></svg>
}

/** Labelled pills for the founder section, or compact icons for the dark footer. */
export default function FounderProfileLinks({ variant }: { variant: 'labelled' | 'footer' }) {
  const footer = variant === 'footer'
  return (
    <ul className={`m-0 flex list-none flex-wrap p-0 ${footer ? 'gap-2' : 'gap-2.5'}`} aria-label="Dr Banda Khalifa online">
      {founderProfiles.map((profile) => (
        <li key={profile.id}>
          <a
            className={footer
              ? 'grid size-10 place-items-center rounded-full border border-white/20 text-[#d4d6df] no-underline transition-colors hover:border-white/60 hover:text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-accent-soft'
              : 'inline-flex min-h-10 items-center gap-2 rounded-full border border-navy/15 bg-white px-4 text-[.86rem] font-bold text-navy no-underline transition-colors hover:border-accent hover:text-accent-dark focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-accent motion-reduce:transition-none'}
            href={profile.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Dr Banda Khalifa on ${profile.label} (opens in a new tab)`}
          >
            <ProfileIcon id={profile.id} />
            {!footer && <span>{profile.label}</span>}
          </a>
        </li>
      ))}
    </ul>
  )
}
