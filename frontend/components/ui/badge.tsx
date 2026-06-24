type Tone = "slate" | "green" | "red" | "blue" | "amber";

const tones: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
  green: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  red:   "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  blue:  "bg-brand-100 text-brand-700 dark:bg-brand-600/20 dark:text-brand-400",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400",
};

export function Badge({
  children,
  tone = "slate",
  className = "",
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
