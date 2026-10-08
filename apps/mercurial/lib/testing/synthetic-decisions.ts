/** Synthetic protocol values only; never a captured provider response. */
export function syntheticDecisionsResponse() {
  return {
    model: "gpt-6-luna",
    answers: [
      { name: "document_type", type: "choice", choice: "invoice", confidence: 0.8,
        probabilities: [{ value: "invoice", probability: 0.8 }, { value: "credit_note", probability: 0.04 },
          { value: "quotation", probability: 0.04 }, { value: "delivery_note", probability: 0.04 },
          { value: "other", probability: 0.04 }, { value: "uncertain", probability: 0.04 }] },
      { name: "restaurant_role", type: "choice", choice: "buyer", confidence: 0.8,
        probabilities: [{ value: "buyer", probability: 0.8 }, { value: "seller", probability: 0.05 },
          { value: "other_buyer", probability: 0.05 }, { value: "mention_only", probability: 0.05 },
          { value: "uncertain", probability: 0.05 }] },
      { name: "readability", type: "choice", choice: "readable", confidence: 0.85,
        probabilities: [{ value: "readable", probability: 0.85 }, { value: "partially_readable", probability: 0.05 },
          { value: "unreadable", probability: 0.05 }, { value: "uncertain", probability: 0.05 }] },
    ],
    usage: { input_tokens: 120, output_tokens: 0, total_tokens: 120,
      input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } },
  };
}

export const syntheticScreeningJpeg = "data:image/jpeg;base64,/9j/wAALCAABAAEBAREA/9oACAEBAAA/AP/Z";
