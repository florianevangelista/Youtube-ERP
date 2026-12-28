import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { ActionForm, Field, SubmitButton } from "@/components/app/action-form";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createBrandAction } from "../actions";

export const metadata: Metadata = { title: "Nouvelle marque" };

export default function NewBrandPage() {
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Nouvelle marque" description="Chaque marque a ses comptes, sa veille, sa bibliothèque et ses identités, cloisonnés des autres marques." />
      <Card>
        <CardContent className="pt-6">
          <ActionForm action={createBrandAction} className="space-y-4">
                <Field label="Nom" name="name"><Input name="name" required maxLength={80} /></Field>
                <Field label="Description de la niche" name="niche" help={<>Sert à juger l&apos;adéquation des sujets de la veille.</>}><Textarea name="niche" rows={4} placeholder="Ex. finances personnelles pour jeunes actifs : budget, épargne, premiers investissements." /></Field>
                <Field label="Langue" name="language"><Input name="language" defaultValue="fr" maxLength={5} className="w-24" /></Field>
                <SubmitButton pendingLabel="Création…">Créer la marque</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
