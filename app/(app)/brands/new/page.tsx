import { PageHeader } from "@/components/app/page-header";
import { ActionForm } from "@/components/app/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createBrandAction } from "../actions";

export default function NewBrandPage() {
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Nouvelle marque" description="Chaque marque a ses comptes, sa veille, sa bibliothèque et ses identités, cloisonnés des autres marques." />
      <Card>
        <CardContent className="pt-6">
          <ActionForm action={createBrandAction} className="space-y-4">
            {(pending) => (
              <>
                <div className="space-y-1">
                  <Label htmlFor="name">Nom</Label>
                  <Input id="name" name="name" required maxLength={80} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="niche">Description de la niche</Label>
                  <Textarea id="niche" name="niche" rows={4} placeholder="Ex. finances personnelles pour jeunes actifs : budget, épargne, premiers investissements." />
                  <p className="text-xs text-muted-foreground">Sert à juger l&apos;adéquation des sujets de la veille.</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="language">Langue</Label>
                  <Input id="language" name="language" defaultValue="fr" maxLength={5} className="w-24" />
                </div>
                <Button type="submit" disabled={pending}>{pending ? "Création…" : "Créer la marque"}</Button>
              </>
            )}
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
