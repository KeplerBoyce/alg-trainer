<script lang="ts">
  import { casesStr, getAlgsetConfig, getInitialStickers, allAlgsets } from "$lib/helpers";
  import { getAlgProgress, getKnowledgeScore } from "$lib/srs";
  import { algsetConfigs, knowledge, algsets } from "$lib/stores";
  import { type SelectedAlgs } from "$lib/types";
  import Alg from "./Alg.svelte";
  import Arrow from "~icons/material-symbols/keyboard-arrow-down";

  let {
    selected,
    setSelected,
    className = "",
  }: {
    selected: SelectedAlgs;
    setSelected: (x: SelectedAlgs) => void;
    className?: string;
  } = $props();

  // A derived store here just to force reactivity
  let allSets = $derived(allAlgsets($algsets));

  // Set of algset names that are minimized
  let setsMinimized: {
    [key: string]: boolean;
  } = $state(
    (() => {
      const initialMinimized: {
        [key: string]: boolean;
      } = {};
      allSets.forEach(([set, _]) => {
        initialMinimized[set] = true;
      });
      return initialMinimized;
    })(),
  );
  // Set of subset names that are minimized for each subset
  let subsetsMinimized: {
    [key: string]: {
      [key: string]: boolean;
    };
  } = $state({});

  // Selection status per algset
  let setSelectionState = $derived.by(() => {
    const map: Record<string, { all: boolean; any: boolean }> = {};
    allSets.forEach(([set, subsets]) => {
      const algs = Object.values(subsets).flat();
      const selectedCount = algs.filter((a) => !!selected[set]?.[a]).length;
      map[set] = {
        all: algs.length > 0 && selectedCount === algs.length,
        any: selectedCount > 0,
      };
    });
    return map;
  });

  // Selection status per subset in each algset
  let subsetSelectionState = $derived.by(() => {
    const map: Record<
      string,
      Record<string, { all: boolean; any: boolean }>
    > = {};
    allSets.forEach(([set, subsets]) => {
      map[set] = {};
      Object.entries(subsets).forEach(([subset, algs]) => {
        const selectedCount = algs.filter((a) => !!selected[set]?.[a]).length;
        map[set][subset] = {
          all: algs.length > 0 && selectedCount === algs.length,
          any: selectedCount > 0,
        };
      });
    });
    return map;
  });

  const setAvgKnowledgeLevel = (set: string) => {
    let subsets: string[][] = [];
    // Find the proper subset by name
    for (let i = 0; i < allSets.length; i++) {
      if (allSets[i][0] === set) {
        subsets = Object.values(allSets[i][1]);
      }
    }
    // Find total knowledge level
    let totalKnowledge = 0;
    let numAlgs = 0;
    subsets.forEach((subset) => {
      subset.forEach((alg) => {
        numAlgs += 1;
        totalKnowledge += getKnowledgeScore(getAlgProgress($knowledge, alg));
      });
    });
    return (totalKnowledge / numAlgs).toFixed(1);
  };
</script>

<div
  class={`flex-col w-full max-w-[36rem] lg:flex-1 lg:max-w-[36rem] min-w-0 h-full divide-y divide-black overflow-y-auto border border-black rounded-lg ${className || "flex"}`}
