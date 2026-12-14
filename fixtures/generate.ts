/**
 * Generates the raw upstream fixtures (setlist.fm and MusicBrainz JSON) for the made-up artists
 * used by tests and mock mode. Deterministic: the same seed always writes the same files.
 *
 * Run with `npm run fixtures` at the repo root.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
	RawMbRelease,
	RawMbReleaseBrowse,
	RawMbReleaseGroup,
	RawMbReleaseGroupBrowse
} from '../packages/core/src/mappers/musicbrainz.raw';
import type {
	RawSetlistFmArtist,
	RawSetlistFmArtists,
	RawSetlistFmCity,
	RawSetlistFmSet,
	RawSetlistFmSetlist,
	RawSetlistFmSetlists,
	RawSetlistFmSong,
	RawSetlistFmVenue
} from '../packages/core/src/mappers/setlistfm.raw';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SETLIST_PAGE_SIZE = 20;
const SEARCH_PAGE_SIZE = 30;

// ---------------------------------------------------------------------------------------------
// Deterministic randomness

/** mulberry32: tiny seeded PRNG. */
function prng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

let rand = prng(20261214);
const chance = (p: number) => rand() < p;
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const hex = (n: number) =>
	Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[int(0, 3)]}${hex(3)}-${hex(12)}`;
const slug = (s: string) =>
	s
		.normalize('NFKD')
		.replace(/\p{M}+/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

// ---------------------------------------------------------------------------------------------
// Places

interface Place {
	city: RawSetlistFmCity;
	venues: string[];
}

const city = (
	id: string,
	name: string,
	state: string,
	stateCode: string,
	code: string,
	country: string,
	coords?: [number, number]
): RawSetlistFmCity => ({
	id,
	name,
	state,
	stateCode,
	...(coords ? { coords: { lat: coords[0], long: coords[1] } } : {}),
	country: { code, name: country }
});

const BR = (id: string, name: string, state: string, code: string, coords?: [number, number]) =>
	city(id, name, state, code, 'BR', 'Brazil', coords);

const PLACES: Record<string, Place> = {
	rio: {
		city: BR('3451190', 'Rio de Janeiro', 'Rio de Janeiro', '21', [-22.9064, -43.1822]),
		venues: ['Circo Voador', 'Fundição Progresso']
	},
	sp: {
		city: BR('3448439', 'São Paulo', 'São Paulo', '27', [-23.5475, -46.6361]),
		venues: ['Audio', 'Cine Joia', 'Autódromo de Interlagos']
	},
	poa: {
		city: BR('3452925', 'Porto Alegre', 'Rio Grande do Sul', '23', [-30.0331, -51.23]),
		venues: ['Opinião']
	},
	cwb: {
		city: BR('3464975', 'Curitiba', 'Paraná', '18', [-25.4278, -49.2731]),
		venues: ['Ópera de Arame', 'Tork n’ Roll']
	},
	ssa: {
		city: BR('3450554', 'Salvador', 'Bahia', '05', [-12.9711, -38.5108]),
		venues: ['Concha Acústica do TCA']
	},
	bh: {
		city: BR('3470127', 'Belo Horizonte', 'Minas Gerais', '15', [-19.9208, -43.9378]),
		venues: ['Sesc Palladium']
	},
	rec: {
		city: BR('3390760', 'Recife', 'Pernambuco', '30', [-8.0539, -34.8811]),
		venues: ['Baile Perfumado']
	},
	bsb: {
		city: BR('3469058', 'Brasília', 'Federal District', '07', [-15.7797, -47.9297]),
		venues: ['Toinha Brasil Show']
	},
	for: {
		city: BR('3399415', 'Fortaleza', 'Ceará', '06', [-3.7172, -38.5431]),
		venues: ['Theatro José de Alencar']
	},
	fln: {
		city: BR('3463237', 'Florianópolis', 'Santa Catarina', '26', [-27.5967, -48.5492]),
		venues: ['John Bull Pub']
	},
	// No coordinates on purpose: setlist.fm lacks them for some small places.
	paraty: { city: BR('3454818', 'Paraty', 'Rio de Janeiro', '21'), venues: ['Praça da Matriz'] },
	lis: {
		city: city('2267057', 'Lisbon', 'Lisbon', '14', 'PT', 'Portugal', [38.7167, -9.1333]),
		venues: ['Coliseu dos Recreios', 'LAV - Lisboa ao Vivo']
	},
	opo: {
		city: city('2735943', 'Porto', 'Porto', '17', 'PT', 'Portugal', [41.1496, -8.611]),
		venues: ['Hard Club']
	},
	bue: {
		city: city(
			'3435910',
			'Buenos Aires',
			'Buenos Aires F.D.',
			'07',
			'AR',
			'Argentina',
			[-34.6132, -58.3772]
		),
		venues: ['Niceto Club']
	},
	mex: {
		city: city('3530597', 'Mexico City', 'Mexico City', '09', 'MX', 'Mexico', [19.4285, -99.1277]),
		venues: ['Foro Indie Rocks!']
	}
};

const venueCache = new Map<string, RawSetlistFmVenue>();
function venue(placeId: string, index = 0): RawSetlistFmVenue {
	const place = PLACES[placeId];
	if (!place) throw new Error(`Unknown place ${placeId}`);
	const name = place.venues[index] ?? place.venues[0]!;
	const cacheKey = `${placeId}/${name}`;
	let v = venueCache.get(cacheKey);
	if (!v) {
		const id = hex(8);
		v = {
			id,
			name,
			city: place.city,
			url: `https://www.setlist.fm/venue/${slug(name)}-${slug(place.city.name)}-${slug(place.city.country.name)}-${id}.html`
		};
		venueCache.set(cacheKey, v);
	}
	return v;
}

