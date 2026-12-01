import { getStore } from "@netlify/blobs";

// Guarda o banco do sistema (JSON único) online, compartilhado entre todos os dispositivos
export default async (req) => {
  const store = getStore("sisb02");
  if (req.method === "POST") {
    const body = await req.text();
    JSON.parse(body);
    await store.set("db", body);
    return new Response("ok");
  }
  const data = await store.get("db");
  return new Response(data || "null", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};

export const config = { path: "/api/dados" };
