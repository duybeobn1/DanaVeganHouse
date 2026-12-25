// Run: node --test booking/
// Exercises api/booking.ts end to end through its HTTP handlers, with fake Redis and Telegram.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { installFakes, REDIS_URL } from './fake-services.mjs'

process.env.KV_REST_API_URL = REDIS_URL
process.env.KV_REST_API_TOKEN = 'test'
process.env.TELEGRAM_BOT_TOKEN = '123:test'
const { GET, POST } = await import('../api/booking.ts')
const SECRET = createHash('sha256').update('webhook:123:test').digest('hex').slice(0, 48)
const STAFF = -1001
const DAY = '2026-11-25'
const guest = { action: 'book', date: DAY, time: '19:00', guests: 4, name: 'Lan', phone: '0912 345 678' }
const OWNER = { id: 1, first_name: 'Duy' }
const STAFF_USER = { id: 2, first_name: 'Hoa' }
const MANAGER = { id: 3, first_name: 'Minh' }

let fakes
/** Fresh fake services, a fixed Hanoi clock, and (unless told otherwise) a registered staff group. */
function setup(t, { now = `${DAY}T12:00:00+07:00`, staff = true } = {}) {
  fakes = installFakes()
  t.after(fakes.restore)
  t.mock.timers.enable({ apis: ['Date'], now: new Date(now) })
  if (staff) {
    fakes.data.set('tg:chat', String(STAFF))
    fakes.data.set('tg:roles', new Map([[String(OWNER.id), JSON.stringify({ role: 'owner', name: 'Duy' })]]))
  }
}

const http = (body, headers) => POST(new Request('https://dana.test/api/booking', { method: 'POST', headers, body: JSON.stringify(body) }))
const post = async (body, ip = '203.0.113.1') => (await http(body, { 'x-real-ip': ip })).json()
const get = async params => (await GET(new Request(`https://dana.test/api/booking?${new URLSearchParams(params)}`))).json()
const seats = async (time, date = DAY) => (await get({ action: 'availability', date })).slots.find(s => s.time === time).remaining
const bot = (update, secret = SECRET) => http(update, { 'x-telegram-bot-api-secret-token': secret })
const say = (text, { chat = STAFF, from = OWNER, replyTo } = {}) => bot({ message: {
  message_id: 1, chat: { id: chat }, from, text, ...(replyTo && { reply_to_message: { message_id: 0, chat: { id: chat }, from: replyTo } }),
} })
const press = (data, { chat = STAFF, from = OWNER } = {}) => bot({ callback_query: { id: 'q1', from, data, message: { message_id: 1, chat: { id: chat } } } })
const calls = method => fakes.telegram.filter(c => c.method === method)
const lastText = () => calls('sendMessage').at(-1)?.body.text

test('a web booking is saved and posted to the staff group with buttons', async t => {
  setup(t)
  const res = await post(guest)
  assert.equal(res.ok, true)
  assert.match(res.id, /^D[0-9A-F]{6}$/)
  assert.equal(await seats('19:00'), 36)
  const msg = calls('sendMessage').at(-1).body
  assert.equal(msg.chat_id, String(STAFF))
  assert.match(msg.text, /25\/11\/2026 · 19:00 · 4 khách\nLan · 0912 345 678\nMã: D[0-9A-F]{6} · Chờ xác nhận\nChỗ còn lại khung 19:00: 36\/40/)
  assert.deepEqual(msg.reply_markup.inline_keyboard.map(row => row.map(b => b.text)), [['✅ Xác nhận'], ['−30′', '+30′'], ['Đã về', 'Không đến', 'Huỷ']])
})

test('before a staff group is registered, bookings still work and nothing is sent', async t => {
  setup(t, { staff: false })
  assert.equal((await post(guest)).ok, true)
  assert.equal(calls('sendMessage').length, 0)
})

