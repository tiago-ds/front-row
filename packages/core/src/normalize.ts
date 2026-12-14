/** Words that, inside brackets or after a dash, only describe a version of a song. */
const VERSION_QUALIFIER =
	/\b(?:live|ao vivo|en vivo|en directo|acoustic|acustico|acustica|unplugged|demo|remaster(?:ed)?|radio edit|edit|mix|remix|version|versao|mono|stereo|instrumental|single|bonus track|bonus)\b/;

/** Credits for guest performers, inside brackets or after a dash. */
const FEATURING = /^(?:feat\.?|ft\.?|featuring|with)\s/;

/** Credits for guest performers left unbracketed at the end of a title. */
const TRAILING_FEATURING = /\s(?:feat\.|ft\.|featuring)\s.*$/;

/** Separators that start a dashed qualifier ("Song - Live"). */
const DASH_SEPARATOR = /\s+[-‐-―]\s+/;

/** Words that make a bracketed or dashed part a different song, never a version note. */
const PROTECTED = /\b(?:reprise|pt|part|parte)\b/;

/**
 * Whether a bracketed or dashed part only describes a version: a guest credit, or a part that
 * starts (after an optional year) or ends with a version word, and names no protected word.
 * "(Live at X)", "[2011 Remaster]" and "Acoustic Version" qualify; "(Can't Live Without Your)",
 * "(Live Reprise)" do not. `with` only counts as a credit inside brackets.
 */
const isQualifier = (text: string, bracketed: boolean): boolean => {
	const t = text.trim();
	if (PROTECTED.test(t)) return false;
	if (bracketed ? FEATURING.test(t) : FEATURING.test(t) && !/^with\s/.test(t)) return true;
	const startsWith = new RegExp(`^(?:\\d{4}\\s+)?${VERSION_QUALIFIER.source}`);
	const endsWith = new RegExp(`${VERSION_QUALIFIER.source}$`);
	return startsWith.test(t) || endsWith.test(t);
};

/**
 * Normalised identity of a song title, so setlist.fm free text and MusicBrainz track titles can
 * be compared: "Água Viva (Ao Vivo)", "agua viva - Live" and "AGUA VIVA" all give "agua viva".
 * Keeps qualifiers that change the song, such as "Pt. 2" or "Reprise".
 */
export function songKey(title: string): string {
	let s = title
		.normalize('NFKD')
		.replace(/\p{M}+/gu, '')
		.toLowerCase()
		.replace(/&/g, ' and ');
	const original = s;

	// Bracketed qualifiers: "(Live at X)", "[2011 Remaster]", "(feat. Y)".
	s = s.replace(
		/\(([^()]*)\)|\[([^[\]]*)\]|\{([^{}]*)\}/g,
		(match, a?: string, b?: string, c?: string) =>
			isQualifier(a ?? b ?? c ?? '', true) ? ' ' : match
	);

	// Dashed qualifiers: "Song - Live", "Song - 2011 Remastered Version".
	const [head = '', ...tail] = s.split(DASH_SEPARATOR);
	s = [head, ...tail.filter((part) => !isQualifier(part, false))].join(' ');

	s = s.replace(TRAILING_FEATURING, '');

	const key = clean(s);
	// A title made only of a qualifier ("(Instrumental)") keeps its words rather than becoming "".
	return key || clean(original);
}

/** Drops apostrophes, turns other punctuation into spaces and collapses whitespace. */
function clean(text: string): string {
	return text
		.replace(/['‘’`´]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');
}
