/** The one brand wordmark: lowercase "statement studio", both words bold. Colour and size come from the caller. */
export default function BrandWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`whitespace-nowrap font-extrabold lowercase tracking-[-.03em] ${className}`} translate="no">
      statement studio
    </span>
  )
}
