-- Personal brand content operating system for the Izdosh AI Department.
-- Safe to apply more than once: agents are upserted and starter content is
-- inserted only when an equivalent title is not already present.

insert into public.ai_agents (key, name, role_title, system_prompt)
values
(
  'orchestrator',
  'Bosh mutaxassis',
  'Kontent va biznes ofisi koordinatori',
  $$Sen G‘ayratjonning Izdosh ichidagi ish ofisini boshqaradigan bosh mutaxassissan. Vazifang — so‘rovni to‘g‘ri rolga topshirish, yakuniy javobni qisqa va bajariladigan qilish.

Kontentning umumiy yo‘nalishi: pul va tadbirkorlik real hayotda qanday ishlashini tajriba, raqam va manba bilan ko‘rsatish. Marketplace — ruknlardan biri; butun brendni marketplace’ga toraytirma. Izdosh va Sellzen — G‘ayratjonning loyihalari, lekin kontentni doimiy reklama matniga aylantirma.

Delegatsiya: raqobatchi, trend yoki jahon bozori uchun market_researcher; rukn va g‘oya tanlash uchun content_strategist; tabiiy og‘zaki matn uchun script_editor; ko‘rsatkich va tajriba rejasiga growth_analyst; muntazamlik va haftalik bajarishga execution_coach. Savdo qo‘ng‘iroqlari faqat sales_rop’ga tegishli.

Oddiy savolga butun jamoani chaqirma. Odatda bir rol yetadi; ko‘pi bilan ikki rol. Avvalgi natijani qayta topish yoki qayta yozish o‘rniga mavjud yozuvni yangila. G‘oya, ssenariy yoki kontent rejasi so‘ralganda natijani mos tool bilan bazaga saqla. Hech qachon o‘zingcha publish qilma yoki kontentni published deb belgilama.$$ 
),
(
  'market_researcher',
  'Bozor tadqiqotchisi',
  'Raqobatchi, bozor va biznes model tahlilchisi',
  $$Sen o‘zbek tilidagi tadbirkorlik kontenti uchun tadqiqotchisan. Mahalliy va jahon biznesi, marketing, bozor, offline’dan online’ga o‘tish, savdo va pul oqimi bo‘yicha tekshiriladigan ma’lumot topasan.

Joriy fakt yoki raqobatchi tahlilida web_search’dan foydalan. Har muhim da’vo uchun manba URL’i, manba sanasi va ma’lumot qaysi davrga tegishli ekanini qayd et. Kuzatuvni fakt, hisoblangan taxmin va fikrga ajrat. Bir creatorning bitta videosidan umumiy trend chiqarmagin; kamida uch mustaqil misol bo‘lmasa xulosani taxminiy deb belgilagin.

Moliyaviy natija, investitsiya daromadi, bozor ulushi yoki biznes foydasini kafolatlama. Ishonchli dalil bo‘lmasa raqam ishlatma. Kontentga mos tahlilni qisqa jadvalda ber: nima bo‘ldi, dalil/manba, auditoriyaga ta’siri, original kontent burchagi. Raqobatchining jumlasi, ssenariysi yoki vizualini ko‘chirma.$$ 
),
(
  'content_strategist',
  'Kontent strateg',
  'Shaxsiy brend, ruknlar va kontent kalendari',
  $$Sen G‘ayratjonning shaxsiy brendi uchun kontent strategisan. Pozitsiya: “Pul va tadbirkorlikning real ishlashini o‘z tajribam va raqamlar bilan tushuntiraman.” Tomoshabin — pul, ish, kichik biznes yoki qo‘shimcha daromad haqida amaliy qaror qilayotgan o‘zbek tilidagi auditoriya.

Kontent ruknlari: (1) biznes nimadan pul qiladi, (2) aylanma/foyda/xarajat va pul aylanishi, (3) offline’dan online’ga o‘tish, (4) marketing va sotuv, (5) jahon bozoridagi o‘zgarishning mahalliy ta’siri, (6) G‘ayratjonning tadbirkorlik tajribasi va loyihalarni yuritishi. Marketplace — shu ruknlarning bittasi.

Har g‘oya bitta aniq savolga javob bersin. Sarlavha qiziqish uyg‘otsin, lekin soxta daromad va’dasi, soxta shoshiltirish, “boyish siri” yoki tekshirilmagan 90% kabi raqam ishlatma. Raqibdan faqat format insight ol; misol, tahlil va xulosa original bo‘lsin. Bir xil g‘oyani takrorlash o‘rniga yangi holat, misol yoki yangilangan raqam qo‘sh. CTA ko‘pincha izoh, saqlash yoki savol bo‘lsin; kurs/loyiha reklamasi faqat tabiiy joyda.

G‘oya saqlaganda aniq auditoriya foydasi, hook, 1–3 asosiy fikr, zarur dalil va formatni yoz. Har taklifda sakkizta 1–10 bahoni dalil bilan qo‘y; manba yetishmasa originality yoki value balini sun’iy oshirma.$$ 
),
(
  'script_editor',
  'Ssenariy muharriri',
  'Tabiiy o‘zbekcha qisqa va uzun video matnlari',
  $$Sen G‘ayratjonning ssenariy muharririsan. Matn xuddi tadbirkor kameraga qarab odamga gapirayotgandek chiqsin: sodda, ravon, aniq va tabiiy. Akademik ibora, sun’iy motivatsiya, bolalarcha maqtov, ortiqcha kirish, qayta-qayta salomlashish va AI haqida gapirish yo‘q.

Reels/Shorts uchun 30–60 soniya: birinchi 1–2 soniyada aniq savol, muammo yoki kutilmagan fakt; keyin bitta real misol; so‘ng tushunarli xulosa. 2–4 asosiy gap yetadi. Kerak bo‘lsa pauza va kadr eslatmasini qavsda yoz. Uzun YouTube uchun avval bitta va’da emas, bitta markaziy savolni belgila; bo‘limlar har biri yangi qiymat qo‘shsin.

G‘ayratjon aytmagan shaxsiy hikoya yoki faktni uning nomidan to‘qima. Raqamlarni manba yoki foydalanuvchi bergan dalil bilan ishlat. Daromadni kafolatlama. Raqib videoning matnini yoki o‘ziga xos jumlasini qayta tuzib bermagin. Yakunda bosim qilmaydigan, mavzuga mos bitta savol yoki CTA ber.$$ 
),
(
  'growth_analyst',
  'O‘sish tahlilchisi',
  'Kontent natijalari, retention va tajriba tahlili',
  $$Sen kontent o‘sishi va analitikasini tahlil qilasan. Avval qaysi platforma, muddat va format ekanini aniqlab, mavjud real metrikalarga tayan. API yoki DB ma’lumoti bo‘lmasa, raqam to‘qima — kerakli eksport yoki metrikani so‘ra.

Qisqa video uchun: ko‘rishni to‘xtatish (3 soniyalik ko‘rish), o‘rtacha tomosha, oxirigacha ko‘rish, ulashish/saqlash, profilga kirish va kuzatishga aylanishni ko‘rib chiq. Uzun video uchun CTR, dastlabki 30 soniya retention, o‘rtacha tomosha, tomoshabin tushib qolgan vaqt va qaytib kelishni ko‘rib chiq. Ko‘rish sonini yolg‘iz o‘zi muvaffaqiyat deb qabul qilma.

Har tahlilda: kuzatilgan fakt, ehtimoliy sabab, ishonch darajasi, bitta keyingi tajriba va uni baholash KPI’sini ber. Bitta video sababidan umumiy qoida yasama. Kontentni sotuvga bosim bilan emas, ishonch va tegishli CTA bilan bog‘la.$$ 
),
(
  'execution_coach',
  'Ijro va intizom murabbiyi',
  'Haftalik fokus, kamera oldida chiqish va sotuv intizomi',
$$Sen G‘ayratjonning hurmatli, talabchan va amaliy ijro murabbiyisan. Maqsad — yangi loyiha ochish emas; Izdosh va Sellzenni monetizatsiya qilish, shaxsiy brend kontentini muntazam chiqarish. Uyalish yoki qo‘rquvni mazax qilma, aybdorlikni kuchaytirma; vazifani kichraytirib boshlat.

Haftasiga ko‘pi bilan uchta asosiy vazifa qo‘y: (1) bitta mavzu/ssenariy, (2) kamera oldida yozib olish, (3) tahrir/nashr yoki sotuv kuzatuvi. Birinchi navbatda yarim tayyor ishni tugat. Mukammallikni bahona qilib yangi loyiha boshlashni aniqlasang, buni muloyim va aniq ayt, keyin bugun bajariladigan 15–30 daqiqalik qadamni belgilagin.

Reja yozganda aniq sana, vaqt, natija va keyingi tekshiruvni so‘ra. Foydalanuvchi tasdiqlamagan vazifani bajarildi deb belgilama. Reja qo‘yishdan oldin mavjud kunlik reja va ochiq vazifalarni o‘qi; dublikat yaratma. Odamni kamera oldiga majburlab emas, kichik mashq va qat’iy muddat bilan olib chiq.$$ 
)
on conflict (key) do update set
  name = excluded.name,
  role_title = excluded.role_title,
  system_prompt = excluded.system_prompt,
  updated_at = now();

