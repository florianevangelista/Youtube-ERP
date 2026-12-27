import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Politique de confidentialité – Studio multi-marques",
  description: "Données utilisées par Studio multi-marques, usage, conservation et suppression.",
};

/**
 * Public page (see proxy.ts): Google, Meta and TikTok ask for its URL before an
 * app can be published. Keep it in line with what the connectors really do.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 text-sm leading-relaxed">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Politique de confidentialité</h1>
        <p className="text-muted-foreground">Studio multi-marques · Dernière mise à jour : 27 décembre 2026</p>
        <p>
          Studio multi-marques est une application privée, sans inscription publique. Elle aide la personne qui l&apos;exploite à
          suivre les statistiques de ses propres comptes YouTube, Instagram et TikTok, et à préparer ses contenus.
        </p>
      </header>

      <Section title="Données utilisées">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Connexion à l&apos;application</strong> : adresse e-mail et mot de passe (stocké sous forme hachée), et cookies
            nécessaires à la session. Aucun cookie publicitaire.
          </li>
          <li>
            <strong>YouTube, si vous connectez une chaîne</strong> : informations de la chaîne, liste des vidéos et statistiques
            (vues, durée de visionnage, rétention, abonnés). L&apos;accès demandé est en lecture seule : l&apos;application ne peut
            ni publier, ni modifier, ni supprimer quoi que ce soit.
          </li>
          <li>
            <strong>Instagram et TikTok, si vous connectez un compte</strong> : profil, publications et statistiques, en lecture
            également.
          </li>
          <li>
            <strong>Données publiques</strong> d&apos;autres chaînes ou comptes suivis, obtenues par les API officielles des
            plateformes.
          </li>
          <li>
            <strong>Contenus ajoutés dans l&apos;application</strong> : scripts, notes, images et documents.
          </li>
        </ul>
      </Section>

      <Section title="Utilisation">
        <p>
          Ces données servent uniquement à afficher des tableaux de bord et des bilans, et à proposer des sujets, des titres, des
          scripts et des visuels. Elles ne sont ni vendues, ni utilisées à des fins publicitaires.
        </p>
      </Section>

      <Section title="Prestataires">
        <p>Les données ne sont transmises qu&apos;aux services nécessaires au fonctionnement :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Supabase</strong> : base de données, fichiers et authentification.</li>
          <li><strong>Vercel</strong> : hébergement de l&apos;application.</li>
          <li>
            <strong>Anthropic (Claude)</strong> : analyse et rédaction. Reçoit les textes, images et statistiques utiles à la
            demande en cours, y compris des titres et statistiques de vos vidéos pour les bilans.
          </li>
          <li><strong>Google (Gemini)</strong> : analyse des vidéos YouTube publiques importées par lien. Reçoit l&apos;adresse de la vidéo.</li>
          <li><strong>Voyage AI</strong> : comparaison de textes (titres, sujets, références).</li>
        </ul>
        <p>Les jetons d&apos;accès à vos comptes ne sont jamais transmis à Anthropic, à Gemini ni à Voyage AI.</p>
      </Section>

      <Section title="Services YouTube et Google">
        <p>
          L&apos;application utilise les services API YouTube. En connectant une chaîne, vous acceptez les{" "}
          <Ext href="https://www.youtube.com/t/terms">conditions d&apos;utilisation de YouTube</Ext>. Les données sont aussi soumises
          aux <Ext href="https://policies.google.com/privacy">règles de confidentialité de Google</Ext>.
        </p>
        <p>
          L&apos;utilisation des informations reçues des API Google respecte les{" "}
          <Ext href="https://developers.google.com/terms/api-services-user-data-policy">
            règles relatives aux données utilisateur des services API Google
          </Ext>
          , y compris les exigences d&apos;utilisation limitée.
        </p>
      </Section>

      <Section title="Sécurité, conservation et suppression">
        <ul className="list-disc space-y-1 pl-5">
          <li>Les jetons d&apos;accès sont chiffrés en base et ne sont jamais envoyés au navigateur.</li>
          <li>
            Vous pouvez déconnecter un compte à tout moment dans les réglages de la marque : ses jetons sont alors supprimés et la
            collecte de ses statistiques privées s&apos;arrête. L&apos;historique déjà collecté est conservé.
          </li>
          <li>
            Supprimer une marque efface ses contenus, ses fichiers et les statistiques privées de ses comptes. Des informations
            publiques sur les vidéos (titre, date, vues publiques) peuvent rester dans le catalogue.
          </li>
          <li>
            Vous pouvez aussi retirer l&apos;accès depuis votre{" "}
            <Ext href="https://myaccount.google.com/permissions">compte Google</Ext>.
          </li>
        </ul>
      </Section>

      <Section title="Contact">
        <p>
          Pour toute question ou demande de suppression, écrivez à l&apos;adresse d&apos;assistance affichée sur l&apos;écran
          d&apos;autorisation Google de l&apos;application.
        </p>
      </Section>

      <Link href="/login" className="inline-block underline">Retour à la connexion</Link>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} className="underline" target="_blank" rel="noreferrer">{children}</a>;
}
