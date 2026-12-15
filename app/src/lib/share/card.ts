/**
 * Draws the share card of /me, a riso gig poster of the visitor's live record, on a Canvas 2D
 * context: the "FRONT ROW" wordmark with its pink overprint, the big numbers, the most heard
 * song, the moments and the catalog share, stacked from top to bottom. Blocks that do not fit
 * the format are left out (least important first), the space left is shared between the gaps.
 * `drawCard` only touches the context it is given; `renderCard` makes the canvas and the PNG.
 */
import type { CardContent } from './cardContent.ts';
import { fitText, wrapText, type MeasureText } from './fit.ts';

/** The card's formats: a 9:16 story and a 4:5 feed post. */
export type CardFormat = 'story' | 'feed';

/** Pixel size of each format. */
export const CARD_SIZES: Record<CardFormat, { width: number; height: number }> = {
	story: { width: 1080, height: 1920 },
	feed: { width: 1080, height: 1350 }
};

const PAPER = '#f4f1ea';
const INK = '#121212';
const PINK = '#ff3f9a';
const BLUE = '#2546d0';
const MUTED = '#4a4a4a';

/** The faces the card is set in (as loaded by the app's Fontsource imports). */
export const CARD_FONTS = {
	display: (size: number) => `800 ${size}px Rubik, sans-serif`,
	body: (size: number, weight = 600) => `${weight} ${size}px "Inter Variable", Inter, sans-serif`
};

/** Cap height of Rubik and Inter, as a share of the font size (for placing caps and figures). */
const CAP = 0.7;

const MARGIN = 72;

/** One block of the stack: its height and how to draw it with its top at `y`. */
interface Block {
	height: number;
	draw: (y: number) => void;
}

/** Sizes that differ between the formats. */
interface Scale {
	wordmark: number;
	hero: number;
	stat: number;
	count: number;
	songTitle: number;
	momentRow: number;
	footer: number;
	minGap: number;
	maxGap: number;
}

const SCALES: Record<CardFormat, Scale> = {
	story: {
		wordmark: 196,
		hero: 340,
		stat: 120,
		count: 200,
		songTitle: 116,
		momentRow: 88,
		footer: 132,
		minGap: 36,
		maxGap: 110
	},
	feed: {
		wordmark: 168,
		hero: 250,
		stat: 100,
		count: 160,
		songTitle: 96,
		momentRow: 78,
		footer: 108,
		minGap: 26,
		maxGap: 64
	}
};

/** What to drop, in order, when the blocks do not fit. */
interface Options {
	topArtist: boolean;
	moments: number;
	catalog: boolean;
}