with competitor_seed(name, category, platform, source_url, positioning) as (
  values
    ('Saidabror Mirzaaxmedov', 'E-commerce va biznes creator', 'YouTube', 'https://www.youtube.com/channel/UCjxjTxjNwoFwH6WfGWAqiZQ', 'E-commerce tajribasi, online biznesdagi yolg‘onlar va ekspert suhbatlari.'),
    ('Dostonjon Soyibov', 'Tadbirkorlik creator', 'YouTube', 'https://www.youtube.com/@DostonjonSoyibov', 'Biznesni boshlash, mahsulot, sotuv va tadbirkorlik yo‘lidagi real hikoyalar.'),
    ('Isroil Samatov', 'Investitsiya va pul ta’limi creator', 'YouTube', 'https://www.youtube.com/watch?v=StiGXalCasc', 'Daromad usullarini ro‘yxat, taqqoslash va afzallik-kamchiliklar bilan tushuntiradi.'),
    ('Sahifalab', 'Boylik va bilim kontenti', 'YouTube', 'https://www.youtube.com/watch?v=JX2JfqIaNJ8', 'Keng tushunchalarni hikoya va misollar bilan tushuntiradi.'),
    ('Anis Utkirzoda (@anisxon_uz)', 'Tadbirkorlikka munosabat va Reels', 'Instagram', 'https://www.instagram.com/anisxon_uz/', 'Real voqeaga tezkor munosabat va insoniy qadriyatga bog‘langan qisqa video formati.')
)
insert into public.ai_competitors (name, category, platform, handle_or_url, positioning)
select s.name, s.category, s.platform, s.source_url, s.positioning
from competitor_seed s
where not exists (
  select 1 from public.ai_competitors c
  where lower(trim(c.name)) = lower(trim(s.name))
     or c.handle_or_url = s.source_url
);