test('the guest cap counts overlapping bookings and walk-ins from /khach', async t => {
  setup(t, { now: `${DAY}T18:00:00+07:00` })
  assert.equal((await post({ ...guest, phone: '0900000001', guests: 10, time: '18:30' })).ok, true)
  assert.equal((await post({ ...guest, phone: '0900000002', guests: 10, time: '19:30' })).ok, true)
  await say('/khach 18') // 18:00, stays until 20:00
  assert.match(lastText(), /Khách vãng lai[\s\S]*Đang ngồi: 18\/40/)

  // 19:30–21:30 overlaps the 18:30 booking until 20:30 and the walk-in until 20:00: peak 38 seated.
  assert.deepEqual(await post({ ...guest, phone: '0900000003', guests: 3, time: '19:30' }), { ok: false, error: 'full', remaining: 2 })
  assert.equal((await post({ ...guest, phone: '0900000003', guests: 2, time: '19:30' })).ok, true)
  // 20:30: the 18:30 booking and the walk-in have left; only the 19:30 groups (12) remain.
  assert.equal(await seats('20:30'), 28)
})

test('rejects bad dates, too-soon slots, bad input, and bots', async t => {
  setup(t)
  const err = async patch => (await post({ ...guest, ...patch })).error
  assert.equal(await err({ date: '2026-11-24' }), 'invalid_date')
  assert.equal(await err({ date: '2026-02-30' }), 'invalid_date')
  assert.equal(await err({ date: '2027-03-01' }), 'invalid_date') // more than 60 days ahead
  assert.equal(await err({ time: '12:00' }), 'too_soon')
  assert.equal(await err({ time: '19:15' }), 'invalid_time')
  assert.equal(await err({ time: '23:00' }), 'invalid_time')
  assert.equal(await err({ guests: 11 }), 'invalid_guests')
  assert.equal(await err({ guests: 0 }), 'invalid_guests')
  assert.equal(await err({ name: '   ' }), 'invalid_name')
  assert.equal(await err({ phone: 'call me' }), 'invalid_phone')
  assert.equal(await err({ email: 'nope' }), 'invalid_email')
  assert.deepEqual(await post({ ...guest, website: 'spam.example' }), { ok: true, id: 'ok' }) // honeypot
  assert.equal(await seats('19:00'), 40)
})

test('one phone number gets at most two bookings per day', async t => {
  setup(t)
  assert.equal((await post(guest)).ok, true)
  assert.equal((await post({ ...guest, time: '13:00' })).ok, true)
  assert.equal((await post({ ...guest, time: '15:00' })).error, 'duplicate')
})

test('one IP can save at most 3 bookings in 6 hours, but may retry failed attempts', async t => {
  setup(t)
  assert.equal((await post({ ...guest, phone: 'x' })).error, 'invalid_phone')
  for (const n of [1, 2, 3]) assert.equal((await post({ ...guest, phone: `090000000${n}` })).ok, true)
  assert.equal((await post({ ...guest, phone: '0900000004' })).error, 'limit')
  assert.equal((await post({ ...guest, phone: '0900000004' }, '198.51.100.9')).ok, true)
})

test('a guest cancels with booking code + phone: seats are freed and staff are told', async t => {
  setup(t)
  const { id } = await post({ ...guest, guests: 10 })
  assert.equal(await seats('19:00'), 30)
  assert.equal((await post({ action: 'cancel', id, phone: '0999 999 999' })).error, 'not_found') // right code, wrong phone
  assert.equal((await post({ action: 'cancel', id: 'DABCDEF', phone: guest.phone })).error, 'not_found')
  // Code is case-insensitive; +84 and 0 forms of the same number match.
  assert.deepEqual(await post({ action: 'cancel', id: ` ${id.toLowerCase()} `, phone: '+84 912 345 678' }),
    { ok: true, date: DAY, time: '19:00', guests: 10 })
  assert.equal(await seats('19:00'), 40)
  assert.match(lastText(), /Khách tự huỷ: 19:00 25\/11\/2026 · 10 khách · Lan/)
  const edit = calls('editMessageText').at(-1).body
  assert.match(edit.text, /Khách tự huỷ$/)
  assert.deepEqual(edit.reply_markup.inline_keyboard, []) // buttons removed from the original message
  assert.equal(calls('sendMessage').at(-1).body.reply_parameters.message_id, 101) // replies to the original
  assert.equal((await post({ action: 'cancel', id, phone: guest.phone })).error, 'inactive')
})

test('a booking cannot be cancelled online once its time has come', async t => {
  setup(t)
  const { id } = await post({ ...guest, time: '13:00' })
  t.mock.timers.setTime(Date.parse(`${DAY}T13:00:00+07:00`))
  assert.equal((await post({ action: 'cancel', id, phone: guest.phone })).error, 'past')
})

