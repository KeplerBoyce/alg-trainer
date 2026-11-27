<script lang="ts">
  import AlgButton from "$lib/components/AlgButton.svelte";
  import Modal from "$lib/components/Modal.svelte";
  import AlgInfoModal from "$lib/components/modals/AlgInfoModal.svelte";
  import CreateSetModal from "$lib/components/modals/CreateSetModal.svelte";
  import NiceButton from "$lib/components/NiceButton.svelte";
  import Arrow from '~icons/material-symbols/keyboard-arrow-down';
  import { DEFAULT_ALGSET_CONFIG, casesStr, allAlgsets, getAlgsetConfig, getInitialStickers } from "$lib/helpers";
  import { avgKnowledgeLevel, getAlgProgress, getKnowledgeScore } from "$lib/srs";
  import { algsetConfigs, algsets, knowledge, selectedAlgs } from "$lib/stores";
  import type { AlgSetConfigEntry } from "$lib/types";

  // A derived store here just to force reactivity
  let allSets = $derived(allAlgsets($algsets));

  let modalOpen: boolean = $state(false);
  let modalAlg: string = $state("");
  let modalSet: string = $state("");

  let createModalOpen: boolean = $state(false);

  const openAlg = (alg: string, set: string) => {
    modalOpen = true;
    modalAlg = alg;
    modalSet = set;
  }

  // Set of algset names that are minimized
  let setsMinimized: {
    [key: string]: boolean,
  } = $state((() => {
    const initialMinimized: {
      [key: string]: boolean,
    } = {};
    allSets.forEach(([set, _]) => {
      initialMinimized[set] = true;
    })
    return initialMinimized;
  })());
  // Set of subset names that are minimized for each subset
  let subsetsMinimized: {
    [key: string]: {
      [key: string]: boolean,
    },
  } = $state({});

  // Default info to fill in create set modal
  let defaultName: string = $state("");
  let defaultInfo: [
    string,
    string[],
  ][] = $state([["", [""]]]);
  let defaultConfig: AlgSetConfigEntry = $state({ ...DEFAULT_ALGSET_CONFIG });
  // True when an existing set is being edited
  let editingSet: boolean = $state(false);

  const editAlgset = (algset: string) => {
    const info: [string, string[]][] = [];
    Object.entries($algsets[algset]).forEach(([subset, algs]) => {
      info.push([subset, [...algs]]);
    });
    defaultInfo = info;
    defaultName = algset;
    defaultConfig = { ...getAlgsetConfig(algset, $algsetConfigs) };
    editingSet = true;
    createModalOpen = true;
  }

  const deleteAlgset = (algset: string) => {
    const next = { ...$algsets };
    delete next[algset];
    $algsets = next;

    if ($algsetConfigs[algset]) {
      const nextConfigs = { ...$algsetConfigs };
      delete nextConfigs[algset];
      $algsetConfigs = nextConfigs;
    }

    if ($selectedAlgs[algset]) {
      const nextSelected = { ...$selectedAlgs };
      delete nextSelected[algset];
      $selectedAlgs = nextSelected;
    }
  }

  const getCopyName = (baseName: string) => {
    const usedNames = new Set(allSets.map(([name]) => name));
    const candidate = `${baseName} (Copy)`;
    if (!usedNames.has(candidate)) {
      return candidate;
    }
    let idx = 2;
    while (usedNames.has(`${baseName} (Copy ${idx})`)) {
      idx += 1;
    }
    return `${baseName} (Copy ${idx})`;
  }
</script>

