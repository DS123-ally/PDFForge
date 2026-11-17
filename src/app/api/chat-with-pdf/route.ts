import { isChatProvider, providerLabel } from "@/lib/ai/chat-config";
import {
  requestProviderChat,
  type ProviderChatRequest,
} from "@/lib/ai/provider-server";
import { PublicEndpointError } from "@/lib/ai/public-endpoint";

export const runtime = "nodejs";
export const maxDuration = 120;
const MAX_REQUEST_BYTES = 100_000;
class RequestTooLarge extends Error {}

function reply(
  body: object,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

async function readBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("Missing body");
  const reader = request.body.getReader();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);
  const cancel = () => {
    void reader.cancel(signal.reason).catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  let bytes = 0;
  let text = "";
  const decoder = new TextDecoder();
  try {
    signal.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) throw new RequestTooLarge();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

function validHistory(value: unknown): value is ProviderChatRequest["history"] {
  return (
    Array.isArray(value) &&
    value.length <= 8 &&
    value.every((turn: unknown) => {
      if (!turn || typeof turn !== "object") return false;
      const { role, text } = turn as Record<string, unknown>;
      return (
        (role === "user" || role === "model") &&
        typeof text === "string" &&
        text.length <= 2000
      );
    })
  );
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return reply({ error: "This request must come from PDFForge." }, 403);
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return reply({ error: "Expected a JSON request." }, 415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES)
    return reply({ error: "The document excerpts are too long." }, 413);
  let parsed: unknown;
  try {
    parsed = await readBody(request);
  } catch (cause) {
    if (cause instanceof RequestTooLarge)
      return reply({ error: "The document excerpts are too long." }, 413);
    if (request.signal.aborted)
      return reply({ error: "The request was cancelled." }, 499);
    return reply({ error: "Invalid or incomplete JSON request." }, 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    return reply({ error: "Invalid request." }, 400);
  const { provider, model, apiKey, baseUrl, question, context, history } =
    parsed as Record<string, unknown>;
  if (
    !isChatProvider(provider) ||
    typeof model !== "string" ||
    !model.trim() ||
    model.length > 200 ||
    /[\u0000-\u001f\u007f]/.test(model) ||
    typeof apiKey !== "string" ||
    !apiKey.trim() ||
    apiKey.length > 2000 ||
    /[\u0000-\u0020\u007f]/.test(apiKey) ||
    typeof question !== "string" ||
    !question.trim() ||
    question.length > 2000 ||
    typeof context !== "string" ||
    !context.trim() ||
    context.length > 45_000 ||
    !validHistory(history) ||
    (provider === "compatible"
      ? typeof baseUrl !== "string" || !baseUrl.trim() || baseUrl.length > 2000
      : baseUrl !== undefined)
  )
    return reply(
      {
        error:
          "Check the provider, model ID, API key, question, and selected PDF text.",
      },
      400,
    );

  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(120_000),
  ]);
  try {
    const response = await requestProviderChat(
      {
        provider,
        model: model.trim(),
        apiKey,
        context,
        question,
        history,
        ...(provider === "compatible" ? { baseUrl: baseUrl as string } : {}),
      },
      signal,
    );
    if (!response.ok) {
      // Do not relay arbitrary upstream errors: they may echo keys or PDF text.
      void response.body?.cancel().catch(() => undefined);
      const label = providerLabel(provider);
      if ([503, 529].includes(response.status)) {
        const retryAfter = response.headers.get("Retry-After");
        return reply(
          {
            error: `${label} is temporarily busy. Please try again later.`,
            code: "provider_busy",
          },
          503,
          retryAfter && retryAfter.length <= 100
            ? { "Retry-After": retryAfter }
            : {},
        );
      }
      if ([401, 403].includes(response.status))
        return reply(
          {
            error: `${label} rejected the credentials or model access. Check your API key and account permissions.`,
          },
          response.status,
        );
      if (response.status === 429)
        return reply(
          {
            error: `${label} reported a rate or quota limit. Check your account limits and billing before trying again.`,
          },
          429,
        );
      if ([400, 404, 422].includes(response.status))
        return reply(
          {
            error: `${label} could not use this model or API configuration. Check the model ID, endpoint, and your account's access to the selected API.`,
          },
          400,
        );
      return reply(
        {
          error: `${label} could not answer this request. Please try again later.`,
        },
        502,
      );
    }
    if (
      !response.body ||
      response.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "text/event-stream"
    ) {
      void response.body?.cancel().catch(() => undefined);
      return reply(
        {
          error:
            "The provider did not return a supported event stream. Check the provider, model, and API URL.",
        },
        502,
      );
    }
    return new Response(response.body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (cause) {
    if (request.signal.aborted)
      return reply({ error: "The request was cancelled." }, 499);
    if (cause instanceof PublicEndpointError)
      return reply({ error: cause.message }, 400);
    if (
      signal.aborted ||
      (cause instanceof Error && cause.name === "TimeoutError")
    )
      return reply(
        {
          error:
            "The provider did not start responding within two minutes. Try a shorter question or fewer PDFs.",
        },
        504,
      );
    return reply(
      {
        error:
          "Could not reach the selected AI provider. Check the network and API URL, then try again.",
      },
      502,
    );
  }
}
