/**
 * Line icons for the next look (version 3.2), drawn as in the approved model: thin, rounded, never emojis.
 * Kept apart from the older icon set so the doctor and admin screens do not change.
 */
const PATHS = {
  gift: (
    <>
      <path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20" />
      <path d="M12 7.5C10 3 6.5 4 7.5 6s4.5 1.500 4.500 1.500S15.500 8 16.500 6 14 3 12 7.500z" />
    </>
  ),
  flame: <path d="M12 3.500c1 4 5.500 5 5.500 10a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2.500-4.500 0 2 1 3 2 3 1.500-2 0-5 1-8.500z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <circle cx="12" cy="12" r="4.500" />
      <circle cx="12" cy="12" r=".8" />
    </>
  ),
  file: <path d="M7 3.500h7l4 4V20.500H7zM14 3.500v4h4M10 12.500h5M10 16h5" />,
  bin: <path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10 10.500v6M14 10.500v6" />,
  lock: (
    <>
      <rect x="5.500" y="10.500" width="13" height="9.500" rx="2.500" />
      <path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" />
    </>
  ),
  shield: <path d="M12 3.500l7 3v5c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9v-5zM9 12l2 2 4-4" />,
  mic: <path d="M9 5.500a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM6 11.500a6 6 0 0 0 12 0M12 17.500V21" />,
  text: <path d="M3 18l4.500-12L12 18M4.700 14h5.600M14 18l3-8 3 8M15 15.500h4" />,
  back: <path d="M15 6l-6 6 6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chev: <path d="M9 6l6 6-6 6" />,
  phone: <path d="M6.600 3.500l2.600.4 1 3.200-1.800 1.500a11 11 0 0 0 5.100 5.100l1.500-1.800 3.200 1c.3.9.4 1.800.4 2.600a2 2 0 0 1-2 2C10.200 17.500 3.500 10.800 3.500 5.500a2 2 0 0 1 3.100-2z" />,
  chat: <path d="M12 4c4.7 0 8.5 3.2 8.5 7.2s-3.8 7.2-8.5 7.2c-.9 0-1.8-.1-2.6-.3L5 20l1-3.500c-1.500-1.300-2.500-3.200-2.500-5.300C3.500 7.200 7.300 4 12 4z" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 8v5M12 16v.5" />
    </>
  ),
  cal: (
    <>
      <rect x="4" y="5.500" width="16" height="14" rx="3" />
      <path d="M4 10h16M8.500 3.500v4M15.500 3.500v4" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  chart: <path d="M4 19h16M5 15l4-5 4 3 6-8" />,
  heart: <path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z" />,
  cam: (
    <>
      <rect x="3.500" y="7" width="17" height="12" rx="3" />
      <circle cx="12" cy="13" r="3.200" />
      <path d="M9 7l1.200-2.500h3.600L15 7" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.600" />
      <path d="M5 20c.6-3.800 3.400-6 7-6s6.400 2.200 7 6z" />
    </>
  ),
  sound: <path d="M4 10v4h3.500L12 18V6L7.500 10zM15.500 9c1.300 1.600 1.300 4.400 0 6M18 6.500c2.600 3 2.600 8 0 11" />,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  play: <path d="M8 5.500v13l11-6.500z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 7.500V12l3 2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3" />
      <circle cx="17" cy="10" r="2.300" />
      <path d="M3.500 19c.5-3 2.700-5 5.500-5s5 2 5.500 5M15 14.500c2.600 0 4.600 1.500 5.200 4.500" />
    </>
  ),
  list: <path d="M8.500 7h11M8.500 12h11M8.500 17h11M4.500 7h.5M4.500 12h.5M4.500 17h.5" />,
  video: (
    <>
      <rect x="3.500" y="7" width="12" height="10" rx="2.500" />
      <path d="M15.500 11l5-3v8l-5-3z" />
    </>
  ),
  lens: (
    <>
      <circle cx="11" cy="13" r="6" />
      <circle cx="11" cy="13" r="2" />
      <path d="M19 3v4M17 5h4" />
    </>
  ),
  bulb: <path d="M9.500 17.500h5M10.500 20.500h3M12 3.500a5.500 5.500 0 0 0-3.300 9.900c.5.4.8 1 .8 1.600v.5h5V15c0-.6.3-1.200.8-1.600A5.500 5.500 0 0 0 12 3.500z" />,
  pin: (
    <>
      <path d="M12 21s6.500-6 6.500-11.200a6.500 6.500 0 0 0-13 0C5.500 15 12 21 12 21z" />
      <circle cx="12" cy="9.800" r="2.300" />
    </>
  ),
  go: <path d="M4 11.500l16-7-7 16-2-7z" />,
  place: (
    <>
      <path d="M4.500 3.500v17h16" />
      <rect x="8.500" y="8" width="5" height="10.500" rx="1.300" transform="rotate(-14 11 13)" />
    </>
  ),
  level: (
    <>
      <path d="M3.500 12h5.500M15 12h5.500" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  height: <path d="M12 4v16M8.500 7.500L12 4l3.500 3.500M8.500 16.500L12 20l3.500-3.500" />,
  book: <path d="M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13" />,
  logout: <path d="M10 5H6v14h4M14 8l4 4-4 4M18 12H9.500" />,
  no: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M6 6l12 12" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.800" />
      <path d="M12 3.500v2M12 18.500v2M3.500 12h2M18.500 12h2M6 6l1.400 1.400M16.600 16.600L18 18M6 18l1.400-1.400M16.600 7.400L18 6" />
    </>
  ),
  moon: <path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  male: (
    <>
      <circle cx="10" cy="14" r="5.500" />
      <path d="M14 10l6-6M15 4h5v5" />
    </>
  ),
  female: (
    <>
      <circle cx="12" cy="9" r="5.500" />
      <path d="M12 14.500V21M8.500 18h7" />
    </>
  ),
  bell: <path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0" />,
  pin: (
    <>
      <path d="M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11z" />
      <circle cx="12" cy="10" r="2.300" />
    </>
  ),
  bag: <path d="M5.500 8.500h13l1 12h-15zM9 8.500V7a3 3 0 0 1 6 0v1.500" />,
  /** The iPhone's own Share and Add to Home Screen signs. */
  share: <path d="M12 15V3.500M8 7l4-3.500L16 7M7 11H5.500v9.500h13V11H17" />,
  addbox: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.500v7M8.500 12h7" />
    </>
  ),
  wave: <path d="M5 10v4M9 7v10M13 9.500v5M17 6v12M21 10.500v3" />,
  pen: <path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM14 7l3 3" />,
  pause: <path d="M9 6v12M15 6v12" />,
  send: <path d="M12 19V5M6 11l6-6 6 6" />,
  dot: <circle cx="12" cy="12" r="3" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  bag: <path d="M5.5 8.5h13l1 11.500h-15zM9 10.500V7a3 3 0 0 1 6 0v3.500" />,
  box: <path d="M12 3.500l8 4v9l-8 4-8-4v-9zM4 7.500l8 4 8-4M12 11.500v9" />,
} as const;

export type NIcoName = keyof typeof PATHS;

export function NIco({ name, size, className = "" }: { name: NIcoName; size?: number; className?: string }) {
  return (
    <svg className={`nx-ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
      {PATHS[name]}
    </svg>
  );
}
