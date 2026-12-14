export const Icon = ({ name, className = '' }: { name: string; className?: string }) => (
  <span className="fluent-icons-enabled" aria-hidden="true">
    <span className={`fabric-icon ms-Icon--${name} ${className}`} />
  </span>
)
