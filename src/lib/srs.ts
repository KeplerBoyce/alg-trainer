import type { AlgProgress, KnowledgeMap, Rating } from "./types";

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const MAX_INTERVAL_DAYS = 365;
// Short in-session relearning step (2 minutes) when an algorithm is forgotten
export const FORGOT_INTERVAL_DAYS = 2 / (24 * 60);

const SCORE_SCALE_DAYS = 30;

export const createNewProgress = (): AlgProgress => ({
    reps: 0,
    interval: 0,
    easeFactor: DEFAULT_EASE,
    lapses: 0,
    lastReview: 0,
    due: 0,
});

const legacyScoreToInterval = (score: number): number => {
    const clamped = Math.min(100, Math.max(1, score));
    const days = Math.exp((clamped / 100) * Math.log1p(SCORE_SCALE_DAYS)) - 1;
    return Math.max(0.25, Number(days.toFixed(3)));
};

export const normalizeAlgProgress = (
    entry: AlgProgress | number | undefined,
    now = Date.now(),
): AlgProgress => {
    if (entry === undefined || entry === null) {
        return createNewProgress();
    }
    if (typeof entry === "number") {
        if (!Number.isFinite(entry) || entry <= 0) {
            return createNewProgress();
        }
        const interval = legacyScoreToInterval(entry);
        return {
            reps: Math.max(1, Math.round(entry / 25)),
            interval,
            easeFactor: DEFAULT_EASE,
            lapses: 0,
            lastReview: now,
            due: now + interval * DAY_MS,
        };
    }
    return {
        reps: typeof entry.reps === "number" ? entry.reps : 0,
        interval: typeof entry.interval === "number" ? entry.interval : 0,
        easeFactor: typeof entry.easeFactor === "number" ? entry.easeFactor : DEFAULT_EASE,
        lapses: typeof entry.lapses === "number" ? entry.lapses : 0,
        lastReview: typeof entry.lastReview === "number" ? entry.lastReview : 0,
        due: typeof entry.due === "number" ? entry.due : 0,
    };
};

export const migrateKnowledgeMap = (raw: unknown, now = Date.now()): KnowledgeMap => {
    if (!raw || typeof raw !== "object") {
        return {};
    }
    const migrated: KnowledgeMap = {};
    for (const [setName, algs] of Object.entries(raw as Record<string, unknown>)) {
        if (!algs || typeof algs !== "object") {
            continue;
        }
        migrated[setName] = {};
        for (const [alg, entry] of Object.entries(algs as Record<string, unknown>)) {
            migrated[setName][alg] = normalizeAlgProgress(
                entry as AlgProgress | number | undefined,
                now,
            );
        }
    }
    return migrated;
};

/**
 * Computes the next SM-2 scheduling state for a given recall rating:
 * 1 = Didn't know, 2 = Hard, 3 = Good, 4 = Easy.
 */
export const reviewAlg = (
    entry: AlgProgress | number | undefined,
    rating: Rating,
    now = Date.now(),
): AlgProgress => {
    const prev = normalizeAlgProgress(entry, now);
    let reps = prev.reps;
    let interval = prev.interval;
    let easeFactor = prev.easeFactor;
    let lapses = prev.lapses;

    switch (rating) {
        case 1:
            reps = 0;
            if (prev.lastReview > 0) {
                lapses += 1;
            }
            easeFactor = Math.max(MIN_EASE, Number((easeFactor - 0.2).toFixed(2)));
            interval = FORGOT_INTERVAL_DAYS;
            break;
        case 2:
            easeFactor = Math.max(MIN_EASE, Number((easeFactor - 0.15).toFixed(2)));
            if (prev.reps === 0) {
                reps = 1;
                interval = 0.5;
            } else {
                reps += 1;
                interval = Math.max(prev.interval * 1.2, prev.interval + 0.25);
            }
            break;
        case 3:
            if (prev.reps === 0) {
                reps = 1;
                interval = 1;
            } else if (prev.reps === 1) {
                reps = 2;
                interval = 3;
            } else {
                reps += 1;
                interval = prev.interval * easeFactor;
            }
            break;
        case 4:
            easeFactor = Math.min(MAX_EASE, Number((easeFactor + 0.15).toFixed(2)));
            if (prev.reps === 0) {
                reps = 1;
                interval = 4;
            } else if (prev.reps === 1) {
                reps = 2;
                interval = 6;
            } else {
                reps += 1;
                interval = prev.interval * easeFactor * 1.3;
            }
            break;
    }

    interval = Math.min(MAX_INTERVAL_DAYS, Number(interval.toFixed(4)));

    return {
        reps,
        interval,
        easeFactor,
        lapses,
        lastReview: now,
        due: now + interval * DAY_MS,
    };
};

