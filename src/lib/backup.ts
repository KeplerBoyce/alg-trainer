import ALGS from "./algs.json";
import { algIsValid } from "./helpers";
import { canonicalAlgKey } from "./srs";
import type {
    AlgProgress,
    AlgSetConfig,
    AlgSetConfigEntry,
    InitialStickerType,
    KnowledgeMap,
    NetStyle,
    Randomization,
    SelectedAlgs,
} from "./types";

export type UserAlgsets = {
    [set: string]: {
        [subset: string]: string[],
    },
};

export type BackupPayload = {
    knowledge: KnowledgeMap,
    algsets: UserAlgsets,
    algsetConfigs: AlgSetConfig,
    selectedAlgs: SelectedAlgs,
};

export type BackupFile = BackupPayload & {
    version: 1,
    exportedAt: string,
};

const BUILTIN_SET_NAMES = new Set(Object.keys(ALGS));
const VALID_NET_STYLES = new Set<NetStyle>(["FULL", "LL", "ROUX"]);
const VALID_RANDOMIZATIONS = new Set<Randomization>(["AUF", "EPLL", "PLL"]);
const VALID_INITIAL_STICKERS = new Set<InitialStickerType>(["DEFAULT", "LL", "COLL", "CMLL", "OLL"]);

const isPlainObject = (val: unknown): val is Record<string, unknown> => {
    return typeof val === "object" && val !== null && !Array.isArray(val);
};

const isFiniteNumber = (val: unknown): val is number => {
    return typeof val === "number" && Number.isFinite(val);
};

const parseAlgProgress = (val: unknown): AlgProgress | null => {
    if (!isPlainObject(val)) {
        return null;
    }
    const { reps, interval, easeFactor, lapses, lastReview, due } = val;
    if (
        !isFiniteNumber(reps) ||
        !isFiniteNumber(interval) ||
        !isFiniteNumber(easeFactor) ||
        !isFiniteNumber(lapses) ||
        !isFiniteNumber(lastReview) ||
        !isFiniteNumber(due)
    ) {
        return null;
    }
    return {
        reps: Math.max(0, Math.round(reps)),
        interval: Math.max(0, interval),
        easeFactor: Math.max(1.3, easeFactor),
        lapses: Math.max(0, Math.round(lapses)),
        lastReview: Math.max(0, lastReview),
        due: Math.max(0, due),
    };
};

const parseConfigEntry = (val: unknown): AlgSetConfigEntry | null => {
    if (!isPlainObject(val)) {
        return null;
    }
    const { netStyle, randomization, initialStickers } = val;
    if (
        typeof netStyle !== "string" || !VALID_NET_STYLES.has(netStyle as NetStyle) ||
        typeof randomization !== "string" || !VALID_RANDOMIZATIONS.has(randomization as Randomization) ||
        typeof initialStickers !== "string" || !VALID_INITIAL_STICKERS.has(initialStickers as InitialStickerType)
    ) {
        return null;
    }
    return {
        netStyle: netStyle as NetStyle,
        randomization: randomization as Randomization,
        initialStickers: initialStickers as InitialStickerType,
    };
};

export const createBackup = (payload: BackupPayload): BackupFile => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    knowledge: payload.knowledge,
    algsets: payload.algsets,
    algsetConfigs: payload.algsetConfigs,
    selectedAlgs: payload.selectedAlgs,
});