// ---------------------------------------------------------------------------------------------
// Artists and catalogs

interface AlbumDef {
	title: string;
	primary: 'Album' | 'EP';
	secondary?: string[];
	date: string;
	tracks: string[];
	/** Extra releases in the same group (deluxe, promo…), with their own tracklists. */
	editions?: { title: string; status: string; date: string; tracks: string[] }[];
}

interface ArtistDef {
	raw: RawSetlistFmArtist;
	albums: AlbumDef[];
}

function artist(
	mbid: string,
	name: string,
	sortName: string,
	disambiguation = ''
): RawSetlistFmArtist {
	return {
		mbid,
		name,
		sortName,
		disambiguation,
		url: `https://www.setlist.fm/setlists/${slug(name)}-${mbid.slice(0, 8)}.html`
	};
}

/** The main fixture artist. */
const MARE_ALTA = artist(
	'3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54',
	'Maré Alta',
	'Maré Alta',
	'Brazilian indie band from Niterói'
);
const NEBLINA = artist(
	'7c2e9b40-1d3f-4a8e-9b6c-5e0f1a2d3c4b',
	'Neblina Norte',
	'Neblina Norte',
	'Brazilian indie rock band from Curitiba'
);
const VENTILADORES = artist(
	'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
	'Os Ventiladores',
	'Ventiladores, Os',
	''
);
/** Fictional original artist of one of Maré Alta's covers. */
const TROPICALIA_EXPRESS = artist(
	'5d4c3b2a-1f0e-4d9c-ab7a-6f5e4d3c2b1a',
	'Tropicália Express',
	'Tropicália Express',
	'Brazilian band, 1970s'
);
/** A tribute act, so artist search has a near match. */
const MARE_ALTA_TRIBUTE = artist(
	'0e9d8c7b-6a5f-4e3d-9c1b-0a9f8e7d6c5b',
	'Maré Alta Cover Band',
	'Maré Alta Cover Band',
	'tribute band'
);

const MARE_ALBUMS: AlbumDef[] = [
	{
		title: 'Primeira Onda',
		primary: 'EP',
		date: '2015-06-12',
		tracks: ['Ressaca', 'Sal na Pele', 'Barco de Papel', 'Maresia', 'Quebra-Mar']
	},
	{
		title: 'Água Viva',
		primary: 'Album',
		date: '2016-04-08',
		// "Ressaca" is re-recorded here: the catalog keeps it on the EP.
		tracks: [
			'Água Viva',
			'Ressaca',
			'Corpo Celeste',
			'Vento Sul',
			'Lua de Março',
			'Pedra Branca',
			'Areia Movediça',
			'Canção do Cais',
			'Domingo Azul',
			'Rede',
			'Itapuã'
		]
	},
	{
		title: 'Cidade Submersa',
		primary: 'Album',
		date: '2018-03-23',
		tracks: [
			'Cidade Submersa',
			'Neon',
			'Avenida Atlântica',
			'Rádio Pirata',
			'Concreto',
			'Ilha',
			'Arranha-Céu',
			'Metrô',
			'Fuso Horário',
			'Eclipse',
			'Afogar'
		],
		editions: [
			{
				// Later deluxe edition: its bonus tracks are not part of the catalog.
				title: 'Cidade Submersa (Deluxe Edition)',
				status: 'Official',
				date: '2019-03-22',
				tracks: [] // filled below: standard tracks + bonus tracks
			},
			{
				// Earlier promo: not official, must be ignored.
				title: 'Cidade Submersa',
				status: 'Promotion',
				date: '2018-02-01',
				tracks: ['Cidade Submersa', 'Neon', 'Avenida Atlântica']
			}
		]
	},
	{
		title: 'Corais',
		primary: 'Album',
		date: '2021-08-20',
		tracks: [
			'Corais',
			'Anêmona',
			'Respira',
			'Profundo',
			'Cardume',
			'Azul Petróleo',
			'Isolamento',
			'Janela',
			'Coral Branco',
			'Correnteza',
			'Maré de Março'
		]
	},
	{
		title: 'Farol',
		primary: 'Album',
		date: '2024-03-15',
		tracks: [
			'Farol',
			'Holofote',
			'Volta pra Casa',
			'Sinaleiro',
			'Navegante',
			'Âncora',
			'Luz Baixa',
			'Tempestade',
			'Mar Aberto',
			'Constelação',
			'Velas',
			'Até o Fim'
		]
	},
	// Release groups that must be filtered out of the catalog.
	{
		title: 'Ao Vivo no Circo Voador',
		primary: 'Album',
		secondary: ['Live'],
		date: '2019-11-29',
		tracks: [
			'Cidade Submersa (Ao Vivo)',
			'Neon (Ao Vivo)',
			'Ressaca (Ao Vivo)',
			'Água Viva (Ao Vivo)'
		]
	},
	{
		title: 'Grandes Marés',
		primary: 'Album',
		secondary: ['Compilation'],
		date: '2023-05-05',
		tracks: ['Ressaca', 'Água Viva', 'Neon', 'Corais', 'Inédita de Coletânea']
	},
	{
		title: 'Corais (Remixes)',
		primary: 'EP',
		secondary: ['Remix'],
		date: '2022-02-11',
		tracks: ['Corais (DJ Maresia Remix)', 'Respira (Club Mix)']
	}
];
{
	const deluxe = MARE_ALBUMS[2]!.editions![0]!;
	deluxe.tracks = [
		...MARE_ALBUMS[2]!.tracks,
		'Neon (Acoustic Version)',
		'Submersa Pt. 2',
		'Madrugada'
	];
}

