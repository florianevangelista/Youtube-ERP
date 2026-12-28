import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg space-y-3 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Page introuvable</h1>
      <p className="text-sm text-muted-foreground">Cet élément n&apos;existe pas ou a été supprimé.</p>
      <Link href="/" className="inline-flex min-h-11 items-center underline">Revenir à la vue d&apos;ensemble</Link>
    </div>
  );
}