test('cancel attempts are limited to 10 per hour per IP', async t => {
  setup(t)
  const attempt = ip => post({ action: 'cancel', id: 'D000000', phone: guest.phone }, ip)
  for (let i = 0; i < 10; i++) assert.equal((await attempt('1.2.3.4')).error, 'not_found')
  assert.equal((await attempt('1.2.3.4')).error, 'busy')
  assert.equal((await attempt('5.6.7.8')).error, 'not_found')
})

test('the bot ignores forged webhooks and strangers; /batdau registers only the first chat', async t => {
  setup(t, { staff: false })
  await bot({ message: { message_id: 1, chat: { id: STAFF }, from: OWNER, text: '/batdau' } }, 'wrong-secret')
  assert.equal(fakes.data.get('tg:chat'), undefined)
  await say('/batdau')
  assert.equal(fakes.data.get('tg:chat'), String(STAFF))
  assert.match(lastText(), /Đã gắn bot với nhóm này\. Duy là chủ quán\./)
  assert.equal(JSON.parse(fakes.data.get('tg:roles').get('1')).role, 'owner')
  await say('/batdau', { chat: 777, from: STAFF_USER })
  assert.match(lastText(), /^Bot đã được gắn với một nhóm khác\. Chỉ chủ quán mới chuyển/)
  assert.equal(fakes.data.get('tg:chat'), String(STAFF))
  const before = fakes.telegram.length
  await say('/khach 5', { chat: 777 })
  await say('/homnay', { chat: 777 })
  assert.equal(fakes.telegram.length, before) // no reply, nothing recorded
  assert.equal(await seats('12:30'), 40)
})

test('staff buttons change a booking’s status, free its seats, and update the message', async t => {
  setup(t)
  const { id } = await post(guest)
  await press(`s:${id}:noshow`, { chat: 777 }) // not the staff group: ignored
  assert.equal(await seats('19:00'), 36)
  await press(`s:${id}:noshow`)
  assert.equal(await seats('19:00'), 40)
  assert.match(calls('editMessageText').at(-1).body.text, /Không đến \(Duy\)$/)
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${id}: Không đến`)
})

test('/dat records a phone booking, warns when over capacity, and explains bad syntax', async t => {
  setup(t)
  await say('/dat 25/11 19h 6 Bàn anh Hùng 0987.654.321')
  assert.match(lastText(), /📞 Đặt bàn qua điện thoại\n25\/11\/2026 · 19:00 · 6 khách\nBàn anh Hùng · 0987\.654\.321[\s\S]*Chỗ còn lại khung 19:00: 34\/40/)
  assert.equal(await seats('19:00'), 34)
  await say('/dat nay 19:30 40 Tiệc công ty')
  assert.match(lastText(), /⚠️ Vượt sức chứa 6 khách/)
  await say('/dat mai 19:00')
  assert.match(lastText(), /^Cú pháp: \/dat/)
})

test('/homnay shows who is seated, free seats and today’s list; /huy cancels by code', async t => {
  setup(t, { now: `${DAY}T19:00:00+07:00` })
  await say('/dat nay 18:00 4 Minh')
  const id = /Mã: (D[0-9A-F]{6})/.exec(lastText())[1]
  await say('/khach 3')
  await say('/homnay')
  assert.match(lastText(), /^Hôm nay 25\/11\/2026 · đang ngồi 7\/40/)
  assert.match(lastText(), /18:00 · 4 khách · Minh · D[0-9A-F]{6}\n19:00 · 3 khách · vãng lai/)
  await say(`/huy ${id.toLowerCase()}`)
  assert.match(lastText(), /^Đã huỷ D[0-9A-F]{6}: 18:00 25\/11\/2026 · 4 khách · Minh/)
  await say('/homnay')
  assert.match(lastText(), /đang ngồi 3\/40/)
})

test('telegram-setup points the webhook at this deployment with the derived secret', async t => {
  setup(t)
  assert.equal((await get({ action: 'telegram-setup' })).ok, true)
  assert.deepEqual(calls('setWebhook')[0].body, {
    url: 'https://dana.test/api/booking', secret_token: SECRET, allowed_updates: ['message', 'callback_query'],
  })
  assert.equal(calls('setMyCommands').length, 1)
})

test('roles: staff log walk-ins and mark tables left; only managers and owners cancel or mark no-shows', async t => {
  setup(t)
  const { id } = await post(guest)
  await press(`s:${id}:cancelled`, { from: STAFF_USER })
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, 'Chỉ quản lý ca hoặc chủ quán mới làm được việc này.')
  await say(`/huy ${id}`, { from: STAFF_USER })
  assert.match(lastText(), /^Chỉ quản lý ca hoặc chủ quán/)
  assert.equal(await seats('19:00'), 36)
  await press(`s:${id}:left`, { from: STAFF_USER })
  assert.equal(await seats('19:00'), 40)

  await say('/quyen Quản lý ca', { replyTo: MANAGER })
  assert.equal(lastText(), 'Minh: Quản lý ca')
  const second = await post({ ...guest, phone: '0900000009' })
  await press(`s:${second.id}:noshow`, { from: MANAGER })
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${second.id}: Không đến`)
})

