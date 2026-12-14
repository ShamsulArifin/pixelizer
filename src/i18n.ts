export type Lang = 'en' | 'pl' | 'es' | 'de'

export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'pl', label: 'Polski' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
]

const dictionary: Record<Exclude<Lang, 'en'>, Record<string, string>> = {
  pl: {
    '3D Preview': 'Podgląd 3D', 'Texture Preview': 'Podgląd tekstury',
    'Pixelation Settings': 'Ustawienia pikselizacji', 'Palette Settings': 'Ustawienia palety',
    'Dithering': 'Dithering', 'Preview Settings': 'Ustawienia podglądu',
    'Color Settings': 'Ustawienia koloru', 'Blur Settings': 'Ustawienia rozmycia',
    'Auto Update': 'Auto aktualizacja', 'Materials': 'Materiały', 'Theme': 'Motyw',
    'Theme Editor': 'Edytor motywu', 'Animation': 'Animacja', 'How to use': 'Jak używać',
    'Export All': 'Eksportuj wszystko', 'Export on All': 'Eksportuj wszystkie',
    'Export': 'Eksportuj', 'Apply on All': 'Zastosuj do wszystkich',
    'Apply & view': 'Zastosuj i pokaż', 'Export Model': 'Eksportuj model',
    'Load Model': 'Wczytaj model', 'Load Textures': 'Wczytaj tekstury',
    'Assign Texture': 'Przypisz teksturę', 'Separate': 'Rozdziel',
    'Build Texture': 'Zbuduj teksturę', 'Color palette on': 'Paleta kolorów wł.',
    'Apply dither on blend': 'Dither przy mieszaniu', 'Bake look into texture': 'Zapisz wygląd w teksturze',
    'Auto update': 'Auto aktualizacja', 'Apply Modifications': 'Zastosuj zmiany',
    'Before': 'Przed', 'View': 'Widok', 'Reset': 'Reset', 'Play': 'Odtwórz', 'Pause': 'Pauza', 'Stop': 'Stop',
  },
  es: {
    '3D Preview': 'Vista 3D', 'Texture Preview': 'Vista de textura',
    'Pixelation Settings': 'Ajustes de pixelado', 'Palette Settings': 'Ajustes de paleta',
    'Dithering': 'Tramado', 'Preview Settings': 'Ajustes de vista',
    'Color Settings': 'Ajustes de color', 'Blur Settings': 'Ajustes de desenfoque',
    'Auto Update': 'Actualización automática', 'Materials': 'Materiales', 'Theme': 'Tema',
    'Theme Editor': 'Editor de tema', 'Animation': 'Animación', 'How to use': 'Cómo usar',
    'Export All': 'Exportar todo', 'Export on All': 'Exportar todos',
    'Export': 'Exportar', 'Apply on All': 'Aplicar a todos',
    'Apply & view': 'Aplicar y ver', 'Export Model': 'Exportar modelo',
    'Load Model': 'Cargar modelo', 'Load Textures': 'Cargar texturas',
    'Assign Texture': 'Asignar textura', 'Separate': 'Separar',
    'Build Texture': 'Generar textura', 'Color palette on': 'Paleta activada',
    'Apply dither on blend': 'Tramado al mezclar', 'Bake look into texture': 'Hornear aspecto en textura',
    'Auto update': 'Actualización auto', 'Apply Modifications': 'Aplicar cambios',
    'Before': 'Antes', 'View': 'Vista', 'Reset': 'Reiniciar', 'Play': 'Reproducir', 'Pause': 'Pausa', 'Stop': 'Detener',
  },
  de: {
    '3D Preview': '3D-Vorschau', 'Texture Preview': 'Texturvorschau',
    'Pixelation Settings': 'Pixelisierung', 'Palette Settings': 'Paletteneinstellungen',
    'Dithering': 'Dithering', 'Preview Settings': 'Vorschau-Einstellungen',
    'Color Settings': 'Farbeinstellungen', 'Blur Settings': 'Weichzeichnung',
    'Auto Update': 'Auto-Update', 'Materials': 'Materialien', 'Theme': 'Design',
    'Theme Editor': 'Design-Editor', 'Animation': 'Animation', 'How to use': 'Bedienung',
    'Export All': 'Alle exportieren', 'Export on All': 'Alle exportieren',
    'Export': 'Exportieren', 'Apply on All': 'Auf alle anwenden',
    'Apply & view': 'Anwenden & ansehen', 'Export Model': 'Modell exportieren',
    'Load Model': 'Modell laden', 'Load Textures': 'Texturen laden',
    'Assign Texture': 'Textur zuweisen', 'Separate': 'Trennen',
    'Build Texture': 'Textur erzeugen', 'Color palette on': 'Farbpalette an',
    'Apply dither on blend': 'Dither beim Mischen', 'Bake look into texture': 'Look in Textur backen',
    'Auto update': 'Auto-Update', 'Apply Modifications': 'Änderungen anwenden',
    'Before': 'Vorher', 'View': 'Ansicht', 'Reset': 'Zurücksetzen', 'Play': 'Abspielen', 'Pause': 'Pause', 'Stop': 'Stopp',
  },
}

export function translate(lang: Lang, text: string): string {
  if (lang === 'en') return text
  return dictionary[lang]?.[text] ?? text
}
