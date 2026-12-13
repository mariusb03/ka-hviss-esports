export const shareCodeAlphabet = "ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789";
const codePattern = new RegExp(`^CSGO(?:-[${shareCodeAlphabet}]{5}){5}$`);
const steamLink = /^steam:\/\/rungame\/730\/\d+\/\+csgo_download_match(?:%20| )(.+)$/i;

export function parseMatchShareCode(input: string): string | undefined {
  const value = input.trim();
  const code = steamLink.exec(value)?.[1] ?? value;
  const normalized = code.replace(/^csgo-/i, "CSGO-");
  return codePattern.test(normalized) ? normalized : undefined;
}
