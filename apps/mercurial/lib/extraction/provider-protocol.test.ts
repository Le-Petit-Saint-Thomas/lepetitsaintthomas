import { describe, expect, it } from "vitest";
import { resolveModelProfile } from "./model-profile";
import { buildProviderRequest, parseProviderEnvelope } from "./provider-protocol";
const parts = [{ type: "text" as const, text: "PAGE 1\nfull native source hash abc" }, { type: "image_url" as const, image_url: { url: "data:image/png;base64,AA==" } }, { type: "text" as const, text: "second source" }];
const completed = () => ({ object: "response", id: "resp-synthetic", model: "gpt-6-luna", status: "completed", output: [{ type: "reasoning", summary: [] }, { type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: '{"complete":true}' }] }] });
describe("provider wire protocol", () => {
  it("flash_wire_bytes_unchanged", () => {
    expect(buildProviderRequest(resolveModelProfile("deepseek-v4.1-flash"), "UNCHANGED SYSTEM", parts, 48000)).toEqual({ endpoint: "https://opencode.ai/zen/go/v1/chat/completions", body: JSON.stringify({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max", response_format: { type: "json_object" }, max_tokens: 48000, messages: [{ role: "system", content: "UNCHANGED SYSTEM" }, { role: "user", content: parts }] }) });
  });
  it("luna_responses_maps_identical_ordered_source_parts", () => {
    const request = buildProviderRequest(resolveModelProfile("gpt-6-luna"), "UNCHANGED SYSTEM", parts, 24000);
    expect(request.endpoint).toBe("https://opencode.ai/zen/go/v1/responses");
    expect(JSON.parse(request.body)).toEqual({ model: "gpt-6-luna", reasoning: { effort: "max" }, max_output_tokens: 24000, text: { format: { type: "json_object" } }, stream: false, input: [{ role: "system", content: [{ type: "input_text", text: "UNCHANGED SYSTEM" }] }, { role: "user", content: [{ type: "input_text", text: parts[0]!.text }, { type: "input_image", image_url: "data:image/png;base64,AA==" }, { type: "input_text", text: "second source" }] }] });
  });
  it("direct OpenAI sends the unchanged source parts in stateless Responses JSON mode", () => {
    const request = buildProviderRequest(resolveModelProfile("gpt-6-luna", "openai", "max", "global"), "UNCHANGED JSON SYSTEM", parts, 48000);
    expect(request.endpoint).toBe("https://api.openai.com/v1/responses");
    expect(JSON.parse(request.body)).toEqual({ model: "gpt-6-luna", reasoning: { effort: "max" }, max_output_tokens: 48000,
      text: { format: { type: "json_object" } }, stream: false, store: false,
      input: [{ role: "system", content: [{ type: "input_text", text: "UNCHANGED JSON SYSTEM" }] },
        { role: "user", content: [{ type: "input_text", text: "PAGE 1\nfull native source hash abc" },
          { type: "input_image", image_url: "data:image/png;base64,AA==" }, { type: "input_text", text: "second source" }] }] });
    const profile = resolveModelProfile("gpt-6-luna", "openai", "max", "global");
    expect(parseProviderEnvelope(completed(), profile)).toEqual({ model: "gpt-6-luna", text: '{"complete":true}' });
    expect(() => parseProviderEnvelope({ ...completed(), status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }, profile))
      .toThrow(expect.objectContaining({ code: "incomplete" }));
  });
  it("accepts_completed_response_with_reasoning", () => {
    expect(parseProviderEnvelope({ ...completed(), usage: { output_tokens: 2 } }, resolveModelProfile("gpt-6-luna"))).toEqual({ model: "gpt-6-luna", text: '{"complete":true}' });
    expect(parseProviderEnvelope({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop", message: { content: "{}" } }] }, resolveModelProfile("deepseek-v4.1-flash"))).toEqual({ model: "deepseek-v4.1-flash", text: "{}" });
  });
  it.each([
    ["missing model", { model: undefined }, "invalid_response"], ["wrong model", { model: "deepseek-v4.1-flash" }, "invalid_response"], ["unknown model", { model: "unknown" }, "invalid_response"],
    ["wrong object", { object: "chat.completion" }, "invalid_response"], ["missing id", { id: "" }, "invalid_response"], ["incomplete", { status: "incomplete" }, "incomplete"], ["failed", { status: "failed" }, "invalid_response"],
    ["error", { error: { message: "private" } }, "invalid_response"], ["incomplete details", { incomplete_details: {} }, "incomplete"], ["no assistant", { output: [] }, "invalid_response"],
    ["two assistants", { output: [completed().output[1], completed().output[1]] }, "invalid_response"], ["tool", { output: [{ type: "function_call" }] }, "invalid_response"], ["top level only", { output: [], output_text: "{}" }, "invalid_response"],
    ["two texts", { output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "{}" }, { type: "output_text", text: "{}" }] }] }, "invalid_response"],
    ["refusal", { output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "private" }] }] }, "suspended"],
    ["unfinished message", { output: [{ type: "message", role: "assistant", status: "incomplete", content: [{ type: "output_text", text: "{}" }] }] }, "incomplete"],
  ])("rejects_ambiguous_or_unfinished_response: %s", (_name, patch, code) => {
    expect(() => parseProviderEnvelope({ ...completed(), ...patch }, resolveModelProfile("gpt-6-luna"))).toThrow(expect.objectContaining({ code }));
  });
  it("rejects_ambiguous_chat_and_never_leaks_model", () => {
    for (const model of [undefined, "gpt-6-luna", "private"]) expect(() => parseProviderEnvelope({ model, choices: [{ finish_reason: "stop", message: { content: "{}" } }] }, resolveModelProfile("deepseek-v4.1-flash"))).toThrow(expect.objectContaining({ code: "invalid_response", message: "Provider model does not match the selected profile" }));
    expect(() => parseProviderEnvelope({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop", message: { content: "{}" } }, { finish_reason: "stop", message: { content: "{}" } }] }, resolveModelProfile("deepseek-v4.1-flash"))).toThrow();
    expect(() => parseProviderEnvelope("not JSON", resolveModelProfile("gpt-6-luna"))).toThrow();
  });
});

describe("explicit refusal precedence", () => {
  const refusal = { type: "message", role: "assistant", status: "completed", content: [{ type: "refusal", refusal: "SYNTHETIC_REFUSAL" }] };
  it.each([
    ["duplicate assistant plus refusal", { output: [completed().output[1], refusal] }],
    ["incomplete wrapper plus refusal", { status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [refusal] }],
    ["incomplete message plus refusal", { output: [{ ...refusal, status: "incomplete" }] }],
    ["malformed wrapper plus refusal", { object: "wrong", id: undefined, output: [refusal] }],
  ])("suspends %s before malformed/incomplete checks", (_name, patch) => {
    expect(() => parseProviderEnvelope({ ...completed(), ...patch }, resolveModelProfile("gpt-6-luna"))).toThrow(expect.objectContaining({ code: "suspended", retry: "suspended" }));
  });
  it("suspends duplicate Flash choices containing explicit refusal", () => {
    expect(() => parseProviderEnvelope({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop", message: { content: "{}" } }, { finish_reason: "length", message: { refusal: "SYNTHETIC_REFUSAL" } }] }, resolveModelProfile("deepseek-v4.1-flash"))).toThrow(expect.objectContaining({ code: "suspended" }));
  });
  it("enforces model binding before compound refusal", () => {
    expect(() => parseProviderEnvelope({ ...completed(), model: "foreign", output: [refusal] }, resolveModelProfile("gpt-6-luna"))).toThrow(expect.objectContaining({ code: "invalid_response", message: "Provider model does not match the selected profile" }));
  });
});
