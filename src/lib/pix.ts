/**
 * CONFIGURAÇÃO PIX — substitua pelo código "copia e cola" COMPLETO gerado no app do banco da EDM.
 * Nenhum código PIX completo foi encontrado no projeto; não invente nem complete um código parcial.
 * Enquanto vazio, a tela de PIX mostra aviso de configuração e não exibe QR Code.
 */
export const PIX_PAYLOAD = "";
export const PIX_RECEIVER_NAME = "EDM Piscinas";

function crc16(input: string) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Valida estrutura EMV do PIX: começa com 000201, contém br.gov.bcb.pix e termina com CRC16 correto. */
export function isValidPixPayload(payload: string) {
  const p = payload.trim();
  if (!p.startsWith("000201") || !/br\.gov\.bcb\.pix/i.test(p)) return false;
  const m = p.match(/6304([0-9A-Fa-f]{4})$/);
  if (!m) return false;
  return crc16(p.slice(0, -4)) === m[1]!.toUpperCase();
}
