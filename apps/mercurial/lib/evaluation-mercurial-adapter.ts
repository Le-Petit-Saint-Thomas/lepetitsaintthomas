import type { AssessedInvoice } from './contracts';
import type { BenchmarkDocument } from './evaluation-mercurial';

/** Maps the actual assessed pipeline into the scorer's deliberately small interface. */
export function benchmarkFromAssessments(id: string, sha256: string, assessed: AssessedInvoice[]): BenchmarkDocument {
  return {
    id, sha256,
    invoices: assessed.map(invoice => ({
      number: invoice.invoiceNumber,
      classification: invoice.status === 'accepted' ? 'purchase' : invoice.status === 'excluded' ? 'excluded' : 'indeterminate',
      lines: invoice.lines.filter(line => line.printed.kind === 'product' || line.printed.kind === 'unknown').map(line => ({
        id: line.id,
        label: line.description,
        sourceText: line.printed.rawText,
        supplierReference: line.printed.supplierReference?.value ?? null,
        printed: {
          quantity: line.printed.quantity?.value ?? null,
          unitPrice: line.printed.unitPrice?.value ?? null,
          lineTotal: line.printed.netAmount?.value ?? null,
        },
        baseQuantity: line.baseQuantity,
        baseUnit: line.unit,
        normalizedPrice: invoice.status === 'accepted' && line.status === 'ready' ? line.unitPrice : null,
      })),
    })),
  };
}
