<script lang="ts">
  import CreateSubset from "./CreateSubset.svelte";
  import NiceButton from "$lib/components/NiceButton.svelte";
  import { DEFAULT_ALGSET_CONFIG, allAlgsets, validateAlg } from "$lib/helpers";
  import { algsetConfigs, algsets, selectedAlgs } from "$lib/stores";
  import type { AlgSetConfigEntry, InitialStickerType, NetStyle, Randomization } from "$lib/types";

  let {
    open,
    close,
    defaultName, // The values to fill in initially, in case we're editing
    defaultInfo,
    defaultConfig = DEFAULT_ALGSET_CONFIG,
    editing,
  }: {
    open: boolean,
    close: () => void,
    defaultName: string,
    defaultInfo: [
      string,
      string[],
    ][],
    defaultConfig?: AlgSetConfigEntry,
    editing: boolean,
  } = $props();

  let name: string = $state("");
  let nameTouched: boolean = $state(false);
  let netStyle: NetStyle = $state(DEFAULT_ALGSET_CONFIG.netStyle);
  let initialStickers: InitialStickerType = $state(DEFAULT_ALGSET_CONFIG.initialStickers);
  let randomization: Randomization = $state(DEFAULT_ALGSET_CONFIG.randomization);

  // Array of tuples of (subset name, algs)
  let subsets: [
    string,
    string[],
  ][] = $state([["", [""]]]);

  let existingSetNames = $derived.by(() => {
    const names = new Set(allAlgsets($algsets).map(([setName]) => setName));
    if (editing) {
      names.delete(defaultName);
    }
    return names;
  });

  let validation = $derived.by(() => {
    const trimmedName = name.trim();
    let setError: string | null = null;
    if (!trimmedName) {
      setError = "Algset name is required";
    } else if (existingSetNames.has(trimmedName)) {
      setError = `An algset named "${trimmedName}" already exists`;
    }

    const subsetNameCounts: Record<string, number> = {};
    for (const [subset] of subsets) {
      const key = subset.trim();
      if (key) {
        subsetNameCounts[key] = (subsetNameCounts[key] ?? 0) + 1;
      }
    }

    const subsetNameErrors: (string | null)[] = [];
    const subsetAlgErrors: (string | null)[][] = [];
    const summary: string[] = [];

    if (setError) {
      summary.push(setError);
    }

    let emptySubsetCount = 0;
    let duplicateSubsetCount = 0;
    let emptyAlgCount = 0;
    let invalidAlgCount = 0;

    for (let i = 0; i < subsets.length; i++) {
      const [subset, algs] = subsets[i];
      const trimmedSubset = subset.trim();
      let subErr: string | null = null;
      if (!trimmedSubset) {
        subErr = "Subset name is required";
        emptySubsetCount += 1;
      } else if (subsetNameCounts[trimmedSubset] > 1) {
        subErr = `Duplicate subset name "${trimmedSubset}"`;
        duplicateSubsetCount += 1;
      }
      subsetNameErrors.push(subErr);

      const errList: (string | null)[] = [];
      for (const alg of algs) {
        const algErr = validateAlg(alg);
        errList.push(algErr);
        if (algErr) {
          if (!alg.trim()) {
            emptyAlgCount += 1;
          } else {
            invalidAlgCount += 1;
          }
        }
      }
      subsetAlgErrors.push(errList);
    }

    if (emptySubsetCount > 0) {
      summary.push(`${emptySubsetCount} subset${emptySubsetCount === 1 ? " needs" : "s need"} a name`);
    }
    if (duplicateSubsetCount > 0) {
      summary.push("Subset names must be unique");
    }
    if (emptyAlgCount > 0) {
      summary.push(`${emptyAlgCount} algorithm${emptyAlgCount === 1 ? " is" : "s are"} empty`);
    }
    if (invalidAlgCount > 0) {
      summary.push(`${invalidAlgCount} algorithm${invalidAlgCount === 1 ? " has" : "s have"} invalid notation`);
    }

    return {
      valid: summary.length === 0,
      setError,
      subsetNameErrors,
      subsetAlgErrors,
      summary,
    };
  });

  const showSetError = $derived(
    !!validation.setError && (nameTouched || name.trim().length > 0),
  );

  // Reset modal working state whenever the modal opens
  $effect(() => {
    if (open) {
      name = defaultName;
      nameTouched = false;
      subsets = defaultInfo.map(([subset, algs]) => [subset, [...algs]]);
      netStyle = defaultConfig.netStyle === "FULL" ? "FULL" : "LL";
      initialStickers = defaultConfig.initialStickers;
      randomization = defaultConfig.randomization;
    }
  });
</script>

