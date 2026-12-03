export function sourceJobs(config) {
	return ['at', 'li'].flatMap((jurisdiction) => {
		const source = config.sources[jurisdiction];
		return [
			{ config, jurisdiction, source, key: `${config.id}-${jurisdiction}` },
			...(source.additional ?? []).map((extra) => ({
				config,
				jurisdiction,
				source: { ...extra, namespace: extra.id },
				key: `${config.id}-${jurisdiction}-${extra.id}`
			}))
		];
	});
}
export function provisionUrl(source, p, asOf) {
	const url = new URL(source.url);
	if (url.hostname === 'www.ris.bka.gv.at') {
		url.pathname = '/NormDokument.wxe';
		url.searchParams.delete('ShowPrintPreview');
		url.searchParams.set('Paragraf', p.number);
		if (asOf) url.searchParams.set('FassungVom', asOf);
	} else if (p.anchor) url.hash = p.anchor;
	return url.href;
}
