import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { localLoginDefaults } from "@/core/auth/local-login";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const local = await localLoginDefaults();
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Studio multi-marques</CardTitle>
          <CardDescription>
            {local
              ? "Compte local prérempli : cliquez sur « Se connecter »."
              : "Connectez-vous avec le compte créé par « npm run user:create »."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm next={next ?? "/"} defaults={local} />
          <Link href="/confidentialite" className="mt-4 block text-center text-xs text-muted-foreground underline">Politique de confidentialité</Link>
        </CardContent>
      </Card>
    </main>
  );
}
