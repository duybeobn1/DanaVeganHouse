import { useRef } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { Link } from 'react-router-dom'
import { bookingEnabled } from '../lib/booking'
import { motion, useInView } from 'motion/react'


function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, amount: 0.2 })
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 32, filter: 'blur(6px)' }}
      animate={isInView ? { opacity: 1, y: 0, filter: 'blur(0px)' } : {}}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export default function Contact() {
  const { t, lang } = useLanguage()

  return (
    <main>
      {/* ── Hero ── */}
      <section className="relative pt-20 pb-16 md:pt-28 md:pb-20 rice-texture overflow-hidden">
        <div className="absolute inset-0" style={{ backgroundImage: 'url(/images/photos/facade.webp)', backgroundSize: 'cover', backgroundPosition: 'center' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(20, 48, 24, 0.6) 0%, rgba(12, 32, 15, 0.85) 100%)' }} />
        <div className="max-w-3xl mx-auto px-6 text-center relative z-10">
          <p className="text-xs font-bold tracking-[0.4em] uppercase text-forest-light mb-4">{t('Ghé Thăm Chúng Tôi', 'Visit Us')}</p>
          <h1 className="text-5xl md:text-7xl font-black text-cream leading-none mb-4" style={{ fontFamily: 'var(--font-display-wide)' }}>{t('LIÊN HỆ', 'CONTACT')}</h1>
          <p className="text-cream/60 text-sm">12 Phố Đông Thái, Phường Hoàn Kiếm, TP.Hà Nội</p>
        </div>
      </section>

      {/* ── Info Grid ── */}
      <section className="bg-cream py-20 md:py-40">
        <div className="max-w-5xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-10">

          {/* Left: contact details */}
          <div className="space-y-10">
            <Reveal>
              <div>
                <p className="text-xs font-bold tracking-[0.3em] uppercase text-brand mb-4">{t('Địa Chỉ', 'Address')}</p>
                <address className="not-italic text-earth text-base leading-loose">
                  <p className="font-black text-xl text-earth">12 Phố Đông Thái, Phường Hoàn Kiếm, TP.Hà Nội</p>
                </address>
                <a href="https://www.google.com/maps/place/Dana+Vegan+House" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 mt-4 text-xs font-bold tracking-wider uppercase text-forest hover:text-forest-mid transition-colors">
                  {t('Xem trên Google Maps', 'Open in Google Maps')} ↗
                </a>
              </div>
            </Reveal>

            <Reveal delay={0.08}>
              <div>
                <p className="text-xs font-bold tracking-[0.3em] uppercase text-brand mb-4">{t('Giờ Mở Cửa', 'Opening Hours')}</p>
                <div className="space-y-2 text-earth-mid text-sm">
                  <div className="flex justify-between border-b border-rice-dark pb-2">
                    <span className="font-semibold text-earth">{t('Thứ 2 – Thứ 6', 'Mon – Fri')}</span>
                    <span>11:00 – 22:00</span>
                  </div>
                  <div className="flex justify-between border-b border-rice-dark pb-2">
                    <span className="font-semibold text-earth">{t('Thứ 7', 'Saturday')}</span>
                    <span>11:00 – 22:00</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-earth">{t('Chủ Nhật', 'Sunday')}</span>
                    <span>11:00 – 22:00</span>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.15}>
              <div>
                <p className="text-xs font-bold tracking-[0.3em] uppercase text-brand mb-4">{t('Đặt Bàn & Liên Hệ', 'Reservations & Enquiries')}</p>
                <a href="tel:0828744931" className="text-3xl font-black text-earth hover:text-brand transition-colors">0828.744.931</a>
                <p className="text-earth/50 text-sm mt-2">
                  {lang === 'vi' ? (
                    <>Gọi, nhắn tin hoặc liên hệ trang{' '}
                      <a href="https://www.facebook.com/danaveganhouse" target="_blank" rel="noreferrer" className="underline hover:text-earth transition-colors">Facebook</a>
                      {' / '}
                      <a href="https://www.instagram.com/danaveganhouse/" target="_blank" rel="noreferrer" className="underline hover:text-earth transition-colors">Instagram</a>{' '}
                      để đặt bàn</>
                  ) : (
                    <>Call, text, or contact us via our{' '}
                      <a href="https://www.facebook.com/danaveganhouse" target="_blank" rel="noreferrer" className="underline hover:text-earth transition-colors">Facebook</a>
                      {' / '}
                      <a href="https://www.instagram.com/danaveganhouse/" target="_blank" rel="noreferrer" className="underline hover:text-earth transition-colors">Instagram</a>{' '}
                      page to reserve a table</>
                  )}
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.2}>
              <div>
                <p className="text-xs font-bold tracking-[0.3em] uppercase text-brand mb-4">{t('Tìm Chúng Tôi', 'Find Us On')}</p>
                <div className="flex flex-wrap gap-3">
                  {[
                    { label: 'Facebook', href: 'https://www.facebook.com/danaveganhouse' },
                    { label: 'Instagram', href: 'https://www.instagram.com/danaveganhouse/' },
                    { label: 'TripAdvisor', href: 'https://www.tripadvisor.com.vn/Restaurant_Review-g293924-d27522960-Reviews-Dana_Vegan_House_Nha_Chay_Dana-Hanoi.html' },
                    { label: 'HappyCow', href: 'https://www.happycow.net/reviews/dana-vegan-house-hanoi-401582' },
                    { label: 'Google Maps', href: 'https://www.google.com/maps/place/Dana+Vegan+House' },
                  ].map(({ label, href }) => (
                    <a key={label} href={href} target="_blank" rel="noreferrer"
                      className="text-xs font-bold tracking-wider uppercase border border-earth/30 text-earth-mid px-4 py-2 rounded-full hover:border-brand hover:text-brand transition-all duration-300 btn-magnetic">
                      {label}
                    </a>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right: map + note */}
          <div className="space-y-6">
            <Reveal delay={0.1}>
              <div className="rounded-[2rem] aspect-video relative overflow-hidden shadow-premium-dark">
                <img src="/images/photos/storefront-door.webp" alt={t('Cửa gỗ số 12 Đông Thái', 'The wooden door at 12 Đông Thái')} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/45" />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                  <p className="text-cream font-black text-xl md:text-2xl">12 Phố Đông Thái, Phường Hoàn Kiếm</p>
                  <p className="text-cream/80 text-sm md:text-base mt-1">TP.Hà Nội</p>
                  <a href="https://www.google.com/maps/place/Dana+Vegan+House" target="_blank" rel="noreferrer"
                    className="mt-5 text-xs font-bold tracking-widest uppercase text-gold border border-gold/50 px-5 py-2 rounded-full hover:bg-gold hover:text-earth transition-all duration-300 btn-magnetic">
                    {t('Chỉ Đường', 'Get Directions')} ↗
                  </a>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.15}>
              <div className="bg-rice rounded-[2rem] p-6 shadow-ambient">
                <p className="text-xs font-bold tracking-[0.3em] uppercase text-brand mb-3">{t('Lưu Ý', 'Note')}</p>
                <p className="text-earth/70 text-sm leading-relaxed">{t('Dāna Vegan House nằm trên phố Đông Thái nhỏ, gần Chợ Gạo, trong khu phố cổ Hàng Buồm, Hoàn Kiếm. Tìm biển hiệu "dāna VEGAN HOUSE".', 'Dāna Vegan House is located on the small Đông Thái Street, near the Rice Market, in the historic Hàng Buồm neighborhood, Hoàn Kiếm. Look for the "dāna VEGAN HOUSE" sign.')}</p>
              </div>
            </Reveal>

            <Reveal delay={0.2}>
              <div className="bg-earth rounded-[2rem] p-6 shadow-premium-dark">
                <p className="text-gold font-black text-base mb-3">{t('Kết Nối Cùng Dāna', 'Connect with Dāna')}</p>
                <p className="text-cream/60 text-sm leading-relaxed mb-4">{t('Hãy cùng Dāna lan toả tinh thần chay đổi mới và văn hóa ẩm thực Việt Nam thông qua những trải nghiệm thú vị của bạn!', 'Join Dāna in spreading the spirit of modern veganism and Vietnamese food culture through your experiences!')}</p>
                <div className="flex gap-2">
                  <a href="https://www.instagram.com/danaveganhouse/" target="_blank" rel="noreferrer"
                    className="text-xs font-bold tracking-wider uppercase text-gold border border-gold/30 px-4 py-2 rounded-full hover:bg-gold hover:text-earth transition-all duration-300 btn-magnetic">Instagram</a>
                  <a href="https://www.facebook.com/danaveganhouse" target="_blank" rel="noreferrer"
                    className="text-xs font-bold tracking-wider uppercase text-gold border border-gold/30 px-4 py-2 rounded-full hover:bg-gold hover:text-earth transition-all duration-300 btn-magnetic">Facebook</a>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── CTA Banner ── */}
      <section className="py-16 md:py-32 text-center relative overflow-hidden">
        <div className="absolute inset-0" style={{ backgroundImage: 'url(/images/branding_image_with_cups_of_beverage_and_logo.png)', backgroundSize: 'cover', backgroundPosition: 'center' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, rgba(196,98,58,0.85) 0%, rgba(139,58,26,0.95) 100%)' }} />

        <div className="relative z-10 max-w-2xl mx-auto px-6">
          <p className="text-cream font-black text-3xl md:text-4xl mb-4">{t('Đặt Bàn Ngay', 'Reserve a Table')}</p>
          <p className="text-cream/80 text-sm mb-8">{t('Chúng tôi rất mong được phục vụ bạn!', 'We look forward to serving you!')}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {bookingEnabled && <Link to="/reserve" className="px-8 py-3 text-sm font-bold tracking-widest uppercase bg-cream text-earth rounded-full hover:bg-rice transition-all duration-300 btn-magnetic">{t('Đặt Online', 'Book Online')}</Link>}
            <a href="tel:0828744931" className="px-8 py-3 text-sm font-bold tracking-widest uppercase bg-cream text-earth rounded-full hover:bg-rice transition-all duration-300 btn-magnetic">{t('Gọi Ngay', 'Call Now')}</a>
            <Link to="/menu" className="px-8 py-3 text-sm font-bold tracking-widest uppercase border-2 border-cream text-cream rounded-full hover:bg-cream hover:text-earth transition-all duration-300 btn-magnetic">{t('Xem Thực Đơn', 'View Menu')}</Link>
          </div>
        </div>
      </section>
    </main>
  )
}
