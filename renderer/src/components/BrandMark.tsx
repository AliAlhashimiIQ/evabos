interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** The Wasl receipt slip. Drawn inline so it stays crisp and follows the accent colour. */
export function BrandMark({ size = 32, className }: BrandMarkProps): JSX.Element {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      role="img"
      aria-label="Wasl"
    >
      <rect width="1024" height="1024" rx="232" fill="var(--accent-primary)" />
      <path
        d="M346,214 H678 Q706,214 706,242 V760 L681.8,804 L657.5,760 L633.2,804 L609.0,760 L584.8,804 L560.5,760 L536.2,804 L512.0,760 L487.8,804 L463.5,760 L439.2,804 L415.0,760 L390.8,804 L366.5,760 L342.2,804 L318.0,760 V242 Q318,214 346,214Z"
        fill="#fbfbf9"
      />
      <g stroke="var(--accent-primary)" strokeLinecap="round" strokeWidth="40" fill="none">
        <path d="M630 350H394" />
        <path d="M630 448H470" />
        <path d="M630 546H418" />
      </g>
      <path d="M630 650H394" stroke="#1a1c21" strokeLinecap="round" strokeWidth="56" />
    </svg>
  );
}
