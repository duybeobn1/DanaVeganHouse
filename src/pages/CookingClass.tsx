import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { bookingEnabled, post, todayInHanoi, PHONE, PHONE_DISPLAY } from '../lib/booking'
import type { ApiError } from '../lib/booking'

// Prices must match CLASSES in api/booking.ts (the staff message shows the server's numbers).
const KINDS = [
  { id: 'theme', price: 100, vi: ['Theo chủ đề', 'Nấu 4 món theo một chủ đề.'], en: ['Themed', 'Cook 4 dishes around one theme.'] },
  { id: 'ferment', price: 150, vi: ['Lên men', 'Nấu 4 món từ những vị lên men.'], en: ['Fermented', 'Cook 4 dishes built on fermented flavours.'] },
  { id: 'u', price: 200, vi: ['Học ủ', 'Học cách ủ cùng bếp Ủ, rồi nấu 4 món.'], en: ['Learn to ferment', 'Learn to ferment with the Ủ kitchen, then cook 4 dishes.'] },
] as const
const MAX_SIZE = 10
const COM_NUOC = 'https://www.comnuoc.com'
const MAX_DAYS_AHEAD = 60

const field = 'w-full bg-cream border border-rice-dark rounded-2xl px-4 py-3 text-earth placeholder:text-earth/30 focus:outline-none focus:border-brand transition-colors'
const label = 'block text-xs font-bold tracking-[0.2em] uppercase text-brand mb-2'

