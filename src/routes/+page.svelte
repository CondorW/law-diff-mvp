<script lang="ts">
    import { onMount } from 'svelte';
    import type { PageData } from './$types';
    
    let { data }: { data: PageData } = $props();
    
    let atContainer: HTMLDivElement;
    let liContainer: HTMLDivElement;
    let diffContainer: HTMLDivElement;
    
    let activeScrollSide: 'at' | 'li' | 'diff' | null = $state(null); 

    onMount(() => {
        if (!atContainer || !liContainer || !diffContainer) return;

        const syncScroll = (entries: IntersectionObserverEntry[], targets: HTMLDivElement[], allowedSide: 'at' | 'li' | 'diff') => {
            if (activeScrollSide !== allowedSide) return;

            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const paraId = (entry.target as HTMLElement).dataset.id;
                    if (!paraId) return;

                    targets.forEach(targetContainer => {
                        const counterpart = targetContainer.querySelector(`[data-id="${paraId}"]`);
                        if (counterpart) {
                            counterpart.scrollIntoView({ 
                                behavior: 'smooth', 
                                block: 'start' 
                            });
                        }
                    });
                }
            });
        };

        const observerOptions = { rootMargin: '-10% 0px -80% 0px', threshold: 0 };

        const atObserver = new IntersectionObserver(e => syncScroll(e, [liContainer, diffContainer], 'at'), { ...observerOptions, root: atContainer });
        const liObserver = new IntersectionObserver(e => syncScroll(e, [atContainer, diffContainer], 'li'), { ...observerOptions, root: liContainer });
        const diffObserver = new IntersectionObserver(e => syncScroll(e, [atContainer, liContainer], 'diff'), { ...observerOptions, root: diffContainer });

        atContainer.querySelectorAll('.law-block').forEach(p => atObserver.observe(p));
        liContainer.querySelectorAll('.law-block').forEach(p => liObserver.observe(p));
        diffContainer.querySelectorAll('.law-block').forEach(p => diffObserver.observe(p));

        return () => {
            atObserver.disconnect();
            liObserver.disconnect();
            diffObserver.disconnect();
        };
    });
</script>

<div class="flex flex-col h-screen">
    <header class="bg-slate-900 text-white p-4 shadow-md flex justify-between items-center z-20">
        <h1 class="text-xl font-bold tracking-wide">LegalDiff <span class="text-slate-400 font-normal">Tri-Pane</span></h1>
        <div class="flex gap-6 text-sm font-medium">
            <span class="flex items-center gap-2">
                <span class="text-red-400 line-through">Ghost Deletion (AT)</span>
            </span>
            <span class="flex items-center gap-2">
                <span class="border-b-[2px] border-green-400 text-green-300">Insertion (LI)</span>
            </span>
        </div>
    </header>

    <div class="grid grid-cols-12 flex-1 overflow-hidden bg-gray-100 gap-[1px]">
        
        <div 
            bind:this={atContainer}
            onmouseenter={() => activeScrollSide = 'at'}
            ontouchstart={() => activeScrollSide = 'at'}
            class="col-span-3 overflow-y-auto p-6 bg-white scroll-smooth"
        >
            <div class="max-w-full mx-auto space-y-12 pb-[50vh]">
                <h2 class="text-lg font-bold text-gray-400 mb-8 sticky top-0 bg-white/95 backdrop-blur py-3 border-b border-gray-100 z-10">
                    Österreich
                </h2>
                {#each data.laws as law}
                    <div data-id={law.id} class="law-block scroll-mt-20">
                        <h3 class="font-bold text-sm text-slate-700 mb-2">{law.title}</h3>
                        <p class="text-slate-500 leading-relaxed text-sm">
                            {law.textAt}
                        </p>
                    </div>
                {/each}
            </div>
        </div>

        <div 
            bind:this={liContainer}
            onmouseenter={() => activeScrollSide = 'li'}
            ontouchstart={() => activeScrollSide = 'li'}
            class="col-span-3 overflow-y-auto p-6 bg-slate-50 scroll-smooth"
        >
            <div class="max-w-full mx-auto space-y-12 pb-[50vh]">
                <h2 class="text-lg font-bold text-gray-400 mb-8 sticky top-0 bg-slate-50/95 backdrop-blur py-3 border-b border-gray-200 z-10">
                    Liechtenstein
                </h2>
                {#each data.laws as law}
                    <div data-id={law.id} class="law-block scroll-mt-20">
                        <h3 class="font-bold text-sm text-slate-700 mb-2">{law.title}</h3>
                        <p class="text-slate-500 leading-relaxed text-sm">
                            {law.textLi}
                        </p>
                    </div>
                {/each}
            </div>
        </div>

        <div 
            bind:this={diffContainer}
            onmouseenter={() => activeScrollSide = 'diff'}
            ontouchstart={() => activeScrollSide = 'diff'}
            class="col-span-6 overflow-y-auto p-10 bg-white shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.05)] z-10 scroll-smooth"
        >
            <div class="max-w-3xl mx-auto space-y-16 pb-[50vh]">
                <h2 class="text-2xl font-bold text-slate-800 mb-8 sticky top-0 bg-white/95 backdrop-blur py-4 border-b border-gray-200 z-10 flex justify-between items-center">
                    <span>Vergleich</span>
                    <span class="text-sm font-normal text-slate-400 tracking-wide">Hover über Text für Details</span>
                </h2>
                
                {#each data.laws as law}
                    <div 
                        data-id={law.id} 
                        class="law-block scroll-mt-24 transition-all duration-500 group {law.stats.isIdentical ? 'opacity-40 hover:opacity-100 grayscale' : ''}"
                    >
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="font-bold text-xl text-slate-900">{law.title}</h3>
                            
                            {#if !law.stats.isIdentical}
                                <div class="flex gap-2 text-sm font-mono font-bold bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
                                    {#if law.stats.addedWords > 0}
                                        <span class="text-green-600">+{law.stats.addedWords}</span>
                                    {/if}
                                    {#if law.stats.addedWords > 0 && law.stats.deletedWords > 0}
                                        <span class="text-slate-300">|</span>
                                    {/if}
                                    {#if law.stats.deletedWords > 0}
                                        <span class="text-red-500">-{law.stats.deletedWords}</span>
                                    {/if}
                                </div>
                            {:else}
                                <span class="text-xs font-bold text-slate-400 uppercase tracking-wider bg-slate-100 px-3 py-1 rounded-full">Identisch</span>
                            {/if}
                        </div>

                        <p class="text-slate-800 leading-relaxed text-[1.15rem]">
                            {@html law.diffHtml}
                        </p>
                    </div>
                {/each}
            </div>
        </div>

    </div>
</div>