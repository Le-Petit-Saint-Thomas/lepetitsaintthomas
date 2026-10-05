"use client";

import { useEffect, useMemo, useState } from "react";
import type { MercurialeRow, Unit } from "@/lib/contracts";
import { HistorySelection } from "@/lib/ui/selection";

type Props = {
  rows: MercurialeRow[];
  date: string;
  onDateChange: (value: string) => void;
  loadHistory: (variantKey: string) => Promise<MercurialeRow[]>;
};
const unitLabel = (unit: Unit | null) => unit === "piece" ? "pièce" : unit ?? "Unité à compléter";
const price = (row: MercurialeRow) => row.unitPrice === null ? "Prix à compléter" : `${row.unitPrice.replace(".", ",")} € / ${unitLabel(row.unit)}`;
const pricingReasonLabels: Record<string, string> = {
  invoice_excluded: "Facture écartée",
  non_product_line: "Ligne non retenue comme produit",
  invoice_indeterminate: "Facture à vérifier",
  extraction_line_issues: "Lecture de la ligne incomplète",
  unknown_line_kind: "Nature de la ligne à vérifier",
  missing_description: "Désignation manquante",
  base_quantity_unestablished: "Quantité ou conditionnement à préciser",
  base_quantity_out_of_range: "Quantité inexploitable",
  missing_pack: "Conditionnement à préciser",
  unknown_pack: "Conditionnement à préciser",
  net_amount_missing: "Montant HT manquant",
  negative_product_amount: "Montant HT à vérifier",
  line_arithmetic_mismatch: "Montants de la ligne à vérifier",
  unit_price_out_of_range: "Prix unitaire inexploitable",
};
const pricingReasonLabel = (code: string) => pricingReasonLabels[code] ?? (code.startsWith("invoice_reconciliation_") ? "Montants de la facture à vérifier" : "Prix à vérifier");

export function MercurialeMercurialView({ rows, date, onDateChange, loadHistory }: Props) {
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [unit, setUnit] = useState("");
  const [selection] = useState(() => new HistorySelection());
  const [, setRevision] = useState(0);
  useEffect(() => selection.subscribe(() => setRevision((value) => value + 1)), [selection]);
  useEffect(() => { selection.clear(); }, [date, selection]);
  const suppliers = useMemo(() => [...new Set(rows.map((row) => row.supplierName))].sort((a, b) => a.localeCompare(b, "fr-FR")), [rows]);
  const visible = rows.filter((row) => (!supplier || row.supplierName === supplier) && (!unit || row.unit === unit) && `${row.description} ${row.supplierName} ${row.supplierReference ?? ""}`.toLocaleLowerCase("fr-FR").includes(search.toLocaleLowerCase("fr-FR")));
  const showHistory = (row: MercurialeRow) => selection.select(row, loadHistory);
  return <section className="mercurial-page" aria-labelledby="mercuriale-title"><div className="mercurial-heading"><div><p className="mercurial-eyebrow">Prix des factures d’achat</p><h1 id="mercuriale-title">Mercuriale</h1><p className="muted">La dernière facture connue à la date choisie, par référence fournisseur.</p></div></div>
    <div className="mercurial-toolbar mercurial-merc-filters"><label>Rechercher<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Produit ou référence" /></label><label>Fournisseur<select value={supplier} onChange={(event) => setSupplier(event.target.value)}><option value="">Tous</option>{suppliers.map((name) => <option key={name}>{name}</option>)}</select></label><label>Unité<select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="">Toutes</option><option value="kg">kg</option><option value="L">L</option><option value="piece">pièce</option></select></label><label>Prix au<input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} /></label></div>
    <div className="mercurial-table-scroll"><table className="mercurial-table"><thead><tr><th scope="col">Produit</th><th scope="col">Fournisseur</th><th scope="col">Référence</th><th scope="col">Unité</th><th scope="col">Prix HT</th><th scope="col">Facture du</th><th scope="col">Source</th><th scope="col">Historique</th></tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td><strong>{row.description}</strong>{row.reasons.length ? <small className="mercurial-reason">{row.reasons.map(pricingReasonLabel).join(" · ")}</small> : null}</td><td>{row.supplierName}</td><td>{row.supplierReference ?? "—"}</td><td>{unitLabel(row.unit)}</td><td className="mercurial-value">{price(row)}</td><td>{row.invoiceDate}</td><td><a href={`/api/mercurial/documents/${encodeURIComponent(row.documentId)}/original`} target="_blank" rel="noopener noreferrer">Ouvrir la facture</a></td><td><button className="button ghost" type="button" onClick={() => void showHistory(row)}>Historique</button></td></tr>)}</tbody></table></div>
    {!visible.length ? <p className="muted">Aucun prix pour ces filtres.</p> : null}
    {selection.selected ? <section className="mercurial-history" aria-labelledby="history-title"><div className="mercurial-heading"><div><h2 id="history-title">Historique · {selection.selected.description}</h2><p className="muted">Comparaison en {unitLabel(selection.selected.unit)} uniquement.</p></div><button className="button ghost" type="button" onClick={() => selection.clear()}>Fermer</button></div>{selection.error ? <p role="alert">{selection.error}</p> : null}{selection.loading ? <p role="status">Chargement de l’historique…</p> : <><ul>{selection.rows.map((row) => <li key={row.id}>{row.invoiceDate} · {price(row)} · <a href={`/api/mercurial/documents/${encodeURIComponent(row.documentId)}/original`} target="_blank" rel="noopener noreferrer">Facture</a></li>)}</ul>{!selection.rows.length && !selection.error ? <p className="muted">Aucun prix comparable.</p> : null}</>}</section> : null}
  </section>;
}
