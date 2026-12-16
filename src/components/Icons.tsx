import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

/** 统一的 Lucide 线性图标（24 网格，描边 1.8） */
function base({ size = 22, ...rest }: P, children: React.ReactNode, fill = false) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconHome = (p: P) =>
  base(p, <><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" /><path d="M9.5 20.5v-6h5v6" /></>)

export const IconNewspaper = (p: P) =>
  base(p, <><path d="M4.5 5.5h12a1 1 0 0 1 1 1V19h-11a2 2 0 0 1-2-2V6.5a1 1 0 0 1 1-1Z" /><path d="M17.5 9h1.5a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2" /><path d="M7 9h7M7 12.5h7M7 16h4" /></>)

export const IconBot = (p: P) =>
  base(p, <><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5" /><circle cx="12" cy="4" r="1" fill="currentColor" /></>)

export const IconCap = (p: P) =>
  base(p, <><path d="m12 4.5 9.5 4.2a.4.4 0 0 1 0 .73L12 13.5 2.5 9.43a.4.4 0 0 1 0-.73Z" /><path d="M6.5 11.2v4.8c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.8" /><path d="M21.5 9v5.5" /></>)

export const IconUser = (p: P) =>
  base(p, <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c.8-3.4 3.6-5.2 7-5.2s6.2 1.8 7 5.2" /></>)

export const IconCalendar = (p: P) =>
  base(p, <><rect x="4" y="5.5" width="16" height="15" rx="3" /><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" /></>)

export const IconPlus = (p: P) => base(p, <><path d="M12 5v14M5 12h14" /></>)

export const IconChevronLeft = (p: P) => base(p, <path d="m14.5 6-6 6 6 6" />)
export const IconChevronRight = (p: P) => base(p, <path d="m9.5 6 6 6-6 6" />)
export const IconChevronRightSm = (p: P) => base({ size: 16, ...p }, <path d="m9.5 6 6 6-6 6" />)
export const IconChevronDown = (p: P) => base(p, <path d="m6 9.5 6 6 6-6" />)
export const IconArrowUp = (p: P) => base(p, <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />)
export const IconArrowDown = (p: P) => base(p, <path d="M12 5v14M5.5 12.5 12 19l6.5-6.5" />)

export const IconX = (p: P) => base(p, <path d="M6 6l12 12M18 6 6 18" />)
export const IconCheck = (p: P) => base({ strokeWidth: 2.4, ...p }, <path d="m5 12.5 4.5 4.5L19 7" />)

export const IconClock = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2.5" /></>)
export const IconHistory = (p: P) => base(p, <><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 8.5" /><path d="M4.5 4.5v4h4M12 8v4.5l3 1.8" /></>)

export const IconStar = (p: P) => base(p, <path d="m12 4 2.35 4.9 5.35.72-3.93 3.77.98 5.31L12 16.1l-4.75 2.6.98-5.31L4.3 9.62l5.35-.72Z" />)
export const IconStarFill = (p: P) => base(p, <path d="m12 4 2.35 4.9 5.35.72-3.93 3.77.98 5.31L12 16.1l-4.75 2.6.98-5.31L4.3 9.62l5.35-.72Z" />, true)
export const IconBookmark = (p: P) => base(p, <path d="M6.5 4.5h11a1 1 0 0 1 1 1V20l-6.5-3.5L5.5 20V5.5a1 1 0 0 1 1-1Z" />)
export const IconBookmarkFill = (p: P) => base(p, <path d="M6.5 4.5h11a1 1 0 0 1 1 1V20l-6.5-3.5L5.5 20V5.5a1 1 0 0 1 1-1Z" />, true)

export const IconBell = (p: P) => base(p, <><path d="M18 10a6 6 0 1 0-12 0c0 4-1.8 5.4-1.8 5.4h15.6S18 14 18 10Z" /><path d="M10.3 18.8a1.8 1.8 0 0 0 3.4 0" /></>)
export const IconSearch = (p: P) => base(p, <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>)
export const IconTrash = (p: P) => base(p, <><path d="M5 7h14M10 4.5h4M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" /><path d="M10 11v5.5M14 11v5.5" /></>)
export const IconRefresh = (p: P) => base(p, <><path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v4.5h-4.5" /></>)
export const IconLink = (p: P) => base(p, <><path d="M14 5h5v5M19 5l-8 8" /><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" /></>)
export const IconExternal = (p: P) => base(p, <><path d="M14 5h5v5M19 5l-8 8" /><path d="M19 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4.5" /></>)
export const IconInfo = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.4" fill="currentColor" stroke="currentColor" /></>)
export const IconFlag = (p: P) => base(p, <><path d="M6 21V4M6 4.5c4-2 8 2 12 0v8c-4 2-8-2-12 0" /></>)
export const IconBook = (p: P) => base(p, <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21Z" /><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" /></>)
export const IconTarget = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>)
export const IconSparkle = (p: P) => base(p, <><path d="M12 4.5 13.8 10l5.7 1.8-5.7 1.8L12 19.5l-1.8-5.9-5.7-1.8L10.2 10Z" /><path d="M19 3.5v3M17.5 5h3" /></>)
export const IconList = (p: P) => base(p, <><path d="M9 6.5h11M9 12h11M9 17.5h11" /><circle cx="5" cy="6.5" r="0.6" fill="currentColor" stroke="currentColor" /><circle cx="5" cy="12" r="0.6" fill="currentColor" stroke="currentColor" /><circle cx="5" cy="17.5" r="0.6" fill="currentColor" stroke="currentColor" /></>)
export const IconEyeOff = (p: P) => base(p, <><path d="M3 3l18 18" /><path d="M10.6 5.2A10.9 10.9 0 0 1 12 5.1c5.2 0 9 4.6 9.9 6.4a15.5 15.5 0 0 1-3 3.9M6.6 6.6C4.6 8 3.2 9.9 2.1 11.5c.9 1.8 4.7 6.4 9.9 6.4 1.6 0 3-.4 4.3-1.1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>)
export const IconCompare = (p: P) => base(p, <><path d="M7 4 3.5 7.5 7 11M3.5 7.5H15" /><path d="m17 13 3.5 3.5L17 20M20.5 16.5H9" /></>)
export const IconMoon = (p: P) => base(p, <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />)
export const IconSun = (p: P) => base(p, <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>)
export const IconSettings = (p: P) => base(p, <><path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h10M18 17h2" /><circle cx="16" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="16" cy="17" r="2" /></>)
export const IconLayout = (p: P) => base(p, <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>)
export const IconShield = (p: P) => base(p, <><path d="M12 3 5 6v5.5c0 4.4 3 7.6 7 9.5 4-1.9 7-5.1 7-9.5V6Z" /><path d="m9 12 2 2 4-4.5" /></>)
export const IconKey = (p: P) => base(p, <><circle cx="8" cy="15.5" r="4" /><path d="m11 12.5 9-9M17 6.5l2.5 2.5M14 9.5l2 2" /></>)
export const IconDatabase = (p: P) => base(p, <><ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" /><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13" /><path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" /></>)
export const IconWifiOff = (p: P) => base(p, <><path d="m2 2 20 20" /><path d="M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.3M15 10.7a10 10 0 0 1 4 2.3M2 8.8A15 15 0 0 1 7.3 6M12 7.5c3.2 0 6.2 1 8.7 2.8" /><circle cx="12" cy="19.5" r="0.6" fill="currentColor" stroke="currentColor" /></>)
export const IconGitBranch = (p: P) => base(p, <><circle cx="6" cy="5.5" r="2" /><circle cx="6" cy="18.5" r="2" /><circle cx="18" cy="8" r="2" /><path d="M6 7.5v9M18 10a6 6 0 0 1-6 6h-2" /></>)
export const IconThumbsDown = (p: P) => base(p, <><path d="M17 4.5v10h3.5a1 1 0 0 0 1-1V5.5a1 1 0 0 0-1-1Z" /><path d="M17 14.5 13 21a2 2 0 0 1-2-2v-4H5.2a1.8 1.8 0 0 1-1.8-2.1l1-6A1.8 1.8 0 0 1 6.2 5.5H17" /></>)
export const IconSliders = (p: P) => base(p, <><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="15" cy="17" r="2" /></>)
export const IconCopy = (p: P) => base(p, <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" /></>)
export const IconTrending = (p: P) => base(p, <><path d="m3 16 6-6 4 4 8-8" /><path d="M15 6h6v6" /></>)
