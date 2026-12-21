import { getConfig } from '../database.ts';
import { validateLocalLlmEndpoint } from '../security.ts';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmResponse {
  content: string;
  provider: string;
  model: string;
  usedFallback: boolean;
  latencyMs: number;
}

export interface LocalLlmProbeResult {
  reachable: boolean;
  baseUrl: string;
  configuredModel: string;
  availableModels: string[];
  latencyMs: number;
  message: string;
}

export function getLocalLlmSettings(): { baseUrl: string; model: string; hasApiKey: boolean } {
  const baseUrl = getConfig('local_llm_base_url') || process.env.LOCAL_LLM_BASE_URL || 'http://127.0.0.1:11434/v1';
  const model = getConfig('local_llm_model') || process.env.LOCAL_LLM_MODEL || 'qwen2.5-coder:14b';
  const hasApiKey = Boolean(process.env.LOCAL_LLM_API_KEY);
  return { baseUrl, model, hasApiKey };
}

/**
 * Probes the configured private local OpenAI-compatible inference server (Ollama / vLLM / llama.cpp / LM Studio).
 * Strictly isolated by validateLocalLlmEndpoint so prompts never leak to external cloud providers.
 */
export async function probeLocalLlm(): Promise<LocalLlmProbeResult> {
  const { baseUrl, model } = getLocalLlmSettings();
  const validation = validateLocalLlmEndpoint(baseUrl);
  const start = Date.now();

  if (!validation.valid || !validation.normalizedUrl) {
    return {
      reachable: false,
      baseUrl,
      configuredModel: model,
      availableModels: [],
      latencyMs: Date.now() - start,
      message: validation.reason || 'Endpoint rejected by Local LLM Isolation Guard.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (process.env.LOCAL_LLM_API_KEY) {
      headers.Authorization = `Bearer ${process.env.LOCAL_LLM_API_KEY}`;
    }
    const res = await fetch(`${validation.normalizedUrl}/models`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        reachable: false,
        baseUrl: validation.normalizedUrl,
        configuredModel: model,
        availableModels: [],
        latencyMs: Date.now() - start,
        message: `Local endpoint responded with HTTP ${res.status}. Sovereign deterministic fallback remains active.`,
      };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const availableModels = Array.isArray(json?.data)
      ? json.data.map((m) => m.id).filter((id): id is string => Boolean(id))
      : [];
    return {
      reachable: true,
      baseUrl: validation.normalizedUrl,
      configuredModel: model,
      availableModels,
      latencyMs: Date.now() - start,
      message: `Connected to private local inference server (${availableModels.length} models discovered).`,
    };
  } catch {
    return {
      reachable: false,
      baseUrl: validation.normalizedUrl,
      configuredModel: model,
      availableModels: [],
      latencyMs: Date.now() - start,
      message: 'No local Ollama/vLLM daemon detected on loopback. Deterministic Sovereign Core is handling inference offline with zero telemetry.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Invokes the privately hosted local OpenAI-compatible LLM, falling back cleanly
 * to the caller's deterministic Sovereign Core synthesizer when offline.
 */
export async function invokeLocalLlm(
  messages: LlmMessage[],
  deterministicFallback: () => string,
  options?: { temperature?: number; maxTokens?: number }
): Promise<LlmResponse> {
  const { baseUrl, model } = getLocalLlmSettings();
  const validation = validateLocalLlmEndpoint(baseUrl);
  const start = Date.now();

  if (validation.valid && validation.normalizedUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (process.env.LOCAL_LLM_API_KEY) {
        headers.Authorization = `Bearer ${process.env.LOCAL_LLM_API_KEY}`;
      }

      const res = await fetch(`${validation.normalizedUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          temperature: options?.temperature ?? 0.3,
          max_tokens: options?.maxTokens ?? 1024,
          stream: false,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data?.choices?.[0]?.message?.content?.trim();
        if (content) {
          return {
            content,
            provider: `Local Private LLM (${validation.normalizedUrl})`,
            model,
            usedFallback: false,
            latencyMs: Date.now() - start,
          };
        }
      }
    } catch {
      // Expected when no local Ollama/vLLM server is running on loopback; proceed cleanly to deterministic sovereign fallback.
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    content: deterministicFallback(),
    provider: 'ONVI Deterministic Sovereign Core (Offline Local)',
    model: `${model} [deterministic-fallback]`,
    usedFallback: true,
    latencyMs: Date.now() - start,
  };
}