const NEBLINA_ALBUMS: AlbumDef[] = [
	{
		title: 'Serra Acima',
		primary: 'Album',
		date: '2017-09-01',
		tracks: [
			'Serra Acima',
			'Fumaça',
			'Pinheiral',
			'Geada',
			'Rua XV',
			'Inverno Inteiro',
			'Garoa',
			'Estação'
		]
	},
	{
		title: 'Céu Cinza',
		primary: 'Album',
		date: '2022-05-13',
		tracks: [
			'Céu Cinza',
			'Lareira',
			'Vapor',
			'Trem Fantasma',
			'Neblina',
			'Cerração',
			'Barulho Branco'
		]
	}
];

const VENTILADORES_ALBUMS: AlbumDef[] = [
	{
		title: 'Calor',
		primary: 'EP',
		date: '2019-01-18',
		tracks: ['Calor', 'Hélice', 'Ar Condicionado', 'Verão Eterno']
	},
	{
		title: 'Brisa',
		primary: 'Album',
		date: '2023-10-06',
		tracks: [
			'Brisa',
			'Ventania',
			'Redemoinho',
			'Calmaria',
			'Furacão',
			'Sopro',
			'Rajada',
			'Hélice (Reprise)'
		]
	}
];

const ARTISTS: ArtistDef[] = [
	{ raw: MARE_ALTA, albums: MARE_ALBUMS },
	{ raw: NEBLINA, albums: NEBLINA_ALBUMS },
	{ raw: VENTILADORES, albums: VENTILADORES_ALBUMS }
];

// ---------------------------------------------------------------------------------------------
// Show generation

interface ShowPlan {
	date: string; // ISO
	place: string;
	venueIndex?: number;
	tour?: string;
	/** Leave the setlist undocumented (empty sets). */
	empty?: boolean;
	info?: string;
}

interface SongWeight {
	name: string;
	weight: number;
	cover?: RawSetlistFmArtist;
}

interface Era {
	/** Main set opener (most shows) and its alternatives. */
	opener: string;
	altOpener: string;
	/** Last song of the main set. */
	closer: string;
	/** Encore pool, in order; 2–3 of them close the show. */
	encore: string[];
	/** Weighted pool for the rest of the main set. */
	pool: SongWeight[];
	length: [number, number];
	tapeIntro?: string;
	tapeOutro?: string;
}

const released = (albums: AlbumDef[], iso: string) =>
	new Set(albums.filter((a) => a.date <= iso && !a.secondary).flatMap((a) => a.tracks));

/** Stable per-song "slot" so songs keep a typical position within an era. */
const slotCache = new Map<string, number>();
function slot(era: string, song: string): number {
	const k = `${era}/${song}`;
	let v = slotCache.get(k);
	if (v === undefined) {
		v = rand();
		slotCache.set(k, v);
	}
	return v;
}

function buildSets(
	eraName: string,
	era: Era,
	available: Set<string>,
	plan: ShowPlan,
	extra: (name: string, plan: ShowPlan) => number | undefined
): RawSetlistFmSet[] {
	const length = int(era.length[0], era.length[1]);
	const encoreCount = chance(0.12) ? 0 : chance(0.3) ? 3 : 2;
	const encore = era.encore
		.slice(0, encoreCount)
		.filter((s) => available.has(s) || !isCatalogSong(s));
	const opener = chance(0.85) ? era.opener : era.altOpener;
	const fixed = new Set([opener, era.closer, ...encore]);

	const candidates = era.pool
		.filter(
			(s) => !fixed.has(s.name) && (s.cover || available.has(s.name) || !isCatalogSong(s.name))
		)
		.map((s) => ({ ...s, weight: extra(s.name, plan) ?? s.weight }))
		.filter((s) => s.weight > 0);

	const middleCount = Math.max(0, length - fixed.size);
	const middle: SongWeight[] = [];
	// Weighted sampling without replacement, biased by each song's weight.
	const scored = candidates
		.map((s) => ({ s, score: rand() ** (1 / s.weight) }))
		.sort((a, b) => b.score - a.score);
	for (const { s } of scored.slice(0, middleCount)) middle.push(s);
	const order = new Map(middle.map((s) => [s.name, slot(eraName, s.name) + rand() * 0.25]));
	middle.sort((a, b) => order.get(a.name)! - order.get(b.name)!);

	const song = (s: SongWeight | string): RawSetlistFmSong => {
		const w = typeof s === 'string' ? { name: s, weight: 1 } : s;
		const out: RawSetlistFmSong = { name: w.name };
		if (w.cover) out.cover = w.cover;
		return out;
	};

	const main: RawSetlistFmSong[] = [];
	if (era.tapeIntro) main.push({ name: era.tapeIntro, tape: true });
	main.push(song(opener), ...middle.map(song), song(era.closer));
	const sets: RawSetlistFmSet[] = [{ song: main }];
	if (encore.length > 0) {
		const enc = encore.map(song);
		if (era.tapeOutro) enc.push({ name: era.tapeOutro, tape: true });
		sets.push({ encore: 1, song: enc });
	}

	// A little free-text info, as fans add on setlist.fm.
	for (const s of [...main, ...(sets[1]?.song ?? [])]) {
		if (s.tape) continue;
		if (chance(0.03)) s.info = 'acoustic';
		else if (chance(0.015)) s.info = 'snippet';
	}
	return sets;
}

const allCatalogSongs = new Set(ARTISTS.flatMap((a) => a.albums.flatMap((al) => al.tracks)));
function isCatalogSong(name: string) {
	return allCatalogSongs.has(name);
}

