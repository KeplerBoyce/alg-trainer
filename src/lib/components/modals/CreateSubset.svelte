<script lang="ts">
  import NiceButton from "$lib/components/NiceButton.svelte";

  let {
    open,
    name,
    setName,
    algs,
    setAlgs,
    canDelete,
    deleteSubset,
    nameError = null,
    algErrors = [],
  }: {
    open: boolean,
    name: string,
    setName: (x: string) => void,
    algs: string[],
    setAlgs: (x: string[]) => void,
    canDelete: boolean,
    deleteSubset: () => void,
    nameError?: string | null,
    algErrors?: (string | null)[],
  } = $props();

  let nameTouched = $state(false);
  let touchedAlgs: Record<number, boolean> = $state({});

  $effect(() => {
    if (open) {
      nameTouched = false;
      touchedAlgs = {};
    }
  });

  const showNameError = $derived(!!nameError && (nameTouched || name.trim().length > 0));
</script>

<div class="w-full flex flex-col gap-1 p-1">
  <div class="flex items-end">
    <p class="grow font-bold text-sm">
      Subset Name
    </p>
    <NiceButton
      handleClick={() => {
        deleteSubset();
      }}
      className="px-1.5 py-1 text-white font-bold text-sm"
      color="bg-red-500"
      hoverColor="hover:bg-red-600"
      activeColor="active:bg-red-700"
      disabled={!canDelete}
    >
      Delete Subset
    </NiceButton>
  </div>
  <input
    type="text"
    value={name}
    oninput={(e) => {
      nameTouched = true;
      setName(e.currentTarget.value);
    }}
    onblur={() => {
      nameTouched = true;
    }}
    class={`p-1 rounded-lg border ${showNameError ? "border-red-500 bg-red-50" : "border-black"}`}
    placeholder="Enter a subset name..."
  >
  {#if showNameError}
    <p class="text-xs text-red-600">{nameError}</p>
  {/if}

  <p class="font-bold text-sm mt-2">
    Algorithms
  </p>
  {#each algs as alg, i}
    {@const err = algErrors[i] ?? null}
    {@const showAlgError = !!err && (!!touchedAlgs[i] || alg.trim().length > 0)}
    <div class="flex flex-col gap-0.5">
      <div class="w-full flex gap-1">
        <input
          type="text"
          value={alg}
          oninput={(e) => {
            touchedAlgs = { ...touchedAlgs, [i]: true };
            const newAlgs = [...algs];
            newAlgs[i] = e.currentTarget.value;
            setAlgs(newAlgs);
          }}
          onblur={() => {
            touchedAlgs = { ...touchedAlgs, [i]: true };
          }}
          class={`min-w-0 grow px-1 rounded-lg border ${showAlgError ? "border-red-500 bg-red-50" : "border-black"}`}
          placeholder="e.g. F R U R' U' F'"
        >
        <NiceButton
          handleClick={() => {
            const newAlgs = [...algs];
            newAlgs.splice(i, 1);
            const nextTouched: Record<number, boolean> = {};
            for (const [idxStr, val] of Object.entries(touchedAlgs)) {
              const idx = Number(idxStr);
              if (idx < i) nextTouched[idx] = val;
              else if (idx > i) nextTouched[idx - 1] = val;
            }
            touchedAlgs = nextTouched;
            setAlgs(newAlgs);
          }}
          className="px-1.5 text-white font-bold text-xs"
          color="bg-red-500"
          hoverColor="hover:bg-red-600"
          activeColor="active:bg-red-700"
          disabled={algs.length === 1}
        >
          Delete
        </NiceButton>
      </div>
      {#if showAlgError}
        <p class="text-xs text-red-600">{err}</p>
      {/if}
    </div>
  {/each}
  <NiceButton
    handleClick={() => {
      setAlgs([...algs, ""]);
    }}
  >
    Add Alg
  </NiceButton>
</div>
