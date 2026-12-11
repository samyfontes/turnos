import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/mercadopago/api";
import { decrypt, encrypt, signPayload, verifyPayload } from "@/lib/crypto";

describe("firma de webhooks de Mercado Pago", () => {
  const secret = "whsec";
  const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");

  it("acepta una firma válida y rechaza alteraciones", () => {
    const v1 = sign("id:123456;request-id:req-1;ts:1700000000;");
    const base = { secret, requestId: "req-1", dataId: "123456", signature: `ts=1700000000,v1=${v1}` };
    expect(verifyWebhookSignature(base)).toBe(true);
    expect(verifyWebhookSignature({ ...base, dataId: "999" })).toBe(false);
    expect(verifyWebhookSignature({ ...base, signature: `ts=1700000001,v1=${v1}` })).toBe(false);
    expect(verifyWebhookSignature({ ...base, signature: null })).toBe(false);
  });

  it("ids alfanuméricos van en minúscula en el manifest", () => {
    const v1 = sign("id:abc123;request-id:r;ts:1;");
    expect(verifyWebhookSignature({ secret, requestId: "r", dataId: "ABC123", signature: `ts=1,v1=${v1}` })).toBe(true);
  });
});

describe("crypto", () => {
  it("cifra y descifra; el texto cifrado no contiene el original", () => {
    const box = encrypt("APP_USR-secreto");
    expect(box).not.toContain("secreto");
    expect(decrypt(box)).toBe("APP_USR-secreto");
    expect(() => decrypt(box.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toThrow();
  });

  it("state firmado: vence y no se puede alterar", () => {
    const now = 1_700_000_000_000;
    const t = signPayload({ b: "biz" }, "s", 600, now);
    expect(verifyPayload<{ b: string }>(t, "s", now)?.b).toBe("biz");
    expect(verifyPayload(t, "s", now + 601_000)).toBeNull();
    expect(verifyPayload(t, "otro", now)).toBeNull();
  });
});
