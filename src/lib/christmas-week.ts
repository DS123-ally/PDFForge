export const christmasWeekMessages = {
  21: "🎄 Christmas Week is on • Try PDFForge free • No uploads",
  22: "🎁 Merge your files into one neat PDF • Try PDFForge",
  23: "❄️ Big file? Compress your PDF on your device • Try PDFForge",
  24: "🌟 Christmas Eve • Lock your PDF with a password • Try PDFForge",
  25: "🎅 Merry Christmas from PDFForge • Your files stay home",
  26: "✂️ Need just a few pages? Split your PDF • Try PDFForge",
  27: "🎄 Last day of Christmas Week • Try PDFForge free • No uploads",
} as const;

// Self-contained so the same function can run before paint and after hydration.
export function getChristmasWeekDay(date: Date): string {
  return date.getFullYear() === 2026 &&
    date.getMonth() === 11 &&
    date.getDate() >= 21 &&
    date.getDate() <= 27
    ? String(date.getDate())
    : "";
}

export const christmasWeekBootstrap = `document.documentElement.dataset.christmasWeek=(${getChristmasWeekDay.toString()})(new Date());`;
