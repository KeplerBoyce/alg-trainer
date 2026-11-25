<script lang="ts">
  import Alg from "$lib/components/Alg.svelte";
  import type { NetStyle, Stickers } from "$lib/types";

  let {
    alg,
    netStyle = "LL",
    initialStickers,
  }: {
    alg: string,
    netStyle?: NetStyle,
    initialStickers?: Stickers,
  } = $props();
</script>

<div class="border border-black bg-white p-5 sm:p-8 rounded-xl flex flex-col gap-6 max-w-[90vw]">
  {#if alg}
    <Alg {alg} {netStyle} {initialStickers} />
  {/if}
</div>
