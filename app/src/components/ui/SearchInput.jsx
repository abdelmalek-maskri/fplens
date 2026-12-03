/**
 * A search box, on the same chassis as every other field on the site.
 *
 * Three pages each drew their own, two of them as a transparent input with a
 * bottom border and a 14px icon, which reads as a line of placeholder text
 * rather than as somewhere to type.
 *
 * type="search" rather than "text" so the browser offers its own clear
 * button, which saves building one.
 */
export default function SearchInput({
  value,
  onChange,
  label,
  placeholder = "Search...",
  className = "",
}) {
  return (
    <div className={`relative ${className}`}>
      <svg
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
        />
      </svg>
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field w-full pl-9"
      />
    </div>
  );
}
