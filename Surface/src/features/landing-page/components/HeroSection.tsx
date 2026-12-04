import { Link } from 'react-router'
import { ui } from '../ui'
import DraftField from './draft-field/DraftField'

const outcomeSchools = [
  { name: 'Stanford', src: 'stanford.svg', className: 'max-h-[34px]' },
  { name: 'Harvard', src: 'harvard.svg', className: 'max-h-[34px]' },
  { name: 'Johns Hopkins', src: 'johns-hopkins.svg', className: 'max-h-[38px]' },
  { name: 'Oxford University', src: 'oxford-university.svg', className: 'max-h-[34px]' },
  { name: 'Cambridge', src: 'cambridge.png', className: 'max-h-[36px]' },
] as const

export default function HeroSection() {
  return (
    <>
      <section className="relative isolate mx-auto mt-[18px] flex min-h-[calc(100svh_-_94px)] w-[calc(100%_-_34px)] max-w-[1400px] flex-col overflow-hidden rounded-[34px] border border-accent/10 bg-[radial-gradient(ellipse_60%_40%_at_50%_100%,rgba(191,234,217,.7),transparent_70%),linear-gradient(180deg,#fbfbff_0%,#eef0ff_42%,#d9dfff_100%)] max-[720px]:mt-[9px] max-[720px]:min-h-0 max-[720px]:w-[calc(100%_-_18px)] max-[720px]:rounded-[25px]" aria-labelledby="hero-heading">
        <div className="relative z-10 px-5 pt-[clamp(44px,6vh,76px)] text-center max-[720px]:pt-10">
          <p className={`${ui.overline} mb-6 inline-flex items-center gap-2 rounded-full border border-accent/15 bg-white/70 py-[7px] pr-3 pl-2 text-[#404451] max-[720px]:text-[.66rem]`}>
            <span className="grid size-[18px] place-items-center rounded-full bg-accent" aria-hidden="true"><span className="size-1.5 rounded-full bg-white" /></span>
            Admissions essays for selective graduate programs
          </p>
          <h1 id="hero-heading" className="mx-auto max-w-[13em] font-display text-[clamp(2.7rem,6vw,6rem)] font-normal leading-[.95] tracking-[-.045em] text-balance text-navy">
            Every draft has a paragraph that’s <em className="text-accent">actually you.</em>
          </h1>
          <p className="mx-auto mt-[18px] max-w-[620px] text-[clamp(.98rem,1.15vw,1.1rem)] leading-[1.6] text-[#454957]">
            Statement Studio reads your draft against the school’s exact prompt, lifts the lines that make your case, and marks the questions you haven’t answered yet.
          </p>
        </div>

        <DraftField />

        <div className="relative z-10 mx-auto mb-[clamp(18px,4vh,36px)] grid w-[min(960px,calc(100%_-_28px))] grid-cols-[auto_1fr_auto] items-center gap-[18px] rounded-full border border-white/90 bg-white/75 py-2.5 pr-5 pl-2.5 shadow-[0_20px_50px_rgba(38,42,72,.14)] backdrop-blur-[14px] max-[820px]:grid-cols-1 max-[820px]:rounded-[24px] max-[820px]:p-4 max-[820px]:text-center">
          <Link className={`${ui.button} ${ui.primary} min-h-[54px] rounded-full px-6`} to="/assessment">Review my draft free <span aria-hidden="true">↗</span></Link>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[.78rem] font-bold text-[#4c505e] max-[820px]:justify-center" aria-label="How to read the illustration">
            <li className="inline-flex items-center gap-[7px]"><i className="size-3 rounded-[3px] bg-accent" aria-hidden="true" />Makes your case</li>
            <li className="inline-flex items-center gap-[7px]"><i className="size-3 rounded-[3px] bg-white shadow-[inset_0_0_0_1.5px_#c2c9fb]" aria-hidden="true" />Reads as generic</li>
            <li className="inline-flex items-center gap-[7px]"><i className="size-3 rounded-[3px] bg-[repeating-linear-gradient(45deg,transparent_0_3px,rgba(255,115,88,.25)_3px_5px)] shadow-[inset_0_0_0_1.5px_#ff7358]" aria-hidden="true" />Prompt left unanswered</li>
          </ul>
          <Link className={`${ui.textLink} justify-self-end max-[820px]:justify-self-center`} to="/sample-report">Open a sample report</Link>
        </div>
        <p className="sr-only">Illustration: a draft shown as a field of paragraph blocks. A reading pass raises the paragraphs with real evidence, outlines the parts of the prompt the draft hasn’t answered, and a student stands on the paragraph only they could have written.</p>
      </section>
      <div className="mx-auto mt-3.5 w-[calc(100%_-_34px)] max-w-[1400px] overflow-hidden rounded-[22px] bg-navy bg-[radial-gradient(circle_at_88%_0%,rgba(87,88,232,.28),transparent_26rem)] max-[720px]:mt-[9px] max-[720px]:w-[calc(100%_-_18px)] max-[720px]:rounded-[19px]">
        <div className="grid min-h-32 grid-cols-[minmax(220px,.52fr)_minmax(0,1.48fr)] items-center gap-[clamp(24px,4vw,54px)] px-[clamp(24px,4.2vw,58px)] py-[24px] max-[940px]:grid-cols-1 max-[940px]:gap-[20px] max-[720px]:px-[18px] max-[720px]:py-[22px]">
          <div className="border-r border-white/15 pr-[clamp(24px,3vw,38px)] max-[940px]:border-r-0 max-[940px]:border-b max-[940px]:pr-0 max-[940px]:pb-[18px]"><span className="block text-[.95rem] font-bold text-white">Mentorship outcomes include</span><small className="mt-[5px] block text-[.78rem] text-white/75">Complete applicant profiles shaped each result.</small></div>
          <div className="grid grid-cols-5 items-center gap-[clamp(18px,3vw,46px)] rounded-[18px] bg-white/[.92] px-[clamp(18px,2.4vw,34px)] py-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,.65)] max-[940px]:grid-cols-3 max-[720px]:grid-cols-2 max-[720px]:gap-x-[22px] max-[720px]:gap-y-[20px] max-[720px]:px-4" aria-label="Universities in the supplied mentorship outcomes">
            {outcomeSchools.map((school) => (
              <img
                key={school.name}
                className={`h-auto w-full object-contain opacity-95 max-[720px]:mx-auto max-[720px]:max-w-[160px] max-[720px]:last:col-span-2 ${school.className}`}
                src={`${import.meta.env.BASE_URL}assets/university-logos/${school.src}`}
                alt={school.name}
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
