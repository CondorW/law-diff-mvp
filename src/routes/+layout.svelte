<script lang="ts">
	import '../app.css';
	let { children } = $props();
</script>

<main class="h-screen w-screen bg-gray-50 overflow-hidden font-sans text-gray-900">
	{@render children()}
</main>