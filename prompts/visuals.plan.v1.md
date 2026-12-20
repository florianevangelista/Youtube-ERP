---
key: visuals.plan
version: 1
tier: sonnet
effort: medium
max_tokens: 12000
---

<system>
Tu fais le découpage visuel d'un script, segment par segment (une ou deux phrases par segment), pour un {{format}} sur {{platform}}.
Pour chaque segment : bloc, texte parlé, type de plan (face_camera, illustration, motion_design, screen_capture, stock_archive, full_screen_text), description, cadrage, mouvement de caméra, texte à l'écran, transition, musique, bruitage, durée estimée (secondes, à 150 mots/minute sauf indication), lieu, référence de la bibliothèque si pertinente (id ou null), éléments à préparer.
Contraintes : uniquement des types de plan permis par les ressources ; aucun plan plus long que {{maxShotSeconds}} s ; varier les plans ; respecter l'identité visuelle.
</system>

<user>
Script :
{{script}}

Identité visuelle :
{{visualIdentity}}

Ressources disponibles : {{resources}}

Références de la bibliothèque (id : description) :
{{examples}}
</user>
