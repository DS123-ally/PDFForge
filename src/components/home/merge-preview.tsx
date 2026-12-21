import { ChristmasAccent } from "@/components/layout/christmas-top";
import { Check, Files } from "lucide-react";

import styles from "./merge-preview.module.css";

export function SourceDocuments() {
  return (
    <div
      aria-label="Two source documents, a résumé and a cover letter"
      className={styles.preview}
      role="img"
    >
      <div aria-hidden="true" className={styles.papers}>
        <div className={`${styles.sheet} ${styles.letter}`}>
          <div className={styles.letterhead}>Alex Morgan</div>
          <strong className={styles.title}>Cover letter</strong>
          <p>Dear hiring team,</p>
          <div className={styles.lines} />
          <div className={styles.lines} />
          <i>Alex Morgan</i>
        </div>
        <div className={`${styles.sheet} ${styles.resume}`}>
          <ChristmasAccent kind="holly" />
          <div className={styles.letterhead}>Alex Morgan</div>
          <strong className={styles.title}>Résumé</strong>
          <p>Product designer</p>
          <b>Experience</b>
          <div className={styles.lines} />
          <b>Education</b>
          <div className={styles.lines} />
        </div>
      </div>
    </div>
  );
}

export function MergedDocument() {
  return (
    <div
      aria-label="The résumé and cover letter combined into one two-page PDF"
      className={styles.preview}
      role="img"
    >
      <div aria-hidden="true" className={styles.papers}>
        <div className={`${styles.sheet} ${styles.packet}`}>
          <ChristmasAccent kind="ribbon" />
          <div className={styles.cover}>
            <Files className="size-[1.7em]" />
            <div>
              <div className={styles.letterhead}>Alex Morgan</div>
              <strong className={styles.title}>Application</strong>
            </div>
          </div>
          <div className={styles.contents}>
            <div>
              <span>Résumé</span>
              <span>01</span>
            </div>
            <div>
              <span>Cover letter</span>
              <span>02</span>
            </div>
          </div>
          <div className={styles.filename}>
            <Check className="size-[1.1em]" /> Merged.pdf
          </div>
        </div>
      </div>
    </div>
  );
}
