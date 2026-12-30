# Izdosh yopiq videolari

Videolar Supabase Storage ichidagi `lesson-videos-private` yopiq omborida saqlanadi.
Izdosh darsga kirish huquqini tekshirgach, shifrlangan HLS qismlari uchun vaqtinchalik havolalar beradi. Kalit so‘rovi ham tizimga kirgan foydalanuvchi va darsga ruxsat bo‘yicha tekshiriladi.

## Video tayyorlash

Loyiha papkasida Node.js va loyiha paketlari bo‘lishi kerak. Paketlar yo‘q bo‘lsa, shu papkada `npm ci` buyrug‘ini bajaring.

Windows’da video faylni `scripts/prepare-lesson-video.cmd` ustiga sudrab olib keling. Yoki loyiha papkasida quyidagi buyruqni bajaring.

```powershell
npm run prepare-lesson-video -- "C:\\Videos\\dars-02.mp4" "C:\\Videos\\dars-02-hls"
```

Natijada yangi papkada `index.m3u8`, `key.bin` va `seg_*.ts` fayllari paydo bo‘ladi. `key.bin` ni ommaga tarqatmang. Asl videoni alohida saqlang. Mavjud papka ustiga yozilmaydi.

## Izdoshga yuklash

Admin panelda **Kurslar → Uzum Market → kerakli dars → HLS papkasini yuklash** ni tanlang. Tayyorlangan papkani belgilang. Yuklash tugagach tizim qismlar va kalitni tekshiradi, so‘ng darsga biriktiradi. Brauzer oynasini yuklash davomida ochiq qoldiring.

Videoni yangidan yuklash eski fayllarni ombordan o‘chirmaydi. Eski fayllar saqlash hajmiga kiradi. Ularni o‘chirishdan oldin amaldagi dars qaysi paketga bog‘langanini tekshiring.

## Himoya chegaralari

O‘quvchi ustida harakatlanuvchi belgi ko‘rinadi. HLS kaliti va vaqtinchalik segment havolalarini vakolatli brauzer oladi. Ularni texnik vositalar bilan yig‘ish yoki ekranni yozib olish mumkin. Bu tizim oddiy ulashish va ochiq faylga kirishni cheklaydi. U apparat darajasidagi DRM bermaydi.

Storage hajmi va trafik Supabase tarif limitlariga bog‘liq. Video fayllari Railway orqali uzatilmaydi. Bunny’dagi eski video yozuvlari saqlanadi.
