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

  let admin: ReturnType<typeof createClient> | null = null;
  let task: {
    id: string;
    user_id: string;
    title: string;
    agent: string;
    notes: string | null;
    execution_status: string;
    execution_attempt: number;
    approval_required: boolean;
    approval_status: string;
  } | null = null;

  const logActivity = async (
    event_type: string,
    event_status: string,
    message: string,
    details: Record<string, unknown> = {},
  ) => {
    if (!admin || !task) return;
    const { error } = await admin.from("office_activity_logs").insert({
      user_id: task.user_id,
      task_id: task.id,
      agent: task.agent || "Davy AI Manager",
      event_type,
      event_status,
      message,
      details,
    });
    if (error) console.error("Activity log insert failed:", error.message);
  };

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return reply(401, { error: "Login required" });

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey)
      return reply(500, { error: "Supabase function secrets are incomplete" });
    if (!geminiKey)
      return reply(503, { error: "GEMINI_API_KEY secret has not been configured" });

    // Verify the caller's session before using the service-role client.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return reply(401, { error: "Invalid session" });

    let body: { task_id?: unknown };
    try {
      body = await req.json();
    } catch {
      return reply(400, { error: "Request body must be valid JSON" });
    }
    const taskId = body?.task_id;
    if (typeof taskId !== "string" || !taskId.trim())
      return reply(400, { error: "task_id is required" });

    admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: loadedTask, error: readError } = await admin
      .from("office_tasks")
      .select("id,user_id,title,agent,notes,execution_status,execution_attempt,approval_required,approval_status")
      .eq("id", taskId)
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (readError) return reply(500, { error: readError.message });
    if (!loadedTask) return reply(404, { error: "Task not found for this user" });
    task = loadedTask;

    // Human approval is mandatory when the task is flagged as requiring it.
    if (task.approval_required && task.approval_status !== "approved") {
      await logActivity(
        "approval_blocked",
        "pending",
        "Eksekusi ditahan: menunggu persetujuan manusia.",
        { approval_status: task.approval_status },
      );
      return reply(409, {
        error: "Human approval required before execution",
        approval_status: task.approval_status,
      });
    }

    // Global server-side quota gate: shared across browsers and users.
    const { data: gateRows, error: gateError } = await admin.rpc(
      "office_ai_acquire_slot",
      { p_min_interval_seconds: 13 },
    );
    if (gateError) {
      console.error("Global AI rate gate unavailable", gateError.message);
      return reply(503, {
        error: "Global AI rate gate is not installed. Apply supabase/migrations/20261213_global_ai_rate_gate.sql first.",
        detail: gateError.message,
      });
    }
    const gate = Array.isArray(gateRows) ? gateRows[0] : gateRows;
    if (!gate?.allowed) {
      const waitSeconds = Math.max(1, Number(gate?.retry_after_seconds || 13));
      await logActivity("rate_limited", "warning", "Eksekusi ditunda oleh pengatur kuota AI global.", {
        provider: "gemini",
        retry_after_seconds: waitSeconds,
      });
      return reply(429, {
        error: "Batas frekuensi AI global aktif. Silakan coba kembali setelah jeda.",
        retry_after_seconds: waitSeconds,
      });
    }

    // Atomic claim: only one request can move a task into Berjalan.
    const now = new Date().toISOString();
    const { data: claimedTask, error: claimError } = await admin
      .from("office_tasks")
      .update({
        execution_status: "Berjalan",
        execution_result: "",
        executed_at: null,
        accepted_at: now,
        completed_at: null,
        error_message: "",
        execution_attempt: (task.execution_attempt || 0) + 1,
        updated_at: now,
      })
      .eq("id", task.id)
      .eq("user_id", userData.user.id)
      .neq("execution_status", "Berjalan")
      .select("id")
      .maybeSingle();

    if (claimError) return reply(500, { error: claimError.message });
    if (!claimedTask) {
      await logActivity(
        "task_execution_conflict",
        "warning",
        "Tugas tidak dijalankan karena sedang diproses oleh permintaan lain.",
      );
      return reply(409, { error: "Task is already running or was claimed by another request" });
    }

    await logActivity("task_accepted", "info", "Agen menerima tugas.", {
      execution_attempt: (task.execution_attempt || 0) + 1,
    });
    await logActivity("task_started", "info", "Agen mulai mengerjakan tugas.");

    const prompt = [
      "Anda adalah agen AI yang membantu menyelesaikan tugas administratif dan intelektual.",
      "Kerjakan tugas sebagai respons teks saja. Jangan mengklaim melakukan tindakan eksternal seperti mengirim email, mengubah file, atau mengakses akun jika tidak tersedia tool untuk itu.",
      "Jika informasi tidak cukup, jelaskan asumsi dan berikan hasil atau langkah yang dapat dilakukan.",
      "Nama agen: " + task.agent,
      "Judul tugas: " + task.title,
      "Instruksi/catatan: " + (task.notes || "(tidak ada catatan)"),
      "Berikan hasil kerja yang konkret, terstruktur, dan dalam bahasa Indonesia.",
    ].join("\n\n");

    // Gemini API: keep the key server-side in Supabase Secrets.
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
    // Retry transient Gemini overload/rate-limit/server errors with bounded backoff.
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{
          text: "Anda adalah agen AI yang membantu menyelesaikan tugas administratif dan intelektual. Jangan mengklaim melakukan tindakan eksternal seperti mengirim email, mengubah file, atau mengakses akun jika tidak tersedia tool untuk itu. Jika informasi tidak cukup, jelaskan asumsi dan batasannya. Berikan hasil konkret, terstruktur, dan dalam bahasa Indonesia.",
        }],
      },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
    });

    let aiResponse: Response | null = null;
    let aiRaw = "";
    const retryableStatuses = new Set([429, 500, 502, 503, 504]);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        aiResponse = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: AbortSignal.timeout(45000),
        });
        aiRaw = await aiResponse.text();
      } catch (fetchError) {
        const message = fetchError instanceof Error ? fetchError.message : "Network request failed";
        console.error("Gemini transport error", JSON.stringify({
          provider: "gemini",
          model,
          attempt,
          error: message.slice(0, 500),
        }));
        if (attempt === 2) throw fetchError;
        await new Promise((resolve) => setTimeout(resolve, 3000));
        continue;
      }

      if (aiResponse.ok || !retryableStatuses.has(aiResponse.status) || attempt === 2) break;

      // Honor Google's explicit retry hint for Free Tier RPM limits.
      let retryDelayMs = 3000;
      if (aiResponse.status === 429) {
        const retryAfterHeader = aiResponse.headers.get("retry-after");
        const headerSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const bodyMatch = aiRaw.match(/retry in ([0-9]+(?:\.[0-9]+)?)s/i);
        const bodySeconds = bodyMatch ? Number(bodyMatch[1]) : NaN;
        const suggestedSeconds = Number.isFinite(headerSeconds)
          ? headerSeconds
          : bodySeconds;
        retryDelayMs = Number.isFinite(suggestedSeconds)
          ? Math.min(Math.max(suggestedSeconds + 1, 1), 55000) * 1000
          : 15000;
      } else {
        retryDelayMs = 5000;
      }

      console.warn("Gemini transient response; retrying after backoff", JSON.stringify({
        provider: "gemini",
        model,
        attempt,
        http_status: aiResponse.status,
        retry_delay_ms: retryDelayMs,
      }));
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }

    if (!aiResponse) throw new Error("Gemini request did not return an HTTP response");

    let aiData: any = {};
    try {
      aiData = aiRaw ? JSON.parse(aiRaw) : {};
    } catch {
      aiData = {};
    }
    if (!aiResponse.ok) {
      const detail = aiData?.error?.message || `Gemini API request failed (HTTP ${aiResponse.status})`;
      console.error("Gemini API request failed", JSON.stringify({
        provider: "gemini",
        model,
        http_status: aiResponse.status,
        error: detail.slice(0, 1200),
      }));
      const failedAt = new Date().toISOString();
      await admin.from("office_tasks").update({
        execution_status: "Gagal",
        execution_result: detail.slice(0, 20000),
        error_message: detail.slice(0, 4000),
        completed_at: failedAt,
        updated_at: failedAt,
      }).eq("id", task.id).eq("user_id", userData.user.id);
      await logActivity("task_failed", "error", "Eksekusi Gemini AI gagal.", {
        provider: "gemini",
        model,
        http_status: aiResponse.status,
        error: detail.slice(0, 1000),
      });
      return reply(502, { error: detail, provider: "gemini", model });
    }

    const output = (aiData?.candidates?.[0]?.content?.parts || [])
      .map((part: { text?: string }) => part.text || "")
      .filter(Boolean)
      .join("\\n")
      .trim();

    if (!output) {
      const reason = aiData?.candidates?.[0]?.finishReason || "No text candidate returned";
      const detail = `Gemini did not return usable text: ${reason}`;
      const failedAt = new Date().toISOString();
      await admin.from("office_tasks").update({
        execution_status: "Gagal",
        execution_result: detail,
        error_message: detail,
        completed_at: failedAt,
        updated_at: failedAt,
      }).eq("id", task.id).eq("user_id", userData.user.id);
      await logActivity("task_failed", "error", "Gemini tidak menghasilkan teks keluaran.", {
        provider: "gemini",
        model,
        finish_reason: reason,
      });
      return reply(502, { error: detail, provider: "gemini", model });
    }


    const finishedAt = new Date().toISOString();
    const { error: finishError } = await admin.from("office_tasks").update({
      execution_status: "Selesai",
      execution_result: output.slice(0, 20000),
      error_message: "",
      executed_at: finishedAt,
      completed_at: finishedAt,
      updated_at: finishedAt,
    }).eq("id", task.id).eq("user_id", userData.user.id);

    if (finishError) {
      await logActivity("task_failed", "error", "Hasil AI dibuat tetapi gagal disimpan ke database.", {
        error: finishError.message,
      });
      return reply(500, { error: "AI result could not be saved", detail: finishError.message });
    }

    await logActivity("task_completed", "success", "Tugas selesai dan hasil tersimpan.", {
      result_length: output.length,
    });
    return reply(200, { success: true, task_id: task.id, result: output });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unexpected error";
    if (admin && task) {
      const failedAt = new Date().toISOString();
      await admin.from("office_tasks").update({
        execution_status: "Gagal",
        error_message: detail.slice(0, 4000),
        completed_at: failedAt,
        updated_at: failedAt,
      }).eq("id", task.id).eq("user_id", task.user_id);
      await logActivity("task_failed", "error", "Eksekusi tugas mengalami kesalahan.", {
        error: detail.slice(0, 1000),
      });
    }
    return reply(500, { error: detail });
  }
});
