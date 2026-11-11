export type BatesSettings = {
  prefix: string;
  padWidth: number;
  startNumber: number;
};

export function validateBatesSettings(settings: BatesSettings) {
  if (!Number.isSafeInteger(settings.startNumber) || settings.startNumber < 1) {
    throw new Error("Starting number must be a positive whole number.");
  }
  if (
    !Number.isInteger(settings.padWidth) ||
    settings.padWidth < 1 ||
    settings.padWidth > 12
  ) {
    throw new Error("Number width must be between 1 and 12 digits.");
  }
  if (settings.prefix.length > 24 || !/^[\x20-\x7e]*$/.test(settings.prefix)) {
    throw new Error("Prefix must be at most 24 printable English characters.");
  }
}

export function formatBatesLabel(settings: BatesSettings, pageOffset: number) {
  validateBatesSettings(settings);
  const number = settings.startNumber + pageOffset;
  if (!Number.isSafeInteger(number)) {
    throw new Error("The Bates sequence exceeds the supported number range.");
  }
  return `${settings.prefix}${String(number).padStart(settings.padWidth, "0")}`;
}
