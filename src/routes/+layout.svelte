<script lang="ts">
	import '../app.css';
  import Header from '$lib/components/Header.svelte';
	let { children } = $props();
</script>

<Header />
<div class="w-full h-screen px-3 sm:px-4 pt-20 sm:pt-24 pb-6 sm:pb-12 overflow-y-auto">
  {@render children()}
</div>
