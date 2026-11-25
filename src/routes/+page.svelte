<script lang="ts">
  import ALGS_CONFIG from "$lib/algs_config.json";
  import Alg from "$lib/components/Alg.svelte";
  import AlgSelector from "$lib/components/AlgSelector.svelte";
  import NiceButton from "$lib/components/NiceButton.svelte";
  import { getInitialStickers, reverseMoveString, adjustYRotation, randomAlgScramble } from "$lib/helpers";
  import { canonicalAlgKey, formatInterval, getAlgProgress, getKnowledgeScore, isAlgDue, reviewAlg, selectNextAlg } from "$lib/srs";
  import { knowledge } from "$lib/stores";
  import { type AlgSetConfig, type Rating } from "$lib/types";

  let showSolution = $state(false);
  // Key is alg, value is tuple of (selected, algset)
  let selected: {
    [key: string]: [boolean, string],
  } = $state({});
  const setSelected = (x: {
    [key: string]: [boolean, string],
  }) => {
    selected = x;
  }

  // Recent canonical algorithm keys to avoid repeating the same weak cases back-to-back
  let recentKeys: string[] = $state([]);
  let reviewNow: number = $state(Date.now());
  let tieBreaker: number = $state(Math.random());

  // Tuples of alg, algset
  let selectedArr: [string, string][] = $derived.by(() => {
    const arr: [string, string][] = [];
    Object.keys(selected).forEach((a) => {
      if (selected[a]?.[0]) {
        arr.push([a, selected[a][1]]);
      }
    });
    return arr;
  });

  let [alg, set]: [string, string] = $derived.by(() => {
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

  let [scramble, auf]: [string, string] = $derived.by(() => {
    // Ensure that we aren't doing a funny AUF if no alg is selected
    if (alg === "") {
      return ["", ""];
    }
    return randomAlgScramble(alg, 2, (ALGS_CONFIG as AlgSetConfig)[set]?.randomization ?? "AUF");
  });

  const handleKeydown = (event: KeyboardEvent) => {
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
    }
  }

  const handleKeyup = (event: KeyboardEvent) => {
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
    $knowledge[key] = reviewAlg(getAlgProgress($knowledge, alg), difficulty, now);
    recentKeys = [...recentKeys.slice(-9), key];
    reviewNow = now;
    tieBreaker = Math.random();
    showSolution = false;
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

<div class="w-full h-full flex justify-center gap-4">
  <div class="w-min flex flex-col justify-center items-center divide-y divide-black rounded-lg border border-black">
    <p class="text-lg font-bold p-2">
      {selectedArr.length} cases selected{#if selectedArr.length > 0 && dueCount > 0} ({dueCount} due){/if}
    </p>
    <div class="flex flex-col w-full p-2">
      <div class="flex gap-2">
        <p class="font-bold">
          From set:
        </p>
        {#if selectedArr.length === 0}
          <p>
            N/A
          </p>
        {:else}
          <p>
            {set}
          </p>
        {/if}
      </div>
      <div class="flex gap-2">
        <p class="font-bold">
          Case knowledge level:
        </p>
        {#if selectedArr.length === 0}
          <p>
            N/A
          </p>
        {:else}
          <p>
            {getKnowledgeScore(currentProgress ?? undefined, reviewNow)}/100 ({currentCaseStatus()})
          </p>
        {/if}
      </div>
      <div class="flex gap-2">
        <p class="font-bold">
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
    <div class="w-full grow flex flex-col justify-center items-center gap-6 p-2">
      <div class="h-full flex items-end">
        {#if selectedArr.length}
          <p>
            {scramble}
          </p>
        {/if}
      </div>
      <Alg
        alg={reverseMoveString(scramble)}
        netStyle={(ALGS_CONFIG as AlgSetConfig)[set]?.netStyle ?? "LL"}
        initialStickers={getInitialStickers((ALGS_CONFIG as AlgSetConfig)[set]?.initialStickers)}
        hideSolution
      />
      <div class="h-full">
        {#if selectedArr.length && !showSolution}
          <button
            onclick={() => {
              showSolution = true;
            }}
            class="transition bg-gray-200 hover:bg-sky-200 active:bg-sky-300 rounded-lg px-4 py-2 w-min whitespace-nowrap"
          >
            Reveal solution (Spacebar)
          </button>
        {:else}
          <p>
            {adjustYRotation(alg, auf)}
          </p>
        {/if}
      </div>
</div>

    <div class="w-full flex gap-2 p-2">
      <NiceButton
        handleClick={() => updateAndNext(1)}
        color="bg-gray-200"
        hoverColor="hover:bg-red-200"
        activeColor="active:bg-red-300"
        disabled={selectedArr.length === 0}
        className="p-2"
      >
        Didn't know (1){#if nextIntervals} <span class="text-xs opacity-70">({nextIntervals[1]})</span>{/if}
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(2)}
        color="bg-gray-200"
        hoverColor="hover:bg-amber-200"
        activeColor="active:bg-amber-300"
        disabled={selectedArr.length === 0}
        className="p-2"
      >
        Hard (2){#if nextIntervals} <span class="text-xs opacity-70">({nextIntervals[2]})</span>{/if}
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(3)}
        color="bg-gray-200"
        hoverColor="hover:bg-emerald-200"
        activeColor="active:bg-emerald-300"
        disabled={selectedArr.length === 0}
        className="p-2"
      >
        Good (3){#if nextIntervals} <span class="text-xs opacity-70">({nextIntervals[3]})</span>{/if}
      </NiceButton>
      <NiceButton
        handleClick={() => updateAndNext(4)}
        color="bg-gray-200"
        hoverColor="hover:bg-indigo-200"
        activeColor="active:bg-indigo-300"
        disabled={selectedArr.length === 0}
        className="p-2"
      >
        Easy (4){#if nextIntervals} <span class="text-xs opacity-70">({nextIntervals[4]})</span>{/if}
      </NiceButton>
    </div>
  </div>
  <AlgSelector {selected} {setSelected} />
</div>

<svelte:window on:keydown={handleKeydown} on:keyup={handleKeyup} />
