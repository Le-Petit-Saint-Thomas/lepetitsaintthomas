# Refonte de l’outil de factures et d’inventaire — plan pour les agents

**Objectif :** permettre à David de préparer son inventaire, vérifier ses prix et exporter un fichier Excel complet avant le **10 octobre 2026**.

**Méthode :** refonte du métier et de l’interface dans le dépôt existant, en conservant les connexions utiles : Google, Gmail, Neon et stockage privé.

**Pour chaque agent :** recevoir ce brief commun et son lot, utiliser `superpowers:executing-plans`, travailler dans un worktree séparé et livrer un changement testable. Les agents ne déploient pas individuellement en production.

## 1. Spécification commune

### Parcours de David

Deux entrées principales :

- **Inventaire**, page d’accueil : compter, modifier un prix, ajouter ou retirer une ligne, exporter.
- **Mercuriale** : consulter les prix extraits, rechercher un produit, filtrer par fournisseur et unité, ouvrir la facture source.

Les documents importés et les réglages Gmail restent accessibles depuis une navigation secondaire. Aucun tableau de bord analytique ni file de rapprochement manuel.

### Règles métier

| Sujet | Décision |
|---|---|
| Documents admis | Factures d’achat de marchandises adressées au restaurant. |
| Documents exclus | Bons de livraison, commandes, devis, mercuriales fournisseurs, avoirs, cotisations et factures émises par le restaurant. |
| Documents indéterminés | Conservés avec leur motif, sans alimenter les prix. |
| Mercuriale | Automatique et en lecture seule ; original et historique accessibles. |
| Inventaire | Copie modifiable des références disponibles à sa création. Aucune quantité achetée ne devient une quantité en stock. |
| Corrections | Propres à l’inventaire concerné ; elles ne modifient pas la mercuriale. |
| Prix de l’inventaire | Figés lors du préremplissage. Les nouvelles factures ne les remplacent pas. |
| Unités | `kg`, `L`, `piece`. Une conversion non établie reste vide. |
| Export | Bloqué tant que des lignes sont incomplètes. Une quantité nulle signifie « non compté » ; zéro signifie « compté, stock vide ». |
| IA | DeepSeek V4.1 Flash via OpenCode Go. TypeSafe n’est pas obligatoire dans le fonctionnement de la V1. |
| Anciennes données | Aucun ancien produit, prix ou résultat d’extraction repris. Recalcul depuis les originaux. |

**Identité des produits :** aucune fusion entre fournisseurs. Une référence fournisseur utilisée pour deux désignations ou conditionnements différents reste séparée en variantes. C’est nécessaire pour les deux thés différents partageant le même code dans l’échantillon.

**Sélection du prix :** dernière facture à la date choisie, puis dernière ligne du document en cas d’égalité pour la même variante. Une dernière observation inexploitable reste « à compléter » ; aucun remplacement silencieux par un ancien prix.

**Inventaire complet :** chaque ligne conservée possède une quantité comptée ; chaque quantité positive possède une désignation, une unité et un prix HT valides. Un stock à zéro n’exige pas de prix. David peut retirer les articles absents de son inventaire.

**Hors V1 :** photo directe, codes-barres, rapprochement entre fournisseurs, suivi des mouvements de stock et calcul automatique des quantités restantes.

## 2. Architecture et contrats à figer

### Socle

