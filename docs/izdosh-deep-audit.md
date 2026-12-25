# Izdosh Academy — chuqur QA va ishlash auditi

## Qamrov va dalil chegarasi

Auditda mehmon, o‘quvchi va admin yo‘llari, to‘lov, darsga kirish, kutish ro‘yxati, sharhlar va admin statistikasi kod darajasida ko‘rib chiqildi. Ochiq sahifalar 320, 375, 390, 768, 1024 va 1440 px ekranlarda tekshirildi: sinov qilingan sahifalarda gorizontal sahifa toshishi aniqlanmadi. Himoyalangan dashboard va admin sahifalari login talab qildi; bu muhitda amaldagi Supabase login va Railway/TezCheck maxfiy sozlamalari yo‘qligi sabab ularni real foydalanuvchi sessiyasida va haqiqiy pul bilan yakunigacha sinash imkoni bo‘lmadi.

## Ishlaydigan va saqlash kerak bo‘lgan qismlar

- Auth talab qiladigan sahifalar mehmonni login sahifasiga qaytaradi; serverdagi xarid narxi mijoz yuborgan summaga ishonmaydi.
- Darsga ketma-ket kirish, bepul preview va tarif bo‘yicha kirish tekshiruvlari saqlanadi. Kurs sahifasidagi dars qulflari endi har dars uchun alohida so‘rovlar o‘rniga birgalikda olinadi.
- Click va Payme yo‘llari mavjud; TezCheck sozlanmaguncha eski checkout tanlovlari qoladi.
- Admin to‘lov va sharhlar ro‘yxatlari sahifalandi, mobilda jadval gorizontal konteyner ichida qoladi.
- Ro‘yxatdan o‘tish navbati va quiz javobining JSON/parametr validatsiyasi yaxshilandi.

## Bajarilgan tuzatishlar

### To‘lov va TezCheck

- Serverda `POST /bills` yaratish, foydalanuvchidan serverda qayta hisoblangan UZS summani olish, checkout URLni saqlash va bir xil so‘rov identifikatori bilan qayta urinish qo‘shildi.
- Webhook raw body bo‘yicha HMAC-SHA256, 5 daqiqalik replay oynasi, constant-time imzo taqqoslash, bill ID/summa/valyuta mosligi va test muhitidagi tranzaksiyani e’tiborsiz qoldirish qo‘shildi.
- Webhook kurs huquqini yozishda vaqtinchalik xato qilsa, keyingi yetkazish grantni qayta urinishi mumkin. Bir vaqtdagi takror callbacklar uchun grant claim maydonlari qo‘shildi.
- Mijoz TezCheck’dan dashboard’ga qaytganda pending bill holati API’dan qayta tekshiriladi; sahifa qisqa muddat polling qiladi. Bu webhook kelmay qolgan holatda mijozga darhol status beradi.
- Provider javobidagi checkout manzili HTTPS bo‘lishi shart; summa tiyin ko‘rinishida xavfsiz butun son ekani tekshiriladi.
- Admin panelda API ulanishini sinash va Railway env qiymatlari bor-yo‘qligini ko‘rsatish qo‘shildi; kalitning o‘zi UI yoki logga chiqarilmaydi.

### Tezlik va responsive

- Admin analytics avval 18 ta so‘rov bilan jadvallardan katta ro‘yxatlarni Node.js xotirasiga olib, keyin sanab/jamlardi. Endi bitta SQL agregat funksiyasi ishlatadi.
- Admin to‘lov/sharh sahifalari 50 qatorli sahifalashga o‘tkazildi.
- Dars ro‘yxatidagi lock hisoblashlari batched query orqali kamaytirildi; bloklangan darsda savol, progress, material va izohlar ortiqcha so‘ralmaydi.
- O‘quvchi dashboard statistikasi kichik ekranda bir ustunga tushadi.

## Topilgan kamchilik va keyingi ustuvorlik

