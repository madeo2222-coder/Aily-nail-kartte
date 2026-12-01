const USER_ID = /^U[0-9a-f]{32}$/;
const STAFF_MESSAGE = "Ailyに新しい予約希望が入りました。スタッフ画面の「予約管理」で確認してください。";

export async function sendReservationRequestStaffLineNotice(
  env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch
): Promise<void> {
  const token = env.LINE_CHANNEL_ACCESS_TOKEN;
  const admin = env.LINE_ADMIN_USER_ID?.trim();
  const users = [...new Set((env.RESERVATION_REQUEST_LINE_USER_IDS ?? "").split(/[\s,]+/))];
  if (!token) return;

  await Promise.all(users.filter((id) => USER_ID.test(id) && id !== admin).map(async (id) => {
    try {
      const response = await send("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: id, messages: [{ type: "text", text: STAFF_MESSAGE }] }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) console.error("Reservation staff LINE notice failed", response.status);
    } catch {
      console.error("Reservation staff LINE notice could not reach LINE");
    }
  }));
}
