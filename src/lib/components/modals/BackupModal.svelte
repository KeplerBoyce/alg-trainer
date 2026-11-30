<script lang="ts">
  import NiceButton from "$lib/components/NiceButton.svelte";
  import { createBackup, mergeBackups, parseBackup } from "$lib/backup";
  import { algsetConfigs, algsets, knowledge, selectedAlgs } from "$lib/stores";

  let {
    open,
  }: {
    open: boolean,
  } = $props();

  let importMode: "merge" | "replace" = $state("merge");
  let pasteText: string = $state("");
  let statusMessage: string = $state("");
  let errorMessage: string = $state("");
  let copied: boolean = $state(false);
  let fileInput: HTMLInputElement | null = $state(null);

  let trackedCount = $derived(Object.keys($knowledge).length);
  let customSetCount = $derived(Object.keys($algsets).length);

  $effect(() => {
    if (open) {
      statusMessage = "";
      errorMessage = "";
      copied = false;
      pasteText = "";
      if (fileInput) {
        fileInput.value = "";
      }
    }
  });

  const buildBackupJson = () => {
    const backup = createBackup({
      knowledge: $knowledge,
      algsets: $algsets,
      algsetConfigs: $algsetConfigs,
      selectedAlgs: $selectedAlgs,
    });
    return JSON.stringify(backup, null, 2);
  };

  const handleDownload = () => {
    const json = buildBackupJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = url;
    link.download = `speedcubetrainer-backup-${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    errorMessage = "";
    statusMessage = `Exported ${trackedCount} tracked algorithm${trackedCount === 1 ? "" : "s"} and ${customSetCount} custom algset${customSetCount === 1 ? "" : "s"}.`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildBackupJson());
      copied = true;
      errorMessage = "";
      statusMessage = "Copied backup JSON to clipboard.";
      setTimeout(() => {
        copied = false;
      }, 2000);
    } catch {
      errorMessage = "Could not copy to clipboard. Use Download JSON instead.";
    }
  };

  const applyImport = (rawText: string) => {
    errorMessage = "";
    statusMessage = "";

    const result = parseBackup(rawText);
    if (!result.ok) {
      errorMessage = result.error;
      return;
    }

    const incoming = result.data;
    const next =
      importMode === "merge"
        ? mergeBackups(
            {
              knowledge: $knowledge,
              algsets: $algsets,
              algsetConfigs: $algsetConfigs,
              selectedAlgs: $selectedAlgs,
            },
            incoming,
          )
        : {
            knowledge: incoming.knowledge,
            algsets: incoming.algsets,
            algsetConfigs: incoming.algsetConfigs,
            selectedAlgs: incoming.selectedAlgs,
          };

    $knowledge = next.knowledge;
    $algsets = next.algsets;
    $algsetConfigs = next.algsetConfigs;
    $selectedAlgs = next.selectedAlgs;

    const importedAlgs = Object.keys(incoming.knowledge).length;
    const importedSets = Object.keys(incoming.algsets).length;
    const verb = importMode === "merge" ? "Merged" : "Replaced with";
    statusMessage = `${verb} ${importedAlgs} tracked algorithm${importedAlgs === 1 ? "" : "s"} and ${importedSets} custom algset${importedSets === 1 ? "" : "s"}.`;
    pasteText = "";
  };

  const handleFileChange = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      applyImport(text);
    } catch {
      errorMessage = "Failed to read the selected file.";
    } finally {
      input.value = "";
    }
  };
</script>

<div class="max-h-[85dvh] overflow-y-auto border border-black bg-white p-4 sm:p-6 rounded-xl flex flex-col gap-4 w-[30rem] max-w-[92vw]">
  <div>
    <h1 class="font-bold text-2xl text-center">
      Import / Export Data
    </h1>
    <p class="text-xs sm:text-sm text-gray-600 text-center mt-1">
      Currently saved: {trackedCount} tracked algorithm{trackedCount === 1 ? "" : "s"}, {customSetCount} custom algset{customSetCount === 1 ? "" : "s"}
    </p>
  </div>

  <div class="flex flex-col gap-2 rounded-lg border border-black p-3">
    <h2 class="font-bold text-base">
      Export
    </h2>
    <p class="text-xs sm:text-sm text-gray-700">
      Save your learning progress, custom algsets, configs, and current selection as a JSON file to transfer to another device.
    </p>
    <div class="flex flex-wrap gap-2">
      <NiceButton
        handleClick={handleDownload}
        color="bg-sky-100"
        hoverColor="hover:bg-sky-200"
        activeColor="active:bg-sky-300"
        className="flex-1 px-3 py-1.5 text-sm font-bold"
      >
        Download JSON
      </NiceButton>
      <NiceButton
        handleClick={handleCopy}
        className="flex-1 px-3 py-1.5 text-sm font-bold"
      >
        {copied ? "Copied!" : "Copy JSON"}
      </NiceButton>
    </div>
  </div>

  <div class="flex flex-col gap-2 rounded-lg border border-black p-3">
    <h2 class="font-bold text-base">
      Import
    </h2>
    <div class="flex items-center gap-4 text-xs sm:text-sm">
      <label class="flex items-center gap-1.5 cursor-pointer">
        <input
          type="radio"
          name="import-mode"
          value="merge"
          bind:group={importMode}
        />
        <span><strong>Merge</strong> (keep newer progress)</span>
      </label>
      <label class="flex items-center gap-1.5 cursor-pointer">
        <input
          type="radio"
          name="import-mode"
          value="replace"
          bind:group={importMode}
        />
        <span><strong>Replace</strong> all local data</span>
      </label>
    </div>

    <input
      bind:this={fileInput}
      type="file"
      accept=".json,application/json"
      onchange={handleFileChange}
      class="hidden"
    />
    <NiceButton
      handleClick={() => fileInput?.click()}
      color="bg-emerald-100"
      hoverColor="hover:bg-emerald-200"
      activeColor="active:bg-emerald-300"
      className="w-full px-3 py-1.5 text-sm font-bold"
    >
      Choose JSON File to Import
    </NiceButton>

    <div class="flex flex-col gap-1.5 mt-1">
      <p class="text-xs text-gray-600">
        Or paste backup JSON directly:
      </p>
      <textarea
        bind:value={pasteText}
        rows="4"
        placeholder={'{"version": 1, "knowledge": {...}, "algsets": {...}}'}
        class="w-full p-2 text-xs font-mono rounded-lg border border-black resize-y"
      ></textarea>
      <NiceButton
        handleClick={() => applyImport(pasteText)}
        disabled={!pasteText.trim()}
        className="w-full px-3 py-1.5 text-sm font-bold"
      >
        Import Pasted JSON
      </NiceButton>
    </div>
  </div>

  {#if errorMessage}
    <div class="rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-xs sm:text-sm text-red-700">
      {errorMessage}
    </div>
  {/if}

  {#if statusMessage}
    <div class="rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-2 text-xs sm:text-sm text-emerald-800">
      {statusMessage}
    </div>
  {/if}
</div>

