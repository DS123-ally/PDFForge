"use client";

import {
  Check,
  Copy,
  FileText,
  KeyRound,
  MessageSquareText,
  Send,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { extractTextFromPdf } from "@/lib/pdf/extract-text";
import {
  selectPdfContext,
  splitExtractedPages,
  type PdfPageText,
} from "@/lib/ai/pdf-context";
import { readChatTextStream } from "@/lib/ai/chat-stream";
import { requestPdfChat } from "@/lib/ai/chat-request";
import {
  CHAT_PROVIDERS,
  CONNECTION_STORAGE,
  LEGACY_KEY_STORAGE,
  parseSavedConnection,
  providerLabel,
  type ChatProvider,
  type SavedChatConnection,
} from "@/lib/ai/chat-config";
import { availablePdfName, parsePdfCitations } from "@/lib/ai/pdf-citations";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { Modal } from "@/components/ui/modal";

const MAX_FILES = 10;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

type Document = { id: string; name: string; file: File; pages: PdfPageText[] };
type Message = {
  id: string;
  role: "user" | "model";
  text: string;
  status?: "streaming" | "complete" | "stopped" | "interrupted";
};

export function ChatWithPdf() {
  const [draft, setDraft] = useState<SavedChatConnection>({
    provider: "gemini",
    model: "",
    apiKey: "",
  });
  const [connection, setConnection] = useState<SavedChatConnection | null>(
    null,
  );
  const [rememberKey, setRememberKey] = useState(false);
  const connectionReady = Boolean(
    connection &&
    connection.provider === draft.provider &&
    connection.model === draft.model.trim() &&
    connection.apiKey === draft.apiKey.trim() &&
    (connection.baseUrl ?? "") === (draft.baseUrl ?? "").trim(),
  );
  const [documents, setDocuments] = useState<Document[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [chatStatus, setChatStatus] = useState("");
  const [citation, setCitation] = useState<{
    documentId: string;
    pageNumber: number;
  } | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    },
    [],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(CONNECTION_STORAGE);
        const saved = stored ? parseSavedConnection(stored) : null;
        if (saved) {
          setDraft(saved);
          setConnection(saved);
          setRememberKey(true);
        } else {
          const legacy = window.localStorage.getItem(LEGACY_KEY_STORAGE);
          if (legacy && legacy.length <= 2000) {
            setDraft({ provider: "gemini", model: "", apiKey: legacy });
            setRememberKey(true);
          }
        }
      } catch {
        // Storage can be disabled; the key still works for this tab.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages, asking]);

  function saveConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (asking || reading) return;
    const saved: SavedChatConnection = {
      provider: draft.provider,
      model: draft.model.trim(),
      apiKey: draft.apiKey.trim(),
      ...(draft.provider === "compatible"
        ? { baseUrl: draft.baseUrl?.trim() }
        : {}),
    };
    if (!saved.model || !saved.apiKey) {
      setError("Enter the model ID and API key for your provider.");
      return;
    }
    if (saved.provider === "compatible") {
      try {
        const url = new URL(saved.baseUrl ?? "");
        if (
          url.protocol !== "https:" ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          throw new Error("Invalid endpoint");
        saved.baseUrl = url.href.replace(/\/$/, "");
      } catch {
        setError(
          "Enter a public HTTPS base URL without credentials, query parameters, or a fragment.",
        );
        return;
      }
    }
    setConnection(saved);
    setDraft(saved);
    setError("");
    try {
      if (rememberKey)
        window.localStorage.setItem(CONNECTION_STORAGE, JSON.stringify(saved));
      else window.localStorage.removeItem(CONNECTION_STORAGE);
      window.localStorage.removeItem(LEGACY_KEY_STORAGE);
    } catch {
      if (rememberKey)
        setError(
          "The connection is active, but this browser could not remember it.",
        );
    }
  }

  function clearKey() {
    setConnection(null);
    setDraft((current) => ({ ...current, apiKey: "" }));
    setRememberKey(false);
    try {
      window.localStorage.removeItem(CONNECTION_STORAGE);
      window.localStorage.removeItem(LEGACY_KEY_STORAGE);
    } catch {
      /* storage unavailable */
    }
  }

  function changeRememberKey(remember: boolean) {
    setRememberKey(remember);
    try {
      if (remember && connectionReady && connection)
        window.localStorage.setItem(
          CONNECTION_STORAGE,
          JSON.stringify(connection),
        );
      if (!remember) {
        window.localStorage.removeItem(CONNECTION_STORAGE);
        window.localStorage.removeItem(LEGACY_KEY_STORAGE);
      }
    } catch {
      if (remember) setError("This browser could not remember the connection.");
    }
  }

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (files.length + documents.length > MAX_FILES) {
      setError(`Choose up to ${MAX_FILES} PDFs in total.`);
      return;
    }
    setError("");
    setReading(true);
    const added: Document[] = [];
    const failures: string[] = [];
    const usedNames = new Set(documents.map(({ name }) => name));
    try {
      for (const file of files) {
        if (
          !file.name.toLowerCase().endsWith(".pdf") ||
          file.size > MAX_FILE_BYTES
        ) {
          failures.push(`${file.name}: choose a PDF under 20 MB.`);
          continue;
        }
        try {
          const extracted = await extractTextFromPdf(file, {
            ocrEmptyPages: false,
          });
          const name = availablePdfName(file.name, usedNames);
          const pages = splitExtractedPages(name, extracted);
          if (!pages.length) {
            failures.push(
              `${file.name}: no selectable text found. Scanned PDFs need OCR first.`,
            );
            continue;
          }
          usedNames.add(name);
          added.push({ id: crypto.randomUUID(), name, file, pages });
        } catch {
          failures.push(
            `${file.name}: could not read this PDF. Check whether it is damaged or password protected.`,
          );
        }
      }
      if (added.length) {
        setDocuments((current) => [...current, ...added]);
        setMessages([]);
        setCitation(null);
      }
      if (failures.length) setError(failures.join(" "));
    } finally {
      setReading(false);
    }
  }

  async function sendQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = question.trim();
    if (
      !prompt ||
      !connectionReady ||
      !connection ||
      asking ||
      reading ||
      activeRequest.current
    )
      return;
    const pages = documents.flatMap((document) => document.pages);
    if (!pages.length) return;
    const context = selectPdfContext(pages, prompt);
    const prior = messages
      .filter((message) => message.text.trim())
      .slice(-6)
      .map((message) => ({
        role: message.role,
        text: message.text.slice(0, 2000),
      }));
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(120_000),
    ]);
    const questionId = crypto.randomUUID();
    const answerId = crypto.randomUUID();
    activeRequest.current = controller;
    setMessages((current) => [
      ...current,
      { id: questionId, role: "user", text: prompt },
      { id: answerId, role: "model", text: "", status: "streaming" },
    ]);
    setQuestion("");
    setError("");
    setAsking(true);
    setChatStatus(`Asking ${providerLabel(connection.provider)}...`);
    let receivedText = false;
    const updateAnswer = (update: (message: Message) => Message) => {
      setMessages((current) =>
        current.map((message) =>
          message.id === answerId ? update(message) : message,
        ),
      );
    };
    try {
      const response = await requestPdfChat(
        {
          ...connection,
          context,
          history: prior,
          question: prompt,
        },
        setChatStatus,
        signal,
      );
      await readChatTextStream(
        response,
        (chunk) => {
          if (signal.aborted || activeRequest.current !== controller) return;
          receivedText ||= Boolean(chunk.trim());
          setChatStatus("Receiving answer...");
          updateAnswer((message) => ({
            ...message,
            text: message.text + chunk,
          }));
        },
        signal,
        connection.provider,
      );
      if (activeRequest.current === controller)
        updateAnswer((message) => ({ ...message, status: "complete" }));
    } catch (cause) {
      if (activeRequest.current !== controller) return;
      if (!receivedText) {
        setMessages((current) =>
          current.filter(
            (message) => message.id !== questionId && message.id !== answerId,
          ),
        );
        setQuestion(prompt);
      } else {
        updateAnswer((message) => ({
          ...message,
          status: controller.signal.aborted ? "stopped" : "interrupted",
        }));
      }
      if (controller.signal.aborted) return;
      setError(
        cause instanceof Error && cause.name === "TimeoutError"
          ? receivedText
            ? "The provider took too long to finish. The answer shown is incomplete."
            : "The provider took too long to respond. Your question is ready to try again."
          : cause instanceof Error
            ? cause.message
            : "Could not get an answer.",
      );
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setAsking(false);
        setChatStatus(controller.signal.aborted ? "Generation stopped." : "");
      }
    }
  }

  const citedDocument = documents.find(
    (document) => document.id === citation?.documentId,
  );

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
      <aside className="space-y-5" aria-label="Chat setup">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <KeyRound aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">AI connection</h2>
              <p className="text-sm text-zinc-500">
                {connectionReady ? "Ready" : "Save your settings to connect"}
              </p>
            </div>
          </div>
          <form className="mt-4" onSubmit={saveConnection}>
            <fieldset className="space-y-3" disabled={asking || reading}>
              <div>
                <label
                  className="mb-1.5 block text-sm font-medium"
                  htmlFor="chat-provider"
                >
                  Provider
                </label>
                <select
                  className="w-full min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm outline-none focus:border-red-500"
                  id="chat-provider"
                  onChange={(event) => {
                    // Credentials never carry across providers or destinations.
                    setDraft({
                      provider: event.target.value as ChatProvider,
                      model: "",
                      apiKey: "",
                    });
                    setConnection(null);
                    setError("");
                  }}
                  value={draft.provider}
                >
                  {CHAT_PROVIDERS.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {draft.provider === "compatible" && (
                <div>
                  <label
                    className="mb-1.5 block text-sm font-medium"
                    htmlFor="chat-base-url"
                  >
                    API base URL
                  </label>
                  <input
                    autoComplete="off"
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm outline-none focus:border-red-500"
                    id="chat-base-url"
                    maxLength={2000}
                    onChange={(event) => {
                      const baseUrl = event.target.value;
                      setDraft((current) => ({
                        ...current,
                        baseUrl,
                        apiKey: "",
                      }));
                      setConnection(null);
                    }}
                    placeholder="https://api.example.com/v1"
                    required
                    type="url"
                    value={draft.baseUrl ?? ""}
                  />
                  <p className="mt-1.5 text-xs leading-5 text-zinc-500">
                    Public HTTPS endpoint with streaming Chat Completions
                    support. Include its API version path; PDFForge adds
                    /chat/completions.
                  </p>
                </div>
              )}
              <div>
                <label
                  className="mb-1.5 block text-sm font-medium"
                  htmlFor="chat-model"
                >
                  Model ID
                </label>
                <input
                  autoCapitalize="none"
                  autoComplete="off"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm outline-none focus:border-red-500"
                  id="chat-model"
                  maxLength={200}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  placeholder="Enter a model ID from your provider"
                  required
                  spellCheck={false}
                  value={draft.model}
                />
                <p className="mt-1.5 text-xs leading-5 text-zinc-500">
                  Use any text model your account can access through the
                  selected API. Availability, usage charges, and limits depend
                  on your provider.
                </p>
              </div>
              <div>
                <label
                  className="mb-1.5 block text-sm font-medium"
                  htmlFor="chat-api-key"
                >
                  API key
                </label>
                <input
                  id="chat-api-key"
                  autoComplete="off"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm outline-none focus:border-red-500"
                  maxLength={2000}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      apiKey: event.target.value,
                    }))
                  }
                  placeholder="Enter this provider’s API key"
                  required
                  type="password"
                  value={draft.apiKey}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input
                  checked={rememberKey}
                  onChange={(event) => changeRememberKey(event.target.checked)}
                  type="checkbox"
                />
                Remember connection on this device
              </label>
              <button
                className="w-full rounded-xl bg-zinc-950 px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-zinc-400"
                disabled={
                  !draft.apiKey.trim() ||
                  !draft.model.trim() ||
                  (draft.provider === "compatible" && !draft.baseUrl?.trim())
                }
                type="submit"
              >
                Save connection
              </button>
            </fieldset>
          </form>
          <div className="mt-3 flex items-center justify-between text-sm">
            {connectionReady && connection && (
              <span
                className="min-w-0 truncate pr-2 text-zinc-500"
                title={connection.model}
              >
                {providerLabel(connection.provider)} · {connection.model}
              </span>
            )}
            {(connection || draft.apiKey || rememberKey) && (
              <button
                className="text-zinc-500 underline hover:text-red-700"
                disabled={asking || reading}
                onClick={clearKey}
                type="button"
              >
                Remove key
              </button>
            )}
          </div>
          {rememberKey && (
            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Remembered connections include your API key and are stored
              unencrypted in this browser. Avoid this option on a shared device.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <FileText aria-hidden="true" className="size-5" />
            <h2 className="font-semibold">PDFs</h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
              {documents.length}/{MAX_FILES}
            </span>
          </div>
          <input
            accept=".pdf,application/pdf"
            className="sr-only"
            disabled={reading || asking || documents.length >= MAX_FILES}
            id="chat-pdf-files"
            multiple
            onChange={addFiles}
            ref={fileInput}
            type="file"
          />
          <button
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={reading || asking || documents.length >= MAX_FILES}
            onClick={() => fileInput.current?.click()}
            type="button"
          >
            <Upload aria-hidden="true" className="size-4" />
            {reading ? "Reading PDFs..." : "Upload PDFs"}
          </button>
          {documents.length ? (
            <ul className="mt-4 space-y-2">
              {documents.map((document) => (
                <li
                  className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-sm"
                  key={document.id}
                >
                  <span className="min-w-0 truncate" title={document.name}>
                    {document.name}
                    <span className="ml-1 text-zinc-500">
                      ({document.pages.length} text pages)
                    </span>
                  </span>
                  <button
                    aria-label={`Remove ${document.name}`}
                    className="shrink-0 rounded p-1 hover:bg-zinc-200"
                    disabled={asking || reading}
                    onClick={() => {
                      setDocuments((current) =>
                        current.filter((entry) => entry.id !== document.id),
                      );
                      setMessages([]);
                      setCitation(null);
                    }}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-zinc-500">
              <FileText aria-hidden="true" className="size-11" />
              <p>No PDFs uploaded</p>
            </div>
          )}
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            Each file can be up to 20 MB. Scanned pages without selectable text
            need OCR first.
          </p>
        </section>
      </aside>

      <section
        aria-label="Chat with PDF"
        className="flex h-[540px] min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs sm:h-[560px]"
      >
        <header className="flex items-center gap-3 border-b border-zinc-200 p-5">
          <span className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <MessageSquareText aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold">Chat with PDF</h2>
            <p className="text-sm text-zinc-500">
              {documents.length
                ? `${documents.length} PDF${documents.length === 1 ? "" : "s"} ready`
                : "Upload PDFs to start"}
            </p>
          </div>
        </header>
        <div
          aria-live="polite"
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6"
        >
          {messages.length ? (
            messages.map((message) => (
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 whitespace-pre-wrap ${message.role === "user" ? "ml-auto bg-zinc-900 text-white" : "border border-zinc-200 bg-zinc-50 text-zinc-900"}`}
                key={message.id}
              >
                {message.role === "model" ? (
                  <ChatAnswer
                    message={message}
                    documents={documents}
                    onCitation={(documentId, pageNumber) =>
                      setCitation({ documentId, pageNumber })
                    }
                  />
                ) : (
                  message.text
                )}
              </div>
            ))
          ) : (
            <div className="flex h-full min-h-72 flex-col items-center justify-center text-center">
              <MessageSquareText
                aria-hidden="true"
                className="size-12 text-zinc-400"
              />
              <h3 className="mt-5 text-xl font-semibold">Ready to Chat</h3>
              <p className="mt-2 text-zinc-500">
                {!connectionReady
                  ? "Choose a provider and save your connection to start"
                  : documents.length
                    ? "Ask a question about your PDFs"
                    : "Upload PDFs to start"}
              </p>
            </div>
          )}
          {chatStatus && (
            <p className="text-sm text-zinc-500" role="status">
              {chatStatus}
            </p>
          )}
          <div ref={chatEnd} />
        </div>
        <div className="border-t border-zinc-200 p-4 sm:p-5">
          {error && (
            <p
              className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          <p className="mb-3 text-xs leading-5 text-zinc-600">
            When you ask, selected PDF text, source names and page numbers, your
            question, recent chat history, and your API key pass through
            PDFForge to{" "}
            {connectionReady && connection
              ? providerLabel(connection.provider)
              : "your selected provider"}
            . The original PDF stays on your device. Answers use selected
            excerpts and may miss information elsewhere in the files.
          </p>
          <form className="flex gap-2" onSubmit={sendQuestion}>
            <label className="sr-only" htmlFor="pdf-question">
              Ask a question
            </label>
            <input
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 outline-none focus:border-red-500 disabled:opacity-50"
              disabled={
                !connectionReady || !documents.length || reading || asking
              }
              id="pdf-question"
              maxLength={2000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask anything about your PDFs..."
              value={question}
            />
            {asking ? (
              <button
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3 text-sm font-medium text-zinc-900 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
                key="stop"
                onClick={(event) => {
                  event.preventDefault();
                  activeRequest.current?.abort();
                }}
                type="button"
              >
                <Square aria-hidden="true" className="size-4" />
                Stop generating
              </button>
            ) : (
              <button
                aria-label="Send question"
                key="send"
                className="rounded-xl bg-zinc-950 px-4 text-white disabled:cursor-not-allowed disabled:bg-zinc-400"
                disabled={
                  !question.trim() ||
                  !connectionReady ||
                  !documents.length ||
                  reading ||
                  asking
                }
                type="submit"
              >
                <Send aria-hidden="true" className="size-5" />
              </button>
            )}
          </form>
        </div>
      </section>
      <Modal
        className="max-w-5xl"
        open={Boolean(citedDocument && citation)}
        title={
          citedDocument && citation
            ? `${citedDocument.name} · Page ${citation.pageNumber}`
            : "PDF source"
        }
        onClose={() => setCitation(null)}
      >
        {citedDocument && citation ? (
          <PdfViewer
            compact
            file={citedDocument.file}
            initialPage={citation.pageNumber}
            key={`${citedDocument.id}:${citation.pageNumber}`}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function ChatAnswer({
  message,
  documents,
  onCitation,
}: {
  message: Message;
  documents: Document[];
  onCitation: (documentId: string, pageNumber: number) => void;
}) {
  const [copyStatus, setCopyStatus] = useState<
    "idle" | "copying" | "copied" | "error"
  >("idle");
  async function copyAnswer() {
    setCopyStatus("copying");
    try {
      await navigator.clipboard.writeText(message.text);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <>
      <div className="break-words">
        {parsePdfCitations(message.text, documents).map((part, index) =>
          part.type === "citation" ? (
            <button
              aria-label={`Open ${part.text.slice(1, -1)}`}
              className="inline rounded px-0.5 text-left font-medium text-red-700 underline decoration-red-300 underline-offset-2 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
              key={index}
              onClick={(event) => {
                event.currentTarget.focus();
                onCitation(part.documentId, part.pageNumber);
              }}
              type="button"
            >
              {part.text}
            </button>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </div>
      {message.text.trim() && message.status !== "streaming" ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-zinc-200 pt-2 text-xs text-zinc-600">
          <button
            aria-label="Copy answer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-1.5 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 disabled:opacity-50"
            disabled={copyStatus === "copying"}
            onClick={copyAnswer}
            type="button"
          >
            {copyStatus === "copied" ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Copy aria-hidden="true" className="size-3.5" />
            )}
            {copyStatus === "copied" ? "Copied" : "Copy answer"}
          </button>
          {message.status === "stopped" ? (
            <span>Stopped · partial answer</span>
          ) : null}
          {message.status === "interrupted" ? (
            <span>Incomplete answer</span>
          ) : null}
          <span
            className={copyStatus === "error" ? "text-red-700" : "sr-only"}
            role="status"
          >
            {copyStatus === "copied"
              ? "Answer copied."
              : copyStatus === "error"
                ? "Couldn’t copy. Select the answer text and copy it."
                : ""}
          </span>
        </div>
      ) : null}
    </>
  );
}