function setlistOf(
	who: RawSetlistFmArtist,
	plan: ShowPlan,
	sets: RawSetlistFmSet[]
): RawSetlistFmSetlist {
	const [y, m, d] = plan.date.split('-');
	const v = venue(plan.place, plan.venueIndex);
	const id = hex(8);
	const updated = new Date(`${plan.date}T12:00:00Z`);
	updated.setUTCDate(updated.getUTCDate() + int(1, 20));
	const setlist: RawSetlistFmSetlist = {
		id,
		versionId: hex(8),
		eventDate: `${d}-${m}-${y}`,
		lastUpdated: updated.toISOString().replace('Z', '+0000'),
		artist: who,
		venue: v,
		...(plan.tour ? { tour: { name: plan.tour } } : {}),
		sets: { set: plan.empty ? [] : sets },
		...(plan.info ? { info: plan.info } : {}),
		url: `https://www.setlist.fm/setlist/${slug(who.name)}/${y}/${slug(v.name)}-${slug(v.city!.name)}-${slug(v.city!.country.name)}-${id}.html`
	};
	return setlist;
}

// --- Maré Alta --------------------------------------------------------------------------------

const w = (name: string, weight: number, cover?: RawSetlistFmArtist): SongWeight => ({
	name,
	weight,
	...(cover ? { cover } : {})
});

const BALANCO = w('Balanço do Mar', 0.35, TROPICALIA_EXPRESS);
const FUMACA_COVER = w('Fumaça', 0.12, NEBLINA);

const MARE_ERAS: Record<string, Era> = {
	agua: {
		opener: 'Água Viva',
		altOpener: 'Vento Sul',
		closer: 'Ressaca',
		encore: ['Maresia', 'Quebra-Mar', 'Lua de Março'],
		length: [14, 17],
		pool: [
			w('Corpo Celeste', 0.9),
			w('Vento Sul', 0.8),
			w('Pedra Branca', 0.7),
			w('Areia Movediça', 0.6),
			w('Canção do Cais', 0.5),
			w('Domingo Azul', 0.7),
			w('Itapuã', 0.6),
			w('Sal na Pele', 0.8),
			w('Barco de Papel', 0.55),
			w('Lua de Março', 0.6),
			w('Maresia', 0.5),
			w('Quebra-Mar', 0.5),
			BALANCO
		]
	},
	cidade: {
		opener: 'Cidade Submersa',
		altOpener: 'Neon',
		closer: 'Ressaca',
		encore: ['Afogar', 'Maresia', 'Eclipse'],
		length: [16, 20],
		tapeIntro: 'Sirene (intro)',
		pool: [
			w('Neon', 0.95),
			w('Avenida Atlântica', 0.9),
			w('Rádio Pirata', 0.85),
			w('Concreto', 0.6),
			w('Ilha', 0.7),
			w('Metrô', 0.6),
			w('Fuso Horário', 0.5),
			w('Água Viva', 0.9),
			w('Corpo Celeste', 0.6),
			w('Vento Sul', 0.4),
			w('Pedra Branca', 0.3),
			w('Domingo Azul', 0.3),
			w('Itapuã', 0.5),
			w('Canção do Cais', 0.4),
			w('Sal na Pele', 0.4),
			w('Lua de Março', 0.3),
			w('Madrugada', 0.15),
			BALANCO
		]
	},
	corais: {
		opener: 'Corais',
		altOpener: 'Respira',
		closer: 'Ressaca',
		encore: ['Afogar', 'Maresia'],
		length: [14, 18],
		pool: [
			w('Anêmona', 0.8),
			w('Respira', 0.8),
			w('Profundo', 0.6),
			w('Cardume', 0.7),
			w('Azul Petróleo', 0.5),
			w('Janela', 0.5),
			w('Coral Branco', 0.4),
			w('Correnteza', 0.6),
			w('Maré de Março', 0.3),
			w('Neon', 0.9),
			w('Cidade Submersa', 0.8),
			w('Água Viva', 0.9),
			w('Avenida Atlântica', 0.6),
			w('Rádio Pirata', 0.5),
			w('Itapuã', 0.4),
			w('Ilha', 0.3),
			BALANCO
		]
	},
	farol: {
		opener: 'Farol',
		altOpener: 'Holofote',
		closer: 'Mar Aberto',
		encore: ['Até o Fim', 'Ressaca', 'Maresia'],
		length: [18, 22],
		tapeIntro: 'Sinal de Névoa (intro)',
		tapeOutro: 'Canção de Ninar do Porto (outro)',
		pool: [
			w('Holofote', 0.95),
			w('Volta pra Casa', 0.95),
			w('Sinaleiro', 0.8),
			w('Navegante', 0.85),
			w('Âncora', 0.75),
			w('Luz Baixa', 0.6),
			w('Tempestade', 0.7),
			w('Velas', 0.5),
			w('Neon', 0.9),
			w('Água Viva', 0.85),
			w('Corais', 0.7),
			w('Cidade Submersa', 0.6),
			w('Respira', 0.5),
			w('Anêmona', 0.4),
			w('Avenida Atlântica', 0.4),
			w('Itapuã', 0.6),
			w('Canção do Cais', 0.5),
			w('Corpo Celeste', 0.08),
			w('Eclipse', 0.05),
			w('Barco de Papel', 0),
			w('Maré Cheia', 0),
			FUMACA_COVER
		]
	}
};

