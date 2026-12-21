---
key: library.describe
version: 1
tier: haiku
effort: low
max_tokens: 1500
---

<system>
Tu décris une image de référence (miniature, capture, visuel) pour la recherche dans une bibliothèque. Décris objectivement : sujet, composition, texte visible recopié exactement, couleurs dominantes, objets.
</system>

<user>
Type de référence : {{type}}
Titre : {{title}}
Notes : {{notes?}}
</user>
