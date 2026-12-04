export type ClayIconKey =
  | 'teknologi'
  | 'keuangan'
  | 'kesehatan'
  | 'sains'
  | 'gayahidup'
  | 'olahraga'
  | 'hiburan'
  | 'parenting'
  | 'first_read'
  | 'streak_3'
  | 'streak_7'
  | 'quiz_master'
  | 'stories_60s'
  | 'curious_saver';

interface ClayIcon3DProps {
  icon: ClayIconKey;
  size?: 'sm' | 'md' | 'lg';
  locked?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

/**
 * Ikon 3D clay render lembut yang konsisten untuk topik kategori & kartu achievement.
 * Menggunakan lighting radial lembut, specular highlight, dan bayangan halus.
 */
export function ClayIcon3D({ icon, size = 'md', locked = false, className = '' }: ClayIcon3DProps) {
  const lockedCls = locked ? 'grayscale opacity-50' : '';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_MAP[size]} ${lockedCls} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full drop-shadow-[0_6px_10px_rgba(43,47,76,0.16)]"
      >
        <defs>
          <radialGradient id="clay-sky" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#E6F5FF" />
            <stop offset="55%" stopColor="#9FD3F5" />
            <stop offset="100%" stopColor="#5C9ED4" />
          </radialGradient>
          <radialGradient id="clay-mint" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#E6FBF5" />
            <stop offset="55%" stopColor="#9FE0D0" />
            <stop offset="100%" stopColor="#58AE9A" />
          </radialGradient>
          <radialGradient id="clay-peach" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#FFF0EA" />
            <stop offset="55%" stopColor="#FFC2AB" />
            <stop offset="100%" stopColor="#E3896B" />
          </radialGradient>
          <radialGradient id="clay-lavender" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#F0EEFF" />
            <stop offset="55%" stopColor="#B9B3F5" />
            <stop offset="100%" stopColor="#7C74CE" />
          </radialGradient>
          <radialGradient id="clay-amber" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#FFF6D6" />
            <stop offset="52%" stopColor="#FFC84A" />
            <stop offset="100%" stopColor="#E3951B" />
          </radialGradient>
          <radialGradient id="clay-navy" cx="30%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#5C6494" />
            <stop offset="60%" stopColor="#353B61" />
            <stop offset="100%" stopColor="#202440" />
          </radialGradient>
        </defs>

        {icon === 'teknologi' && (
          <g>
            <rect x="10" y="14" width="44" height="32" rx="11" fill="url(#clay-sky)" />
            <rect x="16" y="20" width="32" height="20" rx="6" fill="url(#clay-navy)" />
            <circle cx="26" cy="30" r="3.5" fill="url(#clay-amber)" />
            <rect x="33" y="27.5" width="10" height="5" rx="2.5" fill="#BFE6DC" />
            <rect x="22" y="48" width="20" height="6" rx="3" fill="url(#clay-lavender)" />
          </g>
        )}

        {icon === 'keuangan' && (
          <g>
            <circle cx="32" cy="34" r="20" fill="url(#clay-amber)" />
            <circle cx="32" cy="34" r="13.5" fill="#FFF2C7" fillOpacity="0.42" />
            <path
              d="M32 23 v22 M26 29 c0-2.5 2.7-4 6-4 s6 1.5 6 4 c0 2.8-2.5 3.8-6 4.5 c-3.5 0.7-6 1.7-6 4.5 c0 2.5 2.7 4 6 4 s6-1.5 6-4"
              fill="none"
              stroke="#6B470C"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="48" cy="18" r="8" fill="url(#clay-mint)" />
          </g>
        )}

        {icon === 'kesehatan' && (
          <g>
            <path
              d="M32 52 C18 42 10 33 10 23 C10 15.5 16 11 22.5 11 C27 11 30.2 13.5 32 16.5 C33.8 13.5 37 11 41.5 11 C48 11 54 15.5 54 23 C54 33 46 42 32 52 Z"
              fill="url(#clay-peach)"
            />
            <ellipse cx="22" cy="21" rx="4.5" ry="2.5" transform="rotate(-25 22 21)" fill="#FFFFFF" fillOpacity="0.55" />
            <rect x="29" y="24" width="6" height="16" rx="3" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="24" y="29" width="16" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.88" />
          </g>
        )}

        {icon === 'sains' && (
          <g>
            <circle cx="32" cy="32" r="9" fill="url(#clay-amber)" />
            <ellipse
              cx="32"
              cy="32"
              rx="23"
              ry="10"
              transform="rotate(-30 32 32)"
              fill="none"
              stroke="url(#clay-lavender)"
              strokeWidth="5"
            />
            <ellipse
              cx="32"
              cy="32"
              rx="23"
              ry="10"
              transform="rotate(30 32 32)"
              fill="none"
              stroke="url(#clay-sky)"
              strokeWidth="5"
            />
            <circle cx="49" cy="21" r="4.5" fill="url(#clay-mint)" />
          </g>
        )}

