<script lang="ts">
  import Modal from "./Modal.svelte";
  import BackupModal from "./modals/BackupModal.svelte";
  import NiceLink from "./NiceLink.svelte";

  let backupModalOpen = $state(false);
</script>

<div class="fixed top-0 left-0 z-50 w-full flex flex-wrap sm:flex-nowrap gap-x-4 gap-y-1 justify-center bg-white/70 backdrop-blur-lg items-center px-4 py-3 sm:py-4 h-min border-b border-black">
  <a href="/" class="shrink-0">
    <p class="text-xl sm:text-3xl font-bold sm:mr-6">
      speedcubetrainer
    </p>
  </a>
  <div class="flex flex-wrap justify-center gap-3 sm:gap-4 text-sm sm:text-base sm:pt-1.5">
    <NiceLink href="/">
      Trainer
    </NiceLink>
    <NiceLink href="/algsets">
      Algsets
    </NiceLink>
    <NiceLink href="/about">
      About/Help
    </NiceLink>
    <button
      onclick={() => {
        backupModalOpen = true;
      }}
      class="transition text-blue-500 hover:text-blue-400 underline"
    >
      Import/Export
    </button>
  </div>
</div>

<Modal open={backupModalOpen} close={() => { backupModalOpen = false; }}>
  <BackupModal open={backupModalOpen} />
</Modal>