<div class="max-h-[85dvh] border border-black bg-white p-4 sm:p-8 rounded-xl flex flex-col gap-2 w-[32rem] max-w-[92vw]">
  <h1 class="font-bold text-2xl text-center mb-2">
    {editing ? "Editing Algset" : "New Algset"}
  </h1>

  <div class="flex flex-col gap-1">
    <p class="font-bold text-sm">
      Algset Name
    </p>
    <input
      type="text"
      value={name}
      oninput={(e) => {
        nameTouched = true;
        name = e.currentTarget.value;
      }}
      onblur={() => {
        nameTouched = true;
      }}
      class={`p-1 rounded-lg border ${showSetError ? "border-red-500 bg-red-50" : "border-black"}`}
      placeholder="Enter an algset name..."
    >
    {#if showSetError}
      <p class="text-xs text-red-600">{validation.setError}</p>
    {/if}
  </div>

  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
    <label class="flex flex-col gap-1">
      <span class="font-bold text-sm">Cube Net</span>
      <select
        bind:value={netStyle}
        class="p-1 rounded-lg border border-black bg-white text-sm"
      >
        <option value="LL">Last Layer</option>
        <option value="FULL">Full Cube</option>
      </select>
    </label>
    <label class="flex flex-col gap-1">
      <span class="font-bold text-sm">Stickers Shown</span>
      <select
        bind:value={initialStickers}
        class="p-1 rounded-lg border border-black bg-white text-sm"
      >
        <option value="DEFAULT">Default (All)</option>
        <option value="LL">Last Layer</option>
        <option value="COLL">COLL</option>
        <option value="CMLL">CMLL (Corners)</option>
        <option value="OLL">OLL (Top Face)</option>
      </select>
    </label>
    <label class="flex flex-col gap-1">
      <span class="font-bold text-sm">Randomization</span>
      <select
        bind:value={randomization}
        class="p-1 rounded-lg border border-black bg-white text-sm"
      >
        <option value="AUF">AUF</option>
        <option value="EPLL">EPLL + AUF</option>
        <option value="PLL">PLL + AUF</option>
      </select>
    </label>
  </div>

  <div class="flex flex-col divide-y divide-black rounded-lg border border-black overflow-y-hidden">
    <h2 class="font-bold text-xl p-1">
      Subsets
    </h2>
    <div class="flex flex-col divide-y divide-black overflow-y-scroll">
      {#each subsets as [subset, algs], i}
        <div class="px-2 pt-2 pb-4">
          <CreateSubset
            {open}
            name={subset}
            setName={(x) => {
              subsets[i][0] = x;
            }}
            {algs}
            setAlgs={(x) => {
              subsets[i][1] = x;
            }}
            canDelete={subsets.length > 1}
            deleteSubset={() => {
              const newSubsets = [...subsets];
              newSubsets.splice(i, 1);
              subsets = newSubsets;
            }}
            nameError={validation.subsetNameErrors[i]}
            algErrors={validation.subsetAlgErrors[i]}
          />
        </div>
      {/each}
    </div>
    <div class="p-1">
      <NiceButton
        handleClick={() => {
          subsets = [...subsets, ["", [""]]];
        }}
        className="w-full"
      >
        Add Subset
      </NiceButton>
    </div>
  </div>

  {#if !validation.valid}
    <div class="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
      <p class="font-bold">
        Errors in algset:
      </p>
      <ul class="list-disc pl-4">
        {#each validation.summary as msg}
          <li>{msg}</li>
        {/each}
      </ul>
    </div>
  {/if}

  <NiceButton
    handleClick={() => {
      if (!validation.valid) {
        return;
      }
      const trimmedName = name.trim();
      const subsetsObj: {
        [key: string]: string[],
      } = {};
      subsets.forEach(([subset, algs]) => {
        subsetsObj[subset.trim()] = algs.map((a) => a.trim());
      });

      const nextSets = { ...$algsets };
      const nextConfigs = { ...$algsetConfigs };
      if (editing && defaultName !== trimmedName) {
        delete nextSets[defaultName];
        delete nextConfigs[defaultName];
      }
      nextSets[trimmedName] = subsetsObj;
      nextConfigs[trimmedName] = {
        netStyle,
        initialStickers,
        randomization,
      };
      $algsets = nextSets;
      $algsetConfigs = nextConfigs;

      if (editing && $selectedAlgs[defaultName]) {
        const remainingAlgs = new Set(Object.values(subsetsObj).flat());
        const nextSetSelected: Record<string, boolean> = {};
        for (const [alg, isSel] of Object.entries($selectedAlgs[defaultName])) {
          if (isSel && remainingAlgs.has(alg)) {
            nextSetSelected[alg] = true;
          }
        }
        const nextSelected = { ...$selectedAlgs };
        if (defaultName !== trimmedName) {
          delete nextSelected[defaultName];
        }
        if (Object.keys(nextSetSelected).length > 0) {
          nextSelected[trimmedName] = nextSetSelected;
        } else {
          delete nextSelected[trimmedName];
        }
        $selectedAlgs = nextSelected;
      }

      close();
    }}
    color="bg-green-200"
    hoverColor="hover:bg-green-300"
    activeColor="active:bg-green-400"
    className="py-2"
    disabled={!validation.valid}
  >
    Save
  </NiceButton>
</div>
