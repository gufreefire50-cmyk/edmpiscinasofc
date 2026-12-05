/**
 * Payload Pix estático da conta Mercado Pago da EDM.
 * O código-base foi conferido por CRC16 EMV. O campo 54 (valor) é montado por pedido
 * e o CRC é recalculado para que o QR/copia-e-cola mostre o total exato.
 */
export const PIX_PAYLOAD = "00020101021126950014BR.GOV.BCB.PIX2573pix-qr.mercadopago.com/instore/ol/v2/AZX8N6gzszcaoAZqzec3jS4Zj03cLgVV9fgQ5204000053039865802BR5925MARCOS PAULO DE ALMEIDA 16009SAO PAULO62080504mpis6304305E";
export const PIX_RECEIVER_NAME = "MARCOS PAULO DE ALMEIDA 1";

function crc16(input: string) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Valida estrutura EMV Pix, identificador BR.GOV.BCB.PIX e CRC16. */
export function isValidPixPayload(payload: string) {
  const value = payload.trim();
  if (!value.startsWith("000201") || !/br\.gov\.bcb\.pix/i.test(value)) return false;
  const crcField = value.match(/6304([0-9A-Fa-f]{4})$/);
  if (!crcField) return false;
  return crc16(value.slice(0, -4)) === crcField[1]!.toUpperCase();
}

/**
 * Adiciona/substitui o campo EMV 54 (valor da transação) e recalcula o CRC.
 * Não altera o identificador Mercado Pago nem os dados do recebedor.
 */
export function buildPixPayload(amount: number): string {
  if (!isValidPixPayload(PIX_PAYLOAD) || !Number.isFinite(amount) || amount <= 0) return "";
  const cents = Math.round(amount * 100);
  if (cents <= 0) return "";
  const amountText = (cents / 100).toFixed(2);
  const body = PIX_PAYLOAD.trim().slice(0, -8); // remove o CRC completo (6304 + 4 dígitos) antes de percorrer os campos EMV
  const fields: string[] = [];
  let offset = 0;
  let insertedAmount = false;

  while (offset < body.length) {
    if (offset + 4 > body.length) return "";
    const id = body.slice(offset, offset + 2);
    const length = Number(body.slice(offset + 2, offset + 4));
    if (!Number.isInteger(length) || length < 0) return "";
    const end = offset + 4 + length;
    if (end > body.length) return "";
    const value = body.slice(offset + 4, end);
    if (id === "54") {
      if (!insertedAmount) fields.push("54" + String(amountText.length).padStart(2, "0") + amountText);
      insertedAmount = true;
    } else {
      if (id === "58" && !insertedAmount) {
        fields.push("54" + String(amountText.length).padStart(2, "0") + amountText);
        insertedAmount = true;
      }
      fields.push(id + String(length).padStart(2, "0") + value);
    }
    offset = end;
  }

  if (!insertedAmount) return "";
  const withCrcMarker = fields.join("") + "6304";
  return withCrcMarker + crc16(withCrcMarker);
}