/** Draws the card for `content` in `format` on `ctx` (whose canvas has the format's size). */
export function drawCard(
	ctx: CanvasRenderingContext2D,
	content: CardContent,
	format: CardFormat
): void {
	const { width: W, height: H } = CARD_SIZES[format];
	const S = SCALES[format];
	const CW = W - 2 * MARGIN;
	const upper = (text: string) => text.toLocaleUpperCase(content.locale);

	const setFont = (font: string, spacing = 0) => {
		ctx.font = font;
		if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
	};
	const measurer =
		(font: (size: number) => string, spacing = 0): MeasureText =>
		(text, size) => {
			setFont(font(size), spacing);
			return ctx.measureText(text).width;
		};
	const display = measurer(CARD_FONTS.display);
	const body = measurer((size) => CARD_FONTS.body(size));
	const bodyBold = measurer((size) => CARD_FONTS.body(size, 700));

	/** Draws text with its cap line at `top` (the baseline at `top + cap height`). */
	const text = (
		value: string,
		x: number,
		top: number,
		size: number,
		font: string,
		color: string
	) => {
		setFont(font);
		ctx.fillStyle = color;
		ctx.fillText(value, x, top + size * CAP);
	};

	/** A small caps label in a box (the poster's tags); returns its width. */
	const TAG = format === 'story' ? 30 : 26;
	const TAG_H = Math.round(TAG * 1.9);
	const tag = (
		label: string,
		x: number,
		y: number,
		{ fill, color, outline = false }: { fill: string; color: string; outline?: boolean }
	) => {
		const value = upper(label);
		setFont(CARD_FONTS.display(TAG), TAG * 0.12);
		const w = ctx.measureText(value).width + TAG * 0.9;
		if (outline) {
			ctx.strokeStyle = INK;
			ctx.lineWidth = 4;
			ctx.strokeRect(x + 2, y + 2, w - 4, TAG_H - 4);
		} else {
			ctx.fillStyle = fill;
			ctx.fillRect(x, y, w, TAG_H);
		}
		ctx.fillStyle = color;
		ctx.fillText(value, x + TAG * 0.45, y + (TAG_H + TAG * CAP) / 2);
		setFont(CARD_FONTS.display(TAG));
		return w;
	};
	const tagWidth = (label: string) => {
		setFont(CARD_FONTS.display(TAG), TAG * 0.12);
		const w = ctx.measureText(upper(label)).width + TAG * 0.9;
		setFont(CARD_FONTS.display(TAG));
		return w;
	};

	const rule = (y: number, weight = 6) => {
		ctx.fillStyle = INK;
		ctx.fillRect(MARGIN, y, CW, weight);
	};

	/** A section's head: a thick rule and a caps label under it; returns its height. */
	const SECTION_LABEL = format === 'story' ? 28 : 24;
	const SECTION_H = 6 + 20 + SECTION_LABEL * CAP;
	const section = (label: string, y: number, size = SECTION_LABEL) => {
		rule(y);
		setFont(CARD_FONTS.display(size), SECTION_LABEL * 0.12);
		ctx.fillStyle = INK;
		ctx.fillText(upper(label), MARGIN, y + SECTION_H);
		setFont(CARD_FONTS.display(SECTION_LABEL));
	};

	// ---- Blocks ---------------------------------------------------------------------------------

	const header = (): Block => {
		const mark = fitText(display, 'FRONT ROW', CW - 12, { max: S.wordmark, min: 80 });
		const height = TAG_H + S.wordmark * 0.16 + mark.size * CAP;
		return {
			height,
			draw: (y) => {
				tag(content.kicker, MARGIN, y, { fill: INK, color: PAPER });
				const top = y + TAG_H + S.wordmark * 0.16;
				const offset = Math.round(mark.size * 0.05);
				ctx.save();
				ctx.globalCompositeOperation = 'multiply';
				text(
					mark.text,
					MARGIN + offset,
					top + offset,
					mark.size,
					CARD_FONTS.display(mark.size),
					PINK
				);
				text(mark.text, MARGIN, top, mark.size, CARD_FONTS.display(mark.size), INK);
				ctx.restore();
			}
		};
	};

	const hero = (): Block => {
		const num = fitText(display, content.hero.value, CW * 0.62, { max: S.hero, min: 120 });
		const numWidth = display(num.text, num.size);
		const sideX = MARGIN + numWidth + 36;
		const sideW = MARGIN + CW - sideX;
		const label = fitText(display, upper(content.hero.label), sideW, {
			max: Math.round(num.size * 0.34),
			min: 40
		});
		const years = fitText(display, content.hero.years, sideW, {
			max: Math.round(num.size * 0.2),
			min: 32
		});
		const height = num.size * CAP;
		return {
			height,
			draw: (y) => {
				text(num.text, MARGIN, y, num.size, CARD_FONTS.display(num.size), INK);
				text(label.text, sideX, y, label.size, CARD_FONTS.display(label.size), INK);
				// Years sit on the number's baseline, in blue.
				const yearsTop = y + height - years.size * CAP;
				text(years.text, sideX, yearsTop, years.size, CARD_FONTS.display(years.size), BLUE);
				// A pink bar between label and years: the poster's underline.
				ctx.fillStyle = PINK;
				const barTop = y + label.size * CAP + (yearsTop - y - label.size * CAP) / 2 - 7;
				ctx.fillRect(sideX, barTop, Math.min(sideW, 220), 14);
			}
		};
	};

	const statsRow = (): Block => {
		const cols = content.stats.length;
		const gap = 32;
		const colW = (CW - gap * (cols - 1)) / cols;
		const values = content.stats.map((s) =>
			fitText(display, s.value, colW, { max: cols > 2 ? S.stat : S.stat * 1.2, min: 48 })
		);
		const valueSize = Math.min(...values.map((v) => v.size));
		const labelSize = format === 'story' ? 30 : 26;
		const labels = content.stats.map((s) =>
			wrapText(measurer(CARD_FONTS.display, 2), upper(s.label), colW, labelSize, 3)
		);
		const lines = Math.max(...labels.map((l) => l.length));
		const ruleGap = 30;
		const height = 6 + ruleGap + valueSize * CAP + 24 + lines * labelSize * 1.15;
		return {
			height,
			draw: (y) => {
				rule(y);
				content.stats.forEach((stat, i) => {
					const x = MARGIN + i * (colW + gap);
					const top = y + 6 + ruleGap;
					text(
						values[i].text,
						x,
						top,
						valueSize,
						CARD_FONTS.display(valueSize),
						stat.tone === 'blue' ? BLUE : INK
					);
					setFont(CARD_FONTS.display(labelSize), 2);
					labels[i].forEach((line, j) => {
						ctx.fillStyle = INK;
						ctx.fillText(
							line,
							x,
							top + valueSize * CAP + 24 + j * labelSize * 1.15 + labelSize * CAP
						);
					});
					setFont(CARD_FONTS.display(labelSize));
				});
			}
		};
	};

	const topSong = (): Block | null => {
		const song = content.topSong;
		if (!song) return null;
		const count = fitText(display, song.count, CW * 0.45, { max: S.count, min: 80 });
		const countW = display(count.text, count.size);
		const sideX = MARGIN + countW + 32;
		const sideW = MARGIN + CW - sideX;
		const artistSize = format === 'story' ? 40 : 34;
		const titleMax = Math.min(S.songTitle, (count.size * CAP * (song.artist ? 0.62 : 0.9)) / CAP);
		const title = fitText(display, song.title, sideW, { max: Math.round(titleMax), min: 48 });
		const artist = song.artist
			? fitText(body, song.artist, sideW, { max: artistSize, min: 28 })
			: null;
		const bodyH = count.size * CAP;
		const height = TAG_H + 28 + bodyH;
		return {
			height,
			draw: (y) => {
				tag(song.caption, MARGIN, y, { fill: PINK, color: INK });
				const top = y + TAG_H + 28;
				text(count.text, MARGIN, top, count.size, CARD_FONTS.display(count.size), BLUE);
				if (artist) {
					text(title.text, sideX, top, title.size, CARD_FONTS.display(title.size), INK);
					text(
						artist.text,
						sideX,
						top + bodyH - artist.size * CAP,
						artist.size,
						CARD_FONTS.body(artist.size),
						MUTED
					);
				} else {
					// Alone, the title sits on the count's baseline.
					text(
						title.text,
						sideX,
						top + bodyH - title.size * CAP,
						title.size,
						CARD_FONTS.display(title.size),
						INK
					);
				}
			}
		};
	};

	const moments = (count: number): Block | null => {
		const items = content.moments?.items.slice(0, count) ?? [];
		if (items.length === 0 || !content.moments) return null;
		const caption = content.moments.caption;
		const row = S.momentRow;
		const labelW = Math.max(...items.map((item) => tagWidth(item.label)));
		const dateSize = format === 'story' ? 32 : 28;
		const titleSize = format === 'story' ? 46 : 40;
		const height = SECTION_H + 8 + items.length * row;
		return {
			height,
			draw: (y) => {
				section(caption, y);
				items.forEach((item, i) => {
					const rowTop = y + SECTION_H + 8 + i * row;
					ctx.fillStyle = INK;
					if (i < items.length - 1) ctx.fillRect(MARGIN, rowTop + row - 3, CW, 3);
					const mid = rowTop + row / 2 - 1;
					tag(item.label, MARGIN, mid - TAG_H / 2, {
						fill: item.highlight ? PINK : PAPER,
						color: INK,
						outline: !item.highlight
					});
					const dateW = body(item.date, dateSize);
					const titleX = MARGIN + labelW + 28;
					const title = fitText(bodyBold, item.title, MARGIN + CW - dateW - 28 - titleX, {
						max: titleSize,
						min: 28
					});
					text(
						title.text,
						titleX,
						mid - (title.size * CAP) / 2,
						title.size,
						CARD_FONTS.body(title.size, 700),
						INK
					);
					ctx.textAlign = 'right';
					text(
						item.date,
						MARGIN + CW,
						mid - (dateSize * CAP) / 2,
						dateSize,
						CARD_FONTS.body(dateSize, 500),
						MUTED
					);
					ctx.textAlign = 'left';
				});
			}
		};
	};

	/**
	 * The top artist (when several) and the share of their catalog heard live, under one rule:
	 * "MOST SEEN", the name and the show count, then the percentage and its bar.
	 */
	const artistBlock = (withTop: boolean, withCatalog: boolean): Block | null => {
		const top = withTop ? content.topArtist : undefined;
		const cat = withCatalog ? content.catalog : undefined;
		if (!top && !cat) return null;
		const parts: { height: number; draw: (y: number) => void }[] = [];
		if (top && cat) {
			// The catalog line names the artist: the head says it is the most seen, and how often.
			const label = fitText(
				measurer(CARD_FONTS.display, SECTION_LABEL * 0.12),
				upper(`${top.caption}: ${top.name} · ${top.detail}`),
				CW,
				{ max: SECTION_LABEL, min: 18, step: 1 }
			);
			parts.push({ height: SECTION_H, draw: (y) => section(label.text, y, label.size) });
		} else if (top) {
			const detailSize = format === 'story' ? 38 : 32;
			const detailW = body(top.detail, detailSize);
			const name = fitText(display, top.name, CW - detailW - 32, {
				max: format === 'story' ? 92 : 76,
				min: 40
			});
			const height = SECTION_H + 24 + name.size * CAP;
			parts.push({
				height,
				draw: (y) => {
					section(top.caption, y);
					const nameTop = y + SECTION_H + 24;
					text(name.text, MARGIN, nameTop, name.size, CARD_FONTS.display(name.size), INK);
					ctx.textAlign = 'right';
					text(
						top.detail,
						MARGIN + CW,
						nameTop + name.size * CAP - detailSize * CAP,
						detailSize,
						CARD_FONTS.body(detailSize),
						MUTED
					);
					ctx.textAlign = 'left';
				}
			});
		} else {
			parts.push({ height: 6, draw: (y) => rule(y) });
		}
		if (cat) {
			const size = format === 'story' ? 132 : 110;
			const percentW = display(cat.percent, size);
			const sideX = MARGIN + percentW + 32;
			const sideW = MARGIN + CW - sideX;
			const captionSize = format === 'story' ? 40 : 34;
			const lines = wrapText(body, cat.caption, sideW, captionSize, 2);
			const barH = format === 'story' ? 32 : 26;
			const lead = top ? 36 : 32;
			parts.push({
				height: lead + size * CAP + 32 + barH,
				draw: (y0) => {
					const y = y0 + lead;
					text(cat.percent, MARGIN, y, size, CARD_FONTS.display(size), BLUE);
					const blockH = lines.length * captionSize * 1.2;
					lines.forEach((line, i) => {
						text(
							line,
							sideX,
							y + size * CAP - blockH + i * captionSize * 1.2 + captionSize * 0.2,
							captionSize,
							CARD_FONTS.body(captionSize),
							INK
						);
					});
					const barTop = y + size * CAP + 32;
					ctx.fillStyle = BLUE;
					ctx.fillRect(MARGIN, barTop, CW * Math.max(0, Math.min(1, cat.share)), barH);
					ctx.strokeStyle = INK;
					ctx.lineWidth = 4;
					ctx.strokeRect(MARGIN + 2, barTop + 2, CW - 4, barH - 4);
				}
			});
		}
		return {
			height: parts.reduce((sum, part) => sum + part.height, 0),
			draw: (y) => {
				let at = y;
				for (const part of parts) {
					part.draw(at);
					at += part.height;
				}
			}
		};
	};

	// ---- Layout ---------------------------------------------------------------------------------

	const top = format === 'story' ? 96 : 72;
	const bottom = H - S.footer - (format === 'story' ? 72 : 52);
	const build = (o: Options): Block[] =>
		[
			header(),
			hero(),
			statsRow(),
			topSong(),
			moments(o.moments),
			artistBlock(o.topArtist, o.catalog)
		].filter((b): b is Block => b !== null);
	const fits = (blocks: Block[]) =>
		blocks.reduce((sum, b) => sum + b.height, 0) + S.minGap * (blocks.length - 1) <= bottom - top;

	const options: Options = {
		topArtist: true,
		moments: content.moments?.items.length ?? 0,
		catalog: true
	};
	const drops: (() => void)[] = [
		() => (options.moments = Math.min(options.moments, 2)),
		() => (options.topArtist = false),
		() => (options.catalog = false),
		() => (options.moments = Math.min(options.moments, 1)),
		() => (options.moments = 0)
	];
	let blocks = build(options);
	for (const drop of drops) {
		if (fits(blocks)) break;
		drop();
		blocks = build(options);
	}

	const used = blocks.reduce((sum, b) => sum + b.height, 0);
	const gap = Math.min(
		S.maxGap,
		Math.max(S.minGap, (bottom - top - used) / Math.max(1, blocks.length - 1))
	);
	// Space left over even at the widest gaps goes above the stack's second half, after the hero.
	const slack = Math.max(0, bottom - top - used - gap * (blocks.length - 1));

	// ---- Paint ----------------------------------------------------------------------------------

	ctx.save();
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = PAPER;
	ctx.fillRect(0, 0, W, H);

	// Overprint decoration: a pink and a blue disc in the top corner, purple where they meet.
	ctx.save();
	ctx.globalCompositeOperation = 'multiply';
	const r = format === 'story' ? 300 : 250;
	ctx.fillStyle = PINK;
	ctx.beginPath();
	ctx.arc(W - 30, format === 'story' ? 40 : -10, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = BLUE;
	ctx.beginPath();
	ctx.arc(W - 320, -80, r * 0.64, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();

	let y = top;
	blocks.forEach((block, i) => {
		block.draw(y);
		y += block.height + gap + (i === 1 ? slack / 2 : 0) + (i === blocks.length - 2 ? slack / 2 : 0);
	});

	// Footer: an ink band with the address and three stage lights.
	ctx.fillStyle = INK;
	ctx.fillRect(0, H - S.footer, W, S.footer);
	const footSize = format === 'story' ? 38 : 32;
	text(
		content.footer,
		MARGIN,
		H - S.footer / 2 - (footSize * CAP) / 2,
		footSize,
		CARD_FONTS.body(footSize),
		PAPER
	);
	const dot = S.footer * 0.17;
	[PINK, BLUE, PAPER].forEach((color, i) => {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(W - MARGIN - dot - i * dot * 2.8, H - S.footer / 2, dot, 0, Math.PI * 2);
		ctx.fill();
	});
	ctx.restore();
}

/** Every piece of text on the card, to load the glyphs the fonts need for it. */
const cardText = (content: CardContent) =>
	JSON.stringify(content).toLocaleUpperCase(content.locale) + JSON.stringify(content);

/** Waits for the card's font faces (with the glyphs its text needs). */
export async function loadCardFonts(content: CardContent): Promise<void> {
	const sample = cardText(content);
	await Promise.all([
		document.fonts.load(CARD_FONTS.display(100), sample),
		document.fonts.load(CARD_FONTS.body(100, 500), sample),
		document.fonts.load(CARD_FONTS.body(100, 600), sample),
		document.fonts.load(CARD_FONTS.body(100, 700), sample)
	]);
}

/** Draws the card on a new canvas once its fonts are loaded, and returns it as a PNG blob. */
export async function renderCard(content: CardContent, format: CardFormat): Promise<Blob> {
	await loadCardFonts(content);
	const { width, height } = CARD_SIZES[format];
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas 2D is not available');
	drawCard(ctx, content, format);
	return new Promise((resolve, reject) =>
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Empty card'))), 'image/png')
	);
}
