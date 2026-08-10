export const assetCodeFromQr = (decodedText: string): string => {
  const direct = decodedText.trim().toUpperCase();
  if (/^CG-[0-9]{6,}$/.test(direct)) return direct;
  try {
    const code =
      new URL(decodedText).searchParams.get("asset")?.toUpperCase() ?? "";
    return /^CG-[0-9]{6,}$/.test(code) ? code : "";
  } catch {
    return "";
  }
};
