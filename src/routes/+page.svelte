<script lang="ts">
  import Alg from "$lib/components/Alg.svelte";
  import AlgSelector from "$lib/components/AlgSelector.svelte";
  import NiceButton from "$lib/components/NiceButton.svelte";
  import { allAlgsets, getAlgsetConfig, getInitialStickers, reverseMoveString, adjustYRotation, randomAlgScramble } from "$lib/helpers";
  import { canonicalAlgKey, formatInterval, getAlgProgress, getKnowledgeScore, isAlgDue, reviewAlg, selectNextAlg } from "$lib/srs";
  import { algsetConfigs, algsets, knowledge, selectedAlgs } from "$lib/stores";
  import { type AlgProgress, type Rating, type SelectedAlgs } from "$lib/types";

  type UndoEntry = {
    key: string,
    prevProgress: AlgProgress | undefined,
    alg: string,
    set: string,
    scramble: string,
    auf: string,
    prevRecentKeys: string[],
    prevReviewNow: number,
    prevTieBreaker: number,
    prevShowSolution: boolean,
  };

  let showSolution = $state(false);
  let mobileTab: "trainer" | "selector" = $state("trainer");
  let lastReview: UndoEntry | null = $state(null);
  let restoredCase: { alg: string; set: string; scramble: string; auf: string } | null = $state(null);
  const setSelected = (x: SelectedAlgs) => {
    $selectedAlgs = x;
  }

  // Recent canonical algorithm keys to avoid repeating the same weak cases back-to-back
  let recentKeys: string[] = $state([]);
  let reviewNow: number = $state(Date.now());
  let tieBreaker: number = $state(Math.random());

  // Lookup of currently valid algorithms per set so deleted/edited sets never leave ghost cases
  let validAlgsBySet = $derived.by(() => {
    const map: Record<string, Set<string>> = {};
    allAlgsets($algsets).forEach(([setName, subsets]) => {
      map[setName] = new Set(Object.values(subsets).flat());
    });
    return map;
  });

  // Tuples of alg, algset
  let selectedArr: [string, string][] = $derived.by(() => {
    const arr: [string, string][] = [];
    Object.entries($selectedAlgs).forEach(([setName, algs]) => {
      const validSet = validAlgsBySet[setName];
      if (!validSet) {
        return;
      }
      Object.entries(algs).forEach(([a, isSelected]) => {
        if (isSelected && validSet.has(a)) {
          arr.push([a, setName]);
        }
      });
    });
    return arr;
  });

  let [alg, set]: [string, string] = $derived.by(() => {
    if (
      restoredCase &&
      selectedArr.some(([a, s]) => a === restoredCase!.alg && s === restoredCase!.set)
    ) {
      return [restoredCase.alg, restoredCase.set];
    }
    return selectNextAlg(selectedArr, $knowledge, recentKeys, reviewNow, tieBreaker);
  });

  let currentProgress = $derived.by(() => {
    if (!alg) {
      return null;
    }
    return getAlgProgress($knowledge, alg);
  });

  let nextIntervals = $derived.by(() => {
    if (!currentProgress) {
      return null;
    }
    return {
      1: formatInterval(reviewAlg(currentProgress, 1, reviewNow).interval),
      2: formatInterval(reviewAlg(currentProgress, 2, reviewNow).interval),
      3: formatInterval(reviewAlg(currentProgress, 3, reviewNow).interval),
      4: formatInterval(reviewAlg(currentProgress, 4, reviewNow).interval),
    };
  });

  let dueCount = $derived.by(() => {
    return selectedArr.filter(([a]) => isAlgDue(getAlgProgress($knowledge, a), reviewNow)).length;
  });

  let currentConfig = $derived(getAlgsetConfig(set, $algsetConfigs));

  let [scramble, auf]: [string, string] = $derived.by(() => {
    // Ensure that we aren't doing a funny AUF if no alg is selected
    if (alg === "") {
      return ["", ""];
    }
    if (restoredCase && alg === restoredCase.alg && set === restoredCase.set) {
      return [restoredCase.scramble, restoredCase.auf];
    }
    return randomAlgScramble(alg, 2, currentConfig.randomization);
  });

  const isEditableTarget = (target: EventTarget | null) => {
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    );
  }

  const handleKeydown = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target)) {
      return;
    }
    if (event.key === ' ') {
      // Prevent focused buttons from toggling and stop page scrolling
      event.preventDefault();
      if (!event.repeat) {
        showSolution = true;
      }
      return;
    }
    // Prevent repetition when user is holding down keys
    if (event.repeat) {
      return;
    }
    if (event.key === '1') {
      updateAndNext(1);
    } else if (event.key === '2') {
      updateAndNext(2);
    } else if (event.key === '3') {
      updateAndNext(3);
    } else if (event.key === '4') {
      updateAndNext(4);
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      undoLast();
    }
  }

  const handleKeyup = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target)) {
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
    }
  }

  const updateAndNext = (difficulty: Rating) => {
    if (!alg || !selectedArr.length) {
      return;
    }
    const now = Date.now();
    const key = canonicalAlgKey(alg);
    const existing = $knowledge[key];
    lastReview = {
      key,
      prevProgress: existing ? { ...existing } : undefined,
      alg,
      set,
      scramble,
      auf,
      prevRecentKeys: [...recentKeys],
      prevReviewNow: reviewNow,
      prevTieBreaker: tieBreaker,
      prevShowSolution: showSolution,
    };
    restoredCase = null;
    $knowledge[key] = reviewAlg(getAlgProgress($knowledge, alg), difficulty, now);
    recentKeys = [...recentKeys.slice(-9), key];
    reviewNow = now;
    tieBreaker = Math.random();
    showSolution = false;
  }

  const undoLast = () => {
    if (!lastReview) {
      return;
    }
    const prev = lastReview;
    lastReview = null;

    const nextKnowledge = { ...$knowledge };
    if (prev.prevProgress === undefined) {
      delete nextKnowledge[prev.key];
    } else {
      nextKnowledge[prev.key] = prev.prevProgress;
    }
    $knowledge = nextKnowledge;

    recentKeys = prev.prevRecentKeys;
    reviewNow = prev.prevReviewNow;
    tieBreaker = prev.prevTieBreaker;
    showSolution = prev.prevShowSolution;
    restoredCase = {
      alg: prev.alg,
      set: prev.set,
      scramble: prev.scramble,
      auf: prev.auf,
    };
  }

  const selectionKnowledgeLevel = () => {
    let totalKnowledge = 0;
    let numAlgs = 0;
    selectedArr.forEach(([a]) => {
      totalKnowledge += getKnowledgeScore(getAlgProgress($knowledge, a), reviewNow);
      numAlgs += 1;
    });
    return (totalKnowledge / numAlgs).toFixed(1);
  }

  const currentCaseStatus = () => {
    if (!currentProgress || currentProgress.lastReview === 0) {
      return "New";
    }
    if (currentProgress.due <= reviewNow) {
      return "Due";
    }
    const daysLeft = (currentProgress.due - reviewNow) / (24 * 60 * 60 * 1000);
    return `Next in ${formatInterval(daysLeft)}`;
  }
