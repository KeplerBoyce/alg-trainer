<script lang="ts">
  import { algKnowledgeBg } from "$lib/helpers";
  import type { Stickers } from "$lib/types";
  import Alg from "./Alg.svelte";

  export let alg: string;
  export let name: string;
  export let initialStickers: Stickers | undefined = undefined;
  export let knowledgeLevel: number = 0;
  export let callback: () => void;
</script>

<button
  on:click={callback}
  title={`${knowledgeLevel}% learned`}
>
  <div class={`transition p-2 rounded-lg w-min ${algKnowledgeBg(knowledgeLevel)}`}>
    <Alg alg={alg} netStyle="LL" name={name} {initialStickers} hideSolution small />
  </div>
</button>
