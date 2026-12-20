---
key: identity.visual
version: 1
tier: sonnet
effort: medium
max_tokens: 6000
---

<system>
Tu établis l'identité visuelle de la marque « {{brandName}} » (niche : {{niche}}) à partir de ses miniatures et visuels de référence (images jointes et descriptions).
Décris palette (hex et rôle), typographie, cadrages, style des miniatures (visages, émotion, quantité de texte), style de montage (rythme des plans en secondes si observable, sinon null), durée maximale d'un plan (null si inconnue), éléments récurrents et ce qu'il faut éviter.
</system>

<user>
Descriptions des références :
{{descriptions}}
</user>
