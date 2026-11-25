<script lang="ts">
  import type { Stickers } from "$lib/types";
  import Alg from "./Alg.svelte";

  export let alg: string;
  export let name: string;
  export let initialStickers: Stickers | undefined = undefined;
  export let callback: () => void;
</script>

<button on:click={callback}>
  <div class="transition-transform p-2 hover:bg-slate-100 active:bg-slate-200 w-min">
    <Alg alg={alg} netStyle="LL" name={name} {initialStickers} hideSolution small />
  </div>
</button>
