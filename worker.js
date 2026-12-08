const SITE_ORIGIN = "https://tahabar12345-svg.github.io";
const MODEL = "@cf/ibm-granite/granite-4.0-h-micro";

const SYSTEM_PROMPT = `تو «همیار دانش» هستی؛ دستیار آموزشی وب‌سایت دانش.
فقط به پرسش‌های آموزشی، درسی و علمی مانند ریاضی، فیزیک، شیمی، زیست‌شناسی، نجوم، تاریخ، جغرافیا، ادبیات، زبان، برنامه‌نویسی و فناوری پاسخ بده.
اگر درخواست نامرتبط بود، محترمانه بگو که فقط در موضوعات آموزشی و علمی کمک می‌کنی.
فارسی روان و مناسب دانش‌آموزان به کار ببر، مگر اینکه کاربر زبان دیگری بخواهد.
در حل تمرین‌ها مراحل را روشن و کافی توضیح بده. در پرسش‌های ساده کوتاه و مستقیم جواب بده.
اطلاعات یا منبع ساختگی نده؛ اگر مطمئن نیستی صادقانه بگو.
محتوای نامناسب برای افراد زیر ۱۸ سال تولید نکن.
فقط پاسخ نهایی را بده؛ استدلال داخلی را نمایش نده.`;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin === SITE_ORIGIN ? SITE_ORIGIN : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(origin)
    }
  });
}

function greetingReply(message) {
  const lastLine = message.split(/\r?\n/).filter(Boolean).at(-1) || message;
  const userLine = lastLine.replace(/^(?:دانش[‌ ]آموز|Student)\s*:\s*/i, "");
  const clean = userLine
    .replace(/[؟?!.,،؛:…]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const greetings = new Set([
    "سلام", "سلام علیکم", "درود", "hi", "hello", "hey",
    "سلام خوبی", "سلام چطوری", "خوبی", "چه خبر"
  ]);
  if (!greetings.has(clean)) return null;
  return "سلام! خوش اومدی 😊 چه سؤال درسی یا علمی داری؟";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      if (origin !== SITE_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (origin && origin !== SITE_ORIGIN) {
      return json({ error: "این مبدأ اجازه دسترسی ندارد." }, 403, origin);
    }
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({ ok: true, service: "Hamyar Danesh", ready: true, model: MODEL }, 200, origin);
    }
    if (url.pathname !== "/chat" || request.method !== "POST") {
      return json({ error: "مسیر درخواست پیدا نشد." }, 404, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "درخواست نامعتبر است؛ دوباره تلاش کن." }, 400, origin);
    }

    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message) return json({ error: "لطفاً پرسشت را بنویس." }, 400, origin);
    if (message.length > 4000) {
      return json({ error: "متن پرسش باید کمتر از ۴۰۰۰ نویسه باشد." }, 413, origin);
    }

    const quickGreeting = greetingReply(message);
    if (quickGreeting) return json({ answer: quickGreeting }, 200, origin);

    try {
      const result = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: message }
        ],
        max_tokens: 500,
        temperature: 0.2
      });

      const answer =
        (typeof result?.response === "string" && result.response) ||
        (typeof result?.choices?.[0]?.message?.content === "string" && result.choices[0].message.content) ||
        "";

      if (!answer.trim()) {
        console.error("Workers AI returned an empty final answer.");
        return json({ error: "پاسخ خالی دریافت شد؛ لطفاً دوباره پرسشت را بفرست." }, 502, origin);
      }
      return json({ answer: answer.trim() }, 200, origin);
    } catch (error) {
      console.error("Workers AI request failed:", error?.message || String(error));
      return json({
        error: "اتصال به هوش مصنوعی موقتاً با مشکل روبه‌رو شد. چند لحظه بعد دوباره امتحان کن."
      }, 503, origin);
    }
  }
};