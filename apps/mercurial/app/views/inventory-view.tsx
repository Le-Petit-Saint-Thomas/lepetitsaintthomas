"use client";

import { ArrowDownToLine, Check, ShieldCheck } from "lucide-react";
import { useState, type Dispatch, type SetStateAction } from "react";
import { parseCountedQuantity } from "@/lib/french-number";
import { valueInventory } from "@/lib/pricing";
import type { Ledger } from "@/lib/types";
import { formatQuantity, money } from "./format";
import { SnapshotDetail, SnapshotHistory } from "./inventory-snapshots";

export function InventoryView({ ledger, quantities, setQuantities, valuation, onSave, onClose, onReopen }: { ledger: Ledger; quantities: Record<string, number | null>; setQuantities: Dispatch<SetStateAction<Record<string, number | null>>>; valuation?: ReturnType<typeof valueInventory>; onSave: () => void; onClose: () => void; onReopen: (snapshotId: string) => void }) {
  const current = valuation ?? valueInventory(ledger, quantities);
  const exportHref = `/api/export?kind=inventory&quantities=${encodeURIComponent(JSON.stringify(quantities))}`;
  const [inputError, setInputError] = useState<string>();
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>();
  const selectedSnapshot = ledger.snapshots.find((snapshot) => snapshot.id === selectedSnapshotId && snapshot.closed);
  return <>
    <div className="page-toolbar">
      <p className="muted">Saisissez la quantité comptée. L’import de factures ne la modifie jamais. Cellule vide = non compté, 0 = aucun stock.</p>
      <div className="toolbar">
        <a className="button outline" download href={exportHref}><ArrowDownToLine size={16} /> Exporter .xlsx</a>
        <button className="button outline" onClick={onSave} type="button"><Check size={16} /> Enregistrer l&apos;instantané</button>
        <button className="button primary" onClick={onClose} type="button"><ShieldCheck size={16} /> Clôturer l&apos;inventaire</button>
      </div>
    </div>
    <section className="card inventory-card">
      <div className="inventory-total"><span>Valeur estimée du stock HT</span><strong>{money(current.total)}</strong></div>
      {current.uncounted || current.missingPrice ? <p className="muted inventory-coverage">Total valorisé : {money(current.total)} — {current.uncounted} produit(s) non compté(s), {current.missingPrice} avec stock sans prix exploitable.</p> : null}
      {inputError ? <p className="gmail-error" role="alert">{inputError}</p> : null}
      <div className="table-wrap"><table>
        <thead><tr><th>Produit</th><th>Unité</th><th>Quantité comptée</th><th>Dernier prix d&apos;achat HT</th><th>Valeur estimée du stock HT</th></tr></thead>
        <tbody>{current.lines.map(({ product, quantity, price, value, counted, missingPrice }) => <tr key={product.id}>
          <td><strong>{product.name}</strong></td>
          <td><span className="unit-tag">{product.unit}</span></td>
          <td><input aria-label={`Quantité comptée ${product.name}`} className="quantity-input" inputMode="decimal" onChange={(event) => { const parsed = parseCountedQuantity(event.target.value); if (parsed.status === "invalid") { setInputError(parsed.reason); return; } setInputError(undefined); setQuantities((currentValues) => ({ ...currentValues, [product.id]: parsed.status === "empty" ? null : parsed.value })); }} placeholder="" value={counted && quantity !== null ? formatQuantity(quantity) : ""} /></td>
          <td>{money(price, true)}</td>
          <td className="total-cell">{missingPrice ? <span className="muted">Sans prix</span> : money(value)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={4} scope="row">Total stock HT</th><td className="total-cell">{money(current.total)}</td></tr></tfoot>
      </table></div>
    </section>
    <SnapshotHistory
      onReopen={onReopen}
      onSelect={(id) => setSelectedSnapshotId((current) => (current === id ? undefined : id))}
      selectedId={selectedSnapshotId}
      snapshots={ledger.snapshots}
    />
    {selectedSnapshot ? <SnapshotDetail snapshot={selectedSnapshot} /> : null}
  </>;
}
