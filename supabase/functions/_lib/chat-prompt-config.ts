/**
 * _lib/chat-prompt-config.ts — Layer 1: Versioned System Prompt & Persona Layer.
 *
 * Exposes the strict YAML parser, runtime schema validator, active configuration,
 * and prompt version/hash metadata used by the chat edge function, semantic cache,
 * distributed tracing, and automated evaluation suite (`npm run eval`).
 */
export {
  ACTIVE_PROMPT_CONFIG,
  ACTIVE_PROMPT_HASH,
  ACTIVE_PROMPT_VERSION,
  ASSISTANT_PROMPT_YAML_V1,
  PromptConfigValidationError,
  computeConfigHash,
  getPromptMetadata,
  parseAndValidatePromptYaml,
  parseSimpleYaml,
  type AssistantPromptConfig,
} from "./chat-context.ts";