export const parseBackup = (
    rawText: string,
): { ok: true; data: BackupFile } | { ok: false; error: string } => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        return { ok: false, error: "Invalid JSON syntax." };
    }

    if (!isPlainObject(parsed)) {
        return { ok: false, error: "Backup file must contain a JSON object." };
    }

    if (parsed.version !== undefined && parsed.version !== 1) {
        return { ok: false, error: `Unsupported backup version: ${String(parsed.version)}.` };
    }

    if (
        parsed.knowledge === undefined &&
        parsed.algsets === undefined &&
        parsed.algsetConfigs === undefined &&
        parsed.selectedAlgs === undefined
    ) {
        return {
            ok: false,
            error: "Backup JSON does not contain any recognized fields (knowledge, algsets, algsetConfigs, selectedAlgs).",
        };
    }

    // Parse knowledge
    const knowledge: KnowledgeMap = {};
    if (parsed.knowledge !== undefined) {
        if (!isPlainObject(parsed.knowledge)) {
            return { ok: false, error: 'Field "knowledge" must be an object.' };
        }
        for (const [algKey, rawProgress] of Object.entries(parsed.knowledge)) {
            const key = canonicalAlgKey(algKey);
            if (!key) {
                continue;
            }
            const progress = parseAlgProgress(rawProgress);
            if (!progress) {
                return { ok: false, error: `Invalid progress entry for algorithm "${algKey}".` };
            }
            knowledge[key] = progress;
        }
    }

    // Parse custom algsets
    const algsets: UserAlgsets = {};
    if (parsed.algsets !== undefined) {
        if (!isPlainObject(parsed.algsets)) {
            return { ok: false, error: 'Field "algsets" must be an object.' };
        }
        for (const [rawSetName, rawSubsets] of Object.entries(parsed.algsets)) {
            const setName = rawSetName.trim();
            if (!setName) {
                return { ok: false, error: "Custom algset name cannot be empty." };
            }
            if (BUILTIN_SET_NAMES.has(setName)) {
                return { ok: false, error: `Custom algset "${setName}" conflicts with a built-in algset.` };
            }
            if (!isPlainObject(rawSubsets)) {
                return { ok: false, error: `Algset "${setName}" must map subset names to algorithm arrays.` };
            }
            const subsets: Record<string, string[]> = {};
            for (const [rawSubsetName, rawAlgs] of Object.entries(rawSubsets)) {
                const subsetName = rawSubsetName.trim();
                if (!subsetName) {
                    return { ok: false, error: `Algset "${setName}" contains an empty subset name.` };
                }
                if (!Array.isArray(rawAlgs) || rawAlgs.length === 0) {
                    return { ok: false, error: `Subset "${subsetName}" in "${setName}" must be a non-empty array of algorithms.` };
                }
                const cleanedAlgs: string[] = [];
                for (const rawAlg of rawAlgs) {
                    if (typeof rawAlg !== "string" || !algIsValid(rawAlg)) {
                        return {
                            ok: false,
                            error: `Invalid algorithm ${JSON.stringify(rawAlg)} in "${setName}" → "${subsetName}".`,
                        };
                    }
                    cleanedAlgs.push(rawAlg.trim());
                }
                subsets[subsetName] = cleanedAlgs;
            }
            algsets[setName] = subsets;
        }
    }

    // Parse custom algset configs
    const algsetConfigs: AlgSetConfig = {};
    if (parsed.algsetConfigs !== undefined) {
        if (!isPlainObject(parsed.algsetConfigs)) {
            return { ok: false, error: 'Field "algsetConfigs" must be an object.' };
        }
        for (const [rawSetName, rawEntry] of Object.entries(parsed.algsetConfigs)) {
            const setName = rawSetName.trim();
            if (!setName) {
                continue;
            }
            const entry = parseConfigEntry(rawEntry);
            if (!entry) {
                return { ok: false, error: `Invalid config entry for algset "${setName}".` };
            }
            algsetConfigs[setName] = entry;
        }
    }

    // Parse selectedAlgs (optional)
    const selectedAlgs: SelectedAlgs = {};
    if (parsed.selectedAlgs !== undefined) {
        if (!isPlainObject(parsed.selectedAlgs)) {
            return { ok: false, error: 'Field "selectedAlgs" must be an object.' };
        }
        for (const [setName, rawAlgMap] of Object.entries(parsed.selectedAlgs)) {
            if (!isPlainObject(rawAlgMap)) {
                return { ok: false, error: `Invalid selection map for algset "${setName}".` };
            }
            const algMap: Record<string, boolean> = {};
            for (const [alg, isSelected] of Object.entries(rawAlgMap)) {
                if (typeof isSelected !== "boolean") {
                    return { ok: false, error: `Invalid selection value for "${alg}" in "${setName}".` };
                }
                if (isSelected) {
                    algMap[alg] = true;
                }
            }
            if (Object.keys(algMap).length > 0) {
                selectedAlgs[setName] = algMap;
            }
        }
    }

    return {
        ok: true,
        data: {
            version: 1,
            exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : new Date().toISOString(),
            knowledge,
            algsets,
            algsetConfigs,
            selectedAlgs,
        },
    };
};

const pickNewerProgress = (a: AlgProgress | undefined, b: AlgProgress): AlgProgress => {
    if (!a) {
        return b;
    }
    if (b.lastReview !== a.lastReview) {
        return b.lastReview > a.lastReview ? b : a;
    }
    return b.interval > a.interval ? b : a;
};

export const mergeBackups = (current: BackupPayload, incoming: BackupPayload): BackupPayload => {
    const knowledge: KnowledgeMap = { ...current.knowledge };
    for (const [key, prog] of Object.entries(incoming.knowledge)) {
        knowledge[key] = pickNewerProgress(knowledge[key], prog);
    }

    const algsets: UserAlgsets = {
        ...current.algsets,
        ...incoming.algsets,
    };

    const algsetConfigs: AlgSetConfig = {
        ...current.algsetConfigs,
        ...incoming.algsetConfigs,
    };

    const selectedAlgs: SelectedAlgs = {};
    for (const [setName, algMap] of Object.entries(current.selectedAlgs)) {
        selectedAlgs[setName] = { ...algMap };
    }
    for (const [setName, algMap] of Object.entries(incoming.selectedAlgs)) {
        selectedAlgs[setName] = {
            ...(selectedAlgs[setName] ?? {}),
            ...algMap,
        };
    }

    return {
        knowledge,
        algsets,
        algsetConfigs,
        selectedAlgs,
    };
};

