import { AsyncLocalStorage } from "node:async_hooks";
import type { AssessmentIdentity, PdfSource } from "../contracts";
import type { PrivateReceiptScope } from "../private-storage";
import type { ModelProfile } from "./model-profile";

export type SourceProofReceipt = { attempt: string; stage: "financial" | "financial-recovery" | "role" | "native-v3";
  request: Buffer; response: Buffer; images: Buffer[]; profile: ModelProfile };
type NativeSourceV3Session = { source: PdfSource; identity: AssessmentIdentity; scope: PrivateReceiptScope;
  receipts: SourceProofReceipt[]; selected: string[]; dispatched: number };

export const nativeSourceV3Sessions = new AsyncLocalStorage<NativeSourceV3Session>();

/** Optional observers and their async descendants do not own business proof. */
export function withoutNativeSourceV3Session<T>(work: () => T): T {
  return nativeSourceV3Sessions.exit(work);
}
