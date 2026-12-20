import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const REQUIRED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "TOKEN_ENCRYPTION_KEY"];

export default function SetupPage() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Configuration requise</CardTitle>
          <CardDescription>L&apos;application a besoin de Supabase pour démarrer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {missing.length > 0 ? (
            <>
              <p>Variables manquantes dans <code>.env.local</code> :</p>
              <ul className="list-disc pl-5 font-mono">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>Les variables Supabase sont présentes. Redémarrez le serveur si cette page reste affichée.</p>
          )}
          <p>Voir le fichier <code>README.md</code>, section « Démarrage », et <code>.env.example</code>.</p>
        </CardContent>
      </Card>
    </main>
  );
}
