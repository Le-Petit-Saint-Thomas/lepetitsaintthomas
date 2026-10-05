# Déploiement et exploitation

Ce guide couvre le parcours opérateur Gmail + PDF, les logs, la sauvegarde et la restauration. Les vérifications locales utilisent uniquement des données synthétiques. Elles ne prouvent ni le fonctionnement d'un compte Google réel, ni un aller-retour R2/Neon en production. Aucun déploiement, migration de données, achat d'hébergement ou changement de configuration live ne fait partie de ces vérifications.

Le détail historique ci-dessous décrit le parcours V1 conservé pour rollback. Pour V2, suivre le [guide d’exploitation](mercurial-v2-operations.md) : dans une Preview isolée, configurer côté serveur `INVOICE_AI_PROVIDER=deepseek` et `DEEPSEEK_API_KEY`, puis redéployer pour qualifier le transport direct. Il conserve le modèle privé `deepseek-v4.1-flash` et exige l’identité réseau `deepseek-flash` ; aucun test simulé ne qualifie sa fiabilité ou ses prix. Le rollback du transport V2 exige explicitement `INVOICE_AI_PROVIDER=opencode-go`, sa `OPENCODE_GO_API_KEY` et son `OPENCODE_GO_MODEL`, puis un nouveau déploiement. Fournisseur absent conserve Go ; valeur vide/inconnue ou clé sélectionnée manquante bloque l’extraction sans repli.

## Préparer le runtime

Racine Vercel : `apps/mercurial`. Installer le workspace avec son lockfile, générer Prisma, puis construire l'app. Utiliser Node 22 (`.nvmrc`, engines de l’app et CI) : le lecteur `unpdf` 1.8.1 exige Node >=22. Côté Vercel, `engines.node` de `apps/mercurial/package.json` (`22.x`) remplace la version choisie dans les réglages du projet ([versions Node](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)) et `vercel.json` ne doit pas définir `bunVersion`, qui basculerait les fonctions sur Bun ([runtime Bun](https://vercel.com/docs/functions/runtimes/bun)). Le sous-processus PDF et `pnpm mercurial:verify:deployment` ne sont vérifiés que sous Node. La génération Prisma ne migre pas la base. Les fonctions Gmail callback/sync/cron et PDF upload disposent de `maxDuration = 300` ; vérifier que le plan/runtime respecte cette durée. La synchronisation est bornée à 240 s par requête, puis continue au prochain appel ou cron. Un upload accepte **un PDF de 4 000 000 octets** et 64 Kio de marge multipart, avec une échéance de 240 s ; le navigateur refuse les fichiers plus grands avant leur envoi. Cette borne reste sous la [limite Vercel documentée de 4,5 Mo](https://vercel.com/docs/functions/limitations). La fonction vérifie aussi les octets reçus, indépendamment de `Content-Length`.

`next.config.ts` conserve `unpdf` comme dépendance externe et inclut explicitement ses fichiers dans les traces API : son lecteur tourne dans un sous-processus Node interrompu à l’échéance. Ne pas supprimer ce packaging en se fondant uniquement sur les imports du bundle. La lecture intégrée JS fonctionne sans Poppler. Après le build, `pnpm mercurial:verify:deployment` vérifie les traces de toutes les routes d’import, copie seulement les fichiers `unpdf` tracés dans un runtime temporaire isolé et y lit un PDF synthétique sans le `node_modules` source. Il démarre aussi le serveur compilé sur localhost avec une configuration factice et vérifie les refus d’accès et leurs logs, y compris ceux du proxy avant les routes. Ce contrôle fait partie de CI et détecte un build vert dont le lecteur manquerait en déploiement ou dont les refus resteraient sans diagnostic.

### Scans : limite explicite et récupération

**Le déploiement Vercel actuel ne fournit pas d'OCR natif garanti.** Jev traite le texte extrait ; il ne reconnaît pas les pixels. Un PDF sans texte est archivé puis marqué en échec lorsque `pdftoppm`/Tesseract sont absents. Aucun prix ni stock n'en découle. Le formulaire Factures annonce cette limite ; la fiche échouée conserve le motif d'échec et l'original archivé, et permet d'ouvrir l'original authentifié et de relancer l'extraction après rétablissement de la capacité manquante.

