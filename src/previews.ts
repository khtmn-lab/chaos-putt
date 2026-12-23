// Vorschaubilder der Kurse, benannt nach der Kurs-ID („:“ wird „-“). Neu erzeugen: siehe scripts/previews.cjs.
// Ein Kurs ohne Datei wird einfach ohne Bild gezeigt.
const FILES = import.meta.glob<string>('./previews/*.webp', { eager: true, query: '?url', import: 'default' });

export const coursePreview = (id: string): string | undefined => FILES[`./previews/${id.replace(':', '-')}.webp`];
