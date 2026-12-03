<script lang="ts">
	import type { PageData } from './$types';
	import { untrack } from 'svelte';
	import type { LawParagraph } from '$lib/laws';

	let { data }: { data: PageData } = $props();

	let database = $derived(data.database);
	let selectedLawId = $state(untrack(() => data.database[0]?.id));
	let showDiff = $state(true);
	let query = $state('');
	let reviewOnly = $state(false);

	let activeLaw = $derived(database.find((l) => l.id === selectedLawId) || database[0]);

	function matchesQuery(para: LawParagraph) {
		if (reviewOnly && !['unmatched', 'review_required', 'stale'].includes(para.match.status))
			return false;
		const q = query.trim();
		if (!q) return true;
		const norm = q.match(/^(?:(AT|LI)\s*)?(?:§|Art\.)?\s*(\d+[a-z]*)(?:\s*[-–]\s*(\d+[a-z]*))?$/i);
		if (norm) {
			const keys =
				norm[1]?.toUpperCase() === 'AT'
					? para.keysAt
					: norm[1]?.toUpperCase() === 'LI'
						? para.keysLi
						: [...para.keysAt, ...para.keysLi];
			return keys.some((k) => {
				const number = k.split(':').at(-1) ?? '';
				return norm[3]
					? parseInt(number) >= parseInt(norm[2]) && parseInt(number) <= parseInt(norm[3])
					: number === norm[2].toLowerCase();
			});
		}
		return [para.titleAt, para.titleLi, para.textAt, para.textLi, para.match.note ?? '']
			.join(' ')
			.toLocaleLowerCase('de')
			.includes(q.toLocaleLowerCase('de'));
	}
	let visibleParagraphs = $derived(activeLaw.paragraphs.filter(matchesQuery));

	function sourceDate(value: string | null | undefined) {
		return value
			? new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeZone: 'Europe/Vienna' }).format(
					new Date(value)
				)
			: 'nicht geprüft';
	}
</script>