1. Pour un PDF chiffré, obtenir une copie déchiffrée auprès du fournisseur ; pour un PDF corrompu, obtenir un nouvel original.
2. Pour un scan, produire une copie PDF avec couche texte dans un outil de confiance autorisé pour ces documents, puis l'importer dans Factures. Garder l'original échoué pour la traçabilité et vérifier la copie importée. Ne pas envoyer un document privé à un service OCR public non approuvé.
3. La commande « Réessayer l'extraction » relit l'original archivé et remplace le même document sans créer de doublon. Elle ne crée pas de capacité OCR sur Vercel : pour un scan sans couche texte, importer une copie réparée.
4. Un runtime local explicitement provisionné peut utiliser Poppler (`pdftotext`, `pdftoppm`), Tesseract et les langues `fra`, `eng`, `osd`. Ce n'est pas une promesse de support natif dans une fonction Vercel.

Pour qualifier des scans avec un service hébergé, réutiliser exclusivement le [contrat d'évidence existant](invoice-shadow.md#private-service-contract). Ses pins Python/Docling/modèles, limites et API ne changent pas ici. Le service reste **shadow seulement**, `INVOICE_SHADOW_ENABLED=0` par défaut ; aucune promotion vers les prix n'existe. Avant toute activation, transmettre à l'opérateur l'action concrète : provisionner le conteneur privé approuvé, TLS/réseau/egress, clé et révision d'image, puis exécuter les fixtures de qualification. Un succès shadow n'autorise aucune écriture de prix.

## Configuration à vérifier par le propriétaire

Les noms et commentaires de [`.env.example`](../apps/mercurial/.env.example) sont la référence. Ne copier ni valeurs réelles ni captures d'écran de secrets dans un ticket ou un log.

| Élément | Exigence |
| --- | --- |
| Base | `DATABASE_URL` Neon ; `INVOICE_LEDGER_BACKEND` absent/vide ou `postgres`, jamais `json` en production. L'adaptateur HTTP Prisma ne fournit pas de transaction ACID ; la révision du ledger assure la concurrence. |
| Runtime | Fonctions sur le runtime Node.js, pas Bun : `vercel.json` sans `bunVersion`, `engines.node` (`22.x`) prioritaire sur le réglage du projet. **À confirmer après déploiement** : `process.version` relevé dans une fonction déployée ; `node -v` pendant le build ne prouve que le runtime de build. La vérification CI ne couvre que Node. |
| Auth | `BETTER_AUTH_SECRET` aléatoire, `BETTER_AUTH_URL` origine HTTPS canonique, `BETTER_AUTH_TRUSTED_ORIGINS` origines exactes, `AUTH_ALLOWED_DOMAIN` domaine exact ; email Google vérifié. |
| Google | `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, Gmail API activée, audience/consentement et opérateurs autorisés dans Google Cloud. Connexion Google et consentement Gmail readonly sont séparés. |
| Jev | **`TYPESAFE_API_KEY` obligatoire** pour Gmail, upload et outils mailbox réels, compte fournisseur fonctionnel. Aucune désactivation AI en production. Une panne ou preuve insuffisante bloque l'admission. |
| Gmail | `GMAIL_TOKEN_ENCRYPTION_KEY` indépendante, 32 octets aléatoires (base64 ou 64 hex). Conserver une copie sécurisée hors sauvegarde de base. |
| Originaux | Bucket R2 privé, sans domaine public, et `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` ; `R2_ENDPOINT` si nécessaire. Accès limité au bucket. Ne pas archiver dans `/tmp`. Blob privé reste un secours explicitement configuré. |
| Cron | Vercel envoie `CRON_SECRET`. **`GMAIL_CRON_SECRET` a priorité** : le laisser vide ou identique, sinon le cron Vercel recevra 401. Planification actuelle : 03:00 UTC tous les jours. |
| Shadow | Laisser `INVOICE_SHADOW_ENABLED=0`. Les variables evidence ne rendent pas l'OCR legacy actif et n'autorisent pas de prix. |

Enregistrer les deux callbacks Google indiqués dans le [guide d'authentification](../README.md#authentification-google-et-neon) sur l'origine HTTPS canonique, jamais sur l'URL éphémère d'un déploiement. Harmoniser `BETTER_AUTH_URL`, les trusted origins et Google Cloud. Laisser `GMAIL_OAUTH_REDIRECT_URI` vide pour dériver le callback canonique ; si défini, il doit être exactement le callback Gmail enregistré.

Avec la connexion de la **base cible** fournie de façon sécurisée au processus, l'opérateur exécute séparément :

```sh
pnpm --filter @repo/database exec prisma generate
pnpm --filter @repo/database exec prisma migrate status
pnpm --filter @repo/database exec prisma migrate deploy
pnpm --filter @repo/database exec prisma migrate status
```

`migrate deploy` écrit dans la base : faire une sauvegarde et vérifier la cible avant exécution. `pnpm ledger:migrate` est un autre outil, réservé à une importation JSON explicitement décidée ; ce n'est ni une migration de schéma ni une commande à lancer à chaque déploiement.

### Un opérateur ou établissement partagé

Chaque nouvel utilisateur obtient par défaut son propre établissement, même s'il appartient au même domaine. Le lancement à un opérateur ne nécessite pas d'invitation/membership supplémentaire. Pour partager un inventaire, l'administrateur doit provisionner `establishment_member` pour les utilisateurs concernés dans **le même établissement** avant de connecter leurs boîtes. Il n'existe pas d'écran de provisionnement.

Vérifier d'abord les comptes/memberships et les ledgers existants avec un outil d'administration privé. `ensureEstablishmentForUser` choisit la membership la plus ancienne : ajouter une deuxième membership ne transfère pas automatiquement les données. Si un utilisateur a déjà un établissement ou une boîte, préparer une migration explicite des données et des liaisons après sauvegarde ; ne pas supprimer ses lignes pour forcer le partage. Revalider la même visibilité depuis chaque compte et l'absence d'accès depuis un autre établissement. Le rôle enregistré n'est pas une nouvelle politique de permissions ajoutée ici.

## Lire les logs sans exposer les documents

Les événements serveur sont des lignes JSON `schema="operator-log-v1"` sur stdout/stderr, visibles dans **Vercel → projet → Logs → runtime**, en sélectionnant l'environnement et le déploiement. Filtrer par `operator-log-v1`, puis le `requestId` transmis dans l'en-tête `X-Request-Id` (et affiché par l'upload en erreur). Sur un runtime local, collecter stdout/stderr du processus. Un export de logs JSONL permet par exemple :

```sh
jq -c 'select(.schema == "operator-log-v1" and .requestId == "REFERENCE")' runtime.jsonl
jq -c 'select(.event == "gmail.cron" or .event == "ledger.conflict")' runtime.jsonl
jq -c 'select(.outcome == "failed" or .outcome == "partial")' runtime.jsonl
```

Un log drain peut envelopper la ligne JSON dans son champ `message` : décoder ce champ avant ces filtres. Aucun nouveau compte/service de logging n'est nécessaire. Les sources sont [`server-log.ts`](../apps/mercurial/lib/server-log.ts) et ses tests de contrat/redaction.

| Événement | Diagnostic |
| --- | --- |
| `http.request`, `authorization.denied` | Route logique (jamais URL/query), statut, durée et refus de session/accès. `auth.guard` identifie le proxy : il peut refuser avant que la route API s’exécute. |
| `gmail.connect`, `gmail.callback`, `gmail.disconnect`, `gmail.revoke` | Étapes état OAuth, échange de jeton, profil, persistance et révocation. Jamais code OAuth, token ou adresse. |
| `gmail.sync`, `gmail.batch`, `gmail.message`, `gmail.attachment` | Compteurs traités/importés/doublons/échecs, continuation, lease occupée, historique expiré ou reconnexion. |
| `gmail.cron` | Résumé global, succès ou échec même si HTTP 200. |
| `pdf.upload`, `pdf.import`, `pdf.extract`, `pdf.retry`, `ai.judgment` | Taille, nombre de lignes, étape texte/JS/OCR/Jev, revue ou erreur d'extraction ; la relance indique l'état final du document. |
| `ledger.mutation`, `ledger.match`, `ledger.conflict`, `ledger.projection` | Action, compteurs, nombre de tentative CAS et échec de projection non bloquant. Une projection échouée n'annule pas le ledger accepté. |
| `document.original`, `inventory.export` | Résultat des lectures/export, sans chemin privé ni contenu. |

Chaque opération a un `jobId`, les jobs enfants un `parentJobId`; les callbacks `after()` conservent le `requestId`. Les références de documents/comptes/établissements sont des HMAC opaques stables pour une même `BETTER_AUTH_SECRET` (changent lors de sa rotation). Les erreurs préservent une chaîne causale bornée : type autorisé, code connu/Prisma, statut fournisseur et empreinte opaque. **Messages, stacks, stderr, corps fournisseur, texte facture, noms de fichiers, sujets/adresses email, octets PDF et credentials ne sont jamais sérialisés.** Une empreinte identique regroupe une cause inconnue sans révéler son message ; l'étape et les codes guident le diagnostic. Ne pas activer les logs debug SDK Jev : ils peuvent contenir les requêtes privées.

### Surveillance minimale

- Alerter sur HTTP 5xx/401 du cron, **mais aussi sur `ok:false`, `failed > 0`, `matchingFailed:true` ou un corps manquant/invalide** dans une réponse 200. Les seuls statuts HTTP ne suffisent pas.
- Alerter si aucun résumé cron terminal n'arrive dans les 26 h, ou si `lastSuccessfulSyncAt` d'une boîte connectée ne progresse pas pendant deux passages attendus. Un cron « success » avec zéro boîte n'est pas une preuve de fraîcheur.
- `continued`/`deferred` est une reprise normale. Si les compteurs de progression ne bougent plus pendant deux reprises ou si les échecs se répètent, investiguer plutôt que relancer en boucle. Dans Paramètres, « Actualiser les prix » reprend le même chemin borné sans attendre le lendemain.
- `OCR_UNAVAILABLE` : appliquer la procédure scan. `TYPESAFE_MISSING` : configuration Jev ; 429 : attendre le fournisseur ; 401 sur une étape Gmail : reconnecter Gmail, sur `ai.judgment` : vérifier la configuration Jev avec le propriétaire ; `Pxxxx` : base/migration ; `ledger.conflict` épuisé : réessayer après actualisation. Ne jamais remplacer un payload entier pour contourner un conflit.
- Les logs ne remplacent pas le journal métier. Limiter leur accès/rétention selon la politique opérateur et conserver le timestamp UTC, le déploiement et les références dans un incident, jamais les documents.

## Sauvegarde, restauration et reconnexion

La source métier autoritative est **`establishment_ledger.payload` avec sa `revision`** : documents, lignes, catalogue, stock et snapshots clôturés. Les tables métier normalisées seules ne suffisent pas. Sauvegarder la base complète (auth, établissements/memberships, Gmail connexions/messages/pièces/cursors, tâches durables et migrations comprises), les objets privés référencés et les clés d'encryption séparément. Les jetons chiffrés sans leur clé ne sont pas récupérables.

Procédure à exécuter dans une fenêtre opérateur décidée :

1. Suspendre les écritures et le scheduler de la source pour obtenir un point cohérent ; attendre la fin des imports/leases. Noter version déployée et horodatage. Une pause live nécessite l'accord du propriétaire.
2. Créer un backup/point de restauration Neon et un dump PostgreSQL chiffré, avec une connexion de sauvegarde sécurisée (par exemple `PGSERVICE=invoice_backup pg_dump --format=custom --file=/volume-prive/ledger.dump`). Copier/exporter les objets R2 référencés dans une sauvegarde privée et produire un manifeste clés+hashes privé. Vérifier les checksums et rétention ; ne pas supposer que R2 est sauvegardé avec Neon.
3. **Restaurer d'abord dans une base/branche Neon et un bucket isolés**, jamais au-dessus de la production : `PGSERVICE=invoice_restore pg_restore --no-owner --no-acl --dbname=service=invoice_restore /volume-prive/ledger.dump`. Vérifier droits/contraintes/migrations sur cette cible. Restaurer les objets aux mêmes clés et configurer uniquement l'instance de validation vers le bucket copié. Garder son cron coupé et ses sorties Google/Jev privées inactives jusqu'à l'accord de test.
4. Vérifier les comptes d'établissement et l'isolation ; comparer nombre/révision des ledgers, documents, snapshots et hashes d'originaux. Ouvrir un original, exporter une clôture et comparer au backup. La clôture doit rester identique après changement du catalogue courant. Attendre l'expiration des anciennes leases (10 min) avant une reprise autorisée. Les pages Gmail déjà listées sont durables et reprenables.
5. Si la clé Gmail a été perdue/rotatée sans réencryption, déconnecter puis reconnecter depuis Paramètres avec un consentement readonly neuf. Ne jamais copier/coller des tokens dans les logs ni réparer les curseurs à la main. La déconnexion conserve les factures ; la déduplication empêche leur réimportation en double.
6. Après preuve de restauration, faire approuver le basculement concret (base, bucket, clés, déploiement et cron), remettre le scheduler et surveiller le premier corps de réponse. Conserver le point de retour jusqu'au contrôle des snapshots et originaux.

Un restore drill live n'a **pas** été effectué par la suite synthétique. Il reste une condition opérateur avant l'usage de vrais documents. La suite teste le contrat de persistance/relecture et les contrôles d'accès, pas les permissions IAM ou le PITR d'un compte hébergeur.

## Acceptation reproductible

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/database build
pnpm mercurial:typecheck
pnpm test
# Avec uniquement les variables factices du job .github/workflows/ci.yml :
pnpm mercurial:build
pnpm mercurial:verify:deployment
```

| Cas demandé | Preuve automatique |
| --- | --- |
| PDF texte, extraction JS sans binaires, doublon | `app/api/launch-acceptance.test.ts`, vraies routes/parser, client SDK mocké à sa frontière HTTP. |
| Scan sans OCR, extraction forcée en échec | Même suite : original conservé, échec explicite, aucun prix/produit. Pas une preuve de qualité OCR. |
| Conditionnement ambigu | Même suite + `lib/importer/service.test.ts`, preuve Jev insuffisante maintenue en revue. |
| Gmail multi-page interrompu, caps, historique | `lib/gmail/service.test.ts`, HTTP/Prisma synthétiques, assertions IDs durables avant curseurs et frontière de rattrapage. |
| Inventaire concurrent, vide/zéro, historique | `app/api/launch-acceptance.test.ts`, `lib/ledger-concurrency.test.ts`, `app/api/export/route.test.ts`. CAS base simulé ; aucune base live. |
| Original après restart, autorisation | Nouvelle lecture dans un processus Node distinct + routes session/autre tenant ; `lib/private-storage.test.ts` couvre R2/Blob mockés, `lib/auth-policy.test.ts` le domaine interdit. |
| Formulaire et bornes upload | `app/invoices-view.test.ts`, `app/api/import/upload/route.test.ts`. |
| Logs et secrets | `lib/server-log.test.ts` : forme, cause, allowlist, contextes concurrents et `after`; tests upload/Gmail vérifient les erreurs épurées. `proxy.test.ts` et `verify:deployment` couvrent les refus avant exécution des routes. |
| Revue et reprise | Commandes de correction, approbation, rejet et reprise intégrées ; leurs tests ciblés restent des preuves locales. L'acceptation opérateur authentifiée reste à exécuter sur une instance isolée. |

Vérification locale de l'intégration, le 23 septembre 2026 : les tests ciblés de relance, import, revue, Gmail, projection de stock, accès à l'original et journalisation passent sous Node 22.23.2 avec des dépendances simulées ou un stockage JSON local. Le build empaqueté et l'acceptation opérateur authentifiée de cette révision intégrée restent à exécuter dans leurs phases dédiées ; aucun résultat de l'ancienne révision ne les remplace.

Avant lancement réel, le propriétaire doit encore vérifier dans **une instance de test isolée** : login Google autorisé/refusé, consentement séparé Gmail et réception paginée de messages synthétiques, R2 après redéploiement, migrations Neon et restore drill, alertes sur cron 200 en échec, puis les exports depuis le navigateur ainsi que la revue/reprise intégrée. Enregistrer seulement dates, version et résultats, sans corpus ni credentials. Ne pas déduire la readiness des seuls tests unitaires ou d'un déploiement « success ».

### Limite de qualification externe signalée le 23 septembre 2026

La qualification séparée du service d’évidence a signalé huit conversions locales réussies et ses suites synthétiques vertes. Son bilan est de **17 appels, 16 réponses HTTP 200 et 14 réponses validées**. Le credential Jev de remplacement fonctionne : l’authentification n’est plus le blocage courant. Le diagnostic hors ligne attribue les deux réponses `invalid_judgment` (`L07 billedUnit`, `M05 supplier`) à la même frontière de tolérance flottante de probabilité à **0,99**, sans deuxième mécanisme identifié. Les appels live restent arrêtés, sans admission en production, et l’acceptation de précision en conditions réelles demeure **incomplète**. Les tests SDK mockés de ce guide ne lèvent pas cette limite. Aucun changement de fournisseur, manipulation de clé ou retry live n’est effectué ici.

Un correctif de tolérance et une réévaluation bornée des huit cas sont en préparation dans le travail de qualification ; aucun nouveau résultat validé n’est revendiqué ici. Le contrat et les pins du service d’évidence restent inchangés dans cette tranche.