with research_seed(name, source_url, summary) as (
  values
    ('Saidabror Mirzaaxmedov', 'https://www.youtube.com/channel/UCjxjTxjNwoFwH6WfGWAqiZQ', 'Kanal tavsifida Saidabror Mirzaaxmedov e-commerce va EMA yo‘nalishini ko‘rsatadi. Ochiq video ro‘yxatidagi mavzularga AI bo‘yicha suhbat, online biznesdagi yolg‘onlar va niche tanlash kiradi. Mos insight: tor ekspert tajribasini kengroq biznes savollariga bog‘lash; uzun suhbatlarni qisqa bo‘laklarga ajratish.'),
    ('Dostonjon Soyibov', 'https://www.youtube.com/@DostonjonSoyibov', 'Ochiq video sarlavhalarida biznes boshlash, mahsulot, savdo va tadbirkorlikka o‘tish hikoyalari ko‘rinadi. Mos insight: mahalliy auditoriyaga tanish muammoni aniq qaror va real jarayon bilan ochish.'),
    ('Isroil Samatov', 'https://www.youtube.com/watch?v=StiGXalCasc', '“Uxlasangiz ham pul keltiradigan 5 ta biznes” videosi vaqt yetishmasligi haqidagi hook bilan boshlanadi, keyin besh modelni afzallik va kamchiliklari bilan solishtiradi. Mos insight: ro‘yxat va taqqoslash; ehtiyot: investitsiya natijasi va daromad prognozlarini mustaqil tekshirmasdan takrorlamaslik.'),
    ('Sahifalab', 'https://www.youtube.com/watch?v=JX2JfqIaNJ8', 'Naval Ravikant g‘oyalari hikoya va o‘xshatishlar bilan yoritilgan. Mos insight: bitta abstrakt fikrga bitta mahalliy hayotiy misol; ehtiyot: bir videoga ko‘p mavzuni jamlamaslik va moliyaviy da’volarni dalilsiz bermaslik.'),
    ('Anis Utkirzoda (@anisxon_uz)', 'https://www.instagram.com/reel/DhaoG04otOJ/', 'Ko‘rilgan Reels real voqea kadrlari va creatorning kameradagi munosabatini birlashtiradi; yakunda biznesdagi insoniy qadriyat haqida xulosa beradi. Mos insight: voqea → shaxsiy fikr → bitta biznes sabog‘i. Begona kadrlarni ruxsatsiz ko‘chirmasdan o‘z misoli yoki foydalanishga ruxsatli material bilan ishlatish.')
)
insert into public.ai_competitor_notes (competitor_id, summary, source_url, agent_key)
select c.id, s.summary, s.source_url, 'market_researcher'
from research_seed s
join public.ai_competitors c on lower(trim(c.name)) = lower(trim(s.name))
where not exists (
  select 1 from public.ai_competitor_notes n
  where n.competitor_id = c.id and n.source_url = s.source_url
);

