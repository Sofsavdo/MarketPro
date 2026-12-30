const fs = require("node:fs");
const path = require("node:path");
const { modules, lessons } = require("./uzum-course-data.cjs");
let text = "# Uzum Market kursi — yozib olish rejasi\n\nHar bir videoda real ekran va amaliy natijani ko‘rsating. Shaxsiy hamda bank ma’lumotlarini yoping.\n";
lessons.forEach((lesson, i) => {
  text += "\n## " + (i + 1) + ". " + lesson.title + "\n\nModul: " + modules[lesson.module] +
    "\n\n### Yozib olish\n\n" + lesson.brief + "\n\n### O‘quvchi matni va topshiriq\n\n" + lesson.notes + "\n";
});
fs.writeFileSync(path.join(__dirname, "../docs/uzum-kurs-yozish-rejasi.md"), text);