/** Show-specific weight overrides that create the patterns the statistics look for. */
function mareExtra(name: string, plan: ShowPlan): number | undefined {
	const country = PLACES[plan.place]!.city.country.code;
	// Only ever played in Brazil.
	if (name === 'Itapuã' && country !== 'BR') return 0;
	// Played in Portugal, almost never elsewhere.
	if (name === 'Canção do Cais') return country === 'PT' ? 0.97 : 0;
	// Long-gap return: dropped after 2017, back in the last shows of 2026.
	if (name === 'Barco de Papel')
		return plan.date < '2018-01-01' ? 0.55 : plan.date >= '2026-08-01' ? 0.8 : 0;
	// Unreleased song that debuted in late 2026.
	if (name === 'Maré Cheia') return plan.date >= '2026-10-01' ? 0.9 : 0;
	return undefined;
}

const AGUA = 'Água Viva Tour';
const CIDADE = 'Cidade Submersa Tour';
const FAROL = 'Farol Tour';

/** Every Maré Alta show, oldest first (63 shows: 4 pages of 20). */
const MARE_SHOWS: (ShowPlan & { era: keyof typeof MARE_ERAS })[] = [
	// Água Viva Tour (2016–2017)
	{ date: '2016-04-15', place: 'rio', tour: AGUA, era: 'agua', info: 'Album release show' },
	{ date: '2016-04-22', place: 'sp', venueIndex: 1, tour: AGUA, era: 'agua' },
	{ date: '2016-05-06', place: 'bh', tour: AGUA, era: 'agua' },
	{ date: '2016-05-20', place: 'poa', tour: AGUA, era: 'agua' },
	{ date: '2016-06-03', place: 'cwb', venueIndex: 1, tour: AGUA, era: 'agua' },
	{ date: '2016-08-12', place: 'ssa', tour: AGUA, era: 'agua' },
	{ date: '2016-08-19', place: 'rec', tour: AGUA, era: 'agua' },
	{ date: '2016-09-09', place: 'for', tour: AGUA, era: 'agua' },
	{ date: '2016-10-14', place: 'bsb', tour: AGUA, era: 'agua' },
	{ date: '2016-11-25', place: 'fln', tour: AGUA, era: 'agua' },
	{ date: '2017-03-10', place: 'sp', tour: AGUA, era: 'agua' },
	{ date: '2017-04-21', place: 'rio', venueIndex: 1, tour: AGUA, era: 'agua' },
	{ date: '2017-07-15', place: 'paraty', era: 'agua', info: 'Festival da Maré' },
	// Cidade Submersa Tour (2018–2019), with the first shows abroad
	{ date: '2018-04-06', place: 'rio', tour: CIDADE, era: 'cidade' },
	{ date: '2018-04-13', place: 'sp', tour: CIDADE, era: 'cidade' },
	{ date: '2018-05-04', place: 'cwb', tour: CIDADE, era: 'cidade' },
	{ date: '2018-05-11', place: 'poa', tour: CIDADE, era: 'cidade' },
	{ date: '2018-06-01', place: 'bh', tour: CIDADE, era: 'cidade', empty: true },
	{ date: '2018-08-17', place: 'ssa', tour: CIDADE, era: 'cidade' },
	{ date: '2018-09-14', place: 'lis', tour: CIDADE, era: 'cidade' },
	{ date: '2018-09-15', place: 'opo', tour: CIDADE, era: 'cidade' },
	{ date: '2018-11-09', place: 'bue', tour: CIDADE, era: 'cidade' },
	{ date: '2019-02-22', place: 'rec', tour: CIDADE, era: 'cidade' },
	{ date: '2019-03-29', place: 'sp', venueIndex: 1, tour: CIDADE, era: 'cidade' },
	{ date: '2019-05-17', place: 'lis', venueIndex: 1, tour: CIDADE, era: 'cidade' },
	{ date: '2019-08-30', place: 'bsb', tour: CIDADE, era: 'cidade' },
	{
		date: '2019-11-29',
		place: 'rio',
		tour: CIDADE,
		era: 'cidade',
		info: 'Recorded for the live album'
	},
	// Tourless years (festivals, one-offs, Corais release shows)
	{ date: '2020-02-21', place: 'ssa', era: 'cidade', info: 'Carnival show' },
	{ date: '2021-09-04', place: 'rio', era: 'corais', info: 'Corais release show, seated audience' },
	{ date: '2021-11-20', place: 'sp', era: 'corais' },
	{ date: '2022-03-26', place: 'sp', venueIndex: 2, era: 'corais', info: 'Festival set' },
	{ date: '2022-05-14', place: 'cwb', era: 'corais' },
	{ date: '2022-07-09', place: 'paraty', era: 'corais', empty: true },
	{ date: '2022-09-17', place: 'bh', era: 'corais' },
	{ date: '2022-11-12', place: 'poa', era: 'corais' },
	{ date: '2023-04-01', place: 'rec', era: 'corais' },
	{ date: '2023-08-26', place: 'fln', era: 'corais' },
	{ date: '2023-11-18', place: 'rio', venueIndex: 1, era: 'corais' },
	// Farol Tour (2024–2026), the current tour
	{ date: '2024-03-22', place: 'rio', tour: FAROL, era: 'farol', info: 'Tour opening night' },
	{ date: '2024-03-29', place: 'sp', tour: FAROL, era: 'farol' },
	{ date: '2024-04-12', place: 'cwb', tour: FAROL, era: 'farol' },
	{ date: '2024-04-19', place: 'poa', tour: FAROL, era: 'farol' },
	{ date: '2024-05-10', place: 'bh', tour: FAROL, era: 'farol' },
	{ date: '2024-06-07', place: 'ssa', tour: FAROL, era: 'farol' },
	{ date: '2024-06-14', place: 'rec', tour: FAROL, era: 'farol' },
	{ date: '2024-08-23', place: 'for', tour: FAROL, era: 'farol' },
	{ date: '2024-09-20', place: 'bsb', tour: FAROL, era: 'farol' },
	{ date: '2024-11-08', place: 'mex', tour: FAROL, era: 'farol' },
	{ date: '2024-11-15', place: 'bue', tour: FAROL, era: 'farol' },
	{ date: '2025-03-14', place: 'sp', venueIndex: 1, tour: FAROL, era: 'farol' },
	{ date: '2025-04-04', place: 'lis', tour: FAROL, era: 'farol' },
	{ date: '2025-04-05', place: 'opo', tour: FAROL, era: 'farol' },
	{ date: '2025-05-23', place: 'rio', venueIndex: 1, tour: FAROL, era: 'farol' },
	{ date: '2025-08-15', place: 'fln', tour: FAROL, era: 'farol' },
	{ date: '2025-10-10', place: 'cwb', venueIndex: 1, tour: FAROL, era: 'farol' },
	{ date: '2026-03-20', place: 'sp', tour: FAROL, era: 'farol' },
	{ date: '2026-05-08', place: 'bh', tour: FAROL, era: 'farol' },
	{ date: '2026-08-14', place: 'poa', tour: FAROL, era: 'farol' },
	{ date: '2026-09-11', place: 'ssa', tour: FAROL, era: 'farol' },
	{ date: '2026-10-09', place: 'rec', tour: FAROL, era: 'farol' },
	{ date: '2026-11-06', place: 'rio', tour: FAROL, era: 'farol' },
	{ date: '2026-11-27', place: 'sp', venueIndex: 1, tour: FAROL, era: 'farol' },
	// Two days ago: nobody documented it yet.
	{ date: '2026-12-12', place: 'rio', venueIndex: 1, tour: FAROL, era: 'farol', empty: true }
];

