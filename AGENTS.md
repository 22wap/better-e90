# e90-cockpit

Écran de bord pour une BMW 318d E90 (2009), avec une voiture simulée pour le mettre au point.

Cinq parties, dans un seul sens de dépendance :

- `packages/protocol` : le contrat. Signaux que la voiture donne, commandes qu'elle accepte, messages. Aucune dépendance.
- `apps/simulator` : la fausse voiture (`engine/`) et le faux poste Android (`headunit/`), servis par Bun, avec leur panneau de réglage (`web/`). Dépend du protocole seulement.
- `apps/screen` : l'écran 1920 × 720 (Vue, three.js). Dépend du protocole seulement. Il n'importe jamais rien du simulateur et ignore qu'il existe : le vrai boîtier parlera le même protocole sur `/car`.
- `apps/assistant` : le relais de l'assistant vocal (port 4200). Seul à tenir la clé OpenAI, qu'il ne donne jamais à la page. Clé dans `OPENAI_API_KEY`, ou dans le fichier `OPENAI_API_KEY_FILE` (par défaut `~/.config/e90-cockpit/openai.env`) ; sans clé, l'écran le dit. Réglages facultatifs : `ASSISTANT_PORT`, `ASSISTANT_MODEL`, `ASSISTANT_TRANSCRIPTION_MODEL` (plusieurs, du meilleur au dernier recours, séparés par des virgules), `ASSISTANT_VOICE`, `ASSISTANT_HOSTS` (autres noms de la machine). Contrat dans `packages/protocol/src/assistant.ts`.
- `apps/mirror` : le miroir des zones de danger, sur un serveur à soi (port 4400, facultatif). Il réunit `scripts/danger-zones/` et `apps/screen/src/danger/file.ts`, qui tient le format et la règle entre deux fichiers. Tout ce que son image contient est nommé dans `Dockerfile.dockerignore`. Mode d'emploi dans le README.

Règles :

- Un domaine de la voiture = un fichier dans `signals/`, un dans `engine/systems/` et, pour ce que l'écran en montre, un dans `screen/src/car/domains/`.
- Un signal à `null` veut dire « la voiture ne le donne pas en ce moment ». L'écran doit toujours savoir l'afficher.
- Chaque message réveille l'écran : les nombres partent ensemble, dix fois par seconde au plus, arrondis à leur `step` ; portes, boutons et témoins partent tout de suite (`messages.ts`). Le vrai boîtier fera pareil.
- Un scénario dit dans `expects` ce qu'on doit voir : les tests le vérifient.
- Jamais de commande qui touche aux clés, à l'antidémarrage, au codage ou au flash.
- Code et commentaires en anglais, textes affichés en français.

Commandes : `bun run dev`, `bun run check`, `bun run test`. Une fois par machine : `bun run scripts/fetch-map.ts` (carte d'Île-de-France hors ligne, 121 Mo) et `bun run scripts/build-routes.ts` (calcul d'itinéraire sans réseau, 600 Mo dans `data/routing/`, servi par `bun run dev` sur le port 4300). `bun run scripts/fetch-addresses.ts` : recherche d'adresses et de lieux sans réseau (16 Mo, 2 à 5 minutes ; à refaire après un changement de `navigation/engines/onboard/{text,format}.ts` ; sa justesse se mesure avec `scripts/bench-addresses.ts`). `bun run scripts/fetch-dictation.ts` : dictée à bord (41 Mo). Après la carte : `bun run scripts/fetch-danger-zones.ts [fichier Lufop]` (zones de danger ; sans fichier, les radars publiés par l'État).

## L'écran (`apps/screen/src`)

- `car/` et `device/` : les composables, seule façon de parler à la voiture (`/car`) et au poste Android (`/device` : position, musique, Bluetooth, Wi-Fi, affichage). `link/` : la liaison.
- `car/reading.ts` : accès par clé à n'importe quel signal, pour les vues où le conducteur choisit la mesure. Ailleurs, un composable par fonction.
- `Start.vue` : la racine, avec le logo et rien d'autre, car chaque import y retarde la première image. Le reste (`App.vue`) se charge derrière.
- `stage/` : décide ce qu'on voit (garé, arrêté en route, en train de rouler, choix d'une destination, application) et fait glisser voiture et carte ensemble. Tout placement vit dans `layouts.ts`. L'écran reste noir (`phase` à `off`) tant que le contact n'est pas mis : la règle est dans `lighting.ts`. Dans le noir, tout se prépare, puis plus rien ne tourne.
- `map/`, `navigation/`, `scene/` : la carte et ses boutons, l'itinéraire, la voiture 3D. `plan/` : le panneau pour choisir où aller, à l'arrêt seulement.
- `danger/` : les zones de danger, sur la carte et en alerte. En mode `zones`, rien ne doit laisser deviner où est l'appareil. Une mise à jour prise au miroir (`update.ts`, seulement si l'écran est construit avec `VITE_MIRROR`) est vérifiée, gardée dans IndexedDB, puis utilisée ; le fichier livré reprend la main dès qu'il est plus récent.
- `parking/` : ce qu'il y a autour de la voiture, à basse vitesse : caméra, capteurs, bips. Quand ça s'affiche se décide dans `stage/manoeuvre.ts` ; la phase `parking` passe devant tout, animation de démarrage comprise, et ce qu'elle cache ne tourne plus (`homeSeen`).
- `actions/` : ce que font les boutons du volant et de la console (`use-actions.ts`), et la liste des endroits précis où ils mènent (`targets.ts`), que l’assistant lit aussi.
- `assistant/` : l'assistant vocal. Ce qu'il sait faire est dans `tools.ts` ; il lit la voiture et ne la commande jamais. `connection.ts` choisit qui écoute : le relais, ou `onboard/` sans réseau (TinyASR dans un worker, puis une grammaire écrite à la main ; toute nouvelle fonction de `tools.ts` y demande sa phrase dans `grammar.ts`).
- `home/` : l'accueil et la barre d'icônes. `apps/` : les applications plein écran. `notifications/`, `preferences/`.
- `spotify/` : un plus facultatif, lu par le réseau (la suite, les playlists), jamais nécessaire : le son, le titre et les commandes viennent toujours du poste.
- `bench/` (à côté de `src/`) : `bun run bench` mesure ce que l'écran coûte, `bench/trial/` est la mesure à lancer sur le vrai poste (`?essai`), chargée seulement là. Trajet à réenregistrer quand le protocole change : `bench/trial/record.ts`.
- L'écran fait toujours 1920 × 720 : aucune mise en page adaptative.