<div class="flex flex-col h-screen bg-gray-100 overflow-hidden">
	<header
		class="bg-slate-900 text-white p-4 shadow-md flex justify-between items-center z-30 shrink-0"
	>
		<div class="flex items-center gap-6">
			<h1 class="text-xl font-bold tracking-wide">LegalDiff</h1>
			<select
				bind:value={selectedLawId}
				class="bg-slate-800 border border-slate-700 text-white text-sm rounded focus:ring-green-500 focus:border-green-500 block px-3 py-1.5 cursor-pointer font-medium outline-none"
			>
				{#each database as law (law.id)}
					<option value={law.id}>{law.id} - {law.title}</option>
				{/each}
			</select>
		</div>
		<div class="flex items-center gap-6 text-sm font-medium">
			{#if showDiff}
				<span class="flex items-center gap-2 text-red-400 line-through">Ghost Deletion (AT)</span>
				<span
					class="flex items-center gap-2 border-r border-slate-700 pr-6 border-b-[2px] border-green-400 text-green-300"
					>Insertion (LI)</span
				>
			{/if}
			<button
				onclick={() => (showDiff = !showDiff)}
				class="hover:text-green-300 transition-colors bg-slate-800 px-4 py-1.5 rounded border border-slate-700 hover:border-slate-500 cursor-pointer"
			>
				{showDiff ? 'Diff-Ansicht ausblenden' : 'Diff-Ansicht einblenden'}
			</button>
		</div>
	</header>

	<div
		class="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-gray-200 bg-white px-4 py-2 text-xs text-slate-500"
	>
		{#if activeLaw.sources}
			<a
				href={activeLaw.sources.at.url}
				target="_blank"
				rel="external noreferrer"
				class="hover:text-slate-900 underline"
				>AT: {activeLaw.sources.at.provisionCount} Bestimmungen · geprüft {sourceDate(
					activeLaw.sources.at.checkedAt
				)}</a
			>
			<a
				href={activeLaw.sources.li.url}
				target="_blank"
				rel="external noreferrer"
				class="hover:text-slate-900 underline"
				>LI: {activeLaw.sources.li.provisionCount} Bestimmungen · geprüft {sourceDate(
					activeLaw.sources.li.checkedAt
				)}</a
			>
		{/if}
		{#each activeLaw.sources.li.additional ?? [] as extra (extra.url)}
			<a
				href={extra.url}
				target="_blank"
				rel="external noreferrer"
				class="underline hover:text-slate-900">+ {extra.id}: {extra.provisionCount} Bestimmungen</a
			>
		{/each}
		<span>Textvorschläge und quellengeprüfte Zuordnungen benötigen juristische Freigabe.</span>
	</div>

	<div
		class="flex flex-wrap items-center gap-4 border-b border-gray-200 bg-white px-4 py-2 text-xs text-slate-600"
	>
		<label class="flex items-center gap-2"
			>Bestimmung suchen <input
				bind:value={query}
				placeholder="AT 138, LI 137b, 44–284 oder Suchtext"
				class="w-80 rounded border border-gray-300 px-2 py-1"
			/></label
		>
		<label class="flex items-center gap-2"
			><input type="checkbox" bind:checked={reviewOnly} /> Nur unzugeordnet / prüfbedürftig</label
		>
		<span>{visibleParagraphs.length} von {activeLaw.paragraphs.length} Vergleichszeilen</span>
	</div>
	<div class="flex-1 overflow-y-auto relative w-full scroll-smooth">
		<div
			class="grid grid-cols-12 sticky top-0 z-20 bg-slate-100/95 backdrop-blur shadow-[0_4px_6px_-1px_rgba(0,0,0,0.05)] border-b border-gray-300"
		>
			<div
				class="{showDiff
					? 'col-span-3'
					: 'col-span-6'} p-4 font-bold text-slate-500 uppercase tracking-wider text-xs border-r border-gray-200"
			>
				Österreich ({activeLaw.id})
			</div>
			<div
				class="{showDiff
					? 'col-span-3'
					: 'col-span-6'} p-4 font-bold text-slate-500 uppercase tracking-wider text-xs border-r border-gray-200"
			>
				Liechtenstein ({activeLaw.id})
			</div>
			{#if showDiff}
				<div class="col-span-6 p-4 font-bold text-slate-800 uppercase tracking-wider text-xs">
					Textabweichung
				</div>
			{/if}
		</div>

		{#key activeLaw.id}
			<div class="flex flex-col bg-white">
				{#each visibleParagraphs as para (para.id)}
					<div
						class="grid grid-cols-12 border-b border-gray-200 hover:bg-slate-50/50 transition-colors law-row"
					>
						<div class="{showDiff ? 'col-span-3' : 'col-span-6'} p-6 border-r border-gray-200">
							<h3 class="font-bold text-sm text-slate-700 mb-3">{para.titleAt}</h3>
							<p class="text-slate-500 leading-relaxed text-sm whitespace-pre-line">
								{para.textAt || 'Keine Zuordnung gefunden.'}
							</p>
							<div class="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
								{#each para.referencesAt as ref (ref.key)}
									{#if ref.url}<a
											href={ref.url}
											target="_blank"
											rel="external noreferrer"
											class="underline hover:text-slate-700">{ref.title} · Quelle</a
										>{/if}
								{/each}
							</div>
						</div>

						<div class="{showDiff ? 'col-span-3' : 'col-span-6'} p-6 border-r border-gray-200">
							<h3
								class="font-bold text-sm {!para.keyLi
									? 'text-red-400 italic'
									: 'text-slate-700'} mb-3"
							>
								{para.titleLi}
							</h3>
							<p class="text-slate-500 leading-relaxed text-sm whitespace-pre-line">
								{para.textLi || 'Keine Zuordnung gefunden.'}
							</p>
							<div class="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
								{#each para.referencesLi as ref (ref.key)}
									{#if ref.url}<a
											href={ref.url}
											target="_blank"
											rel="external noreferrer"
											class="underline hover:text-slate-700">{ref.title} · Quelle</a
										>{/if}
								{/each}
							</div>
						</div>

						{#if showDiff}
							<div
								class="col-span-6 p-8 group {para.stats.isIdentical
									? 'opacity-40 hover:opacity-100 grayscale'
									: 'bg-white shadow-[inset_10px_0_15px_-10px_rgba(0,0,0,0.03)]'}"
							>
								<div class="flex items-center justify-between mb-4">
									<h3 class="font-bold text-lg text-slate-900">
										{para.titleAt}
										{#if para.keyAt && para.keyLi}<span
												class="mx-2 text-sm font-normal text-slate-400">↔</span
											>{para.titleLi}{/if}
									</h3>

									{#if !para.stats.isIdentical && para.keyAt && para.keyLi}
										<div
											class="flex gap-2 text-xs font-mono font-bold bg-slate-100 px-2 py-1 rounded border border-slate-200"
										>
											{#if para.stats.addedWords === 0 && para.stats.deletedWords === 0}<span
													class="text-slate-600">Zeichenabweichung</span
												>{/if}
											{#if para.stats.addedWords > 0}
												<span class="text-green-600">+{para.stats.addedWords}</span>
											{/if}
											{#if para.stats.addedWords > 0 && para.stats.deletedWords > 0}
												<span class="text-slate-300">|</span>
											{/if}
											{#if para.stats.deletedWords > 0}
												<span class="text-red-500">-{para.stats.deletedWords}</span>
											{/if}
										</div>
									{:else if para.keyAt && para.keyLi}
										<span
											class="text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-100 px-2 py-1 rounded"
											>{para.stats.isOriginalIdentical
												? 'Textgleich'
												: 'Textgleich nach Abgleich'}</span
										>
									{/if}
								</div>

								{#if para.stats.ignoredSpellingVariants || para.stats.ignoredParagraphMarkers}
									<p class="mb-3 text-xs text-slate-500">
										Nach konservativer Positivliste ausgeblendet: {para.stats
											.ignoredSpellingVariants} Schreibvarianten, {para.stats
											.ignoredParagraphMarkers} Absatzformate. Originale stehen links.
									</p>
								{/if}
								<div class="mb-3 text-xs text-slate-600">
									{#if para.match.status === 'source_checked'}
										<p class="font-medium text-teal-700">
											Quellengeprüfter Vergleichsvorschlag · juristische Freigabe offen
										</p>
									{:else if para.match.status === 'stale'}
										<p class="font-medium text-amber-700">
											Zuordnung veraltet · erneute Prüfung erforderlich
										</p>
									{:else if para.match.status === 'review_required'}
										<p class="font-medium text-amber-700">
											Keine direkte Entsprechung freigegeben · fachliche Prüfung erforderlich
										</p>
									{:else if para.match.method === 'hybrid'}
										<p>
											Automatischer Textvorschlag · Textscore {Math.round(
												(para.match.score ?? 0) * 100
											)}/100
										</p>
									{:else}<p>Keine belastbare automatische Zuordnung</p>{/if}
									{#if para.match.note}<p class="mt-2 leading-relaxed">{para.match.note}</p>{/if}
									{#if para.match.relation === 'partial'}<p class="mt-1 font-medium">
											Teilweise vergleichbarer Regelungsgegenstand · abweichender Umfang
										</p>{/if}
								</div>

								{#if para.keyAt && para.keyLi}
									<p class="text-slate-800 leading-relaxed text-base whitespace-pre-line">
										<!-- HTML-escaped in scripts/lib/comparison.js; covered by XSS regression tests. -->
										<!-- eslint-disable-next-line svelte/no-at-html-tags -->
										{@html para.diffHtml}
									</p>
								{:else}
									<p class="text-sm leading-relaxed text-slate-500">
										Ohne belastbare Zuordnung wird kein Änderungs-Diff angezeigt.
									</p>
									{#if para.match.candidates.length}
										<details class="mt-4 text-xs text-slate-600">
											<summary class="cursor-pointer">Mögliche Textkandidaten zur Prüfung</summary>
											<ul class="mt-2 space-y-2">
												{#each para.match.candidates as candidate (candidate.key)}<li>
														{#if candidate.url}<a
																href={candidate.url}
																target="_blank"
																rel="external noreferrer"
																class="underline">{candidate.title}</a
															>{:else}{candidate.title}{/if} · Textscore {Math.round(
															candidate.score * 100
														)}/100
													</li>{/each}
											</ul>
										</details>
									{/if}
								{/if}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{/key}
	</div>
</div>

<style>
	.law-row {
		content-visibility: auto;
		contain-intrinsic-size: auto 250px;
	}
</style>