test('roles: only owners change roles, a second owner can be added, and one owner always remains', async t => {
  setup(t)
  const LAN = { id: 4, first_name: 'Lan' }
  await say('/quyen chu', { from: STAFF_USER, replyTo: STAFF_USER })
  assert.equal(lastText(), 'Chỉ chủ quán mới đổi quyền được.')
  await say('/quyen chu') // owner, but naming no one and not replying to anyone
  assert.match(lastText(), /^Cú pháp: \/quyen quanly Hoa/)
  await say('/quyen chủ quán', { replyTo: LAN })
  assert.equal(lastText(), 'Lan: Chủ quán')
  await say('/quyen nhanvien', { replyTo: OWNER }) // two owners, so Duy may step down
  assert.equal(lastText(), 'Duy: Nhân viên')
  await say('/quyen nhân viên', { from: LAN, replyTo: LAN })
  assert.equal(lastText(), 'Quán cần ít nhất một chủ quán.')
  await say('/quyen', { from: STAFF_USER }) // anyone may see the list
  assert.match(lastText(), /^Chủ quán: Lan\nMọi người khác trong nhóm: Nhân viên\./)
})

test('anonymous admins and channel posts get no role, and the bot says why', async t => {
  setup(t)
  // Telegram's shared stand-in for anyone posting as the group, in every group.
  const ANON = { id: 1087968824, is_bot: true, first_name: 'Group', username: 'GroupAnonymousBot' }
  const asGroup = { title: 'Dana Vegan House' }
  await bot({ message: { message_id: 1, chat: { id: STAFF }, from: OWNER, text: '/quyen chu',
    reply_to_message: { message_id: 0, chat: { id: STAFF }, from: ANON, sender_chat: asGroup, text: 'ah' } } })
  assert.match(lastText(), /^Tin bạn trả lời được gửi dưới tên "Dana Vegan House"/)
  await bot({ message: { message_id: 2, chat: { id: STAFF }, from: ANON, sender_chat: asGroup, text: '/quyen chu' } })
  assert.match(lastText(), /^Bạn đang gửi tin ẩn danh/)
  await bot({ message: { message_id: 3, chat: { id: -999 }, from: ANON, sender_chat: asGroup, text: '/batdau' } })
  assert.match(lastText(), /^Bạn đang gửi tin ẩn danh/)
  assert.equal(fakes.data.get('tg:chat'), String(STAFF)) // not moved
  assert.deepEqual([...fakes.data.get('tg:roles').keys()], ['1'])
  await say('/quyen sep', { replyTo: STAFF_USER })
  assert.match(lastText(), /^Cú pháp: \/quyen quanly Hoa/)
})

test('the owner sets a role by name, @username or id, without replying', async t => {
  setup(t)
  const HOA2 = { id: 5, first_name: 'Hoa', last_name: 'Trần', username: 'hoatran' }
  await say('/quyen quanly Hoa')
  assert.match(lastText(), /^Bot chưa biết "Hoa"\. Nhờ người đó gõ \/homnay/)
  await say('/homnay', { from: STAFF_USER }) // Telegram only shows the bot commands and button presses
  await say('/quyen quản lý ca hoa')
  assert.equal(lastText(), 'Hoa: Quản lý ca')
  await press('s:DXXXXXX:left', { from: HOA2 }) // a button press is enough to be known
  await say('/quyen nhanvien Hoa')
  assert.match(lastText(), /^Có 2 người khớp "Hoa":\nHoa · id 2\nHoa Trần @hoatran · id 5\nGhi rõ hơn, ví dụ \/quyen nhanvien 2$/)
  await say('/quyen chủ quán @HoaTran')
  assert.equal(lastText(), 'Hoa Trần: Chủ quán')
  await say('/quyen nhanvien 2')
  assert.equal(lastText(), 'Hoa: Nhân viên')
  await say('/quyen')
  assert.match(lastText(), /^Chủ quán: Duy\nChủ quán: Hoa Trần\n/)
  await say('/quyen quanly Hoa', { chat: -999 }) // another chat: ignored, and nobody there is remembered
  assert.equal(fakes.data.get('tg:people').size, 3)
})

