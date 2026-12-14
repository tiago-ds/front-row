import { describe, expect, it } from 'vitest';
import { songKey } from './normalize';

describe('songKey', () => {
	it.each([
		// Case, diacritics, ampersand
		['Água Viva', 'agua viva'],
		['AGUA VIVA', 'agua viva'],
		['Coração Selvagem', 'coracao selvagem'],
		['Mötley Crüe Medley', 'motley crue medley'],
		['Rock & Roll', 'rock and roll'],
		['Simon & Garfunkel Medley', 'simon and garfunkel medley'],
		// Bracketed version qualifiers
		['Neon (Live)', 'neon'],
		['Neon (Live Reprise)', 'neon live reprise'],
		["(Can't Live Without Your) Love and Affection", 'cant live without your love and affection'],
		['Intro - With or Without You', 'intro with or without you'],
		['(Instrumental)', 'instrumental'],
		['Neon (Live at Circo Voador, 2019)', 'neon'],
		['Água Viva (Ao Vivo)', 'agua viva'],
		['Neon (Acoustic Version)', 'neon'],
		['Neon (Acústico)', 'neon'],
		['Here Comes the Sun (2019 Remaster)', 'here comes the sun'],
		['Here Comes the Sun [Remastered 2009]', 'here comes the sun'],
		['Song 2 (Radio Edit)', 'song 2'],
		['Blue Monday (Extended Mix)', 'blue monday'],
		['Corais (DJ Maresia Remix)', 'corais'],
		['Respira (Demo)', 'respira'],
		['Respira (Mono)', 'respira'],
		['Respira (Instrumental)', 'respira'],
		['Respira (Single Version)', 'respira'],
		['Respira (Album Version)', 'respira'],
		['Madrugada (Bonus Track)', 'madrugada'],
		['All Too Well (Taylor’s Version)', 'all too well'],
		['Ressaca (feat. Neblina Norte)', 'ressaca'],
		['Ressaca [ft. Neblina Norte]', 'ressaca'],
		['Ressaca (with Neblina Norte)', 'ressaca'],
		// Dashed qualifiers
		['Neon - Live', 'neon'],
		['Here Comes the Sun - Remastered 2009', 'here comes the sun'],
		['Here Comes the Sun – 2019 Mix', 'here comes the sun'],
		['Song 2 - Radio Edit', 'song 2'],
		['Ressaca - feat. Neblina Norte', 'ressaca'],
		['Neon - Live - 2011 Remaster', 'neon'],
		// Unbracketed featuring
		['Ressaca feat. Neblina Norte', 'ressaca'],
		['Ressaca ft. Neblina Norte', 'ressaca'],
		// Qualifiers that change the song are kept
		['Submersa Pt. 2', 'submersa pt 2'],
		['Submersa (Pt. 2)', 'submersa pt 2'],
		['Hélice (Reprise)', 'helice reprise'],
		['Shine On You Crazy Diamond (Parts I-V)', 'shine on you crazy diamond parts i v'],
		['(I Can’t Get No) Satisfaction', 'i cant get no satisfaction'],
		['(Don’t Fear) The Reaper', 'dont fear the reaper'],
		['Love Will Tear Us Apart - Part 2', 'love will tear us apart part 2'],
		// Words that only look like qualifiers stay when unbracketed
		['Live Forever', 'live forever'],
		['Dancing with Myself', 'dancing with myself'],
		['Mix Tape', 'mix tape'],
		// Punctuation and whitespace
		["Don't Stop Me Now", 'dont stop me now'],
		['Don’t Stop Me Now', 'dont stop me now'],
		['Quebra-Mar', 'quebra mar'],
		['Arranha-Céu', 'arranha ceu'],
		['Foro Indie Rocks!', 'foro indie rocks'],
		['  Volta   pra Casa  ', 'volta pra casa'],
		['Volta Pra Casa', 'volta pra casa'],
		['AC/DC Tribute', 'ac dc tribute'],
		['Song #1?', 'song 1'],
		// Full-width and compatibility characters (NFKD)
		['Ｎｅｏｎ', 'neon'],
		['ﬁre', 'fire'],
		['', '']
	])('%j → %j', (title, expected) => {
		expect(songKey(title)).toBe(expected);
	});

	it('is idempotent', () => {
		for (const title of ['Água Viva (Ao Vivo)', 'Submersa Pt. 2', 'Rock & Roll - Live']) {
			expect(songKey(songKey(title))).toBe(songKey(title));
		}
	});
});
