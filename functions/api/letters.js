// 새해 오픈 기준 시각 (한국 시간 KST 기준 예시: 2027년 1월 1일 00:00:00)
const UNLOCK_AT = new Date("2027-01-01T00:00:00+09:00").getTime();
const DEFAULT_OWNER_PW = "1234";

function isUnlocked() {
  return Date.now() >= UNLOCK_AT;
}

export async function onRequestPost({ request, env }) {
  try {
    const { senderName, content } = await request.json();
    const cleanName = (senderName || "").trim();
    const cleanContent = (content || "").trim();

    if (!cleanName || !cleanContent) {
      return new Response(
        JSON.stringify({ error: "이름과 편지 내용을 모두 입력해 주세요." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (cleanName.length > 30 || cleanContent.length > 2000) {
      return new Response(
        JSON.stringify({ error: "입력 길이가 제한을 초과했습니다." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    await env.DB.prepare(
      "INSERT INTO guest_letters (sender_name, content) VALUES (?, ?)"
    )
      .bind(cleanName, cleanContent)
      .run();

    return new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: { "Content-Type": "application/json" }
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "저장 중 오류가 발생했습니다." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const pw = url.searchParams.get("pw") || "";
  const expectedPw = env.OWNER_PASSWORD || DEFAULT_OWNER_PW;

  if (!isUnlocked()) {
    return new Response(
      JSON.stringify({
        locked: true,
        reason: "new_year",
        unlockAt: UNLOCK_AT,
        message: "새해가 되면 소유자만 편지를 열람할 수 있습니다."
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  if (pw !== expectedPw) {
    return new Response(
      JSON.stringify({
        locked: true,
        reason: "auth",
        message: "소유자 비밀번호가 올바르지 않습니다."
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const { results } = await env.DB.prepare(
    "SELECT id, sender_name, content, created_at FROM guest_letters ORDER BY id DESC"
  ).all();

  return new Response(
    JSON.stringify({ locked: false, letters: results }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

export async function onRequestDelete({ request, env }) {
  const { id, pw } = await request.json();
  const expectedPw = env.OWNER_PASSWORD || DEFAULT_OWNER_PW;

  if (!isUnlocked()) {
    return new Response(
      JSON.stringify({ error: "새해 전에는 관리할 수 없습니다." }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  if (pw !== expectedPw) {
    return new Response(
      JSON.stringify({ error: "소유자 비밀번호가 일치하지 않습니다." }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  await env.DB.prepare("DELETE FROM guest_letters WHERE id = ?").bind(id).run();
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
