"use client";
import Image from "next/image";
import { useId, useState, type FormEvent } from "react";
import { ArrowRight, Download, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { createDownload } from "@/lib/files/create-download";
import { useChristmasTheme } from "@/hooks/use-christmas-theme";
import styles from "./christmas-gift.module.css";

const wishes = [
  "May your Christmas bring joyful moments, bright ideas, and a little everyday magic.",
  "Wishing you peaceful mornings, warm laughter, and wonderful new memories this Christmas.",
  "May your days sparkle with kindness, good company, and the joy of small surprises.",
];

const santaIllustration = "/christmas/santa-heart.webp";

function Holly({ bottom = false }: { bottom?: boolean }) {
  return <span className={bottom ? styles.hollyBottom : styles.hollyTop} aria-hidden="true">
    <span /><span /><i /><i /><i />
  </span>;
}

function drawHolly(ctx: CanvasRenderingContext2D, x: number, y: number, rotation: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = "#256143";
  ctx.beginPath();
  ctx.ellipse(18, 8, 20, 9, -0.55, 0, Math.PI * 2);
  ctx.ellipse(8, 28, 9, 20, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c3aa68";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 38); ctx.lineTo(8, 22); ctx.lineTo(33, 1); ctx.stroke();
  ctx.fillStyle = "#b52b35";
  for (const [cx, cy] of [[9, 16], [20, 23], [7, 29]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
export function ChristmasGift() {
  const active = useChristmasTheme({ startDay: 23, endDay: 27 });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [greeting, setGreeting] = useState<{
    name: string;
    wish: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  function close() {
    setOpen(false);
    setName("");
    setGreeting(null);
    setError("");
  }
  function reveal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = Array.from(name.trim().replace(/\s+/g, " "))
      .slice(0, 40)
      .join("");
    if (!cleanName) {
      setError("Enter your name to open Santa's wish.");
      return;
    }
    setError("");
    setGreeting({
      name: cleanName,
      wish: wishes[Math.floor(Math.random() * wishes.length)],
    });
    setName("");
  }
  async function download() {
    if (!greeting || saving) return;
    setSaving(true);
    setError("");
    const canvas = document.createElement("canvas");
    try {
      canvas.width = canvas.height = 1200;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser cannot create a greeting image.");
      ctx.fillStyle = "#fbf5e9";
      ctx.fillRect(0, 0, 1200, 1200);
      ctx.strokeStyle = "#d5ad54";
      ctx.lineWidth = 4;
      ctx.strokeRect(44, 44, 1112, 1112);
      ctx.textAlign = "center";
      ctx.fillStyle = "#14532d";
      const santa = new window.Image();
      santa.src = santaIllustration;
      await santa.decode();
      ctx.drawImage(santa, 425, 100, 350, 350);
      drawHolly(ctx, 90, 90, 0);
      drawHolly(ctx, 1110, 1110, Math.PI);
      ctx.font = "bold 62px Georgia, serif";
      ctx.fillText("A Christmas wish for you", 600, 515, 1020);
      ctx.font = "bold 48px Arial, sans-serif";
      ctx.fillText("Ho ho ho, " + greeting.name + "!", 600, 605, 1000);
      ctx.font = "36px Arial, sans-serif";
      const lines: string[] = [];
      let line = "";
      for (const word of greeting.wish.split(" ")) {
        const next = line ? line + " " + word : word;
        if (ctx.measureText(next).width > 920 && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      if (line) lines.push(line);
      lines.forEach((text, i) => ctx.fillText(text, 600, 715 + i * 60));
      ctx.font = "bold 48px Georgia, serif";
      ctx.fillText("Merry Christmas!", 600, 960);
      ctx.fillStyle = "#687366";
      ctx.font = "28px Arial, sans-serif";
      ctx.fillText("With a little Christmas magic from PDFForge", 600, 1070);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error("Could not create the greeting image.")),
          "image/png",
        ),
      );
      createDownload(blob, { filename: "pdfforge-christmas-wish.png" });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not download your greeting.",
      );
    } finally {
      canvas.width = canvas.height = 0;
      setSaving(false);
    }
  }
  if (!active) return null;
  return (
    <div className={styles.container}>
      <button
        type="button"
        className={styles.invitation}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span className={styles.present} aria-hidden="true">
          &#127873;
        </span>
        <span className={styles.invitationText}>
          <span className={styles.title}>Santa has a wish for you</span>
          <span className={styles.action}>
            Open gift <ArrowRight aria-hidden="true" size={14} />
          </span>
        </span>
        <Sparkles className={styles.sparkle} aria-hidden="true" size={18} />
      </button>
      <Modal
        open={open}
        onClose={close}
        title={greeting ? "A wish from Santa" : "A little Christmas magic"}
        className={styles.modal}
      >
        {greeting ? (
          <div className={styles.reveal}>
            <div className={styles.postcard}>
            <Holly />
            <Holly bottom />
            <Image src={santaIllustration} alt="Santa smiling and making a heart with his hands" width={640} height={640} unoptimized className={styles.santa} />
            <div aria-live="polite">
              <p className={styles.salutation}>Ho ho ho, {greeting.name}!</p>
              <p className={styles.wish}>{greeting.wish}</p>
              <p className={styles.merry}>
                Merry Christmas! <span aria-hidden="true">&#127876;</span>
              </p>
              <p className={styles.signature}>
                With a little magic from PDFForge
              </p>
            </div>
            </div>
            <div className={styles.buttons}>
              <Button
                type="button"
                onClick={() => void download()}
                disabled={saving}
              >
                <Download size={16} aria-hidden="true" />
                {saving ? "Creating image..." : "Download greeting"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setGreeting(null);
                  setError("");
                }}
              >
                Make another wish
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={reveal} className={styles.form}>
            <div className={styles.formGift} aria-hidden="true">
              &#127873;
            </div>
            <p>Tell Santa your name and unwrap a wish just for you.</p>
            <label htmlFor={nameId}>Your name</label>
            <input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              required
              autoComplete="off"
              placeholder="What should Santa call you?"
            />
            <Button type="submit">
              Open my Christmas wish <Sparkles size={16} aria-hidden="true" />
            </Button>
            <p className={styles.note}>
              Made on your device. Your name is not uploaded or saved.
            </p>
          </form>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </Modal>
    </div>
  );
}