export default function CookingClass() {
  const { t, lang } = useLanguage()
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('theme')
  const [date, setDate] = useState('')
  const [size, setSize] = useState(2)
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '', website: '' })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const chosen = KINDS.find(k => k.id === kind)!
  const name = (k: (typeof KINDS)[number]) => (lang === 'en' ? k.en : k.vi)
  const dmy = date.split('-').reverse().join('/')
  const callUs = <a href={`tel:${PHONE}`} className="font-bold text-earth underline whitespace-nowrap">{PHONE_DISPLAY}</a>

  const messages: Record<string, string> = {
    invalid_date: t(`Vui lòng chọn một ngày từ ngày mai đến ${MAX_DAYS_AHEAD} ngày tới.`, `Please choose a date from tomorrow up to ${MAX_DAYS_AHEAD} days ahead.`),
    invalid_guests: t(`Mỗi lớp từ 1 đến ${MAX_SIZE} người.`, `Classes are for 1–${MAX_SIZE} guests.`),
    invalid_name: t('Vui lòng nhập tên.', 'Please enter your name.'),
    invalid_phone: t('Số điện thoại chưa đúng.', 'Please check your phone number.'),
    invalid_email: t('Email chưa đúng.', 'Please check your email.'),
    busy: t('Hệ thống đang bận. Vui lòng thử lại sau ít phút.', 'The system is busy. Please try again in a few minutes.'),
  }
  const failMessage = t(`Chưa gửi được. Vui lòng thử lại hoặc gọi ${PHONE_DISPLAY}.`, `Could not send. Please try again or call ${PHONE_DISPLAY}.`)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    setError('')
    try {
      const res = await post<{ ok: true } | ApiError>({ action: 'class', kind, date, size, ...form, lang })
      if (res.ok) setDone(true)
      else setError(messages[res.error] ?? failMessage)
    } catch {
      setError(failMessage)
    } finally {
      setSending(false)
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }))

  return (
    <main>
      <section className="relative pt-20 pb-14 md:pt-28 md:pb-20 overflow-hidden">
        <div className="absolute inset-0" style={{ backgroundImage: 'url(/images/photos/ingredient-jars.webp)', backgroundSize: 'cover', backgroundPosition: 'center bottom' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(20, 48, 24, 0.6) 0%, rgba(12, 32, 15, 0.85) 100%)' }} />
        <div className="max-w-3xl mx-auto px-6 text-center relative z-10">
          <p className="text-xs font-bold tracking-[0.4em] uppercase text-forest-light mb-4">{t('Lớp Nấu Ăn', 'Cooking Class')}</p>
          {/* The two logos side by side, as on the Ủ x Dāna menu. */}
          <h1 className="flex items-center justify-center gap-5 md:gap-8 mb-6">
            <a href={COM_NUOC} target="_blank" rel="noopener" className="transition-opacity hover:opacity-80">
              <img src="/images/logo/u-by-com-nuoc-cream.webp" alt="Ủ by Cơm Nước" className="h-28 md:h-36 w-auto" />
            </a>
            <span aria-hidden="true" className="text-cream/70 text-2xl md:text-3xl font-light">×</span>
            <img src="/images/logo/dana-cream.webp" alt="Dāna Vegan House" className="h-12 md:h-16 w-auto" />
          </h1>
          <p className="text-cream/70 text-sm md:text-base max-w-xl mx-auto">
            {t('Một buổi nấu cùng bếp Dāna Vegan House và Ủ by Cơm Nước. Mỗi lớp nấu 4 món, rồi cùng ngồi ăn những món mình vừa nấu.',
              'A session in the kitchen with Dāna Vegan House and Ủ by Cơm Nước. Every class cooks 4 dishes, then sits down together to eat them.')}
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-6 text-xs font-bold text-cream/80">
            {[t('100% thuần chay', '100% vegan'), t('4 món mỗi lớp', '4 dishes per class'), t('Mỗi khách có quà mang về', 'A gift to take home for every guest')].map(b => (
              <span key={b} className="border border-cream/30 rounded-full px-3 py-1">{b}</span>
            ))}
          </div>
          <a href={COM_NUOC} target="_blank" rel="noopener"
            className="inline-block mt-6 text-sm font-bold text-cream underline underline-offset-4 decoration-cream/40 hover:decoration-cream transition-colors">
            {t('Tìm hiểu thêm về Ủ by Cơm Nước tại comnuoc.com →', 'More about Ủ by Cơm Nước at comnuoc.com →')}
          </a>
        </div>
      </section>

      <section className="bg-cream py-12 md:py-24">
        <div className="max-w-2xl mx-auto px-4 md:px-6">
          {!bookingEnabled ? (
            <div className="bg-rice rounded-[2rem] p-8 text-center shadow-ambient">
              <p className="text-earth/70 mb-4">{t('Vui lòng gọi để đăng ký lớp', 'Please call to sign up for a class')}</p>
              <a href={`tel:${PHONE}`} className="text-3xl font-black text-earth hover:text-brand transition-colors">{PHONE_DISPLAY}</a>
            </div>
          ) : done ? (
            <div className="bg-rice rounded-[2rem] p-8 md:p-10 text-center shadow-ambient" role="status">
              <p className="text-xs font-bold tracking-[0.3em] uppercase text-forest mb-3">{t('Đã nhận đăng ký', 'Sign-up received')}</p>
              <p className="text-3xl md:text-4xl font-black text-earth mb-2">{name(chosen)[0]} · {dmy}</p>
              <p className="text-earth/70 mb-6">{t(`${size} người · ${form.name}`, `${size} guests · ${form.name}`)}</p>
              <p className="text-earth/60 text-sm">
                {t('Dāna sẽ gọi hoặc nhắn cho bạn để chốt ngày giờ. Cần gấp, vui lòng gọi', 'We will call or message you to settle the date and time. In a hurry? Please call')} {callUs}
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="bg-rice rounded-[2rem] p-6 md:p-10 shadow-ambient space-y-8">
              <fieldset>
                <legend className={label}>{t('Chọn lớp', 'Choose a class')}</legend>
                <div className="grid gap-3">
                  {KINDS.map(k => {
                    const selected = k.id === kind
                    return (
                      <button key={k.id} type="button" aria-pressed={selected} onClick={() => setKind(k.id)}
                        className={`text-left rounded-2xl px-5 py-4 transition-all duration-200 ${selected ? 'bg-forest text-cream' : 'bg-cream text-earth hover:bg-forest-pale'}`}>
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="font-black text-lg">{name(k)[0]}</span>
                          <span className="font-black whitespace-nowrap">{k.price} USD <span className={`text-xs font-semibold ${selected ? 'text-cream/70' : 'text-earth/50'}`}>{t('/ khách', '/ guest')}</span></span>
                        </span>
                        <span className={`block text-sm mt-1 ${selected ? 'text-cream/80' : 'text-earth/60'}`}>{name(k)[1]}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="date" className={label}>{t('Ngày bạn muốn học', 'Preferred date')}</label>
                  <input id="date" type="date" required className={field} value={date}
                    min={todayInHanoi(1)} max={todayInHanoi(MAX_DAYS_AHEAD)} onChange={e => setDate(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="size" className={label}>{t('Số người', 'Guests')}</label>
                  <input id="size" type="number" inputMode="numeric" required min={1} max={MAX_SIZE} step={1}
                    className={field} value={size} onChange={e => setSize(Math.max(1, Math.min(MAX_SIZE, Math.floor(Number(e.target.value)) || 1)))} />
                  <p className="text-xs mt-2 text-earth/50">{t(`Nhóm trên ${MAX_SIZE} người, vui lòng gọi`, `Groups of more than ${MAX_SIZE}, please call`)} {callUs}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="name" className={label}>{t('Tên', 'Name')}</label>
                  <input id="name" required maxLength={80} autoComplete="name" className={field} value={form.name} onChange={set('name')} />
                </div>
                <div>
                  <label htmlFor="phone" className={label}>{t('Số điện thoại', 'Phone')}</label>
                  <input id="phone" type="tel" required maxLength={20} autoComplete="tel" inputMode="tel" pattern="[+]?[0-9 .()\-]{9,20}"
                    className={field} value={form.phone} onChange={set('phone')} />
                </div>
              </div>
              <div>
                <label htmlFor="email" className={label}>{t('Email (không bắt buộc)', 'Email (optional)')}</label>
                <input id="email" type="email" maxLength={120} autoComplete="email" className={field} value={form.email} onChange={set('email')} />
              </div>
              <div>
                <label htmlFor="note" className={label}>{t('Ghi chú (không bắt buộc)', 'Note (optional)')}</label>
                <textarea id="note" rows={3} maxLength={500} className={field}
                  placeholder={t('Dị ứng, dịp đặc biệt…', 'Allergies, special occasion…')} value={form.note} onChange={set('note')} />
              </div>
              {/* Honeypot: hidden from people, filled in by spam bots. */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
                className="absolute -left-[9999px] h-0 w-0 opacity-0" value={form.website} onChange={set('website')} />

              <div className="flex items-baseline justify-between gap-4 border-t border-rice-dark pt-6">
                <span className="text-xs font-bold tracking-[0.2em] uppercase text-earth/60">{t('Tạm tính', 'Estimated total')}</span>
                <span className="text-right">
                  <span className="block text-2xl font-black text-earth">{chosen.price * size} USD</span>
                  <span className="text-xs text-earth/50">{size} × {chosen.price} USD</span>
                </span>
              </div>
              <p className="text-sm text-earth/70">
                {t('Đây là đăng ký, chưa phải xác nhận. Dāna sẽ gọi hoặc nhắn cho bạn để chốt ngày giờ.',
                  'This is a request, not a confirmation. We will call or message you to settle the date and time.')}
              </p>

              {error && <p role="alert" className="text-sm font-semibold text-brand-dark">{error}</p>}

              <button type="submit" disabled={sending}
                className="w-full py-4 text-sm font-bold tracking-widest uppercase bg-brand text-cream rounded-full hover:bg-brand-dark disabled:opacity-60 transition-all duration-300">
                {sending ? t('Đang gửi…', 'Sending…') : t('Đăng ký', 'Sign up')}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
