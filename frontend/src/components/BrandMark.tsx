export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" rx="3" stroke="#F4F4F4" strokeWidth="1.5" />
        <path d="M7 16V8H17V10.5H10V11.8H16V14.2H10V16H7Z" fill="#F4F4F4" opacity="0.18" />
        <path d="M7 8H17M7 12H14M7 16H17" stroke="#F4F4F4" strokeWidth="1.6" strokeLinecap="square" />
        <rect x="15.5" y="10.7" width="2" height="2.6" fill="#34D399" />
      </svg>
      {!compact && (
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F4]">
          StayDesk
        </span>
      )}
    </div>
  );
}
