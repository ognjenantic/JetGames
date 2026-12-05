const VARIANTS = {
  primary:
    'bg-accent-gradient text-ink font-bold shadow-lg shadow-black/30 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl',
  ghost: 'border border-line bg-raised/70 text-fg backdrop-blur hover:-translate-y-0.5 hover:border-accent hover:text-accent',
}

export default function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`cursor-pointer rounded-2xl px-7 py-3 text-sm tracking-wider transition duration-200 ease-out-soft outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
