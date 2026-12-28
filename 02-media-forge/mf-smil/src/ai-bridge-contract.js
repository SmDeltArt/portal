export const AI_BRIDGE_SCHEMA = "smdeltart.mf-smil-studio.ai-bridge";
export const AI_BRIDGE_VERSION = 1;

export const AI_BRIDGE_TASKS = Object.freeze([
  "generate-svg",
  "improve-svg",
  "generate-logo",
  "generate-icon",
  "generate-background",
  "generate-smil-animation",
  "analyze-reference-style",
]);

export function buildAIRequestPayload({
  task,
  prompt,
  stylePreset,
  reference,
  targetRole,
  formatKey,
  model,
  temperature,
}) {
  return {
    schema: AI_BRIDGE_SCHEMA,
    schemaVersion: AI_BRIDGE_VERSION,
    sourceApp: "mf-smil-studio",
    createdAt: new Date().toISOString(),
    task,
    targetRole,
    formatKey,
    stylePreset,
    reference,
    request: {
      model,
      temperature,
      prompt,
    },
  };
}
