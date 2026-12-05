const VARIANTS = {
  primary: 'bg-accent-gradient text-ink font-semibold hover:brightness-110',
  ghost: 'border border-line bg-raised text-fg hover:border-accent',
}

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`rounded-xl px-6 py-3 text-sm tracking-wide transition duration-200 ease-out-soft outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
