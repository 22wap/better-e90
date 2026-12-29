# e90-cockpit

Écran de bord pour une BMW 318d E90 (2009), avec une voiture simulée pour le mettre au point.

Trois parties, dans un seul sens de dépendance :

- `packages/protocol` : le contrat. Signaux que la voiture donne, commandes qu'elle accepte, messages. Aucune dépendance.
- `apps/simulator` : la fausse voiture (serveur Bun) et son panneau de réglage (`web/`). Dépend du protocole seulement.
- `apps/screen` : l'écran 1920 × 720 (Vue, three.js). Dépend du protocole seulement. Il n'importe jamais rien du simulateur et ignore qu'il existe : le vrai boîtier parlera le même protocole sur `/car`.

Règles :

- Un domaine de la voiture = un fichier dans `signals/`, un dans `engine/systems/`, un dans `screen/src/car/domains/`.
- Un signal à `null` veut dire « la voiture ne le donne pas en ce moment ». L'écran doit toujours savoir l'afficher.
- Jamais de commande qui touche aux clés, à l'antidémarrage, au codage ou au flash.
- Code et commentaires en anglais, textes affichés en français.

Commandes : `bun run dev`, `bun run check`, `bun run test`.
