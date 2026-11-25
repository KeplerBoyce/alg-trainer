<script lang="ts">
  import { type NetStyle, type Stickers } from "$lib/types";
  import { getAlgStickers } from "$lib/helpers";
  import FullNet from "./nets/FullNet.svelte";
  import LLNet from "./nets/LLNet.svelte";
  import RouxNet from "./nets/RouxNet.svelte";

  let {
    alg,
    netStyle,
    name,
    hideSolution,
    small,
    initialStickers,
  }: {
    alg: string,
    netStyle: NetStyle,
    name?: string,
    hideSolution?: boolean,
    small?: boolean,
    initialStickers?: Stickers,
  } = $props();

  let stickers = $derived(getAlgStickers(alg, initialStickers));
</script>

<div class="flex flex-col items-center gap-4 max-w-full">
  {#if netStyle === "FULL"}
    <FullNet {stickers} {small} />
  {:else if netStyle === "LL"}
    <LLNet {stickers} {small} />
  {:else}
    <RouxNet {stickers} />
  {/if}

  {#if !hideSolution}
    <div class="flex gap-2 max-w-full justify-center">
      {#if name}
        <p class="font-bold shrink-0">
          {name}
        </p>
      {/if}
      <p class="max-w-full text-center break-words">
        {alg}
      </p>
    </div>
  {/if}
</div>
