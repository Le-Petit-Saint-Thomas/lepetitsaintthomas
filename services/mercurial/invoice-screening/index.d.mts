export const CLEF_MODEL: '@cf/cloudflare/clef';
export const CLEF_LIMITS: Readonly<{
  pages: number;
  imageBytes: number;
  totalImageBytes: number;
  pixels: number;
  bodyBytes: number;
  responseBytes: number;
  timeoutMs: number;
}>;

export type DocumentChoice = 'invoice' | 'credit_note' | 'quotation' | 'delivery_note' | 'other' | 'uncertain';
export type BuyerChoice = 'buyer' | 'seller' | 'other_buyer' | 'mention_only' | 'uncertain';
export type ReadabilityChoice = 'readable' | 'partially_readable' | 'unreadable' | 'uncertain';
export interface ScreeningChoice<Choice extends string> {
  choice: Choice;
  probabilities: Record<Choice, number>;
  confidence: number;
}
export interface ClefScreening {
  version: 1;
  model: typeof CLEF_MODEL;
  pages: number[];
  documentType: ScreeningChoice<DocumentChoice>;
  buyerRole: ScreeningChoice<BuyerChoice>;
  readability: ScreeningChoice<ReadabilityChoice>;
  usage: { inputTokens: number; outputTokens: number };
}
export interface ScreeningInput {
  version: 1;
  pageCount: number;
  pages: { page: number; image: string }[];
  identity: { buyerNames: string[]; buyerTaxIds: string[] };
}
export interface ClefAiBinding {
  run(model: typeof CLEF_MODEL, input: unknown): Promise<unknown>;
}
export interface ScreeningEnvironment {
  MERCURIAL_CLEF_KEY: string;
  AI: ClefAiBinding;
}

export function validClefKey(value: unknown): value is string;
export function validateScreeningInput(raw: unknown): ScreeningInput;
export function normalizeClefResponse(raw: unknown, pages: readonly number[]): ClefScreening;
export function parseScreeningResponse(raw: unknown, expectedPages: readonly number[]): ClefScreening;
declare const worker: { fetch(request: Request, environment: ScreeningEnvironment): Promise<Response> };
export default worker;
