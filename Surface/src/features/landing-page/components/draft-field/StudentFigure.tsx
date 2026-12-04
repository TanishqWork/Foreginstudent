import styles from './DraftField.module.css'

/**
 * The Statement Studio student, drawn as a soft "clay" figure: every surface has a
 * light side, a shadow side and a rim light so it reads as a 3D object on the tiles.
 * Feet sit at (60, 206) in the 120 × 220 viewBox.
 */
export default function StudentFigure() {
  return (
    <svg className={styles.figureSvg} viewBox="0 0 120 220" width="120" height="220" focusable="false" aria-hidden="true">
      <defs>
        <radialGradient id="ssf-skin" cx=".36" cy=".3" r=".8">
          <stop offset="0" stopColor="#cf9578" />
          <stop offset=".5" stopColor="#a06652" />
          <stop offset="1" stopColor="#6a3d2d" />
        </radialGradient>
        <linearGradient id="ssf-skin-flat" x1="0" x2="1">
          <stop offset="0" stopColor="#a86c56" />
          <stop offset="1" stopColor="#70432f" />
        </linearGradient>
        <radialGradient id="ssf-hair" cx=".35" cy=".22" r=".85">
          <stop offset="0" stopColor="#544c6c" />
          <stop offset=".45" stopColor="#272334" />
          <stop offset="1" stopColor="#100e17" />
        </radialGradient>
        <linearGradient id="ssf-hoodie" x1="0" y1="0" x2="1" y2=".35">
          <stop offset="0" stopColor="#8d8ef8" />
          <stop offset=".42" stopColor="#5d5eec" />
          <stop offset="1" stopColor="#3536b4" />
        </linearGradient>
        <linearGradient id="ssf-sleeve-l" x1="0" x2="1">
          <stop offset="0" stopColor="#7b7cf4" />
          <stop offset="1" stopColor="#4243c8" />
        </linearGradient>
        <linearGradient id="ssf-sleeve-r" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#4c4dd8" />
          <stop offset="1" stopColor="#3233a8" />
        </linearGradient>
        <linearGradient id="ssf-pants-l" x1="0" x2="1">
          <stop offset="0" stopColor="#4a4966" />
          <stop offset="1" stopColor="#25243a" />
        </linearGradient>
        <linearGradient id="ssf-pants-r" x1="0" x2="1">
          <stop offset="0" stopColor="#343350" />
          <stop offset="1" stopColor="#171622" />
        </linearGradient>
        <linearGradient id="ssf-shoe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e2ff" />
          <stop offset=".6" stopColor="#a9aaf2" />
          <stop offset="1" stopColor="#7e7fdc" />
        </linearGradient>
        <linearGradient id="ssf-bag" x1="0" x2="1">
          <stop offset="0" stopColor="#5a5878" />
          <stop offset="1" stopColor="#24233a" />
        </linearGradient>
        <linearGradient id="ssf-paper" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e3e4f4" />
        </linearGradient>
        <radialGradient id="ssf-check" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#3dbb98" />
          <stop offset="1" stopColor="#14604e" />
        </radialGradient>
        <radialGradient id="ssf-contact" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#11131b" stopOpacity=".5" />
          <stop offset="1" stopColor="#11131b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ssf-gloss" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="60" cy="207" rx="34" ry="7" fill="url(#ssf-contact)" />

      {/* backpack, behind the body */}
      <path d="M27 98Q26 89 35 88H50Q57 90 56 99L55 138Q54 145 46 145H36Q28 145 28 138Z" fill="url(#ssf-bag)" />
      <path d="M31 100Q31 94 36 93" stroke="#fff" strokeOpacity=".25" strokeWidth="2" strokeLinecap="round" fill="none" />
      <rect x="31" y="118" width="16" height="12" rx="4" fill="#1d1c2c" opacity=".55" />

      {/* legs */}
      <path d="M43 136C43 154 42 174 44 197H55C56 176 58 156 60 138Z" fill="url(#ssf-pants-l)" />
      <path d="M61 138C62 157 64 177 66 197H77C78 173 78 153 78 136Z" fill="url(#ssf-pants-r)" />
      <path d="M47 170Q50 172 53 170M68 172Q71 174 74 172" stroke="#0f0e18" strokeOpacity=".45" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M45 142C45 160 45 178 46 194" stroke="#fff" strokeOpacity=".14" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* shoes */}
      <path d="M41 195Q41 190 47 190H55Q58 191 58 196L59 201Q59 205 55 205H38Q33 205 34 201Q35 197 41 195Z" fill="url(#ssf-shoe)" />
      <path d="M65 195Q65 190 71 190H79Q83 190 83 196L86 201Q87 205 82 205H67Q62 205 63 201Z" fill="url(#ssf-shoe)" />
      <path d="M34 203H59M63 203H87" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="46" cy="193" rx="4" ry="1.6" fill="url(#ssf-gloss)" />
      <ellipse cx="72" cy="193" rx="4" ry="1.6" fill="url(#ssf-gloss)" />

      {/* relaxed arm (behind torso edge) */}
      <path d="M41 92C33 100 30 116 32 133H41C40 118 42 105 47 97Z" fill="url(#ssf-sleeve-l)" />
      <path d="M31 130H42L42 136H31Z" fill="#3f40c0" />
      <ellipse cx="36.5" cy="140" rx="4.6" ry="5.2" fill="url(#ssf-skin)" />

      {/* torso: hoodie with pocket, hem and drawstrings */}
      <g className={styles.breathe}>
        <path d="M40 92C37 105 37 125 40 143Q60 150 80 143C83 125 83 105 80 92Q74 83 60 83Q46 83 40 92Z" fill="url(#ssf-hoodie)" />
        <path d="M40 138Q60 145 80 138L80 143Q60 150 40 143Z" fill="#3a3bb6" />
        <path d="M46 123Q60 119 74 123L72 137Q60 140 48 137Z" fill="#4445cc" />
        <path d="M46 123Q60 119 74 123" stroke="#9fa0ff" strokeWidth="1.2" fill="none" />
        <path d="M74 95C78 110 78 128 76 141" stroke="#25268a" strokeOpacity=".35" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M41 96C39 110 39 126 41 140" stroke="#fff" strokeOpacity=".3" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M45 88Q60 101 75 88Q70 81 60 81Q50 81 45 88Z" fill="#4344c6" />
        <path d="M55 92L54 108M65 92L66 108" stroke="#eceeff" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="52.6" y="107" width="3" height="4" rx="1" fill="#c9cbff" />
        <rect x="64.6" y="107" width="3" height="4" rx="1" fill="#c9cbff" />
        <path d="M44 89Q41 104 44 120" stroke="#2a2940" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      </g>

      {/* neck with ambient shadow under the jaw */}
      <rect x="55" y="72" width="10" height="14" rx="4" fill="url(#ssf-skin-flat)" />
      <ellipse cx="60" cy="76" rx="6.5" ry="2.6" fill="#40221a" opacity=".45" />

      {/* head turns toward the cursor */}
      <g className={styles.head}>
        <path d="M46 50C34 52 30 66 35 82C37 73 41 66 48 61Z" fill="url(#ssf-hair)" />
        <ellipse cx="41.5" cy="57" rx="2.6" ry="1.9" fill="#5758e8" transform="rotate(-30 41.5 57)" />
        <ellipse cx="60" cy="56" rx="15.5" ry="17.5" fill="url(#ssf-skin)" />
        <ellipse cx="45.5" cy="58" rx="2.8" ry="4.2" fill="#8a5442" />
        <path d="M43.5 57C41.5 37 54 31 64.5 33C75 34.5 79 44 76.5 55C72.5 46 66 43 60 44C53.5 45 48.5 50 46.5 59Z" fill="url(#ssf-hair)" />
        <path d="M52 37Q60 33 69 37" stroke="#fff" strokeOpacity=".22" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M51.5 52.5Q54.5 51 57 52.4M63.5 52.4Q66.5 51 69 52.5" stroke="#1d1622" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <g className={styles.eyes}>
          <ellipse cx="54.5" cy="58" rx="1.9" ry="2.4" fill="#1b1420" />
          <ellipse cx="66" cy="58" rx="1.9" ry="2.4" fill="#1b1420" />
          <circle cx="55.2" cy="57.1" r=".7" fill="#fff" />
          <circle cx="66.7" cy="57.1" r=".7" fill="#fff" />
        </g>
        <path d="M61 60.5Q62.8 63.4 60.6 64.4" stroke="#6a3d2d" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M56.5 67.5Q60.5 70.5 64.5 67.5" stroke="#4a2a20" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <ellipse cx="51.5" cy="64" rx="3" ry="1.8" fill="#ef8a78" opacity=".3" />
        <ellipse cx="69.5" cy="64" rx="3" ry="1.8" fill="#ef8a78" opacity=".3" />
        <ellipse cx="54" cy="47" rx="6" ry="3.6" fill="url(#ssf-gloss)" opacity=".55" />
      </g>

      {/* raised arm holding the checked page */}
      <g className={styles.wave}>
        <path d="M76 91C84 87 90 79 94 68L102 71C98 84 91 96 81 102Z" fill="url(#ssf-sleeve-r)" />
        <path d="M77 92C83 88 88 81 91 73" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <path d="M93 67L102 70.5L100.5 75L91.5 71.5Z" fill="#2c2d9a" />
        <g transform="rotate(-9 101 44)">
          <rect x="90" y="25" width="27" height="35" rx="3" fill="#11131b" opacity=".18" transform="translate(2.5 3)" />
          <rect x="90" y="25" width="27" height="35" rx="3" fill="url(#ssf-paper)" />
          <path d="M95 33H112M95 39H112M95 45H106" stroke="#5758e8" strokeWidth="2" strokeLinecap="round" />
          <circle cx="111.5" cy="54" r="7.5" fill="url(#ssf-check)" />
          <path d="M108.2 54.2L110.6 56.5L114.8 51.8" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="109" cy="51.5" r="2" fill="#fff" opacity=".35" />
        </g>
        <ellipse cx="98.5" cy="64.5" rx="5" ry="5.4" fill="url(#ssf-skin)" />
      </g>
    </svg>
  )
}
