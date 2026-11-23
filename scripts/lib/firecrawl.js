export function createFirecrawlClient({
	apiKey,
	fetchImpl = fetch,
	wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}) {
	if (!apiKey) throw new Error('FIRECRAWL_API_KEY fehlt. Bitte lokal in .env setzen.');
	return async function scrape(url) {
		for (let attempt = 0; attempt < 3; attempt++) {
			const response = await fetchImpl('https://api.firecrawl.dev/v2/scrape', {
				method: 'POST',
				headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
				// Preserve paragraph anchors and structural headings. No LLM-backed formats.
				body: JSON.stringify({
					url,
					formats: ['rawHtml'],
					onlyMainContent: false,
					maxAge: 0,
					timeout: 60000
				}),
				signal: AbortSignal.timeout(75000),
				redirect: 'error'
			});
			if ((response.status === 429 || response.status >= 500) && attempt < 2) {
				await response.body?.cancel();
				const retryAfter = Number(response.headers.get('retry-after'));
				await wait(
					Math.min(
						30000,
						Math.max(1000 * 2 ** attempt, Number.isFinite(retryAfter) ? retryAfter * 1000 : 0)
					)
				);
				continue;
			}
			if (!response.ok) throw new Error(`Firecrawl HTTP ${response.status}; Abruf abgebrochen.`);
			const payload = await response.json();
			const status = payload.data?.metadata?.statusCode;
			if (
				!payload.success ||
				typeof payload.data?.rawHtml !== 'string' ||
				(status && (status < 200 || status >= 300))
			) {
				throw new Error(
					`Firecrawl lieferte keinen gültigen Gesetzestext${status ? ` (Quelle HTTP ${status})` : ''}.`
				);
			}
			return { html: payload.data.rawHtml, warning: Boolean(payload.data.warning) };
		}
	};
}

export function validateSourceUrl(value, jurisdiction) {
	const url = new URL(value);
	const allowed =
		jurisdiction === 'at'
			? url.hostname === 'www.ris.bka.gv.at' &&
				url.pathname === '/GeltendeFassung.wxe' &&
				/^\d+$/.test(url.searchParams.get('Gesetzesnummer') ?? '') &&
				!url.searchParams.has('FassungVom')
			: jurisdiction === 'li' &&
				url.hostname === 'www.gesetze.li' &&
				/^\/konso\/html\/\d+$/.test(url.pathname) &&
				!url.search;
	if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed)
		throw new Error('Nur aktuelle amtliche RIS-/Lilex-Gesetzesquellen sind zugelassen.');
}
