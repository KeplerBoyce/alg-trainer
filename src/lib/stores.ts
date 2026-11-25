import { localStorageStore } from "./localStorageStore";
import { migrateKnowledgeMap } from "./srs";
import type { KnowledgeMap } from "./types";

// Maps from algset (string) to object mapping alg (string) to SM-2 progress
export const knowledge = localStorageStore<KnowledgeMap>("knowledge", {}, migrateKnowledgeMap);

// User-created algsets, algset name maps to object in which subset name maps to alg list
export const algsets = localStorageStore<{
    [key: string]: {
        [key: string]: string[],
    },
}>("algsets", {});