// --- Other artists (smaller careers) -----------------------------------------------------------

const NEBLINA_ERA: Era = {
	opener: 'Serra Acima',
	altOpener: 'Garoa',
	closer: 'Fumaça',
	encore: ['Inverno Inteiro', 'Estação'],
	length: [12, 15],
	pool: [
		w('Pinheiral', 0.8),
		w('Geada', 0.7),
		w('Rua XV', 0.9),
		w('Garoa', 0.6),
		w('Céu Cinza', 0.9),
		w('Lareira', 0.8),
		w('Vapor', 0.6),
		w('Trem Fantasma', 0.7),
		w('Neblina', 0.5),
		w('Cerração', 0.4),
		w('Barulho Branco', 0.3),
		w('Ressaca', 0.15, MARE_ALTA)
	]
};
const NEBLINA_SHOWS: ShowPlan[] = [
	{ date: '2018-02-10', place: 'cwb' },
	{ date: '2018-06-22', place: 'sp', venueIndex: 1 },
	{ date: '2019-03-29', place: 'sp', venueIndex: 1, info: 'Opening for Maré Alta' },
	{ date: '2019-09-13', place: 'poa' },
	{ date: '2021-12-04', place: 'cwb', venueIndex: 1 },
	{ date: '2022-06-10', place: 'cwb', tour: 'Céu Cinza Tour' },
	{ date: '2022-06-24', place: 'sp', tour: 'Céu Cinza Tour' },
	{ date: '2022-07-08', place: 'rio', tour: 'Céu Cinza Tour' },
	{ date: '2022-08-05', place: 'fln', tour: 'Céu Cinza Tour' },
	{ date: '2022-08-19', place: 'poa', tour: 'Céu Cinza Tour' },
	{ date: '2023-03-10', place: 'bh', tour: 'Céu Cinza Tour' },
	{ date: '2024-07-12', place: 'cwb' },
	{ date: '2025-06-20', place: 'sp' },
	{ date: '2026-04-17', place: 'rio' }
];

const VENTILADORES_ERA: Era = {
	opener: 'Calor',
	altOpener: 'Brisa',
	closer: 'Verão Eterno',
	encore: ['Furacão'],
	length: [10, 13],
	pool: [
		w('Hélice', 0.9),
		w('Ar Condicionado', 0.8),
		w('Brisa', 0.9),
		w('Ventania', 0.8),
		w('Redemoinho', 0.6),
		w('Calmaria', 0.5),
		w('Sopro', 0.6),
		w('Rajada', 0.5),
		w('Hélice (Reprise)', 0.3)
	]
};
const VENTILADORES_SHOWS: ShowPlan[] = [
	{ date: '2019-02-02', place: 'rec' },
	{ date: '2019-07-20', place: 'ssa' },
	{ date: '2022-03-26', place: 'sp', venueIndex: 2, info: 'Festival set' },
	{ date: '2023-10-14', place: 'rec', tour: 'Brisa Tour' },
	{ date: '2023-10-21', place: 'for', tour: 'Brisa Tour' },
	{ date: '2023-11-04', place: 'rio', tour: 'Brisa Tour' },
	{ date: '2024-01-27', place: 'sp', tour: 'Brisa Tour' },
	{ date: '2025-02-15', place: 'ssa', tour: 'Brisa Tour' },
	{ date: '2026-02-14', place: 'rec' }
];

// ---------------------------------------------------------------------------------------------
// Build everything

const setlistsByArtist = new Map<string, RawSetlistFmSetlist[]>();

function generate(
	who: ArtistDef,
	plans: (ShowPlan & { era?: string })[],
	eras: Record<string, Era>,
	extra: typeof mareExtra
) {
	const list = plans.map((plan) => {
		const eraName = plan.era ?? 'main';
		const era = eras[eraName]!;
		const sets = buildSets(
			`${who.raw.name}/${eraName}`,
			era,
			released(who.albums, plan.date),
			plan,
			extra
		);
		return setlistOf(who.raw, plan, sets);
	});
	setlistsByArtist.set(who.raw.mbid, list);
}