/**
 * Converts SM-2 state into a 0-100 mastery score that grows logarithmically with
 * scheduled interval and decays gradually once overdue.
 */
export const getKnowledgeScore = (
    entry: AlgProgress | number | undefined,
    now = Date.now(),
): number => {
    if (typeof entry === "number") {
        if (!Number.isFinite(entry) || entry <= 0) {
            return 0;
        }
        return Math.min(100, Math.max(1, Math.round(entry)));
    }
    const progress = normalizeAlgProgress(entry, now);
    if (progress.lastReview === 0 || progress.interval <= 0) {
        return 0;
    }

    const base = (Math.log1p(progress.interval) / Math.log1p(SCORE_SCALE_DAYS)) * 100;
    const scheduled = Math.max(MINUTE_MS, progress.due - progress.lastReview);
    const retention =
        now <= progress.due
            ? 1
            : Math.max(0.2, Math.exp(-0.5 * ((now - progress.due) / scheduled)));

    return Math.min(100, Math.max(1, Math.round(base * retention)));
};

export const isAlgDue = (
    entry: AlgProgress | number | undefined,
    now = Date.now(),
): boolean => {
    const progress = normalizeAlgProgress(entry, now);
    return progress.lastReview > 0 && progress.due <= now;
};

export const formatInterval = (days: number): string => {
    const minutes = Math.round(days * 24 * 60);
    if (minutes < 60) {
        return `${Math.max(1, minutes)}m`;
    }
    const hours = Math.round(days * 24);
    if (hours < 24) {
        return `${hours}h`;
    }
    if (days < 30) {
        const rounded = days < 10 ? Number(days.toFixed(1)) : Math.round(days);
        return `${rounded}d`;
    }
    if (days < 365) {
        return `${Number((days / 30).toFixed(1))}mo`;
    }
    return `${Number((days / 365).toFixed(1))}y`;
};

export const algCaseKey = (alg: string, set: string): string => `${set}::${alg}`;

/**
 * Selects the next algorithm from `selectedArr` prioritizing:
 * 1. Overdue cases (highest overdue ratio / lapses first)
 * 2. Unseen cases (randomized among ties via `randomSeed`)
 * 3. Practice-ahead cases sorted by earliest due timestamp
 * while enforcing a short cooldown window to avoid A-B-A-B ping-ponging.
 */
export const selectNextAlg = (
    selectedArr: [string, string][],
    knowledgeMap: KnowledgeMap,
    recentKeys: string[],
    now = Date.now(),
    randomSeed = 0,
): [string, string] => {
    if (selectedArr.length === 0) {
        return ["", ""];
    }
    if (selectedArr.length === 1) {
        return selectedArr[0];
    }

    const cooldownSize = Math.min(3, Math.floor(selectedArr.length / 2));
    const cooldownSet = new Set(recentKeys.slice(-cooldownSize));

    let eligible = selectedArr.filter(([alg, set]) => !cooldownSet.has(algCaseKey(alg, set)));
    if (eligible.length === 0 && recentKeys.length > 0) {
        const lastKey = recentKeys[recentKeys.length - 1];
        eligible = selectedArr.filter(([alg, set]) => algCaseKey(alg, set) !== lastKey);
    }
    if (eligible.length === 0) {
        eligible = selectedArr;
    }

    const scored = eligible.map(([alg, set]) => {
        const progress = normalizeAlgProgress(knowledgeMap[set]?.[alg], now);
        let priority: number;

        if (progress.lastReview === 0) {
            priority = 500;
        } else if (progress.due <= now) {
            const scheduled = Math.max(MINUTE_MS, progress.due - progress.lastReview);
            const overdueRatio = (now - progress.lastReview) / scheduled;
            priority = 1000 + Math.min(500, overdueRatio * 10) + progress.lapses * 2;
        } else {
            const hoursUntilDue = (progress.due - now) / HOUR_MS;
            priority = 400 / (1 + Math.max(0, hoursUntilDue));
        }

        return { pair: [alg, set] as [string, string], priority };
    });

    scored.sort((a, b) => b.priority - a.priority);

    const topPriority = scored[0].priority;
    const tolerance = topPriority >= 1000 ? topPriority * 0.01 : 0.001;
    const topBand = scored.filter((item) => topPriority - item.priority <= tolerance);

    const clampedSeed = Math.min(0.999999, Math.max(0, randomSeed));
    const chosenIndex = Math.floor(clampedSeed * topBand.length);
    return topBand[chosenIndex].pair;
};

