"use client";

import {
  FileText,
  KeyRound,
  MessageSquareText,
  Send,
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
import { readGeminiTextStream } from "@/lib/ai/gemini-stream";
import { requestPdfChat } from "@/lib/ai/chat-request";

const KEY_STORAGE = "pdfforge:gemini-api-key";
const MAX_FILES = 10;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

type Document = { id: string; name: string; pages: PdfPageText[] };
type Message = { role: "user" | "model"; text: string };

export function ChatWithPdf() {
  const [keyInput, setKeyInput] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [rememberKey, setRememberKey] = useState(false);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [chatStatus, setChatStatus] = useState("");
  const activeRequest = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(KEY_STORAGE);
        if (stored) {
          setApiKey(stored);
          setRememberKey(true);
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

  function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = keyInput.trim();
    if (key.length < 10) {
      setError("Enter a valid Gemini API key.");
      return;
    }
    setApiKey(key);
    setKeyInput("");
    setError("");
    try {
      if (rememberKey) window.localStorage.setItem(KEY_STORAGE, key);
      else window.localStorage.removeItem(KEY_STORAGE);
    } catch {
      if (rememberKey)
        setError("The key is active, but this browser could not remember it.");
    }
  }

  function clearKey() {
    setApiKey("");
    setKeyInput("");
    setRememberKey(false);
    try {
      window.localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* storage unavailable */
    }
  }

  function changeRememberKey(remember: boolean) {
    setRememberKey(remember);
    try {
      if (remember && apiKey) window.localStorage.setItem(KEY_STORAGE, apiKey);
      if (!remember) window.localStorage.removeItem(KEY_STORAGE);
    } catch {
      if (remember) setError("This browser could not remember the key.");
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
          const pages = splitExtractedPages(file.name, extracted);
          if (!pages.length) {
            failures.push(
              `${file.name}: no selectable text found. Scanned PDFs need OCR first.`,
            );
            continue;
          }
          added.push({ id: crypto.randomUUID(), name: file.name, pages });
        } catch {
          failures.push(
            `${file.name}: could not read this PDF. Check whether it is damaged or password protected.`,
          );
        }
      }
      if (added.length) {
        setDocuments((current) => [...current, ...added]);
        setMessages([]);
      }
      if (failures.length) setError(failures.join(" "));
    } finally {
      setReading(false);
    }
  }

  async function sendQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt || !apiKey || asking || reading || activeRequest.current)
      return;
    const pages = documents.flatMap((document) => document.pages);
    if (!pages.length) return;
    const context = selectPdfContext(pages, prompt);
    const prior = messages.slice(-6).map((message) => ({
      ...message,
      text: message.text.slice(0, 2000),
    }));
    const controller = new AbortController();
    activeRequest.current = controller;
    setMessages((current) => [
      ...current,
      { role: "user", text: prompt },
      { role: "model", text: "" },
    ]);
    setQuestion("");
    setError("");
    setAsking(true);
    setChatStatus("Asking Gemini...");
    let receivedText = false;
    try {
      const response = await requestPdfChat(
        {
          apiKey,
          context,
          history: prior,
          question: prompt,
        },
        setChatStatus,
        AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]),
      );
      await readGeminiTextStream(response, (chunk) => {
        receivedText = true;
        setChatStatus("Receiving answer...");
        setMessages((current) =>
          current.map((message, index) =>
            index === current.length - 1
              ? { ...message, text: message.text + chunk }
              : message,
          ),
        );
      });
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (!receivedText) {
        setMessages((current) => current.slice(0, -2));
        setQuestion(prompt);
      }
      setError(
        cause instanceof Error && cause.name === "TimeoutError"
          ? receivedText
            ? "Gemini took too long to finish. The answer shown is incomplete."
            : "Gemini took too long to respond. Your question is ready to try again."
          : cause instanceof Error
            ? cause.message
            : "Could not get an answer.",
      );
    } finally {
      activeRequest.current = null;
      setAsking(false);
      setChatStatus("");
    }
  }

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
      <aside className="space-y-5" aria-label="Chat setup">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <KeyRound aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">API Key</h2>
              <p className="text-sm text-zinc-500">
                {apiKey ? "Ready" : "Not set"}
              </p>
            </div>
          </div>
          <form className="mt-4 space-y-3" onSubmit={saveKey}>
            <label className="sr-only" htmlFor="gemini-key">
              Gemini API key
            </label>
            <input
              id="gemini-key"
              autoComplete="off"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 outline-none focus:border-red-500"
              onChange={(event) => setKeyInput(event.target.value)}
              placeholder={
                apiKey ? "Replace Gemini API key" : "Enter Gemini API key..."
              }
              type="password"
              value={keyInput}
            />
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                checked={rememberKey}
                onChange={(event) => changeRememberKey(event.target.checked)}
                type="checkbox"
              />
              Remember key on this device
            </label>
            <button
              className="w-full rounded-xl bg-zinc-950 px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-zinc-400"
              disabled={!keyInput.trim()}
              type="submit"
            >
              Save Key
            </button>
          </form>
          <div className="mt-3 flex items-center justify-between text-sm">
            <a
              className="underline hover:text-red-700"
              href="https://aistudio.google.com/app/apikey"
              rel="noopener noreferrer"
              target="_blank"
            >
              Get API key →
            </a>
            {apiKey && (
              <button
                className="text-zinc-500 underline hover:text-red-700"
                onClick={clearKey}
                type="button"
              >
                Remove key
              </button>
            )}
          </div>
          {rememberKey && (
            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Remembered keys are stored unencrypted in this browser. Avoid this
              option on a shared device.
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
            disabled={
              !apiKey || reading || asking || documents.length >= MAX_FILES
            }
            id="chat-pdf-files"
            multiple
            onChange={addFiles}
            ref={fileInput}
            type="file"
          />
          <button
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              !apiKey || reading || asking || documents.length >= MAX_FILES
            }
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
            messages.map((message, index) => (
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 whitespace-pre-wrap ${message.role === "user" ? "ml-auto bg-zinc-900 text-white" : "border border-zinc-200 bg-zinc-50 text-zinc-900"}`}
                key={index}
              >
                {message.text}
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
                {!apiKey
                  ? "Save your API key to start"
                  : documents.length
                    ? "Ask a question about your PDFs"
                    : "Upload PDFs to start"}
              </p>
            </div>
          )}
          {asking && (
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
            When you ask, selected PDF text, your question, and your API key
            pass through PDFForge to Google Gemini. The original PDF stays on
            your device. Answers use selected excerpts and may miss information
            elsewhere in the files.
          </p>
          <form className="flex gap-2" onSubmit={sendQuestion}>
            <label className="sr-only" htmlFor="pdf-question">
              Ask a question
            </label>
            <input
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 outline-none focus:border-red-500 disabled:opacity-50"
              disabled={!apiKey || !documents.length || reading || asking}
              id="pdf-question"
              maxLength={2000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask anything about your PDFs..."
              value={question}
            />
            <button
              aria-label="Send question"
              className="rounded-xl bg-zinc-950 px-4 text-white disabled:cursor-not-allowed disabled:bg-zinc-400"
              disabled={
                !question.trim() ||
                !apiKey ||
                !documents.length ||
                reading ||
                asking
              }
              type="submit"
            >
              <Send aria-hidden="true" className="size-5" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
