import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://davyhendri74-crypto.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "POST only" });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return reply(401, { error: "Login required" });

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openAiKey = Deno.env.get("OPENAI_API_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey)
      return reply(500, { error: "Supabase function secrets are incomplete" });
    if (!openAiKey)
      return reply(503, { error: "OPENAI_API_KEY secret has not been configured" });

    // Verify the caller's Supabase session before using the service-role client.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return reply(401, { error: "Invalid session" });

    const { task_id } = await req.json();
    if (typeof task_id !== "string" || !task_id.trim())
      return reply(400, { error: "task_id is required" });

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: task, error: readError } = await admin
      .from("office_tasks")
      .select("id,user_id,title,agent,notes,execution_status")
      .eq("id", task_id)
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (readError) return reply(500, { error: readError.message });
    if (!task) return reply(404, { error: "Task not found for this user" });

    const { error: startError } = await admin.from("office_tasks").update({
      execution_status: "Berjalan",
      execution_result: "",
      executed_at: null,
      updated_at: new Date().toISOString(),
    }).eq("id", task.id).eq("user_id", userData.user.id);
    if (startError) return reply(500, { error: startError.message });

    const prompt = [
      "Anda adalah agen AI yang membantu menyelesaikan tugas administratif dan intelektual.",
      "Kerjakan tugas sebagai respons teks saja. Jangan mengklaim melakukan tindakan eksternal seperti mengirim email, mengubah file, atau mengakses akun jika tidak tersedia tool untuk itu.",
      "Jika informasi tidak cukup, jelaskan asumsi dan berikan hasil/ langkah yang dapat dilakukan.",
      "Nama agen: " + task.agent,
      "Judul tugas: " + task.title,
      "Instruksi/catatan: " + (task.notes || "(tidak ada catatan)"),
      "Berikan hasil kerja yang konkret, terstruktur, dan dalam bahasa Indonesia."
    ].join("\n\n");

    const aiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + openAiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        input: prompt,
        max_output_tokens: 1200,
      }),
    });

    const aiData = await aiResponse.json();
    if (!aiResponse.ok) {
      const detail = aiData?.error?.message || "AI provider request failed";
      await admin.from("office_tasks").update({
        execution_status: "Gagal",
        execution_result: detail,
        updated_at: new Date().toISOString(),
      }).eq("id", task.id).eq("user_id", userData.user.id);
      return reply(502, { error: detail });
    }

    let output = aiData.output_text || "";
    if (!output && Array.isArray(aiData.output)) {
      output = aiData.output.flatMap((item: any) =>
        Array.isArray(item.content) ? item.content.map((c: any) => c.text || "") : []
      ).filter(Boolean).join("\n");
    }
    if (!output) output = "Agen selesai, tetapi tidak menghasilkan teks keluaran.";

    const { error: finishError } = await admin.from("office_tasks").update({
      execution_status: "Selesai",
      execution_result: output.slice(0, 20000),
      executed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", task.id).eq("user_id", userData.user.id);

    if (finishError) return reply(500, { error: finishError.message });
    return reply(200, { success: true, task_id: task.id, result: output });
  } catch (error) {
    return reply(500, { error: error instanceof Error ? error.message : "Unexpected error" });
  }
});