| Daraja | Holat | Keyingi ish |
| --- | --- | --- |
| P0 | TezCheck haqiqiy pul oqimi Railway/Supabase va TezCheck kabineti bilan hali sinovdan o‘tmagan. Migratsiyasiz yangi ustunlar/RPC ishlamaydi. | Migratsiyalarni live Supabase’ga qo‘llash; Railway’da `TEZCHECK_API_TOKEN`, `TEZCHECK_CASH_DESK_CODE`, `TEZCHECK_WEBHOOK_SECRET` kiritish; TezCheck webhook URLni ro‘yxatdan o‘tkazib, avval test, keyin live to‘lovni tekshirish. |
| P1 | To‘lov webhook’i kelmasa, hozir holat mijoz dashboard’ga qaytganda qayta tekshiriladi; yopiq brauzer yoki webhook’ning yagona yetkazishi yo‘qolgan holat uchun serverdagi davriy reconcile worker hali yo‘q. | Railway cron/worker qo‘shib, muddati o‘tgan pending tranzaksiyalarni davriy tekshirish; webhook panelida retry yoqish. |
| P1 | Admin analytics agregati yangi `202612240005` migratsiyasiga bog‘liq. | Deploydan oldin ikkala yangi migratsiyani tartibda qo‘llash va admin statistikadagi qiymatlarni SQL bilan solishtirish. |
| P1 | Supabase/TezCheck secrets mavjud bo‘lmagani uchun haqiqiy provider xatolari, webhook imzosi, to‘lov qaytishi va kurs ochilishini end-to-end tasdiqlash mumkin emas. | Test kassa/token bilan webhookdan dashboardgacha bitta to‘liq xarid, duplicate callback, bekor qilish va qaytarishni tekshirish. |
| P2 | Analytics sahifasi service-role bilan ishlaydi; yangi SQL funksiya `service_role` uchungina execute qilinadi va invoker huquqida qoladi. | Migration qo‘llangach RPC ruxsatlarini admin sessiyasidan emas, service-role clientdan tekshirish. |
| P2 | Mehmon responsivligi tekshirildi, lekin o‘quvchi/admin ichki sahifalarining login qilingan mobil sessiyadagi vizual/interaction QA’si to‘liq bajarilmadi. | Admin va o‘quvchi test akkauntlari bilan 320/375/768/1440 px’da modal, jadval, uzun matn va formalarni ko‘rish. |
| P2 | Railway Hobby resursi va Supabase region/latency loyiha kodidan aniqlanmaydi; Railway logda server “Ready” bo‘lishi faqat start bo‘lganini bildiradi, so‘rov tezligini o‘lchamaydi. | Railway request latency, memory/CPU va DB query latency’ni 24 soatlik traffic bilan o‘lchash; keyin tarif yoki region haqida qaror qilish. |

## Sellzen bilan moslashtirish xulosasi

Berilgan [Sellzen.ai README](https://github.com/Sofsavdo/Sellzen.ai/blob/main/README.md) to‘lovda Hamyon orqali karta o‘tkazmasi, imzolangan callback, takroriy callbackda obunani qayta bermaslik va callback kelmasa statusni qayta tekshirishni ko‘rsatadi. Uning alohida [own-card moduli](https://github.com/Sofsavdo/Sellzen.ai/blob/main/docs/OWN_CARD_PAYMENTS.md) Telegram akkaunti sessiyasi orqali karta o‘tkazma xabarlarini kuzatadi. Izdosh’ga Hamyon yoki Telegram session kodini ko‘chirish o‘rniga, shu ishonchlilik oqimi TezCheck server API, idempotent bill, imzolangan webhook, qaytish sahifasida status so‘rash va grant deduplication bilan moslandi.

TezCheck rasmiy hujjatlari bill summasini `amount_minor` butun tiyinlarda yuborishni, checkout `payment_url`ni darhol saqlashni va retry’da aynan bir xil idempotency kalitidan foydalanishni talab qiladi. Webhook imzosi raw body ustida tekshiriladi, haqiqiy pul muhiti `data.environment` orqali farqlanadi; webhook retry’lari kabinetda yoqilmasa standartda bo‘lmasligi mumkin. Implementatsiya shu talablarni asos qilib oladi: [TezCheck Savdogar API](https://tezcheck.uz/api-docs).

## Tekshiruv natijasi

- `npm run lint` — muvaffaqiyatli.
- `npx tsc --noEmit` — muvaffaqiyatli.
- `git diff --check` — muvaffaqiyatli; faqat Windows CRLF/LF ogohlantirishlari bor.
- Live migration, provider webhook va login qilingan rol sessiyalari ushbu muhitda tekshirilmagan. Deploy tayyorligi ularning natijasiga bog‘liq.
