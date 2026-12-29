# e90-cockpit

Écran de bord pour une BMW 318d E90 (2009), avec une voiture simulée pour le mettre au point.

Trois parties, dans un seul sens de dépendance :

- `packages/protocol` : le contrat. Signaux que la voiture donne, commandes qu'elle accepte, messages. Aucune dépendance.
- `apps/simulator` : la fausse voiture (`engine/`) et le faux poste Android (`headunit/`), servis par Bun, avec leur panneau de réglage (`web/`). Dépend du protocole seulement.
- `apps/screen` : l'écran 1920 × 720 (Vue, three.js). Dépend du protocole seulement. Il n'importe jamais rien du simulateur et ignore qu'il existe : le vrai boîtier parlera le même protocole sur `/car`.
- `apps/assistant` : le relais de l'assistant vocal (port 4200). Seul à tenir la clé OpenAI, qu'il ne donne jamais à la page. Clé dans `OPENAI_API_KEY`, ou dans le fichier `OPENAI_API_KEY_FILE` (par défaut `~/.config/e90-cockpit/openai.env`) ; sans clé, l'écran le dit. Réglages facultatifs : `ASSISTANT_PORT`, `ASSISTANT_MODEL`, `ASSISTANT_TRANSCRIPTION_MODEL`, `ASSISTANT_VOICE`, `ASSISTANT_HOSTS` (autres noms de la machine). Contrat dans `packages/protocol/src/assistant.ts`.

Règles :

- Un domaine de la voiture = un fichier dans `signals/`, un dans `engine/systems/`, un dans `screen/src/car/domains/`.
- Un signal à `null` veut dire « la voiture ne le donne pas en ce moment ». L'écran doit toujours savoir l'afficher.
- Jamais de commande qui touche aux clés, à l'antidémarrage, au codage ou au flash.
- Code et commentaires en anglais, textes affichés en français.

Commandes : `bun run dev`, `bun run check`, `bun run test`. Une fois par machine : `bun run scripts/fetch-map.ts` (carte d'Île-de-France hors ligne, 121 Mo) et `bun run scripts/build-routes.ts` (calcul d'itinéraire sans réseau, 600 Mo dans `data/routing/`, servi par `bun run dev` sur le port 4300). `bun run scripts/fetch-addresses.ts` : recherche d'adresses et de lieux sans réseau (16 Mo, 2 à 5 minutes ; à refaire après un changement de `navigation/engines/onboard/{text,format}.ts` ; sa justesse se mesure avec `scripts/bench-addresses.ts`). Après la carte : `bun run scripts/fetch-danger-zones.ts [fichier Lufop]` (zones de danger ; sans fichier, les radars publiés par l'État).

## L'écran (`apps/screen/src`)

- `car/` et `device/` : les composables, seule façon de parler à la voiture (`/car`) et au poste Android (`/device` : position, musique, Bluetooth, Wi-Fi, affichage). `link/` : la liaison.
- `car/reading.ts` : accès par clé à n'importe quel signal, pour les vues où le conducteur choisit la mesure. Ailleurs, un composable par fonction.
- `stage/` : décide ce qu'on voit (garé, arrêté en route, en train de rouler, choix d'une destination, application) et fait glisser voiture et carte ensemble. Tout placement vit dans `layouts.ts`.
- `map/`, `navigation/`, `scene/` : la carte et ses boutons, l'itinéraire, la voiture 3D. `plan/` : le panneau pour choisir où aller, à l'arrêt seulement.
- `danger/` : les zones de danger, sur la carte et en alerte. En mode `zones`, rien ne doit laisser deviner où est l'appareil.
- `actions/` : ce que font les boutons du volant et de la console (`use-actions.ts`), et la liste des endroits précis où ils mènent (`targets.ts`), que l’assistant lit aussi.
- `assistant/` : l'assistant vocal. Ce qu'il sait faire est dans `tools.ts` ; il lit la voiture et ne la commande jamais.
- `home/` : l'accueil et la barre d'icônes. `apps/` : les applications plein écran. `notifications/`, `preferences/`.
- `spotify/` : un plus facultatif, lu par le réseau (la suite, les playlists), jamais nécessaire : le son, le titre et les commandes viennent toujours du poste.
- L'écran fait toujours 1920 × 720 : aucune mise en page adaptative.
