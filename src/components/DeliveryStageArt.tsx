// Illustrations for the three steps beyond the warehouse model.
export function DeliveryStageArt({ stage }: { stage: 'transit' | 'unload' | 'sign' }) {
  return (
    <svg className="delivery-stage-art" viewBox="0 0 112 86" aria-hidden="true">
      {stage === 'transit' ? (
        <g strokeLinejoin="round">
          <path d="M8 29 38 20 72 30 96 19 106 66 73 79 37 70 5 79Z" fill="#95aec7"/>
          <path d="M8 27 38 18 72 28 96 17 106 63 73 76 37 67 5 76Z" fill="#dceae8" stroke="#afc7cd"/>
          <path d="M38 18 72 28 73 76 37 67Z" fill="#bcd6e4"/>
          <path d="M9 31 28 25 28 39 8 45ZM77 29 93 22 97 40 77 49Z" fill="#93cdaf"/>
          <path d="M11 65 38 57 73 67 103 54M19 24 18 72M57 24 57 72M84 23 91 68"
            fill="none" stroke="#fff" strokeWidth="3"/>
          <path d="M20 55 35 51 35 36 52 41 52 54 71 59 83 54"
            fill="none" stroke="#2866bd" strokeWidth="4"/>
          <circle cx="20" cy="55" r="5" fill="#2256a3" stroke="#fff" strokeWidth="2"/>
          <ellipse cx="82" cy="54" rx="9" ry="3.5" fill="#244880" opacity=".23"/>
          <path d="M82 54Q64 33 64 24a18 18 0 1 1 36 0q0 9-18 30" fill="#1d5094"/>
          <path d="M79 52Q62 32 62 23a17 17 0 1 1 34 0q0 9-17 29" fill="#3786ed"/>
          <circle cx="79" cy="23" r="7" fill="#fff"/>
        </g>
      ) : stage === 'unload' ? (
        <g>
          <ellipse cx="53" cy="77" rx="50" ry="4" fill="#26466c" opacity=".16"/>
          <path d="M22 48 24 17H48L60 47Z" fill="#bedae7" stroke="#3c5365" strokeWidth="4"/>
          <path d="M22 18H52V14H20Z" fill="#283e54"/>
          <path d="M27 30 30 42H39V50H23V30M43 36 51 50" fill="#3c5063" stroke="#3c5063" strokeWidth="3"/>
          <path d="M9 38H29L34 47H61V68H10Q4 65 5 59Z" fill="#df871c"/>
          <path d="M10 39H26L33 48H57L46 60H6Z" fill="#ffb932"/>
          <path d="M8 61H60V68H9Z" fill="#314453"/>
          <path d="M60 8H66V61H105V65H60Z" fill="#334c64"/>
          <path d="M63 10V57" stroke="#91aaba" strokeWidth="2"/>
          <path d="M68 58H104" stroke="#a56f43" strokeWidth="5"/>
          <path d="M70 33 79 28H104V52L95 56H70Z" fill="#a56f43"/>
          <path d="M70 33H95V56H70Z" fill="#dba570"/>
          <path d="M70 33 79 28H104L95 33Z" fill="#efc999"/>
          <path d="M80 42V33L89 28H94L85 33V42Z" fill="#f4dbb5"/>
          <path d="M87 48H93V53H87Z" fill="white"/>
          {[18, 51].map(x => <g key={x}>
            <circle cx={x} cy="67" r="10" fill="#26384c"/>
            <circle cx={x} cy="67" r="5" fill="#9daec0"/>
            <circle cx={x} cy="67" r="2.5" fill="#425465"/>
          </g>)}
        </g>
      ) : (
        <g transform="rotate(-7 55 46)">
          <rect x="26" y="9" width="57" height="70" rx="5" fill="#204376"/>
          <rect x="23" y="6" width="57" height="70" rx="5" fill="#3473bf"/>
          <rect x="28" y="11" width="47" height="59" rx="2" fill="#f9fcff"/>
          <rect x="38" y="3" width="26" height="12" rx="4" fill="#8297af"/>
          <path d="M35 25H65M35 32H62M35 39H55" stroke="#9db5cd" strokeWidth="3"/>
          <path d="M34 59Q48 32 42 57T49 54Q49 60 59 54" fill="none" stroke="#2e5987" strokeWidth="2"/>
          <circle cx="77" cy="60" r="18" fill="#07765d"/>
          <circle cx="75" cy="58" r="18" fill="#14a982"/>
          <path d="M66 58 72 64 84 52" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
        </g>
      )}
    </svg>
  );
}