>
  {#each allSets as [set, subsets]}
    <div class="p-2">
      <div class="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onclick={() => {
            setsMinimized = {
              ...setsMinimized,
              [set]: !setsMinimized[set],
            };
          }}
          class={`flex items-center gap-1 min-w-0 flex-1 text-left px-2 py-1 rounded-lg transition ${
            setSelectionState[set]?.any
              ? "bg-purple-100 hover:bg-purple-200 active:bg-purple-300"
              : "hover:bg-gray-200 active:bg-gray-300"
          }`}
          title={set}
        >
          <span class="text-base sm:text-lg font-bold truncate">
            {set}
          </span>
          <span
            class="text-sm sm:text-base font-bold shrink-0 whitespace-nowrap"
          >
            ({casesStr(
              (() => {
                let count = 0;
                Object.values(subsets).forEach((subset) => {
                  count += subset.length;
                });
                return count;
              })(),
            )})
          </span>
          <Arrow
            class={`shrink-0 transition ${setsMinimized[set] ? "" : "rotate-180"}`}
          />
        </button>
        <p class="shrink-0 text-xs sm:text-sm italic whitespace-nowrap">
          {`${setAvgKnowledgeLevel(set)}% learned`}
        </p>
        <div class="shrink-0 flex justify-end">
          <button
            onclick={() => {
              const selectAll = !setSelectionState[set]?.all;
              const nextSetSelected = { ...(selected[set] ?? {}) };
              Object.values(subsets).forEach((subset) => {
                subset.forEach((a) => {
                  nextSetSelected[a] = selectAll;
                });
              });
              setSelected({
                ...selected,
                [set]: nextSetSelected,
              });
            }}
            class={`border border-black whitespace-nowrap transition px-2 py-1 text-xs sm:text-sm rounded-lg ${
              setSelectionState[set]?.all
                ? "bg-purple-200 hover:bg-purple-300 active:bg-purple-400"
                : "bg-gray-200 hover:bg-gray-300 active:bg-gray-400"
            }
            `}
          >
            {setSelectionState[set]?.all ? "Deselect All" : "Select All"}
          </button>
        </div>
      </div>
      {#if !setsMinimized[set]}
        <div
          class="mt-2 flex flex-col divide-y divide-black rounded-lg border border-black"
        >
          {#each Object.entries(subsets) as [subset, algs]}
            <div class="p-1">
              <div class="flex items-center gap-2 min-w-0">
                <button
                  onclick={() => {
                    subsetsMinimized = {
                      ...subsetsMinimized,
                      [set]: {
                        ...subsetsMinimized[set],
                        [subset]: !subsetsMinimized[set]?.[subset],
                      },
                    };
                  }}
                  class={`flex items-center gap-1 min-w-0 flex-1 text-left px-2 py-1 rounded-lg transition ${
                    subsetSelectionState[set]?.[subset]?.any
                      ? "bg-purple-100 hover:bg-purple-200 active:bg-purple-300"
                      : "hover:bg-gray-200 active:bg-gray-300"
                  }`}
                  title={subset}
                >
                  <span class="font-bold text-sm sm:text-base truncate">
                    {subset}
                  </span>
                  <span
                    class="font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap"
                  >
                    ({casesStr(algs.length)})
                  </span>
                  <Arrow
                    class={`shrink-0 transition ${subsetsMinimized[set]?.[subset] ? "" : "rotate-180"}`}
                  />
                </button>
                <button
                  onclick={() => {
                    const selectAll = !subsetSelectionState[set]?.[subset]?.all;
                    const nextSetSelected = { ...(selected[set] ?? {}) };
                    algs.forEach((a) => {
                      nextSetSelected[a] = selectAll;
                    });
                    setSelected({
                      ...selected,
                      [set]: nextSetSelected,
                    });
                  }}
                  class={`shrink-0 border border-black whitespace-nowrap transition px-2 py-1 text-xs sm:text-sm rounded-lg ${
                    subsetSelectionState[set]?.[subset]?.all
                      ? "bg-purple-200 hover:bg-purple-300 active:bg-purple-400"
                      : "bg-gray-200 hover:bg-gray-300 active:bg-gray-400"
                  }
                  `}
                >
                  {subsetSelectionState[set]?.[subset]?.all
                    ? "Deselect All"
                    : "Select All"}
                </button>
              </div>

              {#if !subsetsMinimized[set]?.[subset]}
                <div class="flex flex-wrap gap-0.5 pt-1">
                  {#each algs as a}
                    <button
                      onclick={() => {
                        setSelected({
                          ...selected,
                          [set]: {
                            ...(selected[set] ?? {}),
                            [a]: !selected[set]?.[a],
                          },
                        });
                      }}
                      class={`w-min p-2 rounded-lg transition ${
                        selected[set]?.[a]
                          ? "bg-green-200 hover:bg-green-300 active:bg-green-400"
                          : "hover:bg-gray-200 active:bg-gray-300"
                      }`}
                    >
                      <Alg
                        alg={a}
                        netStyle="LL"
                        hideSolution
                        small
                        initialStickers={getInitialStickers(getAlgsetConfig(set, $algsetConfigs).initialStickers)}
                      />
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
  <div></div>
</div>