test('/dat over capacity needs a manager or owner', async t => {
  setup(t)
  await say('/dat nay 19:00 38 Tiệc', { from: STAFF_USER })
  assert.match(lastText(), /Chỗ còn lại khung 19:00: 2\/40/)
  await say('/dat nay 19:00 4 Lan', { from: STAFF_USER })
  assert.match(lastText(), /^Không thêm được: vượt sức chứa 2 khách/)
  assert.equal(await seats('19:00'), 2)
  await say('/dat nay 19:00 4 Lan')
  assert.match(lastText(), /⚠️ Vượt sức chứa 2 khách/)
  assert.equal(await seats('19:00'), 0)
})

test('telegram-setup reports Telegram\'s own reason when it refuses', async t => {
  setup(t)
  fakes.telegramErrors.setWebhook = 'Unauthorized'
  const res = await get({ action: 'telegram-setup' })
  assert.equal(res.ok, false)
  assert.equal(res.telegram, 'Unauthorized')
  assert.match(res.error, /^Token sai hoặc đã bị thu hồi/)
})

test('a token pasted with spaces or quotes still works', async t => {
  setup(t)
  process.env.TELEGRAM_BOT_TOKEN = ' "123:test"\n'
  t.after(() => { process.env.TELEGRAM_BOT_TOKEN = '123:test' })
  assert.equal((await get({ action: 'telegram-setup' })).ok, true)
  assert.equal(calls('setWebhook')[0].body.secret_token, SECRET)
  await say('/quyen')
  assert.match(lastText(), /^Chủ quán: Duy/)
})

test('any staff member can confirm a web booking; the seats stay held and closed bookings stay closed', async t => {
  setup(t)
  const { id } = await post(guest)
  await press(`s:${id}:confirmed`, { from: STAFF_USER })
  const edit = calls('editMessageText').at(-1).body
  assert.match(edit.text, /Mã: D[0-9A-F]{6} · Đã xác nhận \(Hoa\)$/)
  assert.deepEqual(edit.reply_markup.inline_keyboard.map(row => row.map(b => b.text)), [['−30′', '+30′'], ['Đã về', 'Không đến', 'Huỷ']])
  assert.equal(await seats('19:00'), 36)

  await press(`s:${id}:cancelled`)
  assert.equal(await seats('19:00'), 40)
  await press(`s:${id}:confirmed`, { from: STAFF_USER }) // stale button on an old message
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${id}: Huỷ`)
  assert.equal(await seats('19:00'), 40)
  await say(`/huy ${id}`)
  assert.match(lastText(), /^Đã huỷ /)
})

test('phone bookings from /dat start confirmed and /homnay flags web bookings still to confirm', async t => {
  setup(t)
  await say('/dat nay 18:00 2 Minh')
  assert.match(lastText(), /Mã: D[0-9A-F]{6} · Đã xác nhận\n/)
  assert.deepEqual(calls('sendMessage').at(-1).body.reply_markup.inline_keyboard.map(row => row.map(b => b.text)), [['−30′', '+30′'], ['Đã về', 'Không đến', 'Huỷ']])
  await post(guest)
  await say('/homnay')
  assert.match(lastText(), /18:00 · 2 khách · Minh · D[0-9A-F]{6}\n19:00 · 4 khách · Lan · 0912 345 678 · D[0-9A-F]{6} · ⏳ chờ xác nhận/)
})

const keyboard = () => calls('editMessageText').at(-1).body.reply_markup.inline_keyboard.map(row => row.map(b => b.text))

test('Hoàn tác reopens a booking closed by mistake; only managers and owners may use it', async t => {
  setup(t)
  const { id } = await post(guest)
  await press(`s:${id}:confirmed`, { from: STAFF_USER })
  await press(`s:${id}:noshow`)
  assert.equal(await seats('19:00'), 40)
  assert.deepEqual(keyboard(), [['↩️ Hoàn tác']])

  await press(`s:${id}:undo`, { from: STAFF_USER })
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, 'Chỉ quản lý ca hoặc chủ quán mới làm được việc này.')
  assert.equal(await seats('19:00'), 40)

  await press(`s:${id}:undo`)
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${id}: Đã xác nhận`)
  assert.equal(await seats('19:00'), 36) // seats held again
  assert.match(calls('editMessageText').at(-1).body.text, /Mã: D[0-9A-F]{6} · Đã xác nhận \(Duy hoàn tác\)$/)
  assert.deepEqual(keyboard(), [['−30′', '+30′'], ['Đã về', 'Không đến', 'Huỷ']])
  await press(`s:${id}:undo`) // nothing left to undo
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, 'Không đổi được')
})

