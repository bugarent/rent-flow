import type { Locale } from "@/lib/i18n/config";

type ExtraLocale = Exclude<Locale, "en" | "ka" | "ru">;

const KEYS = [
  "Choose your preferred tour time",
  "You can set any start time that suits you.",
  "Your chosen time",
  "Tap to change",
  "Choose time",
  "Hour (00–23)",
  "Minute",
  "Exact minute",
  "Select",
];

const CLOCK: Record<ExtraLocale, [string, string]> = {
  de: ["Stunde", "Tippen Sie auf eine Stunde"],
  es: ["Hora", "Toca una hora en el reloj"],
  fr: ["Heure", "Touchez une heure sur l’horloge"],
  it: ["Ora", "Tocca un’ora sull’orologio"],
  nl: ["Uur", "Tik op een uur op de klok"],
  pl: ["Godzina", "Dotknij godziny na zegarze"],
  tr: ["Saat", "Kadranda bir saate dokunun"],
  ar: ["الساعة", "اضغط على الساعة المطلوبة"],
  zh: ["小时", "点击钟面上的小时"],
  ko: ["시", "시계에서 시간을 누르세요"],
  th: ["ชั่วโมง", "แตะชั่วโมงบนหน้าปัด"],
};

function pack(values: string[]): Record<string, string> {
  return Object.fromEntries(KEYS.map((key, i) => [key, values[i]]));
}

const BASE: Record<ExtraLocale, Record<string, string>> = {
  de: pack(["Wählen Sie Ihre Wunschzeit", "Sie können die Startzeit selbst festlegen.", "Ihre gewählte Zeit", "Zum Ändern tippen", "Zeit wählen", "Stunde (00–23)", "Minute", "Genaue Minute", "Wählen"]),
  es: pack(["Elige la hora que prefieras", "Puedes elegir tú mismo la hora de inicio.", "Hora elegida", "Toca para cambiar", "Elegir hora", "Hora (00–23)", "Minuto", "Minuto exacto", "Seleccionar"]),
  fr: pack(["Choisissez l’heure de votre choix", "Vous pouvez fixer vous-même l’heure de départ.", "Heure choisie", "Touchez pour modifier", "Choisir l’heure", "Heure (00–23)", "Minute", "Minute exacte", "Choisir"]),
  it: pack(["Scegli l’orario che preferisci", "Puoi impostare tu l’orario di inizio.", "Orario scelto", "Tocca per modificare", "Scegli l’orario", "Ora (00–23)", "Minuto", "Minuto esatto", "Seleziona"]),
  nl: pack(["Kies je gewenste tourtijd", "Je kunt zelf de starttijd kiezen.", "Jouw gekozen tijd", "Tik om te wijzigen", "Kies tijd", "Uur (00–23)", "Minuut", "Exacte minuut", "Kies"]),
  pl: pack(["Wybierz dogodną godzinę wycieczki", "Możesz sam ustawić godzinę rozpoczęcia.", "Wybrana godzina", "Dotknij, aby zmienić", "Wybierz godzinę", "Godzina (00–23)", "Minuta", "Dokładna minuta", "Wybierz"]),
  tr: pack(["İstediğiniz tur saatini seçin", "Başlangıç saatini kendiniz belirleyebilirsiniz.", "Seçtiğiniz saat", "Değiştirmek için dokunun", "Saat seçin", "Saat (00–23)", "Dakika", "Tam dakika", "Seç"]),
  ar: pack(["اختر وقت الجولة المناسب لك", "يمكنك تحديد وقت البدء بنفسك.", "الوقت الذي اخترته", "اضغط للتغيير", "اختر الوقت", "الساعة (00–23)", "الدقيقة", "الدقيقة بالضبط", "اختيار"]),
  zh: pack(["选择您想要的游览时间", "您可以自行设定开始时间。", "您选择的时间", "点击修改", "选择时间", "小时 (00–23)", "分钟", "精确分钟", "选择"]),
  ko: pack(["원하는 투어 시간을 선택하세요", "시작 시간을 직접 정할 수 있습니다.", "선택한 시간", "변경하려면 누르세요", "시간 선택", "시 (00–23)", "분", "정확한 분", "선택"]),
  th: pack(["เลือกเวลาทัวร์ที่คุณต้องการ", "คุณกำหนดเวลาเริ่มได้เอง", "เวลาที่คุณเลือก", "แตะเพื่อเปลี่ยน", "เลือกเวลา", "ชั่วโมง (00–23)", "นาที", "นาทีที่แน่นอน", "เลือก"]),
};

/** Tour time picker copy. */
export const TOUR_UI_TIME: Record<ExtraLocale, Record<string, string>> = { ...BASE };
for (const locale of Object.keys(BASE) as ExtraLocale[]) {
  TOUR_UI_TIME[locale] = { ...BASE[locale], Hour: CLOCK[locale][0], "Tap an hour on the clock": CLOCK[locale][1] };
}