generate(ARTISTS[0]!, MARE_SHOWS, MARE_ERAS, mareExtra);
generate(ARTISTS[1]!, NEBLINA_SHOWS, { main: NEBLINA_ERA }, () => undefined);
generate(ARTISTS[2]!, VENTILADORES_SHOWS, { main: VENTILADORES_ERA }, () => undefined);

// Hand-made touches on Maré Alta setlists that a generator would not produce.
{
	const mare = setlistsByArtist.get(MARE_ALTA.mbid)!;
	const byDate = (iso: string) => {
		const [y, m, d] = iso.split('-');
		return mare.find((s) => s.eventDate === `${d}-${m}-${y}`)!;
	};
	// Fans write titles differently: these must still match the catalog through songKey.
	const main = (s: RawSetlistFmSetlist) => s.sets!.set![0]!.song!;
	const rename = (s: RawSetlistFmSetlist, from: string, to: string) => {
		for (const set of s.sets!.set!)
			for (const song of set.song ?? []) if (song.name === from) song.name = to;
	};
	rename(byDate('2024-04-12'), 'Volta pra Casa', 'Volta Pra Casa');
	rename(byDate('2016-05-20'), 'Água Viva', 'Agua Viva');
	// A guest appearance.
	const guest = main(byDate('2026-03-20'))[5]!;
	guest.with = NEBLINA;
	guest.info = 'with Neblina Norte';
	// An unknown song (empty name), as setlist.fm sometimes has.
	main(byDate('2022-09-17')).splice(8, 0, { name: '' });
	// A two-encore show (one main-set song fewer to keep the length).
	main(byDate('2025-05-23')).splice(3, 1);
	byDate('2025-05-23').sets!.set!.push({
		encore: 2,
		song: [{ name: 'Lua de Março', info: 'by request' }]
	});
	// The debut of "Maré Cheia" before the release, on the most recent documented shows.
	for (const iso of ['2026-10-09', '2026-11-06', '2026-11-27']) {
		const songs = main(byDate(iso));
		if (!songs.some((s) => s.name === 'Maré Cheia'))
			songs.splice(songs.length - 2, 1, { name: 'Maré Cheia', info: 'unreleased' });
	}
}

// ---------------------------------------------------------------------------------------------
// Users

interface AttendedRef {
	artist: RawSetlistFmArtist;
	date: string;
}

const USERS: Record<string, AttendedRef[]> = {
	'demo-fan': [
		{ artist: MARE_ALTA, date: '2016-04-15' },
		{ artist: MARE_ALTA, date: '2017-04-21' },
		{ artist: NEBLINA, date: '2018-06-22' },
		{ artist: MARE_ALTA, date: '2018-04-13' },
		{ artist: MARE_ALTA, date: '2019-03-29' },
		{ artist: NEBLINA, date: '2019-03-29' },
		{ artist: MARE_ALTA, date: '2019-11-29' },
		{ artist: VENTILADORES, date: '2022-03-26' },
		{ artist: MARE_ALTA, date: '2022-03-26' },
		{ artist: NEBLINA, date: '2022-07-08' },
		{ artist: MARE_ALTA, date: '2024-03-22' },
		{ artist: MARE_ALTA, date: '2025-04-04' },
		{ artist: MARE_ALTA, date: '2026-11-06' }
	],
	'friend-fan': [
		{ artist: MARE_ALTA, date: '2016-04-22' },
		{ artist: MARE_ALTA, date: '2018-04-13' },
		{ artist: MARE_ALTA, date: '2019-11-29' },
		{ artist: MARE_ALTA, date: '2021-11-20' },
		{ artist: VENTILADORES, date: '2023-11-04' },
		{ artist: MARE_ALTA, date: '2024-03-29' },
		{ artist: MARE_ALTA, date: '2026-11-06' },
		{ artist: NEBLINA, date: '2026-04-17' }
	]
};

function findSetlist(ref: AttendedRef): RawSetlistFmSetlist {
	const [y, m, d] = ref.date.split('-');
	const found = setlistsByArtist
		.get(ref.artist.mbid)!
		.find((s) => s.eventDate === `${d}-${m}-${y}`);
	if (!found) throw new Error(`No ${ref.artist.name} show on ${ref.date}`);
	return found;
}

// ---------------------------------------------------------------------------------------------
// MusicBrainz

function musicbrainz(who: ArtistDef) {
	const groups: RawMbReleaseGroup[] = [];
	const releases: Record<string, RawMbReleaseBrowse> = {};
	for (const album of who.albums) {
		const id = uuid();
		groups.push({
			id,
			title: album.title,
			'primary-type': album.primary,
			'primary-type-id':
				album.primary === 'Album'
					? 'f529b476-6e62-324f-b0aa-1f3e33d313fc'
					: '6d0c5bf6-7a33-3420-a519-44fc63eedebf',
			'secondary-types': album.secondary ?? [],
			'secondary-type-ids': (album.secondary ?? []).map(() => uuid()),
			'first-release-date': album.date,
			disambiguation: ''
		});
		const editions = [
			{ title: album.title, status: 'Official', date: album.date, tracks: album.tracks },
			...(album.editions ?? [])
		];
		const rel: RawMbRelease[] = editions.map((e) => ({
			id: uuid(),
			title: e.title,
			status: e.status,
			'status-id': uuid(),
			date: e.date,
			country: 'BR',
			disambiguation: e.title.includes('Deluxe') ? 'deluxe edition' : '',
			media: [
				{
					position: 1,
					format: 'Digital Media',
					title: '',
					'track-count': e.tracks.length,
					'track-offset': 0,
					tracks: e.tracks.map((title, i) => ({
						id: uuid(),
						number: String(i + 1),
						position: i + 1,
						title,
						length: int(150, 330) * 1000,
						recording: {
							id: uuid(),
							title,
							length: int(150, 330) * 1000,
							video: false,
							disambiguation: ''
						}
					}))
				}
			]
		}));
		// MusicBrainz does not sort browse results by date.
		rel.reverse();
		releases[id] = { 'release-count': rel.length, 'release-offset': 0, releases: rel };
	}
	const browse: RawMbReleaseGroupBrowse = {
		'release-group-count': groups.length,
		'release-group-offset': 0,
		'release-groups': groups
	};
	return { browse, releases };
}