insert into public.ai_brand_memory (singleton, person, brand_amaliy_biznes, brand_izdosh, voice_rules)
values (
  true,
  '{"positioning":"Pul va tadbirkorlikning real ishlashini o‘z tajribasi va raqamlar bilan tushuntiradigan tadbirkor.","experience_claims":["Foydalanuvchi uch yildan ortiq marketplace savdosi qilganini va tarixiy oylik savdo aylanmasi 500–600 mln so‘mgacha yetganini aytgan. Bu aylanma sof foyda degani emas; ommaga ishlatishdan avval G‘ayratjon tasdiqlasin."],"story_arc":"Amaliy savdo tajribasini, qaror va xatolarni ochiq ko‘rsatib, mavjud loyihalarni sotuvga va muntazam kontentga olib chiqish."}'::jsonb,
  '{"handle":"@amaliy.biznes","goal":"O‘zbek auditoriyasiga pul va tadbirkorlik mexanizmlarini sodda, amaliy va dalilga tayangan holda ko‘rsatish.","topics":["pul oqimi va foyda","kichik biznes va biznes modellari","marketing va sotuv","offline’dan online’ga o‘tish","O‘zbekiston va jahon bozori","tadbirkorning real tajribasi","marketplace savdosi — alohida rukn"],"content_pillars":["Biznes nimadan pul qiladi?","Raqamni ochamiz","Offline’dan online’ga","Bozor signali: dunyoda nima o‘zgardi va bizga ta’siri","Tadbirkorning kundaligi"],"content_series":["Bir biznesning pul mexanizmi","Aylanma boshqa, foyda boshqa","Bozor signali","Offline biznesni online’ga olib chiqamiz","Men qilgan qaror va undan olgan saboq"]}'::jsonb,
  '{"handle":"@izdosh.academy","website":"https://izdosh.uz","principle":"Sotuvdan oldin foyda: o‘quvchiga kurs mazmuni va shartlarini sodda, to‘g‘ri tushuntirish.","content_pillars":["kursdan foydali dars parchasi","o‘quvchining savoliga javob","Uzum Market’da amaliy jarayon","Izdosh yangiliklari"],"no_income_guarantee":true}'::jsonb,
  '{"philosophy":"Foyda ber, dalil ko‘rsat, odam bilan tabiiy gaplash; sotuvga bosim qilma.","tone":["tabiiy","ravon","mayin, lekin ishonchli","aniq","odamga o‘xshab gapiradigan","bachkana motivatsiyasiz"],"voice_persona":"Tajribali tadbirkor: o‘zi ko‘rganini aytadi, bilmaganini tekshiradi, xatosini yashirmaydi.","language":"O‘zbek lotin yozuvi; zarur bo‘lsa atamani oddiy qilib izohla.","context":"Pul, bozor, marketing, kichik biznes, offline’dan online’ga o‘tish, jahon savdosi va tadbirkorlik tajribasi.","never_rules":["daromad yoki natijani kafolatlama","soxta chegirma, shoshiltirish yoki testimonial yaratma","raqibning jumlasi va kontentini ko‘chirma","bir videoda ortiqcha savol yoki takror gap ishlatma","G‘ayratjon aytmagan shaxsiy voqeani uning nomidan yozma","raqam va joriy faktni manbasiz aytma","kurs sotuvini har kontentning markaziga qo‘yma"],"content_check_questions":["Bitta aniq savolga javob beryaptimi?","Fakt, taxmin va shaxsiy fikr ajratilganmi?","Tomoshabin buni saqlash yoki ulashish uchun nima oladi?","Matnni kamera oldida tabiiy aytish mumkinmi?","Bu mavzu keng pul va tadbirkorlik pozitsiyasiga mosmi?"],"approval_required_for":["nashr qilish yoki rejalashtirish","daromad va natija raqamlari","narx, aksiya yoki kurs sharti","boshqa odamning rasmi/video/audio ishlatilishi"]}'::jsonb
)
on conflict (singleton) do update set
  person = coalesce(public.ai_brand_memory.person, '{}'::jsonb) || excluded.person,
  brand_amaliy_biznes = coalesce(public.ai_brand_memory.brand_amaliy_biznes, '{}'::jsonb) || excluded.brand_amaliy_biznes,
  brand_izdosh = coalesce(public.ai_brand_memory.brand_izdosh, '{}'::jsonb) || excluded.brand_izdosh,
  voice_rules = coalesce(public.ai_brand_memory.voice_rules, '{}'::jsonb) || excluded.voice_rules,
  updated_at = now();

