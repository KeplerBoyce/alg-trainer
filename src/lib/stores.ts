import { localStorageStore } from "./localStorageStore";
import type { AlgSetConfig, KnowledgeMap } from "./types";

// Maps from canonical algorithm string to SM-2 progress (shared across algsets)
export const knowledge = localStorageStore<KnowledgeMap>("knowledge", {});

// User-created algsets, algset name maps to object in which subset name maps to alg list
export const algsets = localStorageStore<{
    [key: string]: {
        [key: string]: string[],
    },
}>("algsets", {});

// User-created algset configs (netStyle, randomization, initialStickers)
export const algsetConfigs = localStorageStore<AlgSetConfig>("algsetConfigs", {});