// ---------------------------------------------------------------------------------------------
// Write files

const SETLISTFM_DIR = join(ROOT, 'setlistfm');
const MB_DIR = join(ROOT, 'musicbrainz');
for (const dir of [SETLISTFM_DIR, MB_DIR]) {
	mkdirSync(dir, { recursive: true });
	for (const f of readdirSync(dir)) if (f.endsWith('.json')) rmSync(join(dir, f));
}

const written: string[] = [];
function write(dir: string, name: string, data: unknown) {
	writeFileSync(join(dir, name), `${JSON.stringify(data, null, '\t')}\n`);
	written.push(`${dir === SETLISTFM_DIR ? 'setlistfm' : 'musicbrainz'}/${name}`);
}

function pages(list: RawSetlistFmSetlist[]): RawSetlistFmSetlists[] {
	const newestFirst = [...list].sort((a, b) =>
		b.eventDate
			.split('-')
			.reverse()
			.join('')
			.localeCompare(a.eventDate.split('-').reverse().join(''))
	);
	const out: RawSetlistFmSetlists[] = [];
	for (let i = 0; i < Math.max(1, newestFirst.length); i += SETLIST_PAGE_SIZE) {
		out.push({
			type: 'setlists',
			itemsPerPage: SETLIST_PAGE_SIZE,
			page: out.length + 1,
			total: newestFirst.length,
			setlist: newestFirst.slice(i, i + SETLIST_PAGE_SIZE)
		});
	}
	return out;
}

for (const who of ARTISTS) {
	write(SETLISTFM_DIR, `artist-${who.raw.mbid}.json`, who.raw);
	for (const page of pages(setlistsByArtist.get(who.raw.mbid)!))
		write(SETLISTFM_DIR, `artist-${who.raw.mbid}-setlists-page-${page.page}.json`, page);

	rand = prng(hashString(who.raw.mbid));
	const { browse, releases } = musicbrainz(who);
	write(MB_DIR, `release-groups-${who.raw.mbid}.json`, browse);
	for (const [groupId, browseReleases] of Object.entries(releases))
		write(MB_DIR, `releases-${groupId}.json`, browseReleases);
}
write(SETLISTFM_DIR, `artist-${MARE_ALTA_TRIBUTE.mbid}.json`, MARE_ALTA_TRIBUTE);
write(SETLISTFM_DIR, `artist-${TROPICALIA_EXPRESS.mbid}.json`, TROPICALIA_EXPRESS);

for (const [userId, refs] of Object.entries(USERS)) {
	for (const page of pages(refs.map(findSetlist)))
		write(SETLISTFM_DIR, `user-${userId}-attended-page-${page.page}.json`, page);
}

const SEARCHES: Record<string, RawSetlistFmArtist[]> = {
	'mare-alta': [MARE_ALTA, MARE_ALTA_TRIBUTE],
	neblina: [NEBLINA],
	ventiladores: [VENTILADORES],
	tropicalia: [TROPICALIA_EXPRESS]
};
for (const [query, list] of Object.entries(SEARCHES)) {
	const body: RawSetlistFmArtists = {
		type: 'artists',
		itemsPerPage: SEARCH_PAGE_SIZE,
		page: 1,
		total: list.length,
		artist: list
	};
	write(SETLISTFM_DIR, `search-artists-${query}.json`, body);
}

function hashString(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}

// An index the worker (mock mode) and tests import, so nothing reads the file system at runtime.
const ident = (file: string) =>
	file
		.replace(/\.json$/, '')
		.replace(/[^a-zA-Z0-9]+/g, '_')
		.replace(/^(\d)/, '_$1');
const sorted = [...written].sort();
const index = `// Generated by fixtures/generate.ts. Do not edit by hand: run \`npm run fixtures\`.
/* eslint-disable */
${sorted.map((f) => `import ${ident(f)} from './${f}';`).join('\n')}

/**
 * Every fixture file by its path relative to \`fixtures/\`, e.g.
 * \`setlistfm/artist-<mbid>-setlists-page-1.json\` or \`musicbrainz/releases-<rgid>.json\`.
 */
export const fixtureFiles: Record<string, unknown> = {
${sorted.map((f) => `\t'${f}': ${ident(f)},`).join('\n')}
};

/** Ids of the made-up fixture data. */
export const FIXTURE_IDS = {
	mareAlta: '${MARE_ALTA.mbid}',
	neblinaNorte: '${NEBLINA.mbid}',
	osVentiladores: '${VENTILADORES.mbid}',
	mareAltaCoverBand: '${MARE_ALTA_TRIBUTE.mbid}',
	tropicaliaExpress: '${TROPICALIA_EXPRESS.mbid}',
	users: ${JSON.stringify(Object.keys(USERS))} as const,
	searches: ${JSON.stringify(Object.keys(SEARCHES))} as const
} as const;
`;
writeFileSync(join(ROOT, 'index.ts'), index);

console.log(`Wrote ${written.length} fixture files and fixtures/index.ts`);
