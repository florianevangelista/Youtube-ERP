"use client";

import { startTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Route error screen: says what happened and lets the user retry. */
export function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="mx-auto max-w-lg space-y-3 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Cette page n&apos;a pas pu s&apos;afficher</h1>
      <p className="text-sm text-muted-foreground">Réessayez dans un instant. Si le problème continue, vérifiez que la base de données est démarrée.</p>
      <Button
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Réessayer
      </Button>
      {error.digest && <p className="text-xs text-muted-foreground">Référence de l&apos;erreur : {error.digest}</p>}
    </div>
  );
}
