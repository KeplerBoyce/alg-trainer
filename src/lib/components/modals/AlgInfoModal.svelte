<script lang="ts">
  import Alg from "$lib/components/Alg.svelte";

  let {
    alg,
  }: {
    alg: string,
  } = $props();
</script>

<div class="border border-black bg-white p-5 sm:p-8 rounded-xl flex flex-col gap-6 max-w-[90vw]">
  {#if alg}
    <Alg {alg} netStyle="LL" />
  {/if}
</div>