- Garder `apps/mercurial`, Next.js, TypeScript, pnpm, Better Auth et le design system existant.
- Utiliser Neon/PostgreSQL avec des tables métier V2, sans ledger JSON mutable ni projections concurrentes.
- Conserver les comptes et connexions Gmail existants. Isoler les nouveaux checkpoints d’import : un message marqué « traité » dans la V1 doit pouvoir être repris en V2.
- Garder les originaux dans le stockage privé. Les nouveaux documents utilisent R2 ; les anciens originaux restent lisibles depuis leur emplacement existant.
- Employer de vraies transactions pour les imports, modifications d’inventaire et instantanés d’export. Remplacer l’adaptateur simulant les transactions par Prisma avec `@prisma/adapter-pg` dans le runtime Node. Vérifier le rollback en base et en préproduction. [Documentation Prisma](https://docs.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections)

Les migrations restent additives. Les anciennes tables sont conservées pour permettre un retour à l’ancienne application.

### Chaîne de traitement

**Gmail / PDF / archive locale → original privé → tâche durable → extraction → contrôles et calculs → mercuriale → copie dans l’inventaire.**

- Gmail synchronise quotidiennement à **03:00 UTC**, avec un bouton de synchronisation manuelle.
- L’historique initial et l’archive MBOX sont traités par une commande locale reprenable jusqu’à épuisement des tâches.
- La collecte Gmail et l’extraction sont séparées : une panne IA ne doit pas faire perdre un message.
- Déduplication par hash du PDF, puis par identité de facture. Deux versions contradictoires d’une même facture sont signalées, sans écrasement automatique.
- Un PDF peut contenir plusieurs factures ; une facture peut s’étendre sur plusieurs pages.

### Extraction et valorisation

**Extraction :**

- Adaptateur serveur OpenCode Go utilisant `deepseek-v4.1-flash`, sans raisonnement, avec réponse JSON validée.
- Conserver les champs imprimés, les références de page et les preuves textuelles séparément des valeurs calculées.
- Lire le texte natif en conservant les colonnes ; envoyer les pages en images pour les scans.
- Autoriser une seconde lecture visuelle ciblée quand des champs nécessaires manquent ou que les contrôles échouent. Une contradiction non résolue devient une valeur à compléter.
- Utiliser PDF.js/unpdf et `@napi-rs/canvas` pour le rendu dans Node ; qualifier le véritable build Vercel, pas seulement le script local utilisé pour les essais. [Documentation unpdf](https://github.com/unjs/unpdf#renderpageasimage)
- Refuser les réponses tronquées, JSON invalides et dépassements de limite. Ne jamais intégrer un document partiellement tronqué sans le signaler.

**Calculs :**

1. Établir la quantité de base depuis les quantités, poids et conditionnements documentés. Ne jamais la déduire du montant divisé par un prix.
2. Séparer produits, frais, taxes et remises globales pour réconcilier le total de facture.
3. Utiliser le prix net imprimé seulement lorsque sa colonne et sa base sont établies et cohérentes avec le montant de ligne.
4. Sinon, calculer le prix effectif depuis le **montant net HT de la ligne / quantité de base établie**. Cela traite la remise du café sans dépendre d’une étiquette IA « brut » ou « net ».
5. Si la quantité de base ou le montant net reste incertain, conserver l’article avec un prix normalisé vide.

Les calculs utilisent des décimaux, avec prix conservés à huit décimales et valorisations arrondies au centime par ligne. Les contrôles acceptent les arrondis légitimes — notamment l’arrondi du prix après remise avant multiplication — et un écart maximal de deux centimes au total de facture.

### Contrats partagés

Le lot 0 fixe les types et schémas Zod dans `apps/mercurial/lib/contracts.ts`. Les autres agents les consomment sans les redéfinir.

| Contrat | Contenu et responsabilité |
|---|---|
| `PdfSource` | Identifiant, origine, hash, accès privé aux octets. |
| `ExtractionResult` | Documents distincts, pages, vendeur, acheteur, numéro/date, lignes imprimées, frais, totaux et preuves. |
| `AssessedInvoice` | Facture admissible ou exclue ; lignes avec état `ready`, `incomplete` ou `excluded` et motifs. |
| `MercurialeRow` | Variante fournisseur, libellé, unité/prix éventuellement vides, date et ligne source. |
| `Inventory` | Date, révision, lignes copiées et compteur de lignes incomplètes. |
| `InventoryPatch` | Ajout manuel, ajout depuis la mercuriale, modification ou retrait ; révision attendue obligatoire. |
| `ExportSnapshot` | Copie immuable des lignes, prix, quantités et total effectivement exportés. |

Interfaces métier communes :

```ts
extractInvoices(source: PdfSource): Promise<ExtractionResult>
assessInvoice(invoice: ExtractedInvoice): AssessedInvoice
enqueuePdf(input: ImportInput): Promise<ImportReceipt>
getMercuriale(context: AccessContext, date: string): Promise<MercurialeRow[]>
createInventory(context: AccessContext, date: string): Promise<Inventory>
patchInventory(context: AccessContext, patch: InventoryPatch): Promise<Inventory>
exportInventory(context: AccessContext, id: string, revision: number): Promise<ExportSnapshot>
```

Les montants et quantités transitent en chaînes décimales ; les dates métier utilisent `YYYY-MM-DD`. Toutes les lectures et écritures sont limitées à l’établissement authentifié.

API V2 : lecture de mercuriale, liste/création/lecture/modification d’inventaires, création/téléchargement d’exports, dépôt de PDF, statut des imports et consultation d’originaux. Une modification concurrente renvoie `409` ; un export incomplet renvoie `422` avec les lignes concernées.

## 3. Lots à distribuer

### Task 0: Lot 0 — Socle, données et contrats

**Dépendance :** aucune.  
**Propriétaire :** un agent intégrateur, seul responsable du schéma partagé et des dépendances communes.

- [ ] Enregistrer ce brief et le plan dans la documentation Superpowers du dépôt au démarrage de l’implémentation.
- [ ] Créer les contrats, migrations additives et accès aux données V2 : documents, origines, tâches, checkpoints Gmail, factures/lignes, inventaires/lignes et exports.
- [ ] Conserver les sessions et connexions existantes ; remplacer le fonctionnement métier hérité.
- [ ] Écrire les tests d’isolation des établissements, unicité, conflit de révision et rollback réel.
- [ ] Livrer des fixtures synthétiques communes pour que les autres agents puissent travailler indépendamment.

**Terminé lorsque :** migrations testées sur une base vide et une copie de schéma existant ; contrats compilables ; authentification fonctionnelle ; aucune lecture des anciens prix par les services V2.

### Task 1: Lot 1 — Corpus de référence et évaluation indépendante

**Dépendance :** aucune pour préparer les références ; lot 0 pour brancher le comparateur.

- [ ] Reconstituer le lot initial de 15 PDF depuis l’archive fournie, avec références vérifiées visuellement.
- [ ] Préparer **30 autres PDF**, comprenant au moins 20 factures d’achat, dix documents à exclure et cinq factures scannées. Fixer les réponses attendues avant l’évaluation du nouveau pipeline.
- [ ] Produire un comparateur mesurant séparément classification, lignes retrouvées, chiffres imprimés, conversions et prix admis automatiquement.
- [ ] Créer des fixtures synthétiques reproduisant les difficultés sans versionner les documents, noms, coordonnées ou résultats privés.
- [ ] Livrer un rapport indiquant aussi les abstentions et lignes manquantes.

**Terminé lorsque :** une commande rejoue le lot avec le véritable extracteur de l’application et produit des résultats vérifiables. Le lot de validation n’est pas utilisé pour régler les prompts avant sa première mesure.

### Task 2: Lot 2 — Lecture des PDF et adaptateur DeepSeek

**Dépendances :** contrats du lot 0 ; cas du lot 1.  
**Périmètre :** module d’extraction uniquement.

- [ ] Écrire les tests de segmentation, distinction achat/vente, conservation des lignes répétées et séparation produits/frais.
- [ ] Implémenter `extractInvoices`, le lecteur PDF, le rendu des pages et l’adaptateur OpenCode Go.
- [ ] Remplacer le champ ambigu « prix brut ou net » par des observations documentées : prix imprimés, colonne d’origine, remise et montant de ligne.
- [ ] Tester scans, PDF chiffré/corrompu, JSON incomplet, réponse tronquée, timeout et quota fournisseur.
- [ ] Vérifier le rendu d’un scan dans le build de préproduction.

**Terminé lorsque :** les 39 lignes du lot initial sont retrouvées, les six contre-exemples sont exclus et chaque champ nécessaire à la valorisation possède une preuve ou un motif d’absence.

### Task 3: Lot 3 — Calcul des prix et construction de la mercuriale

**Dépendances :** contrats du lot 0 ; références du lot 1.  
**Périmètre :** fonctions métier pures, sans appels IA ni interface.

- [ ] Écrire les tests de remises, conversions, frais et arrondis avant le calcul.
- [ ] Implémenter `assessInvoice`, la normalisation des unités et les motifs d’incomplétude.
- [ ] Construire les variantes fournisseur et sélectionner la dernière observation à la date demandée.
- [ ] Préserver les différences de désignation sous une même référence ; ne pas faire de rapprochement IA entre fournisseurs.
- [ ] Garder les articles identifiés lorsque leur prix normalisé est inconnu.

**Terminé lorsque :** les cas chiffrés de la section 4 passent ; aucun conditionnement manquant n’est remplacé par une hypothèse ; la normalisation peut être auditée depuis ses entrées.

### Task 4: Lot 4 — Collecte, stockage et reprise des imports

**Dépendance :** lot 0. Les extracteurs sont simulés jusqu’à l’intégration des lots 2 et 3.

- [ ] Adapter Gmail à l’ingestion V2 en conservant OAuth et le scope de lecture seule.
- [ ] Implémenter `enqueuePdf`, le dépôt manuel et la commande locale de reprise MBOX/Gmail.
- [ ] Enregistrer les messages et tâches avant d’avancer les curseurs.
- [ ] Ajouter verrou de traitement, reprise après interruption, déduplication et tentatives limitées. Une erreur permanente devient visible et ne tourne pas indéfiniment.
- [ ] Lire les MBOX en flux ; conserver une mémoire bornée.
- [ ] Tester deux traitements concurrents du même document et la réception d’un message pendant un import historique.

**Terminé lorsque :** redémarrer le processus ne perd ni pièce jointe ni progression, et importer deux fois le même corpus ne double ni factures ni articles.

### Task 5: Lot 5 — Inventaires, sauvegarde et export Excel

**Dépendances :** lots 0 et 3.  
**Périmètre :** services et API d’inventaire/export.

- [ ] Implémenter création à une date choisie, préremplissage depuis un import terminé et copie des prix.
- [ ] Implémenter ajout manuel, ajout depuis la mercuriale, modification et retrait de lignes.
- [ ] Protéger les modifications par révision ; aucune mise à jour silencieuse depuis une synchronisation.
- [ ] Bloquer côté serveur l’export incomplet et retourner les lignes à corriger.
- [ ] Créer un instantané immuable puis le classeur : produit, fournisseur, référence, unité, quantité comptée, prix HT, valeur HT et total.
- [ ] Tester le fichier réellement produit, ses valeurs/formules et le téléchargement d’un ancien export après modification du brouillon.

**Terminé lorsque :** un export reproduit exactement l’inventaire sauvegardé ; vide et zéro restent distincts ; aucune correction ne modifie la mercuriale.

### Task 6: Lot 6 — Interface simple pour David

**Dépendance :** contrats du lot 0. Démarrage possible sur fixtures avant le lot 5.

- [ ] Construire l’accueil Inventaire avec saisie au clavier, sauvegarde automatique visible, ajout/retrait et bouton Exporter.
- [ ] Afficher les filtres « À compter » et « À compléter », avec les motifs directement sur les lignes.
- [ ] Lors d’un export bloqué, amener David aux lignes concernées ; ne pas proposer de fichier partiel.
- [ ] Construire la Mercuriale : recherche, fournisseur, unité, prix/date et lien vers l’original. Comparer uniquement des unités compatibles.
- [ ] Ajouter les vues secondaires Documents et Réglages Gmail avec progression et dernière synchronisation réussie.
- [ ] Vérifier écran d’ordinateur, tablette, navigation au clavier, erreur de sauvegarde et conflit entre deux onglets.

**Terminé lorsque :** David peut compter et corriger depuis un seul tableau, comprendre ce qui empêche l’export et ouvrir la facture correspondante sans passer par une procédure de validation technique.

### Task 7: Lot 7 — Intégration, recette et mise en service

**Dépendances :** lots 1 à 6.

- [ ] Brancher les services réels et retirer les anciens parcours devenus inutiles.
- [ ] Rejouer les tests d’intégration : import → mercuriale → inventaire → modification → export.
- [ ] Exécuter le benchmark indépendant et faire examiner les écarts avant toute retouche des références.
- [ ] Tester sur préproduction l’authentification, Gmail, R2, les transactions, les PDF scannés et OpenCode Go avec l’identité réelle de l’application.
- [ ] Réimporter les originaux dans le jeu V2 et faire réaliser un inventaire de recette à David.
- [ ] Livrer la procédure de bascule, de restauration et les indicateurs d’exploitation : dernière collecte, backlog, échecs d’extraction, doublons et lignes sans prix.

**Terminé lorsque :** les critères ci-dessous passent et David obtient son Excel complet depuis la préproduction.

### Ordre de dispatch

| Vague | Lots |
|---|---|
| 1 | **0 + 1** en parallèle |
| 2 | **2 + 3 + 4** ; démarrer **6** dès qu’un créneau est disponible |
| 3 | **5**, puis branchement de **6** |
| 4 | **7**, avec revue par un agent n’ayant pas écrit les calculs |

L’agent intégrateur fusionne les lots, arbitre les changements de contrat et garde la propriété du schéma et du lockfile. Chaque livraison inclut son commit, les tests exécutés et les éventuels écarts.

## 4. Validation et livraison

### Régressions obligatoires

| Cas | Résultat attendu | Lot |
|---|---|---|
| 18 bouteilles de 0,75 L à 11,70 € | 13,5 L ; 15,60 €/L | 3 |
| Café : 8 kg, montant net 195,36 € | 24,42 €/kg malgré un prix imprimé de 30,52 € avant remise | 3 |
| Sac de 5 kg avec PU déjà exprimé au kg | Aucune double conversion | 3 |
| Sacs « 130 L », conditionnement `C/5X20` | 100 pièces ; 130 L n’est pas un volume de produit liquide | 2–3 |
| Papier cuisson `C/500` | 500 pièces par boîte | 2–3 |
| Conditionnement réellement absent | Ligne visible, prix normalisé vide | 3–6 |
| Même référence pour deux thés distincts | Deux variantes conservées | 3 |
| Deux factures dans un PDF scanné | Deux factures, cinq lignes, prix de 15,00 € correctement lu | 2 |
| Facture de vente du restaurant | Exclue des achats | 2 |
| Quantité vide / quantité zéro | Export bloqué / ligne comptée à valeur zéro | 5–6 |
| Nouvelle facture après création | Prix et quantités de l’inventaire inchangés | 5 |
| Interruption ou import concurrent | Reprise sans omission ni doublon | 4 |
| Modification pendant un export | Révision cohérente ou conflit explicite ; aucun mélange | 5 |

### Seuils de recette

- Sur le lot initial : retrouver les 39 lignes et les 117 valeurs brutes déjà vérifiées.
- Sur le lot indépendant : aucun document exclu intégré comme achat ; aucun prix incorrect admis automatiquement ; au moins 98 % des lignes attendues retrouvées.
- Mesurer séparément les prix corrects, les prix laissés à compléter et les données absentes. Ne pas présenter l’abstention comme une extraction réussie.
- Toute facture échouée ou partiellement exploitable doit être repérable ; aucune omission silencieuse.
- Tests unitaires et d’intégration, `pnpm mercurial:typecheck`, `pnpm mercurial:build` et vérification du déploiement doivent passer. Les tests CI utilisent des doubles des services et des documents synthétiques.

### Hypothèses et prérequis opérationnels

- Un établissement, EUR, dates métier en fuseau `Europe/Paris`.
- Historique Gmail initial de douze mois, complété par les originaux de l’archive fournie.
- Une nouvelle clé OpenCode Go durable devra être configurée côté serveur ; les clés temporaires des essais ne sont pas réutilisées.
- OpenCode Go documente un usage orienté agents de code : la compatibilité de l’usage applicatif doit être vérifiée avant activation en production. L’adaptateur reste isolé ; un refus d’accès ou un quota suspend les tâches sans contournement. [Documentation OpenCode Go](https://opencode.ai/docs/go/#where-can-i-use-it)
- Le retour arrière restaure l’ancienne version applicative sans supprimer les données V2 ni les originaux.

**Jalons visés :** intégration avant le 6 octobre, recette avec David le 7, version utilisable et export vérifié le 8, marge de correction le 9.