</script>

<div class="w-full h-full flex flex-col lg:flex-row justify-start lg:justify-center items-center lg:items-stretch gap-3 lg:gap-4">
  <div class="w-full max-w-[36rem] flex lg:hidden rounded-lg border border-black overflow-hidden shrink-0">
    <button
      onclick={() => {
        mobileTab = "trainer";
      }}
      class={`flex-1 py-2 px-3 font-bold text-sm transition ${
        mobileTab === "trainer"
          ? "bg-purple-200"
          : "bg-gray-100 hover:bg-gray-200"
      }`}
    >
      Trainer
    </button>
    <button
      onclick={() => {
        mobileTab = "selector";
      }}
      class={`flex-1 py-2 px-3 font-bold text-sm border-l border-black transition ${
        mobileTab === "selector"
          ? "bg-purple-200"
          : "bg-gray-100 hover:bg-gray-200"
      }`}
    >
      Select Algorithms
    </button>
  </div>

  <div
    class={`w-full max-w-[36rem] lg:w-[34rem] xl:w-[36rem] lg:shrink-0 flex-1 lg:flex-none min-h-0 flex-col justify-between items-center divide-y divide-black rounded-lg border border-black ${
      mobileTab === "trainer" ? "flex" : "hidden lg:flex"
    }`}
  >
    <div class="w-full flex items-center justify-between gap-2 p-2 shrink-0">
      <p class="text-base sm:text-lg font-bold truncate">
        {selectedArr.length} cases selected{selectedArr.length > 0 && dueCount > 0 ? ` (${dueCount} due)` : ""}
      </p>
      <NiceButton
        handleClick={undoLast}
        disabled={!lastReview}
        className="px-2.5 py-1 text-xs sm:text-sm font-bold shrink-0"
      >
        Undo (Backspace)
      </NiceButton>
    </div>
    <div class="flex flex-col w-full p-2 text-sm sm:text-base shrink-0">
      <div class="flex gap-2 min-w-0">
        <p class="font-bold shrink-0">
          From set:
        </p>
        {#if selectedArr.length === 0}
          <p>
            N/A
          </p>
        {:else}
          <p class="truncate" title={set}>
            {set}
          </p>
        {/if}
      </div>
      <div class="flex gap-2 min-w-0">
        <p class="font-bold shrink-0">
          Case knowledge level:
        </p>
        {#if selectedArr.length === 0}
          <p>
            N/A
          </p>
        {:else}
          <p class="truncate">
            {getKnowledgeScore(currentProgress ?? undefined, reviewNow)}/100 ({currentCaseStatus()})
          </p>
        {/if}
      </div>
      <div class="flex gap-2 min-w-0">
        <p class="font-bold shrink-0">
          Selection knowledge level:
        </p>
        {#if selectedArr.length === 0}
          <p>
            N/A
          </p>
        {:else}
          <p>
            {selectionKnowledgeLevel()}/100
          </p>
        {/if}
      </div>
    </div>
    <div class="w-full grow min-h-0 flex flex-col justify-center items-center gap-4 sm:gap-6 p-3 overflow-y-auto">
      <div class="min-h-[2.5rem] flex items-end justify-center w-full">
        {#if selectedArr.length}
          <p class="text-center break-words text-sm sm:text-base px-2">
            {scramble}
          </p>
        {/if}
      </div>
      <Alg
        alg={reverseMoveString(scramble)}
        netStyle={currentConfig.netStyle}
        initialStickers={getInitialStickers(currentConfig.initialStickers)}
        hideSolution
      />
      <div class="min-h-[2.75rem] flex items-start justify-center w-full">
        {#if selectedArr.length && !showSolution}
          <NiceButton
            handleClick={() => {
              showSolution = true;
            }}
            className="px-4 py-2 text-sm sm:text-base"
          >
            Reveal solution (Spacebar)
          </NiceButton>
        {:else}
          <p class="text-center break-words text-sm sm:text-base px-2">
            {adjustYRotation(alg, auf)}
          </p>
        {/if}
      </div>
    </div>

    <div class="w-full grid grid-cols-2 sm:grid-cols-4 gap-2 p-2 shrink-0">
      <NiceButton
        handleClick={() => updateAndNext(1)}
        color="bg-red-100"
        hoverColor="hover:bg-red-200"
        activeColor="active:bg-red-300"
        disabled={selectedArr.length === 0}
        className="px-2 py-1.5 flex flex-col items-center justify-center leading-tight text-sm"
      >
        <span>Didn't know (1)</span>
        <span class="text-xs opacity-70">{nextIntervals ? nextIntervals[1] : "\u00A0"}</span>
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(2)}
        color="bg-amber-100"
        hoverColor="hover:bg-amber-200"
        activeColor="active:bg-amber-300"
        disabled={selectedArr.length === 0}
        className="px-2 py-1.5 flex flex-col items-center justify-center leading-tight text-sm"
      >
        <span>Hard (2)</span>
        <span class="text-xs opacity-70">{nextIntervals ? nextIntervals[2] : "\u00A0"}</span>
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(3)}
        color="bg-emerald-100"
        hoverColor="hover:bg-emerald-200"
        activeColor="active:bg-emerald-300"
        disabled={selectedArr.length === 0}
        className="px-2 py-1.5 flex flex-col items-center justify-center leading-tight text-sm"
      >
        <span>Good (3)</span>
        <span class="text-xs opacity-70">{nextIntervals ? nextIntervals[3] : "\u00A0"}</span>
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(4)}
        color="bg-indigo-100"
        hoverColor="hover:bg-indigo-200"
        activeColor="active:bg-indigo-300"
        disabled={selectedArr.length === 0}
        className="px-2 py-1.5 flex flex-col items-center justify-center leading-tight text-sm"
      >
        <span>Easy (4)</span>
        <span class="text-xs opacity-70">{nextIntervals ? nextIntervals[4] : "\u00A0"}</span>
      </NiceButton>
    </div>
  </div>
  <AlgSelector
    selected={$selectedAlgs}
    {setSelected}
    className={mobileTab === "selector" ? "flex flex-1 min-h-0" : "hidden lg:flex"}
  />
</div>

<svelte:window on:keydown={handleKeydown} on:keyup={handleKeyup} />
