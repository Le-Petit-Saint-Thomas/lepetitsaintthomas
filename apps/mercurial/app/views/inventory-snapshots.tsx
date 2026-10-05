"use client";

import { ArrowDownToLine, RefreshCw } from "lucide-react";
import { shortDate } from "@/lib/date";
import type { InventorySnapshot } from "@/lib/types";
import { formatQuantity, money } from "./format";

function snapshotStateLabel(snapshot: InventorySnapshot): string {
  if (!snapshot.closed) return snapshot.reopenedFrom ? "Brouillon réouvert" : "Brouillon";
  return "Clôturé";
}

export function SnapshotHistory({ snapshots, selectedId, onSelect, onReopen }: { snapshots: InventorySnapshot[]; selectedId?: string; onSelect: (snapshotId: string) => void; onReopen: (snapshotId: string) => void }) {
  return <section className="card table-card" aria-labelledby="snapshots-title">
    <div className="section-heading">
      <h2 id="snapshots-title">Instantanés d&apos;inventaire</h2>
      <span className="muted">Un instantané clôturé est immuable ; le rouvrir crée un nouveau brouillon.</span>
    </div>
    {snapshots.length ? <div className="table-wrap"><table>
      <caption className="visually-hidden">Historique des instantanés d&apos;inventaire, du plus récent au plus ancien.</caption>
      <thead><tr><th scope="col">Enregistré le</th><th scope="col">État</th><th scope="col">Couverture</th><th scope="col">Total stock HT</th><th scope="col">Actions</th></tr></thead>
      <tbody>{snapshots.map((snapshot) => <tr key={snapshot.id}>
        <td>{shortDate(snapshot.closedAt ?? snapshot.createdAt)}</td>
        <td>{snapshotStateLabel(snapshot)}</td>
        <td className="muted">{snapshot.coverage ? `${snapshot.coverage.counted} compté(s) · ${snapshot.coverage.uncounted} non compté(s)` : "—"}</td>
        <td className="total-cell">{money(snapshot.totalHT)}</td>
        <td><div className="toolbar">
          {snapshot.closed ? <>
            <button className="button ghost" onClick={() => onSelect(snapshot.id)} type="button">{selectedId === snapshot.id ? "Masquer" : "Consulter"}</button>
            <a className="button outline" download href={`/api/export?kind=inventory&snapshot=${encodeURIComponent(snapshot.id)}`}><ArrowDownToLine size={15} /> Exporter</a>
            <button className="button outline" onClick={() => onReopen(snapshot.id)} type="button"><RefreshCw size={15} /> Rouvrir</button>
          </> : <span className="muted">—</span>}
        </div></td>
      </tr>)}</tbody>
    </table></div> : <p className="muted">Aucun instantané pour le moment. Enregistrez ou clôturez un inventaire pour en créer un.</p>}
  </section>;
}

export function SnapshotDetail({ snapshot }: { snapshot: InventorySnapshot }) {
  if (!snapshot.closed) return null;
  return <section className="card table-card" aria-label="Détail de l'instantané sélectionné">
    <div className="section-heading">
      <h2>Instantané clôturé</h2>
      <span className="muted">
        Clôturé le {shortDate(snapshot.closedAt)}
        {snapshot.reopenedFrom ? " · réouvert" : ""}
      </span>
      <a className="button outline" download href={`/api/export?kind=inventory&snapshot=${encodeURIComponent(snapshot.id)}`}><ArrowDownToLine size={15} /> Exporter cet instantané</a>
    </div>
    <div className="table-wrap"><table>
      <thead><tr><th scope="col">Produit</th><th scope="col">Unité</th><th scope="col">Quantité comptée</th><th scope="col">Prix HT par unité</th><th scope="col">Valeur du stock HT</th></tr></thead>
      <tbody>{snapshot.lines.map((line) => <tr key={line.productId}>
        <td><strong>{line.productName}</strong></td>
        <td><span className="unit-tag">{line.unit}</span></td>
        <td>{line.quantity === null ? <span className="muted">Non compté</span> : formatQuantity(line.quantity)}</td>
        <td>{money(line.unitPriceHT, true)}</td>
        <td className="total-cell">{money(line.valueHT)}</td>
      </tr>)}</tbody>
      <tfoot><tr><th colSpan={4} scope="row">Total stock HT</th><td className="total-cell">{money(snapshot.totalHT)}</td></tr></tfoot>
    </table></div>
    {snapshot.coverage ? <p className="muted">Couverture : {snapshot.coverage.counted} compté(s), {snapshot.coverage.uncounted} non compté(s), {snapshot.coverage.missingPrice} sans prix exploitable.</p> : null}
  </section>;
}
