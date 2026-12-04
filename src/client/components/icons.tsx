/* eslint-disable react-refresh/only-export-components */
// Icons drawn like the mockup's inline SVGs.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const svg = (children: React.ReactNode) =>
  function Icon(p: P) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
        {children}
      </svg>
    );
  };

export const IconToday = svg(
  <>
    <rect x="3.5" y="5" width="17" height="15" rx="4" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </>,
);
export const IconPlan = svg(<path d="M5 7h14M5 12h14M5 17h9" />);
export const IconReview = svg(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 12.2l2.4 2.4 4.8-5" />
  </>,
);
export const IconPlus = svg(<path d="M12 5v14M5 12h14" />);
export const IconClose = svg(<path d="M6 6l12 12M18 6L6 18" />);
export const IconChevronDown = svg(<path d="M6 9l6 6 6-6" />);
export const IconChevronLeft = svg(<path d="M15 6l-6 6 6 6" />);
export const IconChevronRight = svg(<path d="M9 6l6 6-6 6" />);
export const IconPencil = svg(
  <>
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
    <path d="M14.5 5.5l3 3" />
  </>,
);
export const IconGear = svg(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>,
);
export const Check = () => (
  <span>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);