<div class="w-full max-w-3xl mx-auto flex flex-col gap-3">
  <div class="w-full flex flex-col items-center text-xs sm:text-sm">
    <p class="mb-1.5 font-bold">
      Legend for case knowledge levels
    </p>
    <div class="flex flex-wrap justify-center gap-2">
      <span class="px-2.5 py-1 bg-red-100 border border-black rounded-lg whitespace-nowrap">
        Never seen
      </span>
      <span class="px-2.5 py-1 bg-orange-100 border border-black rounded-lg whitespace-nowrap">
        1–19%
      </span>
      <span class="px-2.5 py-1 bg-amber-100 border border-black rounded-lg whitespace-nowrap">
        20–49%
      </span>
      <span class="px-2.5 py-1 bg-emerald-100 border border-black rounded-lg whitespace-nowrap">
        50–99%
      </span>
      <span class="px-2.5 py-1 bg-sky-100 border border-black rounded-lg whitespace-nowrap">
        Mastered
      </span>
    </div>
  </div>

  <div class="flex flex-col items-center divide-y divide-black rounded-lg w-full border border-black">
    {#each allSets as [set, subsets, defaultSet]}
      <div class="w-full p-1 pr-2">
        <div class="w-full flex items-center gap-2 min-w-0">
          <button
            onclick={() => {
              if (setsMinimized[set]) {
                setsMinimized = {
                  ...setsMinimized,
                  [set]: false,
                };
              } else {
                setsMinimized = {
                  ...setsMinimized,
                  [set]: true,
                };
              }
            }}
            class="flex items-center gap-1 flex-1 min-w-0 text-left px-2 py-1 rounded-lg transition hover:bg-gray-200 active:bg-gray-300"
            title={set}
          >
            <span class="text-lg sm:text-2xl {defaultSet ? "font-bold" : ""} truncate">
              {set}
            </span>
            <span class="text-sm sm:text-xl {defaultSet ? "font-bold" : ""} shrink-0 whitespace-nowrap">
              ({casesStr((() => {
                let count = 0;
                Object.values(subsets).forEach(subset => {
                  count += subset.length;
                });
                return count;
              })())})
            </span>
            <Arrow class={`shrink-0 transition ${setsMinimized[set] ? "" : "rotate-180"}`} />
            <span class="ml-auto pl-2 text-xs sm:text-sm italic shrink-0 whitespace-nowrap">
              {`${avgKnowledgeLevel(Object.values(subsets).flat(), $knowledge)}% learned`}
            </span>
          </button>

        <div class="flex items-center gap-1 shrink-0">
          <NiceButton
            handleClick={() => {
              const newName = getCopyName(set);
              const clonedSubsets = Object.fromEntries(
                Object.entries(subsets).map(([k, v]) => [k, [...v]]),
              );
              setsMinimized = { ...setsMinimized, [newName]: true };
              $algsets = {
                ...$algsets,
                [newName]: clonedSubsets,
              };
              $algsetConfigs = {
                ...$algsetConfigs,
                [newName]: { ...getAlgsetConfig(set, $algsetConfigs) },
              };
            }}
            className="px-2 py-1 text-xs sm:text-sm font-bold"
          >
            Copy
          </NiceButton>
          <NiceButton
            handleClick={() => {
              editAlgset(set);
            }}
            className="px-2 py-1 text-xs sm:text-sm font-bold"
            disabled={defaultSet}
          >
            Edit
          </NiceButton>
          <NiceButton
            handleClick={() => {
              deleteAlgset(set);
            }}
            className="px-2 py-1 text-xs sm:text-sm font-bold text-white"
            color="bg-red-500"
            hoverColor="hover:bg-red-600"
            activeColor="active:bg-red-700"
            disabled={defaultSet}
          >
            Delete
          </NiceButton>
        </div>
      </div>

      {#if !setsMinimized[set]}
        <div class="flex flex-col divide-y divide-black w-full mt-2 rounded-lg border border-black">
          {#each Object.entries(subsets) as [subset, algs]}
            <div class="p-2">
              <button
                onclick={() => {
                  if (subsetsMinimized[set]?.[subset]) {
                    subsetsMinimized = {
                      ...subsetsMinimized,
                      [set]: {
                        ...subsetsMinimized[set],
                        [subset]: false,
                      }
                    };
                  } else {
                    subsetsMinimized = {
                      ...subsetsMinimized,
                      [set]: {
                        ...subsetsMinimized[set],
                        [subset]: true,
                      }
                    };
                  }
                }}
                class="flex items-center gap-1 w-full min-w-0 text-left px-2 py-1 rounded-lg transition hover:bg-gray-200 active:bg-gray-300"
                title={subset}
              >
                <span class="text-base sm:text-xl font-bold truncate">
                  {subset}
                </span>
                <span class="text-sm sm:text-lg font-bold shrink-0 whitespace-nowrap">
                  ({casesStr(algs.length)})
                </span>
                <Arrow class={`shrink-0 transition ${subsetsMinimized[set]?.[subset] ? "" : "rotate-180"}`} />
                <span class="ml-auto pl-2 text-xs sm:text-sm italic shrink-0 whitespace-nowrap">
                  {`${avgKnowledgeLevel(algs, $knowledge)}% learned`}
                </span>
              </button>

              {#if !subsetsMinimized[set]?.[subset]}
                <div class="w-full flex flex-wrap gap-1 pt-1">
                  {#each algs as alg, i}
                    <AlgButton
                      {alg}
                      name={`${i + 1}.`}
                      initialStickers={getInitialStickers(getAlgsetConfig(set, $algsetConfigs).initialStickers)}
                      knowledgeLevel={getKnowledgeScore(getAlgProgress($knowledge, alg))}
                      callback={() => openAlg(alg, set)}
                    />
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}

  <div class="w-full p-2">
    <NiceButton
      handleClick={() => {
        defaultName = "";
        defaultInfo = [["", [""]]];
        defaultConfig = { ...DEFAULT_ALGSET_CONFIG };
        editingSet = false;
        createModalOpen = true;
      }}
      className="w-full px-3 py-2 font-bold"
    >
      Create New Algset
    </NiceButton>
  </div>
</div>
</div>

<Modal open={modalOpen} close={() => {modalOpen = false}}>
  <AlgInfoModal
    alg={modalAlg}
    netStyle={getAlgsetConfig(modalSet, $algsetConfigs).netStyle}
    initialStickers={getInitialStickers(getAlgsetConfig(modalSet, $algsetConfigs).initialStickers)}
  />
</Modal>

<Modal open={createModalOpen} close={() => {createModalOpen = false}}>
  <CreateSetModal
    open={createModalOpen}
    close={() => {createModalOpen = false}}
    {defaultName}
    {defaultInfo}
    {defaultConfig}
    editing={editingSet}
  />
</Modal>
