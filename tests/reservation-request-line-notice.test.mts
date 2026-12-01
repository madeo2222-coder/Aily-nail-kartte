import assert from "node:assert/strict";
import test from "node:test";
import { sendReservationRequestStaffLineNotice } from "../lib/server/reservationRequestLineNotice.ts";

const admin = "U" + "a".repeat(32);
const staff1 = "U" + "b".repeat(32);
const staff2 = "U" + "c".repeat(32);

test("no extra recipients or no token sends nothing", async () => {
  let calls = 0;
  const mock: typeof fetch = async () => { calls++; return new Response(null, { status: 200 }); };
  await sendReservationRequestStaffLineNotice({ LINE_CHANNEL_ACCESS_TOKEN: "fake" }, mock);
  await sendReservationRequestStaffLineNotice({ RESERVATION_REQUEST_LINE_USER_IDS: staff1 }, mock);
  assert.equal(calls, 0);
});

test("adds each valid non-admin recipient once, with a notice that contains no reservation details", async () => {
  const calls: unknown[] = [];
  const mock: typeof fetch = async (_, options) => {
    calls.push(JSON.parse(String(options?.body)));
    return new Response(null, { status: 200 });
  };
  await sendReservationRequestStaffLineNotice({
    LINE_CHANNEL_ACCESS_TOKEN: "fake",
    LINE_ADMIN_USER_ID: admin,
    RESERVATION_REQUEST_LINE_USER_IDS: ` ${staff1},${admin}\n${staff1} not-a-user,${staff2}`,
  }, mock);
  assert.deepEqual(calls, [staff1, staff2].map((to) => ({
    to, messages: [{ type: "text", text: "Ailyに新しい予約希望が入りました。スタッフ画面の「予約管理」で確認してください。" }],
  })));
});

test("a rejected send or LINE error does not throw or stop the other destination", async (t) => {
  const errorLog = t.mock.method(console, "error", () => {});
  const calls: string[] = [];
  const mock: typeof fetch = async (_, options) => {
    const id = JSON.parse(String(options?.body)).to;
    calls.push(id);
    if (id === staff1) throw new Error("mock network error");
    return new Response(null, { status: 400 });
  };
  await sendReservationRequestStaffLineNotice({
    LINE_CHANNEL_ACCESS_TOKEN: "fake",
    RESERVATION_REQUEST_LINE_USER_IDS: `${staff1},${staff2}`,
  }, mock);
  assert.deepEqual(calls, [staff1, staff2]);
  assert.equal(errorLog.mock.callCount(), 2);
});

test("sends the original detailed text once to the designated additional recipient only", async () => {
  const other = "U" + "d".repeat(32);
  const details = "💅 新しい予約希望が入りました\nお客様名：通知テスト\nメニュー：テスト\n金額内訳\n・テスト：￥0";
  const sent: {to: string; messages: {text: string}[]}[] = [];
  const mock: typeof fetch = async (_, options) => {
    sent.push(JSON.parse(String(options?.body)));
    return new Response(null, {status: 200});
  };
  await sendReservationRequestStaffLineNotice({
    LINE_CHANNEL_ACCESS_TOKEN: "fake",
    LINE_ADMIN_USER_ID: admin,
    RESERVATION_REQUEST_LINE_USER_IDS: [admin, staff1, staff2, staff1].join(","),
    RESERVATION_REQUEST_DETAIL_LINE_USER_IDS: [staff1, other, admin].join(" ")
  }, mock, details);
  assert.deepEqual(sent.map(({to, messages}) => [to, messages[0].text]), [
    [staff1, details],
    [staff2, "Ailyに新しい予約希望が入りました。スタッフ画面の「予約管理」で確認してください。"]
  ]);
});

test("keeps the short notice when the detailed-recipient setting is absent", async () => {
  let text = "";
  await sendReservationRequestStaffLineNotice({
    LINE_CHANNEL_ACCESS_TOKEN: "fake",
    RESERVATION_REQUEST_LINE_USER_IDS: staff1
  }, async (_, options) => {
    text = JSON.parse(String(options?.body)).messages[0].text;
    return new Response(null, {status: 200});
  }, "詳細通知の見本");
  assert.equal(text, "Ailyに新しい予約希望が入りました。スタッフ画面の「予約管理」で確認してください。");
});
