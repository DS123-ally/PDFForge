"use client";

import {
  Check,
  Copy,
  FileText,
  KeyRound,
  LoaderCircle,
  MessageSquareText,
  Plus,
  Send,
  Settings2,
  Square,
  X,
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
const compactProviderNames: Partial<Record<ChatProvider, string>> = {
  gemini: "Gemini",
  compatible: "Custom",
};
const setupFieldClass =
  "block h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-950 outline-none placeholder:text-zinc-500 focus-visible:border-red-600 focus-visible:ring-2 focus-visible:ring-red-100 disabled:opacity-60 lg:h-10 lg:text-sm";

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
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState<boolean | null>(
    null,
  );
  const setupOpen = settingsExpanded ?? (desktop === true && !connection);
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
  const [composerDialog, setComposerDialog] = useState<
    "attachments" | "sharing" | null
  >(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const attachmentsDisabled =
    reading || asking || documents.length >= MAX_FILES;
  const [chatStatus, setChatStatus] = useState("");
  const [citation, setCitation] = useState<{
    documentId: string;
    pageNumber: number;
  } | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const attachButton = useRef<HTMLButtonElement>(null);
  const setupToggle = useRef<HTMLButtonElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);

  useEffect(
    () => () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    },
    [],
  );

  useEffect(() => {
    const viewport = window.matchMedia("(min-width: 64rem)");
    const updateLayout = () => setDesktop(viewport.matches);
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
      updateLayout();
      viewport.addEventListener("change", updateLayout);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      viewport.removeEventListener("change", updateLayout);
    };
  }, []);

  useEffect(() => {
    const panel = transcript.current;
    if (panel && messages.length && followLatest.current)
      panel.scrollTop = panel.scrollHeight;
  }, [messages, chatStatus]);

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
    setSettingsExpanded(false);
    setupToggle.current?.focus();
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
    if (!files.length || reading || asking) return;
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

  function removeDocument(id: string) {
    setDocuments((current) => current.filter((entry) => entry.id !== id));
    setMessages([]);
    setCitation(null);
    if (documents.length === 1) {
      setComposerDialog(null);
      requestAnimationFrame(() => attachButton.current?.focus());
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
    followLatest.current = true;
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
  const provider =
    connectionReady && connection ? providerLabel(connection.provider) : null;
  const firstDocument = documents[0];
  const extraCount = documents.length - 1;

  return (
    <section
      aria-label="Chat with PDF"
      className="mt-4 overflow-hidden rounded-2xl border border-zinc-300 bg-white shadow-sm"
    >
      <header className="flex min-h-14 items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <MessageSquareText
            aria-hidden="true"
            className="hidden size-4 shrink-0 text-red-600 sm:block"
          />
          <div className="min-w-0 sm:flex sm:items-baseline sm:gap-3">
            <h2 className="text-base font-semibold tracking-tight text-zinc-950">
              Conversation
            </h2>
            <p className="text-xs text-zinc-600" role="status">
              {reading
                ? "Reading PDFs…"
                : documents.length
                  ? `${documents.length} PDF${documents.length === 1 ? "" : "s"} ready`
                  : "No PDFs added"}
            </p>
          </div>
        </div>
        <button
          aria-controls="chat-setup-fields"
          aria-expanded={setupOpen}
          disabled={desktop === null}
          className="inline-flex min-h-10 max-w-[56%] min-w-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-500 sm:max-w-none sm:text-sm"
          onClick={() => setSettingsExpanded(!setupOpen)}
          ref={setupToggle}
          type="button"
        >
          <Settings2
            aria-hidden="true"
            className="hidden size-4 shrink-0 sm:block"
          />
          {provider && connection ? (
            <>
              <span className="truncate">
                {compactProviderNames[connection.provider] ?? provider}
              </span>
              <span aria-hidden="true">·</span> Settings
            </>
          ) : (
            "Connection settings"
          )}
        </button>
      </header>
      <div
        className={`lg:grid lg:h-[clamp(28rem,calc(100dvh-17.5rem),50.5rem)] ${setupOpen ? "lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)]"}`}
      >
        <aside
          aria-label="Chat setup"
          className="min-h-0 min-w-0 border-b border-zinc-200 bg-zinc-50 lg:overflow-y-auto lg:border-r lg:border-b-0"
          hidden={!setupOpen}
          id="chat-setup-fields"
        >
          <header className="flex items-center gap-2 px-4 pt-4 lg:px-5">
            <KeyRound
              aria-hidden="true"
              className="size-4 shrink-0 text-zinc-600"
            />
            <h2 className="text-sm font-semibold text-zinc-950">
              AI connection
            </h2>
            {connectionReady && (
              <span className="ml-auto text-xs font-medium text-emerald-700">
                Ready
              </span>
            )}
          </header>
          <div className="space-y-3 px-4 py-4 lg:px-5">
            <form onSubmit={saveConnection}>
              <fieldset
                className="min-w-0 space-y-3"
                disabled={asking || reading}
              >
                <div>
                  <label
                    className="mb-1 block text-sm font-medium text-zinc-800"
                    htmlFor="chat-provider"
                  >
                    Provider
                  </label>
                  <select
                    className={setupFieldClass}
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
                      className="mb-1 block text-sm font-medium text-zinc-800"
                      htmlFor="chat-base-url"
                    >
                      API base URL
                    </label>
                    <input
                      autoComplete="off"
                      className={setupFieldClass}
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
                    className="mb-1 block text-sm font-medium text-zinc-800"
                    htmlFor="chat-model"
                  >
                    Model ID
                  </label>
                  <input
                    autoCapitalize="none"
                    autoComplete="off"
                    className={setupFieldClass}
                    id="chat-model"
                    maxLength={200}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        model: event.target.value,
                      }))
                    }
                    placeholder="Model ID from your provider"
                    required
                    spellCheck={false}
                    value={draft.model}
                  />
                  <p className="mt-1.5 text-xs leading-4.5 text-zinc-600">
                    Your provider sets model access, pricing, and usage limits.
                  </p>
                </div>
                <div>
                  <label
                    className="mb-1 block text-sm font-medium text-zinc-800"
                    htmlFor="chat-api-key"
                  >
                    API key
                  </label>
                  <input
                    id="chat-api-key"
                    autoComplete="off"
                    className={setupFieldClass}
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
                <label className="flex min-h-7 items-center gap-2 text-sm text-zinc-700">
                  <input
                    className="size-4 shrink-0 accent-zinc-900"
                    checked={rememberKey}
                    onChange={(event) =>
                      changeRememberKey(event.target.checked)
                    }
                    type="checkbox"
                  />
                  Remember connection on this device
                </label>
                <button
                  className="min-h-10 w-full rounded-lg bg-zinc-900 px-3 text-sm font-semibold text-white hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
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
            {(connection || draft.apiKey || rememberKey) && (
              <div className="flex items-center justify-between gap-2 text-xs">
                {connectionReady && connection && (
                  <span
                    className="min-w-0 truncate text-zinc-600"
                    title={connection.model}
                  >
                    {providerLabel(connection.provider)} · {connection.model}
                  </span>
                )}
                <button
                  className="shrink-0 text-zinc-600 underline underline-offset-2 hover:text-red-700"
                  disabled={asking || reading}
                  onClick={clearKey}
                  type="button"
                >
                  Remove key
                </button>
              </div>
            )}
            {rememberKey && (
              <p className="mt-3 text-xs leading-5 text-zinc-500">
                Remembered connections include your API key and are stored
                unencrypted in this browser. Avoid this option on a shared
                device.
              </p>
            )}
          </div>
        </aside>
        <div className="grid h-[clamp(16rem,calc(100dvh-18.5rem),48rem)] min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] bg-zinc-50/60 lg:h-full">
          <div
            aria-label="Conversation messages"
            className="min-h-0 min-w-0 overflow-y-auto px-4 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-red-600 sm:px-6 sm:py-5"
            onScroll={(event) => {
              const panel = event.currentTarget;
              followLatest.current =
                panel.scrollHeight - panel.scrollTop - panel.clientHeight < 32;
            }}
            ref={transcript}
            role="log"
            tabIndex={messages.length ? 0 : undefined}
          >
            <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col">
              {messages.length ? (
                messages.map((message) => (
                  <div
                    className={`min-w-0 rounded-2xl px-3.5 py-2.5 text-[0.9375rem] leading-6 wrap-anywhere whitespace-pre-wrap sm:px-4 ${message.role === "user" ? "mt-6 max-w-[85%] self-end rounded-br-sm bg-zinc-900 text-white first:mt-0" : "mt-2 max-w-full self-start rounded-bl-sm border border-zinc-200 bg-white text-zinc-900 sm:max-w-[68ch]"}`}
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
                <div className="m-auto max-w-xs text-center">
                  <span className="mx-auto mb-3 grid size-11 place-items-center rounded-xl border border-red-100 bg-red-50 text-red-700">
                    <MessageSquareText aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-zinc-900">
                    Start a conversation
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-zinc-600">
                    {!documents.length
                      ? "Use + to attach PDFs with selectable text, up to 20 MB each."
                      : connectionReady
                        ? "Ask for a summary or a specific detail from your PDFs."
                        : "Save your AI connection to ask questions about your PDFs."}
                  </p>
                </div>
              )}
              {chatStatus && (
                <p className="mt-2 text-sm text-zinc-500" role="status">
                  {chatStatus}
                </p>
              )}
            </div>
          </div>
          <div className="min-w-0 border-t border-zinc-200 bg-white px-4 py-3 sm:px-6 sm:py-4">
            <div className="mx-auto max-w-3xl">
              {error && (
                <p
                  className="mb-2 max-h-24 overflow-y-auto rounded-lg bg-red-50 px-3 py-2 text-sm wrap-anywhere text-red-800"
                  role="alert"
                >
                  {error}
                </p>
              )}
              <form
                aria-label="Message composer"
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-x-1 rounded-xl border border-zinc-300 bg-white p-1 has-[textarea:focus]:border-zinc-500"
                onSubmit={sendQuestion}
              >
                <input
                  accept=".pdf,application/pdf"
                  aria-label="PDFs to upload"
                  disabled={attachmentsDisabled}
                  hidden
                  id="chat-pdf-files"
                  multiple
                  onChange={addFiles}
                  ref={fileInput}
                  type="file"
                />
                {firstDocument && (
                  <div className="col-span-full m-1 flex min-w-0 items-center gap-1">
                    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-zinc-100 pl-2.5">
                      <FileText
                        aria-hidden="true"
                        className="size-4 shrink-0 text-zinc-600"
                      />
                      <span
                        className="max-w-64 truncate text-xs font-medium text-zinc-800"
                        title={firstDocument.name}
                      >
                        {firstDocument.name}
                      </span>
                      <button
                        aria-label={`Remove ${firstDocument.name}`}
                        title={`Remove ${firstDocument.name}`}
                        className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500 disabled:opacity-50"
                        disabled={asking || reading}
                        onClick={() => removeDocument(firstDocument.id)}
                        type="button"
                      >
                        <X aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                    <button
                      aria-haspopup="dialog"
                      className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500"
                      onClick={(event) => {
                        event.currentTarget.focus();
                        setComposerDialog("attachments");
                      }}
                      title="View attached PDFs"
                      type="button"
                    >
                      {extraCount
                        ? `${extraCount} more ${extraCount === 1 ? "PDF" : "PDFs"}`
                        : "Details"}
                    </button>
                  </div>
                )}
                <button
                  aria-label="Attach PDFs"
                  title={
                    documents.length >= MAX_FILES
                      ? "Remove a PDF to attach another"
                      : `Attach PDFs (up to ${MAX_FILES} files, 20 MB each)`
                  }
                  className="grid size-11 place-items-center rounded-full text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:bg-zinc-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500 disabled:cursor-not-allowed disabled:text-zinc-400"
                  disabled={attachmentsDisabled}
                  onClick={() => fileInput.current?.click()}
                  ref={attachButton}
                  type="button"
                >
                  {reading ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-5 animate-spin motion-reduce:animate-none"
                    />
                  ) : (
                    <Plus aria-hidden="true" className="size-5.5" />
                  )}
                </button>
                <label className="sr-only" htmlFor="pdf-question">
                  Ask a question
                </label>
                <div className="relative min-w-0 text-base leading-6">
                  {/* The mirror follows soft wraps and trailing newlines, including when the panel resizes. */}
                  <div
                    aria-hidden="true"
                    className="invisible max-h-[7.25rem] min-h-11 overflow-hidden px-1 py-2.5 wrap-anywhere whitespace-pre-wrap"
                  >
                    {question}
                    {"\u200b"}
                  </div>
                  <textarea
                    className="absolute inset-0 size-full resize-none bg-transparent px-1 py-2.5 leading-6 wrap-anywhere text-zinc-950 outline-hidden placeholder:text-zinc-500"
                    disabled={
                      !connectionReady || !documents.length || reading || asking
                    }
                    enterKeyHint="send"
                    id="pdf-question"
                    maxLength={2000}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        event.nativeEvent.keyCode !== 229
                      ) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    placeholder="Ask a question…"
                    rows={1}
                    value={question}
                  />
                </div>
                {asking ? (
                  <button
                    aria-label="Stop generating"
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-zinc-100 px-3 text-sm font-medium text-zinc-900 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
                    key="stop"
                    onClick={(event) => {
                      event.preventDefault();
                      activeRequest.current?.abort();
                    }}
                    type="button"
                  >
                    <Square aria-hidden="true" className="size-4" />
                    <span className="hidden sm:inline">Stop generating</span>
                  </button>
                ) : (
                  <button
                    aria-label="Send question"
                    key="send"
                    className="bg-primary grid size-11 shrink-0 place-items-center rounded-lg text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500"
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
              <p className="mt-2 text-xs leading-5 text-zinc-600">
                Questions and PDF excerpts go to{" "}
                {provider ?? "your selected provider"}.{" "}
                <button
                  aria-haspopup="dialog"
                  className="rounded-sm font-medium whitespace-nowrap text-zinc-700 underline underline-offset-2 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-500"
                  onClick={(event) => {
                    event.currentTarget.focus();
                    setComposerDialog("sharing");
                  }}
                  type="button"
                >
                  What’s shared?
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
      <Modal
        open={composerDialog !== null}
        title={
          composerDialog === "attachments" ? "Attached PDFs" : "What’s shared?"
        }
        onClose={() => setComposerDialog(null)}
      >
        {composerDialog === "attachments" ? (
          <ul aria-label="Attached PDFs" className="divide-y divide-zinc-200">
            {documents.map((doc) => (
              <li className="flex items-center gap-3 py-2" key={doc.id}>
                <FileText
                  aria-hidden="true"
                  className="size-4 shrink-0 text-zinc-600"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium wrap-anywhere text-zinc-900">
                    {doc.name}
                  </p>
                  <p className="text-xs text-zinc-600">
                    {doc.pages.length} text{" "}
                    {doc.pages.length === 1 ? "page" : "pages"}
                  </p>
                </div>
                <button
                  aria-label={`Remove ${doc.name}`}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-500 disabled:opacity-50"
                  disabled={asking || reading}
                  onClick={(event) => {
                    const row = event.currentTarget.closest("li");
                    const neighbor =
                      row?.nextElementSibling ?? row?.previousElementSibling;
                    neighbor?.querySelector("button")?.focus();
                    removeDocument(doc.id);
                  }}
                  type="button"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p>
              When you send a question, PDFForge sends your question, recent
              chat, selected PDF text, filenames, page numbers, and your API key
              through its server to {provider ?? "your selected provider"}.
            </p>
            <p className="mt-3">
              Your PDF stays on this device. Answers may miss details outside
              the selected text.
            </p>
          </>
        )}
      </Modal>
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
    </section>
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
      <div className="min-w-0 wrap-anywhere">
        {parsePdfCitations(message.text, documents).map((part, index) =>
          part.type === "citation" ? (
            <button
              aria-label={`Open ${part.text.slice(1, -1)}`}
              className="inline max-w-full rounded px-0.5 text-left font-medium wrap-anywhere text-red-700 underline decoration-red-300 underline-offset-2 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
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