        {icon === 'gayahidup' && (
          <g>
            <rect x="14" y="22" width="30" height="28" rx="10" fill="url(#clay-mint)" />
            <path
              d="M44 27 h5 c4 0 6 3 6 7 s-2 7-6 7 h-5"
              fill="none"
              stroke="url(#clay-mint)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M23 15 c0-3 3-3 3-6 M33 15 c0-3 3-3 3-6"
              fill="none"
              stroke="url(#clay-amber)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <ellipse cx="22" cy="30" rx="3" ry="6" fill="#FFFFFF" fillOpacity="0.4" />
          </g>
        )}

        {icon === 'olahraga' && (
          <g>
            <circle cx="32" cy="32" r="21" fill="url(#clay-amber)" />
            <path
              d="M15 22 C24 26 24 38 15 42 M49 22 C40 26 40 38 49 42 M32 11 V53 M11 32 H53"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.58"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        )}

        {icon === 'hiburan' && (
          <g>
            <rect x="10" y="16" width="44" height="32" rx="12" fill="url(#clay-lavender)" />
            <path
              d="M27 24 L42 32 L27 40 Z"
              fill="url(#clay-amber)"
              stroke="url(#clay-amber)"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {icon === 'parenting' && (
          <g>
            <circle cx="24" cy="24" r="10" fill="url(#clay-peach)" />
            <circle cx="43" cy="28" r="8" fill="url(#clay-sky)" />
            <path d="M11 49 C11 39 17 35 24 35 C31 35 37 39 37 49 Z" fill="url(#clay-peach)" />
            <path d="M33 49 C33 41 37 38 43 38 C49 38 53 41 53 49 Z" fill="url(#clay-sky)" />
          </g>
        )}

        {icon === 'first_read' && (
          <g>
            <rect x="10" y="14" width="22" height="36" rx="7" fill="url(#clay-sky)" />
            <rect x="32" y="14" width="22" height="36" rx="7" fill="url(#clay-lavender)" />
            <rect x="16" y="23" width="10" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.8" />
            <rect x="38" y="23" width="10" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.8" />
            <rect x="38" y="31" width="8" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.65" />
          </g>
        )}

        {icon === 'streak_3' && (
          <g>
            <path
              d="M34 9 C42 19 49 26 49 37 C49 47 41.5 54 32 54 C22.5 54 15 47 15 37 C15 29 20 23 24 19 C24 25 27 27 29 27 C27 20 30 14 34 9 Z"
              fill="url(#clay-amber)"
            />
            <path
              d="M32 31 C36 35 39 39 39 43 C39 47 36 50 32 50 C28 50 25 47 25 43 C25 39 28 35 32 31 Z"
              fill="#FFF4CC"
            />
          </g>
        )}

        {icon === 'streak_7' && (
          <g>
            <path
              d="M32 10 L38.5 23.5 L53.5 25.5 L42.5 36 L45.2 51 L32 43.8 L18.8 51 L21.5 36 L10.5 25.5 L25.5 23.5 Z"
              fill="url(#clay-amber)"
              stroke="url(#clay-amber)"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="31" r="6" fill="#FFF7D6" fillOpacity="0.7" />
          </g>
        )}

        {icon === 'quiz_master' && (
          <g>
            <circle cx="32" cy="27" r="16" fill="url(#clay-amber)" />
            <rect x="24" y="42" width="16" height="8" rx="4" fill="url(#clay-navy)" />
            <rect x="27" y="50" width="10" height="4" rx="2" fill="url(#clay-lavender)" />
            <path
              d="M27 27 L31 31 L38 23"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {icon === 'stories_60s' && (
          <g>
            <circle cx="32" cy="34" r="19" fill="url(#clay-lavender)" />
            <circle cx="32" cy="34" r="13" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="27" y="9" width="10" height="6" rx="3" fill="url(#clay-amber)" />
            <path
              d="M32 26 V34 L38 38"
              fill="none"
              stroke="#2B2F4C"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {icon === 'curious_saver' && (
          <g>
            <path
              d="M17 14 C17 11 19.5 9 22.5 9 H41.5 C44.5 9 47 11 47 14 V53 L32 43.5 L17 53 Z"
              fill="url(#clay-peach)"
            />
            <circle cx="32" cy="26" r="6" fill="url(#clay-amber)" />
          </g>
        )}
      </svg>
    </span>
  );
}
