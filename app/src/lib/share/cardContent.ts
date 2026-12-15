/**
 * The share card's words in the active locale: labels, formatted numbers and dates, and the alt
 * text that sums the card up. Turns a `CardData` into the plain `CardContent` the drawing
 * (`card.ts`) takes.
 */
import { HIGHLIGHT_KINDS } from '@front-row/core';
import { momentLabel } from '#lib/data/me/moments.ts';
import { plural } from '#lib/data/plural.ts';
import { formatDate, formatNumber, formatPercent } from '#lib/format.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { CardData } from './cardData.ts';

/** The site's address, printed at the foot of the card. */
export const CARD_SITE = 'frontrow.tiago-campelo.dev';

/** Everything the card says, ready to draw (see `drawCard`). */
export interface CardContent {
	/** BCP 47 locale, for upper-casing. */
	locale: string;
	kicker: string;
	hero: { value: string; label: string; years: string };
	stats: { value: string; label: string; tone: 'ink' | 'blue' }[];
	topSong?: { caption: string; count: string; title: string; artist?: string };
	topArtist?: { caption: string; name: string; detail: string };
	moments?: {
		caption: string;
		items: { label: string; title: string; date: string; highlight: boolean }[];
	};
	catalog?: { percent: string; caption: string; share: number };
	footer: string;
	/** Alt text of the image: the card in sentences. */
	alt: string;
}

const yearsText = ({ first, last }: CardData['years']) =>
	first === last ? String(first) : `${first}–${last}`;

/** The card's words for `data` in the active locale. */
export function cardContent(data: CardData): CardContent {
	const n = formatNumber;
	const several = data.artists > 1;
	const years = yearsText(data.years);
	const stats: CardContent['stats'] = [
		{ value: n(data.songsHeard), label: m.me_share_card_songs_heard(), tone: 'blue' },
		{ value: n(data.uniqueSongs), label: m.me_share_card_unique_songs(), tone: 'ink' }
	];
	if (several)
		stats.push({ value: n(data.artists), label: m.me_share_card_artists(), tone: 'ink' });

	const content: CardContent = {
		locale: getLocale(),
		kicker: m.me_share_card_kicker(),
		hero: {
			value: n(data.shows),
			label: plural(data.shows, m.me_share_card_shows_one(), m.me_share_card_shows_other()),
			years
		},
		stats,
		footer: CARD_SITE,
		alt: ''
	};
	if (data.topSong)
		content.topSong = {
			caption: m.me_share_card_top_song(),
			count: `×${n(data.topSong.count)}`,
			title: data.topSong.title,
			artist: several ? data.topSong.artist : undefined
		};
	if (data.topArtist)
		content.topArtist = {
			caption: m.me_share_card_top_artist(),
			name: data.topArtist.name,
			detail: plural(
				data.topArtist.shows,
				m.me_share_card_show_count_one({ count: n(data.topArtist.shows) }),
				m.me_share_card_show_count_other({ count: n(data.topArtist.shows) })
			)
		};
	if (data.moments.length > 0)
		content.moments = {
			caption: m.me_share_card_moments(),
			items: data.moments.map((moment) => ({
				label: momentLabel(moment),
				title: moment.title,
				date: formatDate(moment.date, { year: 'numeric', month: 'short', day: 'numeric' }),
				highlight: HIGHLIGHT_KINDS.includes(moment.kind)
			}))
		};
	if (data.catalog)
		content.catalog = {
			percent: formatPercent(data.catalog.share),
			caption: m.me_share_card_catalog({ artist: data.catalog.artist }),
			share: data.catalog.share
		};

	const altParams = {
		shows: n(data.shows),
		years,
		songs: n(data.songsHeard),
		unique: n(data.uniqueSongs)
	};
	const alt: string[] = [
		plural(data.shows, m.me_share_alt_one(altParams), m.me_share_alt_other(altParams))
	];
	if (data.topSong)
		alt.push(m.me_share_alt_top_song({ song: data.topSong.title, count: n(data.topSong.count) }));
	if (data.topArtist)
		alt.push(
			m.me_share_alt_top_artist({ artist: data.topArtist.name, count: n(data.topArtist.shows) })
		);
	if (content.moments)
		alt.push(
			m.me_share_alt_moments({
				moments: content.moments.items
					.map((item) => `${item.label}: ${item.title} (${item.date})`)
					.join('; ')
			})
		);
	if (content.catalog) alt.push(`${content.catalog.percent} ${content.catalog.caption}.`);
	content.alt = alt.join(' ');
	return content;
}