test('a guest’s own cancellation cannot be undone', async t => {
  setup(t)
  const { id } = await post(guest)
  await post({ action: 'cancel', id, phone: guest.phone })
  assert.deepEqual(keyboard(), [])
  await press(`s:${id}:undo`)
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, 'Không đổi được')
  assert.equal(await seats('19:00'), 40)
})

test('undoing into a full slot reopens the booking but alerts the manager', async t => {
  setup(t)
  const { id } = await post(guest)
  await say(`/huy ${id}`)
  await say('/dat nay 19:00 38 Tiệc') // the freed seats are given away
  await press(`s:${id}:undo`)
  const answer = calls('answerCallbackQuery').at(-1).body
  assert.equal(answer.text, `${id}: Chờ xác nhận · ⚠️ Vượt sức chứa 2 khách`)
  assert.equal(answer.show_alert, true)
  assert.equal(await seats('19:00'), 0)
})

test('a walk-in marked as left by mistake can be seated again', async t => {
  setup(t, { now: `${DAY}T19:00:00+07:00` })
  await say('/khach 3', { from: STAFF_USER })
  const id = /Mã: (D[0-9A-F]{6})/.exec(lastText())[1]
  await press(`s:${id}:left`, { from: STAFF_USER })
  await say('/homnay')
  assert.match(lastText(), /đang ngồi 0\/40/)
  await press(`s:${id}:undo`, { from: MANAGER }) // Minh is still staff here, so refused
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, 'Chỉ quản lý ca hoặc chủ quán mới làm được việc này.')
  await say('/quyen quanly', { replyTo: MANAGER })
  await press(`s:${id}:undo`, { from: MANAGER })
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${id}: Đang ngồi`)
  await say('/homnay')
  assert.match(lastText(), /đang ngồi 3\/40/)
})

test('an owner moves the bot to a new group with /batdau; roles carry over and old messages are left alone', async t => {
  setup(t)
  const NEW = -2002
  const { id } = await post(guest) // posted in the old group
  await say('/quyen quanly', { replyTo: MANAGER })

  await say('/batdau', { chat: NEW, from: MANAGER }) // a manager cannot move it
  assert.match(lastText(), /^Bot đã được gắn với một nhóm khác/)
  assert.equal(fakes.data.get('tg:chat'), String(STAFF))

  await say('/batdau', { chat: NEW })
  assert.match(lastText(), /^Đã chuyển bot sang nhóm này/)
  assert.equal(fakes.data.get('tg:chat'), String(NEW))

  const before = fakes.telegram.length
  await say('/homnay') // the old group no longer works
  assert.equal(fakes.telegram.length, before)

  await say(`/huy ${id}`, { chat: NEW, from: MANAGER }) // roles still apply in the new group
  assert.match(lastText(), /^Đã huỷ /)
  assert.equal(calls('editMessageText').length, 0) // the old group's message is not edited in the new group

  const next = await post({ ...guest, phone: '0900000009' })
  assert.equal(calls('sendMessage').at(-1).body.chat_id, String(NEW))
  await press(`s:${next.id}:confirmed`, { chat: NEW, from: STAFF_USER })
  assert.equal(calls('editMessageText').at(-1).body.chat_id, String(NEW))
})

/** Turns on guest emails for one test, as if Resend were set up on Vercel. */
function withEmail(t) {
  process.env.RESEND_API_KEY = 're_test'
  t.after(() => { delete process.env.RESEND_API_KEY })
}
const lastEdit = () => calls('editMessageText').at(-1).body
const editKeyboard = () => lastEdit().reply_markup.inline_keyboard.map(row => row.map(b => b.text))

test('confirming a web booking emails the guest once, in the language they booked in', async t => {
  setup(t)
  withEmail(t)
  const { id } = await post({ ...guest, email: 'lan@example.com', lang: 'en' })
  await press(`s:${id}:confirmed`, { from: STAFF_USER })
  assert.equal(fakes.emails.length, 1)
  const mail = fakes.emails[0].body
  assert.equal(mail.to, 'lan@example.com')
  assert.match(mail.subject, /^Your table at Dāna is confirmed · 19:00 · 25\/11\/2026$/)
  assert.match(mail.text, /Wednesday 25\/11\/2026 · 19:00 · 4 guests/)
  assert.match(mail.text, new RegExp(`Booking code: ${id}`))
  assert.match(mail.text, /15 minutes/)
  assert.equal(mail.reply_to, undefined) // no EMAIL_REPLY_TO set: Resend's default
  assert.match(lastEdit().text, /✉️ Đã gửi email cho khách\.$/)
  await press(`s:${id}:confirmed`, { from: STAFF_USER }) // a stale ✅ on an old message
  assert.equal(fakes.emails.length, 1)
})

test('without Resend set up, or without a guest email, confirming sends nothing and says nothing about email', async t => {
  setup(t)
  const { id } = await post({ ...guest, email: 'lan@example.com' })
  await press(`s:${id}:confirmed`)
  withEmail(t)
  const other = await post({ ...guest, phone: '0987 654 321' })
  await press(`s:${other.id}:confirmed`)
  assert.equal(fakes.emails.length, 0)
  assert.doesNotMatch(lastEdit().text, /email/i)
})

test('+30′ moves the seats; after the last change one email tells the guest the new time', async t => {
  setup(t)
  withEmail(t)
  const { id } = await post({ ...guest, email: 'lan@example.com' })
  await press(`s:${id}:confirmed`)
  await press(`s:${id}:later`, { from: STAFF_USER })
  await press(`s:${id}:later`, { from: STAFF_USER })
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `Đã đổi ${id} sang 20:00 25/11/2026`)
  assert.equal(await seats('17:30'), 40) // a 2-hour stay from 17:30 no longer meets the table at 19:00
  assert.equal(await seats('20:00'), 36)
  assert.match(lastEdit().text, /25\/11\/2026 · 20:00 · 4 khách/)
  assert.match(lastEdit().text, /⚠️ Đã đổi giờ, khách chưa nhận email giờ mới\.$/)
  assert.deepEqual(editKeyboard()[0], ['−30′', '+30′', '✉️ Báo khách giờ mới'])
  assert.equal(fakes.emails.length, 1) // only the confirmation so far

  await press(`s:${id}:mail`, { from: STAFF_USER })
  assert.equal(fakes.emails.length, 2)
  assert.match(fakes.emails[1].body.subject, /^Bàn của bạn tại Dāna đã đổi sang 20:00 · 25\/11\/2026$/)
  assert.match(fakes.emails[1].body.text, /đã được đổi sang:\nThứ Tư 25\/11\/2026 · 20:00 · 4 khách/)
  assert.notEqual(fakes.emails[0].headers['idempotency-key'], fakes.emails[1].headers['idempotency-key'])
  assert.match(lastEdit().text, /✉️ Đã gửi email cho khách\.$/)
  assert.deepEqual(editKeyboard()[0], ['−30′', '+30′'])

  await press(`s:${id}:earlier`)
  assert.equal(await seats('19:30'), 36)
})

test('moving a booking into a full slot needs a manager, who gets a warning', async t => {
  setup(t)
  const { id } = await post(guest)
  await say('/dat 25/11 19:30 38 Tiệc công ty') // owner: 19:30 is now over capacity with Lan's 4 still at 19:00
  await press(`s:${id}:later`, { from: STAFF_USER })
  assert.match(calls('answerCallbackQuery').at(-1).body.text, /^Không đổi được: vượt sức chứa/)
  assert.equal(calls('answerCallbackQuery').at(-1).body.show_alert, true)
  assert.equal(await seats('19:00'), 0)
  fakes.data.get('tg:roles').set(String(MANAGER.id), JSON.stringify({ role: 'manager', name: 'Minh' }))
  await press(`s:${id}:later`, { from: MANAGER })
  assert.match(calls('answerCallbackQuery').at(-1).body.text, /^Đã đổi .* · ⚠️ Vượt sức chứa 2 khách$/)
})

test('/doi moves a booking to another time and day; its code and online cancel still work', async t => {
  setup(t)
  withEmail(t)
  const { id } = await post({ ...guest, email: 'lan@example.com' })
  await press(`s:${id}:confirmed`)
  await say(`/doi ${id.toLowerCase()} 18h30 26/11`)
  assert.match(lastText(), new RegExp(`^Đã đổi ${id} sang 18:30 26/11/2026\nBấm "✉️ Báo khách giờ mới"`))
  assert.equal(await seats('19:00'), 40)
  assert.equal(await seats('18:30', '2026-11-26'), 36)
  await say('/homnay 26/11')
  assert.match(lastText(), new RegExp(`18:30 · 4 khách · Lan · 0912 345 678 · ${id}`))
  await say('/doi D000000 19:00')
  assert.match(lastText(), /^Cú pháp: \/doi/)
  assert.equal((await post({ action: 'cancel', id, phone: '0912345678' })).ok, true)
  assert.equal(await seats('18:30', '2026-11-26'), 40)
})

test('a failed email is flagged in the group with a retry button', async t => {
  setup(t)
  withEmail(t)
  fakes.resend.fail = true
  const { id } = await post({ ...guest, email: 'lan@example.com' })
  await press(`s:${id}:confirmed`)
  assert.equal(calls('answerCallbackQuery').at(-1).body.text, `${id}: Đã xác nhận · ⚠️ chưa gửi được email`)
  assert.match(lastEdit().text, /⚠️ Chưa gửi được email cho khách/)
  assert.deepEqual(editKeyboard()[0], ['−30′', '+30′', '✉️ Gửi lại email'])
  fakes.resend.fail = false
  await press(`s:${id}:mail`)
  assert.equal(fakes.emails.length, 1)
  assert.match(fakes.emails[0].body.subject, /^Dāna xác nhận đặt bàn/) // still the first email the guest gets
  assert.match(lastEdit().text, /✉️ Đã gửi email cho khách\.$/)
})

const signup = { action: 'class', kind: 'ferment', date: '2026-11-29', size: 2, name: 'Lan', phone: '0912 345 678', lang: 'en' }

test('a cooking class sign-up goes to the staff group with the server’s price', async t => {
  setup(t)
  assert.deepEqual(await post({ ...signup, email: 'lan@example.com', note: 'nut allergy' }), { ok: true })
  assert.equal(lastText(), [
    '🧑‍🍳 Đăng ký lớp nấu ăn Ủ by Cơm Nước x Dāna',
    'Lớp Lên men · 150 USD/khách',
    'Ngày mong muốn: Chủ Nhật 29/11/2026 · 2 người · 300 USD',
    'Lan · 0912 345 678',
    'Email: lan@example.com',
    'Ghi chú: nut allergy',
    '🇬🇧 Khách đăng ký bằng tiếng Anh',
    '',
    'Gọi hoặc nhắn khách để chốt ngày giờ.',
  ].join('\n'))
})

test('class sign-ups check their fields, and say so when the staff group cannot be reached', async t => {
  setup(t)
  for (const [bad, error] of [
    [{ kind: 'toString' }, 'invalid_kind'], [{ date: DAY }, 'invalid_date'], [{ date: '2027-03-01' }, 'invalid_date'],
    [{ size: 11 }, 'invalid_guests'], [{ phone: '123' }, 'invalid_phone'], [{ email: 'lan@' }, 'invalid_email'],
  ]) assert.equal((await post({ ...signup, ...bad }, '203.0.113.9')).error, error)
  assert.deepEqual(await post({ ...signup, website: 'x' }), { ok: true }) // bot: nothing sent
  assert.equal(calls('sendMessage').length, 0)
  fakes.telegramErrors.sendMessage = 'Forbidden'
  assert.equal((await post(signup)).error, 'unavailable')
})
