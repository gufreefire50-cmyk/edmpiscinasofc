import { describe, expect, it } from "vitest";
import { buildPixPayload, isValidPixPayload, PIX_PAYLOAD } from "@/lib/pix";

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

describe("Pix payload", () => {
  it("validates the complete configured base payload", () => {
    expect(isValidPixPayload(PIX_PAYLOAD)).toBe(true);
  });

  it("adds the exact amount and recalculates the EMV CRC", () => {
    const payload = buildPixPayload(34.5);
    expect(payload).toContain("540534.50");
    expect(isValidPixPayload(payload)).toBe(true);
    expect(crc16(payload.slice(0, -4))).toBe(payload.slice(-4));
  });

  it("rejects zero or invalid amounts", () => {
    expect(buildPixPayload(0)).toBe("");
    expect(buildPixPayload(Number.NaN)).toBe("");
  });
});
