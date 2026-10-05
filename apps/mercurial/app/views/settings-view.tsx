"use client";

import { RefreshCw, Unplug } from "lucide-react";
import type { PublicGmailConnection } from "@/lib/gmail/public";
import { GmailIcon, GoogleIcon } from "../components/vendor-icons";
import { SignOutButton } from "../sign-out-button";
import { mailboxDate } from "./format";

const statusLabel = (status: PublicGmailConnection["status"]) => ({ connected: "Connecté", reauth_required: "Autorisation à renouveler", error: "Erreur à traiter", disconnected: "Déconnecté" })[status];
const errorLabel = (code: string) => ({ gmail_authorization: "Autorisation Gmail à renouveler", gmail_quota: "Gmail temporairement indisponible", gmail_unavailable: "Gmail indisponible", collection_failed: "Synchronisation interrompue" })[code as "gmail_authorization"] ?? "Synchronisation à vérifier";

export function SettingsView({ user, gmailConnections, gmailSyncing, gmailLoading, onRefreshGmail, onRefreshOneGmail, onDisconnectGmail }: {
  user?: { name: string; email: string };
  gmailConnections: PublicGmailConnection[];
  gmailSyncing?: string;
  gmailLoading: boolean;
  onRefreshGmail: () => void;
  onRefreshOneGmail: (id: string) => void;
  onDisconnectGmail: (connection: PublicGmailConnection) => void;
}) {
  const canSync = gmailConnections.some((connection) => connection.status === "connected") && !gmailSyncing && !gmailLoading;
  return <section className="mercurial-page" aria-labelledby="gmail-title"><div className="mercurial-heading"><div><p className="mercurial-eyebrow">Connexions</p><h1 id="gmail-title">Paramètres</h1><p className="muted">Gmail relève les factures chaque jour. Vous pouvez aussi lancer une synchronisation.</p></div></div>
    <section aria-labelledby="mailboxes-title"><div className="mercurial-heading"><div><h2 id="mailboxes-title">Boîtes Gmail</h2><p className="muted">La connexion Gmail demande un consentement distinct de votre connexion à l’application.</p></div><div className="mercurial-actions"><a className="button outline" href="/api/mailboxes/google/connect?returnTo=/&months=12"><GoogleIcon size={16} /> Connecter un Gmail</a><button className="button primary" disabled={!canSync} onClick={onRefreshGmail} type="button"><RefreshCw size={16} /> Actualiser les prix</button></div></div>
      {!gmailConnections.length ? <p className="muted">Aucune boîte Gmail connectée.</p> : <div className="integration-grid">{gmailConnections.map((connection) => <article className="integration-card" key={connection.id}><div className="integration-card-body"><span className="integration-logo"><GmailIcon size={40} /></span><div><h3>{connection.emailAddress}</h3><p className="muted">{statusLabel(connection.status)}</p></div><div className="gmail-meta"><span>Dernière réussite : {mailboxDate(connection.lastSuccessfulSyncAt)}</span><span>{connection.progress.processedMessages}/{connection.progress.totalMessages} messages traités</span><span>{connection.discoveredDocuments} PDF récupéré(s) · {connection.importedDocuments} analysé(s)</span>{connection.failureCount > 0 ? <span>{connection.failureCount} élément(s) en échec, à consulter dans Documents</span> : null}</div>{connection.lastError ? <p className="gmail-error" role="alert">{errorLabel(connection.lastError)}</p> : null}</div><div className="integration-card-footer">{connection.status === "connected" ? <button className="button outline" disabled={Boolean(gmailSyncing) || gmailLoading} onClick={() => onRefreshOneGmail(connection.id)} type="button"><RefreshCw size={15} /> Réessayer</button> : <a className="button outline" href="/api/mailboxes/google/connect?returnTo=/"><GoogleIcon size={16} /> Reconnecter</a>}<button className="button ghost" disabled={Boolean(gmailSyncing) || gmailLoading} onClick={() => onDisconnectGmail(connection)} type="button"><Unplug size={15} /> Déconnecter</button></div></article>)}</div>}
    </section>
    <section className="card account-card" aria-labelledby="account-title"><div className="account-card-header"><div><h2 id="account-title">Compte</h2>{user ? <p className="account-identity"><strong>{user.name}</strong><span className="muted">{user.email}</span></p> : null}</div><SignOutButton /></div></section>
  </section>;
}
