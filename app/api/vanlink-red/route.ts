import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Lectura de Polygon para el servidor de VanLink. La llave de Alchemy no sale de aquí; no firma ni manda dinero. */
const LEE = new Set([
  "eth_chainId", "eth_blockNumber", "eth_call", "eth_getBalance", "eth_getCode", "eth_gasPrice", "eth_estimateGas",
  "eth_maxPriorityFeePerGas", "eth_getTransactionCount", "eth_getTransactionReceipt", "eth_getTransactionByHash",
  "eth_getBlockByNumber", "alchemy_getAssetTransfers",
]);
type Pedido = { id?: unknown; method?: unknown; params?: unknown };

function permitido(request: Request) {
  const esperado = Buffer.from(process.env.VANLINK_RED_SECRET || ""), dado = Buffer.from(request.headers.get("x-vanlink-red") || "");
  return esperado.length >= 32 && esperado.length === dado.length && timingSafeEqual(esperado, dado);
}

export async function POST(request: Request) {
  if (!permitido(request)) return Response.json({ error: "No." }, { status: 401, headers });
  const key = process.env.ALCHEMY_API_KEY;
  if (!key) return Response.json({ error: "sin_llave" }, { status: 503, headers });
  const texto = await request.text();
  if (texto.length > 20_000) return Response.json({ error: "grande" }, { status: 413, headers });
  let cuerpo: unknown;
  try { cuerpo = JSON.parse(texto); } catch { return Response.json({ error: "pedido" }, { status: 400, headers }); }
  const lista = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]) as Pedido[];
  if (!lista.length || lista.length > 3 || lista.some(p => !p || typeof p.method !== "string" || !LEE.has(p.method) || !Array.isArray(p.params))) {
    return Response.json({ error: "metodo" }, { status: 400, headers });
  }
  const limpio = lista.map(p => ({ jsonrpc: "2.0", id: Number(p.id) || 1, method: p.method, params: p.params }));
  try {
    const r = await fetch("https://polygon-mainnet.g.alchemy.com/v2/" + encodeURIComponent(key), {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Array.isArray(cuerpo) ? limpio : limpio[0]),
    });
    if (!r.ok) { console.error("vanlink_red", r.status); return Response.json({ error: "proveedor", estado: r.status }, { status: 502, headers }); }
    return Response.json(await r.json(), { headers });
  } catch { return Response.json({ error: "proveedor" }, { status: 502, headers }); }
}
