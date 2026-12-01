import { getStore } from "@netlify/blobs";

// Fotos do site público (galeria e destaques), enviadas pelo painel Admin
export default async (req, context) => {
  const store = getStore("fotos-site");
  const key = context.params.key;

  if (req.method === "POST") {
    const type = req.headers.get("content-type") || "";
    if (!/^image\/(jpeg|png|webp|avif|gif)$/.test(type)) return new Response("Tipo de arquivo inválido", { status: 400 });
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 4 * 1024 * 1024) return new Response("Arquivo muito grande", { status: 413 });
    const id = Date.now().toString(36) + "-" + crypto.randomUUID().slice(0, 8);
    await store.set(id, buf, { metadata: { type } });
    return Response.json({ url: "/api/fotos/" + id });
  }

  if (req.method === "DELETE" && key) {
    await store.delete(key);
    return new Response("ok");
  }

  if (!key) return new Response("Não encontrado", { status: 404 });
  const r = await store.getWithMetadata(key, { type: "arrayBuffer" });
  if (!r) return new Response("Não encontrado", { status: 404 });
  return new Response(r.data, {
    headers: { "content-type": r.metadata?.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
  });
};

export const config = { path: ["/api/fotos", "/api/fotos/:key"] };
