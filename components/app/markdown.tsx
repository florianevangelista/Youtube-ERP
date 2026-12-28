/** Minimal markdown renderer (headings, lists, bold, italics) for reports. */
function inline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("_") && p.endsWith("_") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
}

export function Markdown({ source, highlight = [] }: { source: string; highlight?: string[] }) {
  const blocks = source.split(/\n\s*\n/);
  const mark = (s: string): React.ReactNode[] => {
    if (highlight.length === 0) return inline(s);
    const re = new RegExp(`(${highlight.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
    return s.split(re).flatMap<React.ReactNode>((seg, i) =>
      highlight.includes(seg) ? [<mark key={`m${i}`} className="bg-danger-soft text-danger underline decoration-dotted" title="Nombre non vérifié dans les données">{seg}</mark>] : inline(seg),
    );
  };
  return (
    <div className="prose-report">
      {blocks.map((b, i) => {
        const t = b.trim();
        if (t.startsWith("# ")) return <h1 key={i}>{mark(t.slice(2))}</h1>;
        if (t.startsWith("## ")) return <h2 key={i}>{mark(t.slice(3))}</h2>;
        if (t.split("\n").every((l) => l.trim().startsWith("- "))) {
          return (
            <ul key={i}>
              {t.split("\n").map((l, j) => (
                <li key={j}>{mark(l.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{mark(t)}</p>;
      })}
    </div>
  );
}
