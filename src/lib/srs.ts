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

/**
 * Normalizes an algorithm string so identical move sequences (e.g. differing only
 * by grouping parentheses or whitespace) share progress across algsets.
 */
export const canonicalAlgKey = (alg: string): string => {
    return alg.replace(/[\(\)]/g, "").replace(/\s+/g, " ").trim();
};

export const createNewProgress = (): AlgProgress => ({
    reps: 0,
    interval: 0,
    easeFactor: DEFAULT_EASE,
    lapses: 0,
    lastReview: 0,
    due: 0,
});

export const getAlgProgress = (knowledgeMap: KnowledgeMap, alg: string): AlgProgress => {
    if (!alg) {
        return createNewProgress();
    }
    return knowledgeMap[canonicalAlgKey(alg)] ?? createNewProgress();
};

/**
 * Computes the next SM-2 scheduling state for a given recall rating:
 * 1 = Didn't know, 2 = Hard, 3 = Good, 4 = Easy.
 */
export const reviewAlg = (
    prev: AlgProgress | undefined,
    rating: Rating,
    now = Date.now(),
): AlgProgress => {
    const current = prev ?? createNewProgress();
    let reps = current.reps;
    let interval = current.interval;
    let easeFactor = current.easeFactor;
    let lapses = current.lapses;

    switch (rating) {
        case 1:
            reps = 0;
            if (current.lastReview > 0) {
                lapses += 1;
            }
            easeFactor = Math.max(MIN_EASE, Number((easeFactor - 0.2).toFixed(2)));
            interval = FORGOT_INTERVAL_DAYS;
            break;
        case 2:
            easeFactor = Math.max(MIN_EASE, Number((easeFactor - 0.15).toFixed(2)));
            if (current.reps === 0) {
                reps = 1;
                interval = 0.5;
            } else {
                reps += 1;
                interval = Math.max(current.interval * 1.2, current.interval + 0.25);
            }
            break;
        case 3:
            if (current.reps === 0) {
                reps = 1;
                interval = 1;
            } else if (current.reps === 1) {
                reps = 2;
                interval = 3;
            } else {
                reps += 1;
                interval = current.interval * easeFactor;
            }
            break;
        case 4:
            easeFactor = Math.min(MAX_EASE, Number((easeFactor + 0.15).toFixed(2)));
            if (current.reps === 0) {
                reps = 1;
                interval = 4;
            } else if (current.reps === 1) {
                reps = 2;
                interval = 6;
            } else {
                reps += 1;
                interval = current.interval * easeFactor * 1.3;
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
    progress: AlgProgress | undefined,
    now = Date.now(),
): number => {
    if (!progress || progress.lastReview === 0 || progress.interval <= 0) {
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

export const isAlgDue = (progress: AlgProgress | undefined, now = Date.now()): boolean => {
    return !!progress && progress.lastReview > 0 && progress.due <= now;
};

export const avgKnowledgeLevel = (
    algs: string[],
    knowledgeMap: KnowledgeMap,
    now = Date.now(),
): string => {
    if (algs.length === 0) {
        return "0.0";
    }
    let total = 0;
    for (const alg of algs) {
        total += getKnowledgeScore(getAlgProgress(knowledgeMap, alg), now);
    }
    return (total / algs.length).toFixed(1);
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

    let eligible = selectedArr.filter(([alg]) => !cooldownSet.has(canonicalAlgKey(alg)));
    if (eligible.length === 0 && recentKeys.length > 0) {
        const lastKey = recentKeys[recentKeys.length - 1];
        eligible = selectedArr.filter(([alg]) => canonicalAlgKey(alg) !== lastKey);
    }
    if (eligible.length === 0) {
        eligible = selectedArr;
    }

    const scored = eligible.map(([alg, set]) => {
        const progress = getAlgProgress(knowledgeMap, alg);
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