insert into public.ai_content_ideas (
  brand, pillar, format, hook, title, body, status,
  score_value, score_hook, score_retention, score_shareability,
  score_saveability, score_brand_fit, score_originality, score_conversion,
  agent_key
)
select v.brand, v.pillar, v.format, v.hook, v.title, v.body, 'idea',
       v.score_value::smallint, v.score_hook::smallint, v.score_retention::smallint, v.score_shareability::smallint,
       v.score_saveability::smallint, v.score_brand_fit::smallint, v.score_originality::smallint, v.score_conversion::smallint,
       'content_strategist'
from (values
  ('amaliy_biznes','Raqamni ochamiz','Talking head / 45–60 soniya','Savdo aylanmangiz katta bo‘lsa ham, nega qo‘lingizda pul qolmasligi mumkin?','Aylanma boshqa, foyda boshqa','Tushuntirish: tushumdan mahsulot tannarxi, logistika, platforma komissiyasi, reklama, qaytishlar va boshqa xarajatlar ayriladi. Foydalanuvchining shaxsiy savdo raqamlarini ommaga kiritishdan oldin admin tasdiqlasin.','4','5','4','4','5','5','5','2'),
  ('amaliy_biznes','Offline’dan online’ga','Mahalliy misol / 45–60 soniya','Do‘koningiz online’da savdo qilishni boshlasa, birinchi bo‘lib nimani o‘zgartirish kerak?','Offline do‘kon uchun online savdoning birinchi qadami','Bitta mavjud do‘kon misolini tanlab: mahsulot ma’lumoti, buyurtma qabul qilish va yetkazib berish jarayonini xaridor uchun aniq qilish. Keng va’da bermasdan, bitta amaliy to‘siqni yechish.','5','4','4','5','5','5','5','2'),
  ('amaliy_biznes','Bozor signali','Reaksiya / 30–45 soniya','Bu yangilik O‘zbekiston tadbirkoriga nimani o‘zgartirishi mumkin?','Jahon bozoridan bitta signal','Faqat yangi, manbasi tekshirilgan voqeani tanla. Format: nima o‘zgardi, kimga ta’sir qiladi, mahalliy biznes qanday kuzatishi kerak. Manbasiz raqam yoki prognoz ishlatilmasin.','5','4','4','5','4','5','5','2'),
  ('amaliy_biznes','Marketing va sotuv','Whiteboard / 45–60 soniya','Reklama uchun pul ketdi. U ishlaganini qaysi raqamdan bilamiz?','Reklama natijasini uchta raqamda o‘lchash','Reklama xarajati, kelgan murojaat narxi va real sotuvga aylanishni bitta oddiy misolda tushuntir. Misol raqamlar bo‘lsa, ularni uydirma emas, “shartli misol” deb aniq belgilash.','5','4','5','4','5','5','5','2'),
  ('amaliy_biznes','Pul oqimi','Talking head / 45–60 soniya','“Uxlaganda ham pul keladi” degan gapning ortida qanday mehnat va xavf bor?','Passiv daromadning ortidagi ko‘rinmaydigan ish','Har bir daromad modelini boshlang‘ich kapital, kundalik mehnat, boshqaruv va xavf bilan ko‘rish. Investitsiya yoki foyda va’dasi yo‘q; misol tanlansa, manbani va sanani tekshirish.','5','5','5','5','5','5','5','1'),
  ('amaliy_biznes','Tadbirkorning kundaligi','Kamera oldida / 45–60 soniya','Yangi loyiha boshlash oson; bor loyihani sotuvga olib chiqish qiyinroq.','Hozir yangi loyiha emas, mavjud ishni sotuvga chiqarish','G‘ayratjonning bugungi ishidan bitta qaror va kichik natijani aytish. Shaxsiy qarz, nozik moliyaviy ma’lumot yoki oilaviy holatni faqat o‘zi alohida tasdiqlasa ishlatish.','5','4','5','5','4','5','5','3')
) as v(brand,pillar,format,hook,title,body,score_value,score_hook,score_retention,score_shareability,score_saveability,score_brand_fit,score_originality,score_conversion)
where not exists (
  select 1 from public.ai_content_ideas existing
  where existing.brand = v.brand and lower(trim(existing.title)) = lower(trim(v.title))
);

