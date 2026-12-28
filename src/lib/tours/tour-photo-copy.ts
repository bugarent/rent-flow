import { isLocale, type Locale } from "@/lib/i18n/config";

type TourPhotoCopy = { upload: string; required: string; uploading: string };

const COPY: Record<Locale, TourPhotoCopy> = {
  en: { upload: "Upload photo", required: "Upload at least one photo", uploading: "Uploading…" },
  ka: { upload: "სურათის ატვირთვა", required: "ატვირთეთ მინიმუმ ერთი სურათი", uploading: "იტვირთება…" },
  de: { upload: "Foto hochladen", required: "Laden Sie mindestens ein Foto hoch", uploading: "Wird hochgeladen…" },
  es: { upload: "Subir foto", required: "Sube al menos una foto", uploading: "Subiendo…" },
  fr: { upload: "Ajouter une photo", required: "Ajoutez au moins une photo", uploading: "Envoi en cours…" },
  it: { upload: "Carica foto", required: "Carica almeno una foto", uploading: "Caricamento…" },
  nl: { upload: "Foto uploaden", required: "Upload minstens één foto", uploading: "Uploaden…" },
  pl: { upload: "Dodaj zdjęcie", required: "Dodaj co najmniej jedno zdjęcie", uploading: "Przesyłanie…" },
  tr: { upload: "Fotoğraf yükle", required: "En az bir fotoğraf yükleyin", uploading: "Yükleniyor…" },
  ru: { upload: "Загрузить фото", required: "Загрузите хотя бы одно фото", uploading: "Загрузка…" },
  ar: { upload: "رفع صورة", required: "ارفع صورة واحدة على الأقل", uploading: "جارٍ الرفع…" },
  zh: { upload: "上传照片", required: "请至少上传一张照片", uploading: "正在上传…" },
  ko: { upload: "사진 업로드", required: "사진을 한 장 이상 업로드하세요", uploading: "업로드 중…" },
  th: { upload: "อัปโหลดรูปภาพ", required: "อัปโหลดรูปภาพอย่างน้อยหนึ่งรูป", uploading: "กำลังอัปโหลด…" },
};

export function tourPhotoCopy(locale: string): TourPhotoCopy {
  return isLocale(locale) ? COPY[locale] : COPY.en;
}
