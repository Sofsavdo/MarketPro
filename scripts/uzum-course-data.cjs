// Uzbek course editorial content. Existing lesson IDs are resolved by the
// original order in the migration script. New lessons have stable UUIDs.
const modules = [
  "Mahsulot va moliya",
  "Do‘kon va mahsulot kartochkasi",
  "Logistika va buyurtmalar",
  "Marketing va savdo tahlili",
];
const lessons = [
  {
    old: 0, module: 0, title: "Uzum Market’da savdo qanday ishlaydi?",
    notes: "Uzum Market xaridor bilan sotuvchini bog‘laydi. Sotuvchi mahsulotni tanlaydi, kartochkani tayyorlaydi, qoldiq va narxni boshqaradi. Buyurtma tushishi hali pul hisobga kelganini anglatmaydi. Qaytarish va hisob-kitob holatini ham kuzating.\nFBO’da mahsulot Uzum omborida saqlanadi. FBS’da sotuvchi saqlaydi va belgilangan qabul punktiga topshiradi. DBS’da xaridorgacha yetkazishni sotuvchi tashkil qiladi. Amaldagi shartlarni Seller yo‘riqnomasidan tekshiring.\nAmaliy topshiriq: budjetingiz, mahsulot turi va yetkazish imkoniyatingizni yozing. Birinchi sinov uchun sxema tanlab, sababini tushuntiring.",
    brief: "Savdo yo‘lini mahsulot tanlashdan pul tushishigacha chizing. Seller kabinetida bo‘limlarni ko‘rsating. Uch sxemani bitta misolda taqqoslang.",
    quiz: ["FBS’da mahsulotni kim saqlaydi?", ["Sotuvchi", "Faqat Uzum", "Xaridor"], 0],
  },
  {
    old: 3, module: 0, title: "Mahsulot tanlash va talabni tekshirish",
    notes: "Uchta mahsulot nomzodini tanlang. Har biri uchun qidiruv natijalaridagi narxlar, kartochka sifati, sharhlarda takrorlanadigan muammolar va mavsumiylikni yozing. Sharhlar soni aniq sotuv sonini ko‘rsatmaydi. Talab haqidagi xulosani taxmin sifatida belgilang.\nMasalan, oshxona buyumida xaridorlar o‘lcham noto‘g‘ri ekanini ko‘p yozsa, aniq o‘lcham fotosi bilan farqlanish mumkin. Yetkazib beruvchi, sertifikat talabi va qaytarish xavfini ham tekshiring.\nAmaliy topshiriq: mahsulot | narx oralig‘i | xaridor muammosi | raqobat | xavf | qaror ustunlari bilan uch qator tuzing.",
    brief: "Uzum qidiruvida uchta mahsulotni solishtiring. Sharhni talabning aniq o‘lchovi deb talqin qilmang. Jadvalga qaror sababini yozing.",
    quiz: ["Sharhlar soni nimani aniq bildiradi?", ["Sotuvlarning aniq sonini", "Sharhlar sonini", "Sof foydani"], 1],
  },
  {
    old: 5, module: 0, title: "Tannarx, narx va mahsulot foydasini hisoblash",
    notes: "Bir dona uchun tushumdan xarid tannarxi, komissiya, logistika, qadoqlash, reklama, soliq va qaytarish zaxirasini ayiring. Qolgan summa doimiy xarajatlar oldidan mahsulot hissasidir. Sof foydani hisoblashda ijara, ish haqi va boshqa doimiy xarajatlarni ham ayiring.\nShartli misol. 150 000 so‘m sotuv narxidan 65 000 xarid, 22 500 komissiya, 8 000 logistika, 3 500 qadoq, 10 000 reklama va 4 000 boshqa xarajatni ayirsak 37 000 so‘m qoladi. Bu amaldagi Uzum tarifi emas. Marja 37 000 / 150 000 × 100 = 24,7%.\nAmaliy topshiriq: jadvalga sotuv narxi, har bir xarajat va qoldiqni kiriting. Narx 10% pasaysa va reklama xarajati oshsa natijani qayta hisoblang. Amaldagi tarifni rasmiy sahifadan oling.",
    brief: "Google Sheets’da formulalarni kiriting. Narx va reklama o‘zgarganda qoldiq qanday o‘zgarishini ko‘rsating. Doimiy xarajatlarni alohida yozing.",
    quiz: ["150 000 so‘mdan 113 000 so‘m xarajat ayirilsa qancha qoladi?", ["37 000", "63 000", "113 000"], 0],
  },
  {
    id: "8b8532d6-8f0c-4b04-932b-c5a39d305e61", module: 1, title: "Yetkazib beruvchi va birinchi partiya",
    notes: "Kamida ikki yetkazib beruvchidan narx, minimal buyurtma, namuna, hujjatlar, yetkazish muddati va brak bo‘yicha kelishuvni so‘rang. Arzon narxning o‘zi yetarli emas. Qayta xarid qilish imkoniyatini ham tekshiring.\nBudjetni mahsulot, qadoq, yetkazish, reklama va zaxiraga ajrating. Masalan, 3 mln so‘mning hammasini mahsulotga sarflasangiz, buyurtmalarni bajarish uchun pul qolmasligi mumkin. Avval kichik sinov partiyasini rejalashtiring.\nAmaliy topshiriq: ikki yetkazib beruvchini jadvalda solishtiring va birinchi partiya miqdorini budjet asosida belgilang.",
    brief: "Yetkazib beruvchi bilan muzokara namunasi va mahsulotni qabul qilish chek-listini ko‘rsating. Budjetni bo‘lib hisoblang.",
    quiz: ["Birinchi partiyadan oldin nimani tekshirish kerak?", ["Namuna va hujjatlarni", "Faqat eng arzon narxni", "Faqat logotipni"], 0],
  },
  {
    old: 1, module: 1, title: "Uzum Seller’da ro‘yxatdan o‘tish va do‘kon ochish",
    notes: "Ro‘yxatdan o‘tishdan avval tadbirkorlik shakli, bank rekvizitlari va mahsulotga kerakli hujjatlarni amaldagi rasmiy talablar bilan tekshiring. Sotuvchi shartnomasini o‘qing. Shaxsiy ma’lumotlarni video yozuvida yashiring.\nSeller kabinetida ro‘yxatdan o‘tish, do‘kon nomi va rekvizitlarni kiritish jarayonini kuzating. Mahsulotlar, buyurtmalar, moliya va yordam bo‘limlarini toping.\nAmaliy topshiriq: hujjatlar chek-listini to‘ldiring. Kabinet ochishga tayyor bo‘lmasangiz, qaysi hujjat yetishmayotganini yozing.",
    brief: "Haqiqiy Seller kabinetida ro‘yxatdan o‘tish bosqichlarini ko‘rsating. Pasport, bank va telefon ma’lumotlarini yoping.",
    quiz: ["Ro‘yxatdan o‘tishda qaysi manba asos bo‘ladi?", ["Amaldagi rasmiy talablar", "Eski video narxlari", "Tasodifiy sharhlar"], 0],
  },
  {
    old: 4, module: 1, title: "Mahsulot kartochkasi, nom va tavsif",
    notes: "Kartochkada to‘g‘ri kategoriya, mahsulot nomi, xususiyatlar, variantlar va aniq tavsif bo‘lsin. Xaridor o‘lcham, tarkib va komplektatsiyani tushunishi kerak. Uzum talab qilgan kod va hujjatlarni rasmiy yo‘riqnomadan tekshiring.\nNomga tasdiqlanmagan maqtov, kontakt yoki stop so‘zlar qo‘shmang. Raqobatchidan matnni ko‘chirmang. Moderatsiya rad etsa, sababini o‘qib tegishli maydonni tuzating.\nAmaliy topshiriq: tanlangan mahsulot uchun kategoriya, nom, beshta xususiyat va tavsif yozing. Xaridor ko‘rinishida tekshiring.",
    brief: "Seller’da kartochka yaratish va moderatsiya sabablarini ko‘rsating. Mahsulotning o‘lchami va komplektatsiyasini aniq kiriting.",
    quiz: ["Kartochkada qaysi ma’lumot foydali?", ["Aniq o‘lcham va komplektatsiya", "Tasdiqlanmagan eng yaxshi da’vosi", "Shaxsiy telefon raqami"], 0],
  },
  {
    old: 2, module: 1, title: "Mahsulot fotosi, infografika va AI",
    notes: "Asosiy rasmda mahsulotni aniq ko‘rsating. Qo‘shimcha rasmlarda o‘lcham, foydalanish va komplektatsiyani tushuntiring. Rasm talablari toifa va platforma qoidalariga qarab tekshiriladi.\nAI’dan matn yoki dizayn g‘oyasi uchun foydalanish mumkin. Mahsulot rangi, shakli va xususiyatlarini uydirmang. Tayyor rasmni real mahsulot bilan solishtiring.\nAmaliy topshiriq: asosiy foto va uchta qo‘shimcha kadr uchun reja tuzing. Har bir kadr xaridorning bitta savoliga javob bersin.",
    brief: "Bir mahsulotdan foto oling, o‘lcham infografikasini yarating. AI natijasidagi xatoni tekshirishni ko‘rsating.",
    quiz: ["AI yaratgan rasmni qanday tekshiramiz?", ["Real mahsulot bilan solishtiramiz", "Tekshirmasdan yuklaymiz", "Faqat rangiga qaraymiz"], 0],
  },
  {
    old: 7, module: 2, title: "Qadoqlash, yorliqlash va logistika",
    notes: "FBO, FBS va DBS uchun tayyorlash va topshirish mas’uliyati farq qiladi. Mahsulot o‘lchami, vazni, yorlig‘i va himoya qadoq talablarini amaldagi Seller qo‘llanmasidan tekshiring.\nFBO’da ta’minot yaratib, qabul qilish shartlari va vaqtini tekshiring. FBS’da buyurtma kelganda belgilangan punktga topshirish muddatini kuzating. DBS’da xaridorgacha yetkazish rejasini tuzing.\nAmaliy topshiriq: mahsulotni qadoqlang yoki qadoqlash rejasini yozing. Yorliq, komplektatsiya va topshirish chek-listini to‘ldiring.",
    brief: "Qadoq, yorliq va Seller’dagi ta’minot ekranini ko‘rsating. FBS va DBS mas’uliyatlarini ajrating.",
    quiz: ["DBS’da xaridorgacha yetkazishni kim tashkil qiladi?", ["Sotuvchi", "Har doim Uzum", "Xaridor"], 0],
  },
  {
    old: 6, module: 2, title: "Buyurtmalar, qaytarishlar va pul tushumi",
    notes: "Buyurtma holatini tekshiring, tegishli sxema bo‘yicha yig‘ing va topshiring. Bekor qilish yoki kechikish oqibatlari bo‘yicha amaldagi qoidalarni o‘qing. Buyurtma yaratilishi yakunlangan sotuv bilan bir xil emas.\nQaytarilgan mahsulotda sabab, holat va dalillarni tekshiring. Hisobotda tushum, ushlab qolingan xarajat va to‘lanadigan summani solishtiring. Tafovut bo‘lsa rasmiy yordamga murojaat qiling.\nAmaliy topshiriq: bitta shartli buyurtma uchun holatlar va pul harakatini jadvalda yozing.",
    brief: "Buyurtma holatlari, qaytarish va moliyaviy hisobotni shartli misolda ko‘rsating.",
    quiz: ["Buyurtma yaratilishi pul tushganini bildiradimi?", ["Har doim", "Yo‘q, holat va hisob-kitobni tekshirish kerak", "Faqat FBO’da"], 1],
  },
  {
    old: 8, module: 2, title: "Xaridor savollari va shikoyatlar bilan ishlash",
    notes: "Xaridorning savoliga mahsulot xususiyatlari asosida qisqa va aniq javob bering. Bilmagan narsani taxmin qilmang. Shikoyatda buyurtma holati va dalillarni tekshirib, platformaning rasmiy tartibiga rioya qiling.\nBir xil savol takrorlansa, kartochkadagi ma’lumot yetishmayotgan bo‘lishi mumkin. Masalan, o‘lcham haqidagi savollar ko‘paysa, o‘lcham jadvalini yaxshilang.\nAmaliy topshiriq: uchta xaridor savoliga javob yozing va kartochkada tuzatish kerak bo‘lgan bitta joyni belgilang.",
    brief: "Savol va shikoyatning uchta misolini ko‘rsating. Shaxsiy ma’lumotlarni oshkor qilmang.",
    quiz: ["O‘lcham haqida savollar takrorlansa nima qilasiz?", ["Kartochka o‘lcham ma’lumotini tekshirasiz", "Soxta sharh yozasiz", "Savollarni e’tiborsiz qoldirasiz"], 0],
  },
  {
    old: 9, module: 3, title: "Ichki reklama va aksiyalarni rejalash",
    notes: "Avval kartochka sifati, foyda va qoldiqni tekshiring. Ichki reklama vositalarining amaldagi to‘lov tartibini Seller yo‘riqnomasidan o‘qing. Bust Top kabi vositalarda stavka va ko‘rsatishlar, boshqa vositalarda buyurtma uchun xarajat muhim bo‘lishi mumkin.\nSinovga cheklangan budjet va to‘xtatish mezonini belgilang. Reklama xarajatini yakunlangan sotuv va qolgan foyda bilan solishtiring. Chegirma oldidan minimal foydali narxni qayta hisoblang.\nAmaliy topshiriq: reklama budjeti, muddat, kutilgan ko‘rsatkich va to‘xtatish mezonini yozing.",
    brief: "Marketing bo‘limida kampaniya yaratishni ko‘rsating. Real pul sarflamasdan sinov rejasini tuzing.",
    quiz: ["Reklama oldidan nimani tekshirish kerak?", ["Kartochka, qoldiq va iqtisodiyotni", "Faqat ko‘rishlar sonini", "Faqat reklama nomini"], 0],
  },
  {
    old: 10, module: 3, title: "Sharhlar va mahsulot sifatini yaxshilash",
    notes: "Sharhlarni mavzu bo‘yicha ajrating. Sifat, o‘lcham, qadoq va yetkazish muammolarini alohida yozing. Har bir muammo uchun tekshiriladigan sabab va bitta amaliy o‘zgarishni belgilang.\nMasalan, shikastlangan qadoq haqidagi takroriy shikoyatlarda qadoqlash usulini tekshiring. Sharhlarni sun’iy ko‘paytirmang. Xaridorga platforma qoidalariga mos javob bering.\nAmaliy topshiriq: beshta sharhni tahlil qilib, muammo | sabab | yechim | tekshirish sanasi jadvalini tuzing.",
    brief: "Anonimlashtirilgan sharhlar asosida sabab va yechim jadvalini to‘ldiring.",
    quiz: ["Salbiy sharhlar takrorlansa birinchi qadam nima?", ["Muammo sababini tekshirish", "Soxta ijobiy sharh yozish", "Barcha sharhlarni o‘chirish"], 0],
  },
  {
    old: 11, module: 3, title: "Savdo voronkasi, foyda va qoldiq tahlili",
    notes: "Namoyish, kartochkaga kirish, buyurtma va yakunlangan sotuvni alohida ko‘ring. Masalan, 10 000 namoyishdan 1 000 kirish 10% ni, 80 buyurtma esa kirishlarning 8% ini tashkil etadi. Bu shartli misol.\nKirish kam bo‘lsa kategoriya, asosiy rasm va narxni tekshiring. Buyurtma kam bo‘lsa tavsif va taklifni, qaytarish ko‘p bo‘lsa sifat hamda kutilmalarni tekshiring. Tushumni foyda deb hisoblamang.\nAmaliy topshiriq: haftalik hisobotga ko‘rsatkichlar, reklama xarajati, qoldiq va keyingi qarorni kiriting.",
    brief: "Seller analitikasida sana va SKU kesimini ko‘rsating. Bir o‘zgarishni tanlab, keyin qanday o‘lchashni tushuntiring.",
    quiz: ["1 000 kirishdan 80 buyurtma olinsa konversiya qancha?", ["8%", "80%", "10%"], 0],
  },
  {
    id: "c7fba812-904b-4c45-b172-34640933a2e0", module: 3, title: "Yakuniy loyiha va 30 kunlik savdo rejasi",
    notes: "Bitta mahsulot bo‘yicha bozor tahlili, yetkazib beruvchi, budjet, hisob-kitob, kartochka va logistika rejasini bir joyga jamlang. Reklama sinovi va haftalik nazorat jadvalini qo‘shing.\nBirinchi haftada tayyorgarlik, keyingi haftalarda qoldiq, buyurtma, xarajat va natijalarni kuzatishni rejalashtiring. Real savdo boshlanmagan bo‘lsa shartli ma’lumot bilan mashq qiling. Daromad natijasi budjet va bozor sharoitiga ham bog‘liq.\nYakuniy topshiriq: tanlov sababini, bir dona iqtisodiyotini, xavflarni va 30 kunlik harakat rejasini taqdim eting. Tekshiruvda hisob aniqligi, kartochka, logistika va tahlilga e’tibor bering.",
    brief: "Bitta mahsulotning barcha jadvallarini birlashtiring. Namunaviy loyihani mezonlar bo‘yicha baholang.",
    quiz: ["Yakuniy loyihada nimani ko‘rsatish kerak?", ["Mahsulot tanlovi, hisob va 30 kunlik reja", "Faqat aylanma va’dasi", "Faqat do‘kon logotipi"], 0],
  },
];
const extraQuizzes = [
  [["Qaysi sxemada sotuvchi mahsulotni o‘zi saqlab, Uzum punktiga topshiradi?", ["FBS", "FBO", "DBS"], 0], ["Buyurtma kelishi bilan nimani tekshirish kerak?", ["Buyurtma va hisob-kitob holatini", "Faqat ko‘rishlarni", "Faqat logotipni"], 0]],
  [["Mahsulot tanlashda qaysi xavf muhim?", ["Qaytarish va hujjat talablari", "Faqat rasm rangi", "Faqat nom uzunligi"], 0], ["Uchta nomzodni qanday tanlaymiz?", ["Talab, xarajat va xavfni solishtirib", "Faqat arzoniga qarab", "Faqat sharh soniga qarab"], 0]],
  [["Sof foydada yana nimalar hisoblanadi?", ["Doimiy xarajatlar", "Faqat tushum", "Faqat namoyishlar"], 0], ["Komissiya o‘zgarsa nima qilamiz?", ["Amaldagi tarif bilan qayta hisoblaymiz", "Eski raqamni qoldiramiz", "Reklamani avtomatik oshiramiz"], 0]],
  [["Nega sinov partiyasi kerak?", ["Xavf va pul oqimini tekshirish uchun", "Sotuv kafolati uchun", "Hujjatlar kerak bo‘lmasligi uchun"], 0], ["Yetkazib beruvchini tanlashda nimani solishtiramiz?", ["Sifat, narx va muddatni", "Faqat nomini", "Faqat telefonini"], 0]],
  [["Ekran yozuvida nimani yashirish kerak?", ["Shaxsiy va bank ma’lumotlarini", "Menyu nomlarini", "Dars sarlavhasini"], 0], ["Do‘kon ochishdan oldin nima o‘qiladi?", ["Amaldagi shartnoma", "Faqat reklama", "Tasodifiy sharh"], 0]],
  [["Moderatsiya rad etsa nima qilamiz?", ["Sababini o‘qib maydonni tuzatamiz", "Yangi nusxalarni ko‘paytiramiz", "Kontakt qo‘shamiz"], 0], ["Variantlar nimaga mos bo‘lishi kerak?", ["Haqiqiy mahsulot farqlariga", "Tasodifiy nomlarga", "Raqobatchi matniga"], 0]],
  [["Infografika nimani ko‘rsatishi kerak?", ["Tekshirilgan mahsulot xususiyatlarini", "Uydirma xususiyatlarni", "Shaxsiy telefonni"], 0], ["Asosiy rasmning vazifasi nima?", ["Mahsulotni aniq ko‘rsatish", "Faqat bezak bo‘lish", "Narxni yashirish"], 0]],
  [["FBO’da mahsulot qayerda saqlanadi?", ["Uzum omborida", "Xaridor uyida", "Faqat sotuvchi ofisida"], 0], ["Yorliqdan oldin nimani tekshiramiz?", ["Mahsulot va amaldagi talablarni", "Faqat reklama rangini", "Faqat sharhlarni"], 0]],
  [["Qaytarishda nima muhim?", ["Sabab va mahsulot holati", "Faqat buyurtma soni", "Faqat ko‘rishlar"], 0], ["Hisobotdagi tushum nimadan farq qiladi?", ["Sof foyda xarajatlar ayirilgach aniqlanadi", "Farqi yo‘q", "Tushum doim sof foydadan kam"], 0]],
  [["Javobda xususiyat noma’lum bo‘lsa nima qilasiz?", ["Tekshirib javob berasiz", "Taxmin qilasiz", "Soxta va’da berasiz"], 0], ["Takroriy savollar nimani ko‘rsatishi mumkin?", ["Kartochkada ma’lumot yetishmasligini", "Har doim katta foydani", "Reklama shartligini"], 0]],
  [["Reklama natijasini nima bilan baholaymiz?", ["Xarajat va yakunlangan sotuv bilan", "Faqat rang bilan", "Faqat budjet nomi bilan"], 0], ["Chegirmadan avval nima qilamiz?", ["Foydalilikni qayta hisoblaymiz", "Har doim narxni tushiramiz", "Qoldiqni yashiramiz"], 0]],
  [["Shikastlanish shikoyati ko‘paysa nimani tekshiramiz?", ["Qadoqlash va yetkazishni", "Faqat reklama nomini", "Faqat logo rangini"], 0], ["Sharhlarni qanday yaxshilaymiz?", ["Haqiqiy muammoni tuzatib", "Soxta sharh yozib", "Shikoyatni yashirib"], 0]],
  [["80 buyurtma va 1 000 kirish konversiyasi qancha?", ["8%", "80%", "0,8%"], 0], ["Buyurtma ko‘p, qaytarish ham ko‘p bo‘lsa nimani tekshiramiz?", ["Sifat va xaridor kutganini", "Faqat namoyishni", "Faqat reklama nomini"], 0]],
  [["30 kunlik rejada nima bo‘lishi kerak?", ["Haftalik vazifa va o‘lchovlar", "Faqat daromad va’dasi", "Faqat mahsulot nomi"], 0], ["Savdo boshlanmagan bo‘lsa loyiha qanday bajariladi?", ["Shartli ma’lumot bilan mashq qilinadi", "Natija uydiriladi", "Hisob-kitob tashlab ketiladi"], 0]],
];
module.exports = { modules, lessons, extraQuizzes };
