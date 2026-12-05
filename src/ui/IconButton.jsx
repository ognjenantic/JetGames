/** Ikonica-dugme kao u IDE toolbar-u (ActionButton): bez okvira, providna siva pozadina na hover. */
export default function IconButton({ label, className = '', children, ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`grid size-9 cursor-pointer place-items-center rounded-lg text-fg-muted transition-colors duration-100 outline-none hover:bg-white/[0.09] hover:text-fg focus-visible:ring-2 focus-visible:ring-primary active:bg-white/[0.15] ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
