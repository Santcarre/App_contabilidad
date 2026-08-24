import { describe, expect, it } from "vitest";
import { sortTransactionsDesc, buildTransferId, parseTransferId } from "@/lib/transactions";

function tx(partial: { id?: string; date?: string; createdAt?: string } = {}) {
  return {
    id: partial.id ?? "t",
    date: partial.date ?? "2026-08-15",
    createdAt: partial.createdAt ?? "",
  };
}

describe("sortTransactionsDesc", () => {
  it("ordena por fecha desc", () => {
    const sorted = sortTransactionsDesc([
      tx({ id: "vieja", date: "2026-08-01" }),
      tx({ id: "nueva", date: "2026-08-15" }),
      tx({ id: "media", date: "2026-08-10" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["nueva", "media", "vieja"]);
  });

  it("con la misma fecha desempata por createdAt desc", () => {
    const sorted = sortTransactionsDesc([
      tx({ id: "primera", date: "2026-08-15", createdAt: "2026-08-15T21:39:18.660Z" }),
      tx({ id: "ultima", date: "2026-08-15", createdAt: "2026-08-15T23:07:41.927Z" }),
      tx({ id: "media", date: "2026-08-15", createdAt: "2026-08-15T22:58:36.747Z" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["ultima", "media", "primera"]);
  });

  it("no muta el array original", () => {
    const original = [
      tx({ id: "a", date: "2026-08-10" }),
      tx({ id: "b", date: "2026-08-15" }),
    ];
    const sorted = sortTransactionsDesc(original);
    expect(original.map((t) => t.id)).toEqual(["a", "b"]);
    expect(sorted.map((t) => t.id)).toEqual(["b", "a"]);
  });
});

describe("buildTransferId / parseTransferId", () => {
  const srcMap = {
    from: { name: "Efectivo", icon: "wallet", color: "amber-500" },
    to: { name: "Bancolombia", icon: "building-2", color: "blue-500" },
  };

  it("enlaza ambas piernas y resuelve el par con nombre/icono/color", () => {
    const out = buildTransferId("lnk1", "to", "out");
    const inLeg = buildTransferId("lnk1", "from", "in");

    const parsedOut = parseTransferId(out, srcMap);
    expect(parsedOut.isTransfer).toBe(true);
    expect(parsedOut.transferLinkId).toBe("lnk1");
    expect(parsedOut.transferDirection).toBe("out");
    expect(parsedOut.transferPeerName).toBe("Bancolombia");
    expect(parsedOut.transferPeerIcon).toBe("building-2");
    expect(parsedOut.transferPeerColor).toBe("blue-500");

    const parsedIn = parseTransferId(inLeg, srcMap);
    expect(parsedIn.transferDirection).toBe("in");
    expect(parsedIn.transferPeerName).toBe("Efectivo");
  });

  it("si no hay transferId devuelve isTransfer false", () => {
    expect(parseTransferId(undefined, srcMap).isTransfer).toBe(false);
    expect(parseTransferId("basura", srcMap).isTransfer).toBe(false);
  });
});