export interface SortableTransaction {
  date: string;
  createdAt?: string;
}

/**
 * Ordena por fecha desc con desempate por createdAt desc: si varias
 * transacciones comparten fecha (p. ej. varias de hoy), la más recientemente
 * creada queda arriba en vez de mantener el orden de inserción de la hoja.
 */
export function sortTransactionsDesc<T extends SortableTransaction>(transactions: T[]): T[] {
  return [...transactions].sort((a, b) => {
    const byDate = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (byDate !== 0) return byDate;
    return String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));
  });
}

/**
 * Formato de la columna TransferId: `${linkId}::${peerWalletId}::${direction}`.
 * `direction` es "out" (esta billetera envió) o "in" (esta billetera recibió).
 */
export function buildTransferId(linkId: string, peerWalletId: string, direction: "out" | "in"): string {
  return `${linkId}::${peerWalletId}::${direction}`;
}

export interface TransferEnrichment {
  isTransfer: boolean;
  transferLinkId?: string;
  transferPeerId?: string;
  transferPeerName?: string;
  transferPeerIcon?: string;
  transferPeerColor?: string;
  transferDirection?: "out" | "in";
}

/**
 * A partir del valor de TransferId y el mapa de fuentes, devuelve los campos
 * enriquecidos para mostrar una transferencia como "Transferencia de X a Y".
 */
export function parseTransferId(
  transferId: string | undefined,
  srcMap: Record<string, { name?: string; icon?: string; color?: string }>,
): TransferEnrichment {
  if (!transferId) return { isTransfer: false };
  const parts = transferId.split("::");
  if (parts.length < 3 || !parts[0]) return { isTransfer: false };
  const [linkId, peerId, direction] = parts;
  const peer = srcMap[peerId] ?? {};
  return {
    isTransfer: true,
    transferLinkId: linkId,
    transferPeerId: peerId,
    transferPeerName: peer.name,
    transferPeerIcon: peer.icon,
    transferPeerColor: peer.color,
    transferDirection: direction === "in" ? "in" : "out",
  };
}