/**
 * Word-level diff between the generated script and the final version, used to
 * summarize the user's corrections before asking Claude to infer style rules.
 */
export type DiffOp = { type: "equal" | "insert" | "delete"; text: string };

function words(text: string): string[] {
  return text.split(/(\s+)/).filter((w) => w.length > 0);
}

export function diffWords(before: string, after: string): DiffOp[] {
  const a = words(before);
  const b = words(after);
  // LCS on tokens (bounded to keep it cheap on long scripts)
  const n = Math.min(a.length, 4000);
  const m = Math.min(b.length, 4000);
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const ops: DiffOp[] = [];
  const push = (type: DiffOp["type"], text: string) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.text += text;
    else ops.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("equal", a[i]!);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      push("delete", a[i]!);
      i++;
    } else {
      push("insert", b[j]!);
      j++;
    }
  }
  while (i < n) push("delete", a[i++]!);
  while (j < m) push("insert", b[j++]!);
  return ops;
}

export function diffStats(ops: DiffOp[]) {
  const count = (t: DiffOp["type"]) =>
    ops.filter((o) => o.type === t).reduce((s, o) => s + o.text.split(/\s+/).filter(Boolean).length, 0);
  const equal = count("equal");
  const inserted = count("insert");
  const deleted = count("delete");
  return { equal, inserted, deleted, changeRatio: (inserted + deleted) / Math.max(1, equal + deleted) };
}

/** Compact textual diff: [-removed-]{+added+}, unchanged spans shortened. */
export function compactDiff(ops: DiffOp[], context = 8): string {
  return ops
    .map((o) => {
      if (o.type === "insert") return `{+${o.text.trim()}+} `;
      if (o.type === "delete") return `[-${o.text.trim()}-] `;
      const w = o.text.split(/\s+/).filter(Boolean);
      if (w.length <= context * 2) return `${w.join(" ")} `;
      return `${w.slice(0, context).join(" ")} … ${w.slice(-context).join(" ")} `;
    })
    .join("")
    .trim();
}
