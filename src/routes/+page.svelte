<script lang="ts">
    import { onMount } from 'svelte';
    import type { PageData } from './$types';
    
    let { data }: { data: PageData } = $props();
    
    let leftContainer: HTMLDivElement;
    let rightContainer: HTMLDivElement;
    
    // Mutex-Lock für bidirektionales Scrollen
    let activeScrollSide: 'left' | 'right' | null = $state(null); 

    onMount(() => {
        if (!leftContainer || !rightContainer) return;

        // Zentrale Sync-Logik
        const syncScroll = (entries: IntersectionObserverEntry[], targetContainer: HTMLDivElement, allowedSide: 'left' | 'right') => {
            // Wir feuern nur, wenn der auslösende Container auch der aktiv fokussierte ist
            if (activeScrollSide !== allowedSide) return;

            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const paraId = (entry.target as HTMLElement).dataset.id;
                    if (!paraId) return;

                    const counterpart = targetContainer.querySelector(`[data-id="${paraId}"]`);
                    if (counterpart) {
                        counterpart.scrollIntoView({ 
                            behavior: 'smooth', 
                            block: 'start' 
                        });
                    }
                }
            });
        };

        // Observer für die linke Seite (Österreich -> steuert Liechtenstein)
        const leftObserver = new IntersectionObserver(
            (entries) => syncScroll(entries, rightContainer, 'left'),
            { root: leftContainer, rootMargin: '-10% 0px -80% 0px', threshold: 0 }
        );

        // Observer für die rechte Seite (Liechtenstein -> steuert Österreich)
        const rightObserver = new IntersectionObserver(
            (entries) => syncScroll(entries, leftContainer, 'right'),
            { root: rightContainer, rootMargin: '-10% 0px -80% 0px', threshold: 0 }
        );

        // Observer an alle Paragraphen heften
        const leftParagraphs = leftContainer.querySelectorAll('.law-block');
        leftParagraphs.forEach(p => leftObserver.observe(p));

        const rightParagraphs = rightContainer.querySelectorAll('.law-block');
        rightParagraphs.forEach(p => rightObserver.observe(p));

        return () => {
            leftObserver.disconnect();
            rightObserver.disconnect();
        };
    });
</script>

<div class="flex flex-col h-screen">
    <header class="bg-slate-900 text-white p-4 shadow-md flex justify-between items-center z-10">
        <h1 class="text-xl font-bold tracking-wide">LegalDiff <span class="text-slate-400 font-normal">MVP</span></h1>
        <div class="flex gap-6 text-sm font-medium">
            <span class="flex items-center gap-2">
                <div class="w-4 h-4 bg-red-200 border border-red-300 rounded-sm"></div> 
                AT Original / Entfernt in LI
            </span>
            <span class="flex items-center gap-2">
                <div class="w-4 h-4 bg-green-200 border border-green-300 rounded-sm"></div> 
                Neu/Geändert in LI
            </span>
        </div>
    </header>

    <div class="flex flex-1 overflow-hidden">
        
        <div 
            bind:this={leftContainer}
            onmouseenter={() => activeScrollSide = 'left'}
            ontouchstart={() => activeScrollSide = 'left'}
            class="flex-1 overflow-y-auto p-8 bg-white border-r border-gray-200 scroll-smooth"
        >
            <div class="max-w-2xl mx-auto space-y-12 pb-[50vh]">
                <h2 class="text-2xl font-bold text-gray-800 mb-8 sticky top-0 bg-white/95 backdrop-blur py-4 border-b border-gray-100 z-10">
                    Österreich (ABGB)
                </h2>
                
                {#each data.laws as law}
                    <div data-id={law.id} class="law-block scroll-mt-24 transition-opacity duration-300">
                        <h3 class="font-bold text-lg text-slate-800 mb-3">{law.title}</h3>
                        <p class="text-slate-700 leading-relaxed text-lg">
                            {@html law.htmlAt}
                        </p>
                    </div>
                {/each}
            </div>
        </div>

        <div 
            bind:this={rightContainer}
            onmouseenter={() => activeScrollSide = 'right'}
            ontouchstart={() => activeScrollSide = 'right'}
            class="flex-1 overflow-y-auto p-8 bg-slate-50 scroll-smooth"
        >
            <div class="max-w-2xl mx-auto space-y-12 pb-[50vh]">
                <h2 class="text-2xl font-bold text-gray-800 mb-8 sticky top-0 bg-slate-50/95 backdrop-blur py-4 border-b border-gray-200 z-10">
                    Liechtenstein
                </h2>
                
                {#each data.laws as law}
                    <div data-id={law.id} class="law-block scroll-mt-24 transition-opacity duration-300">
                        <h3 class="font-bold text-lg text-slate-800 mb-3">{law.title}</h3>
                        <p class="text-slate-700 leading-relaxed text-lg">
                            {@html law.htmlLi}
                        </p>
                    </div>
                {/each}
            </div>
        </div>

    </div>
</div>