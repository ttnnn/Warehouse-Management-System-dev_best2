interface AgingTagProps {
  createdDate: string | null | undefined;
}

export function AgingTag({ createdDate }: AgingTagProps) {
  if (!createdDate) return null;
  const days = Math.floor((Date.now() - new Date(createdDate).getTime()) / 86400000);
  const cls =
    days >= 180 ? "border-red-500/40 bg-red-500/10 text-red-400"
    : days >= 90  ? "border-orange-400/40 bg-orange-400/10 text-orange-400"
    : days >= 30  ? "border-yellow-400/40 bg-yellow-400/10 text-yellow-400"
    : "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok)]";
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${cls}`}>
      {days} วัน
    </span>
  );
}
