import { AUF_ALGS, COLOR_MAP, DEFAULT_STICKERS, STICKERS_LL, STICKERS_COLL, STICKERS_CMLL, STICKERS_OLL, EPLL_ALGS, PLL_ALGS, INITIAL_FACE_MAPPING } from "./constants"
import type { AlgSetConfig, AlgSetConfigEntry, Color, Face, FaceMapping, InitialStickerType, Layer, Randomization, Stickers } from "./types"
import ALGS from "./algs.json";
import ALGS_CONFIG from "./algs_config.json";

const min2phase = require("min2phase.js");
min2phase.initFull();
const min2phaseSearch = new min2phase.Search();

export const DEFAULT_ALGSET_CONFIG: AlgSetConfigEntry = {
    netStyle: "LL",
    randomization: "AUF",
    initialStickers: "LL",
};

export const getAlgsetConfig = (
    set: string,
    userConfigs: AlgSetConfig = {},
): AlgSetConfigEntry => {
    return (
        userConfigs[set] ??
        (ALGS_CONFIG as AlgSetConfig)[set] ??
        DEFAULT_ALGSET_CONFIG
    );
}

// Returns an array of tuples (set name, subsets, default) of default algsets merged with user algsets
export const allAlgsets = (userSets: {
    [key: string]: {
        [key: string]: string[],
    },
}) => {
    const allSets: [
        string,
        {
            [key: string]: string[],
        },
        boolean,
    ][] = [];
    Object.entries(ALGS).forEach(([set, subsets]) => {
        allSets.push([set, subsets, true]);
    });
    Object.entries(userSets).forEach(([set, subsets]) => {
        allSets.push([set, subsets, false]);
    });
    return allSets;
}

const VALID_MOVE_RE = /^[FRUBLDMSEfrubldxyz](?:'|2'?)?$/;

export const validateAlg = (alg: string): string | null => {
    const trimmed = alg.trim();
    if (!trimmed) {
        return "Algorithm cannot be empty.";
    }

    let parenDepth = 0;
    for (const ch of trimmed) {
        if (ch === "(") {
            parenDepth += 1;
        } else if (ch === ")") {
            parenDepth -= 1;
            if (parenDepth < 0) {
                return "Parentheses are not balanced.";
            }
        }
    }
    if (parenDepth !== 0) {
        return "Parentheses are not balanced.";
    }

    const tokens = trimmed.replace(/[()]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
        return "Algorithm must contain at least one move.";
    }

    for (const token of tokens) {
        if (!VALID_MOVE_RE.test(token)) {
            return `Invalid move "${token}". Allowed moves: F R U B L D M S E f r u b l d x y z with optional ' or 2.`;
        }
    }

    return null;
}

export const algIsValid = (alg: string) => {
    return validateAlg(alg) === null;
}

export const casesStr = (num: number) => {
    return `${num} case${num != 1 ? "s" : ""}`;
}

export const algKnowledgeBg = (knowledgeLevel: number): string => {
    if (knowledgeLevel <= 0) {
        return "bg-red-100 hover:bg-red-200 active:bg-red-300";
    } else if (knowledgeLevel < 20) {
        return "bg-orange-100 hover:bg-orange-200 active:bg-orange-300";
    } else if (knowledgeLevel < 50) {
        return "bg-amber-100 hover:bg-amber-200 active:bg-amber-300";
    } else if (knowledgeLevel < 100) {
        return "bg-emerald-100 hover:bg-emerald-200 active:bg-emerald-300";
    }
    return "bg-sky-100 hover:bg-sky-200 active:bg-sky-300";
}

export const squareStyle = (color: Color, small?: boolean) => {
    if (small) {
        return `flex-shrink-0 w-4 h-4 border border-black rounded-sm ${COLOR_MAP[color]}`;
    }
    return `flex-shrink-0 w-8 h-8 border border-black rounded-md ${COLOR_MAP[color]}`;
}

export const horizStyle = (color: Color, small?: boolean) => {
    if (small) {
        return `flex-shrink-0 w-4 h-2 border border-black rounded-sm ${COLOR_MAP[color]}`;
    }
    return `flex-shrink-0 w-8 h-4 border border-black rounded-md ${COLOR_MAP[color]}`;
}

export const vertStyle = (color: Color, small?: boolean) => {
    if (small) {
        return `flex-shrink-0 w-2 h-4 border border-black rounded-sm ${COLOR_MAP[color]}`;
    }
    return `flex-shrink-0 w-4 h-8 border border-black rounded-md ${COLOR_MAP[color]}`;
}

export const emptyStyle = (small?: boolean) => {
    if (small) {
        return "flex-shrink-0 w-2 h-2";
    }
    return "flex-shrink-0 w-4 h-4";
}

export const getInitialStickers = (initialStickers?: InitialStickerType) => {
    switch (initialStickers ?? "DEFAULT") {
        case "LL": return STICKERS_LL;
        case "COLL": return STICKERS_COLL;
        case "CMLL": return STICKERS_CMLL;
        case "OLL": return STICKERS_OLL;
        default: return DEFAULT_STICKERS;
    }
}

const cleanAlg = (alg: string) => {
    // Replace parentheses with spaces so adjacent groups stay separated
    alg = alg.replace(/[\(\)]/g, ' ');
    // Replace all whitespace with single spaces (remove double spaces)
    alg = alg.replace(/\s+/g, ' ');
    // Trim leading and trailing whitespace
    return alg.trim();
}

const FACE_AXIS: Record<string, number> = {
    U: 0, D: 0,
    R: 1, L: 1,
    F: 2, B: 2,
};

const AXIS_FACES: [string, string][] = [
    ["U", "D"],
    ["R", "L"],
    ["F", "B"],
];

const moveTurnAmount = (move: string): number => {
    if (move.length === 1) {
        return 1;
    }
    if (move[1] === '2') {
        return 2;
    }
    return 3;
}

const formatFaceMove = (face: string, amount: number): string => {
    const normalized = ((amount % 4) + 4) % 4;
    if (normalized === 0) return "";
    if (normalized === 1) return face;
    if (normalized === 2) return `${face}2`;
    return `${face}'`;
}

// Collapses adjacent same-face moves and commuting opposite-face sequences
// (e.g., "U2 D U'" -> "U D", "R U D U' D' R'" -> "") until fully simplified.
export const simplifyMoves = (moves: string[]): string[] => {
    let curr = moves.filter(Boolean);
    while (true) {
        const next: string[] = [];
        let i = 0;
        while (i < curr.length) {
            const axis = FACE_AXIS[curr[i][0]];
            if (axis === undefined) {
                next.push(curr[i]);
                i += 1;
                continue;
            }
            const [faceA, faceB] = AXIS_FACES[axis];
            let sumA = 0;
            let sumB = 0;
            while (i < curr.length && FACE_AXIS[curr[i][0]] === axis) {
                if (curr[i][0] === faceA) {
                    sumA += moveTurnAmount(curr[i]);
                } else {
                    sumB += moveTurnAmount(curr[i]);
                }
                i += 1;
            }
            const moveA = formatFaceMove(faceA, sumA);
            const moveB = formatFaceMove(faceB, sumB);
            if (moveA) next.push(moveA);
            if (moveB) next.push(moveB);
        }
        if (next.length === curr.length) {
            return next;
        }
        curr = next;
    }
}

// Adds or adjusts the y rotation at the start of an alg based on the random AUF
export const adjustYRotation = (alg: string, auf: string) => {
    alg = alg.trim();
    if (!alg) {
        return "";
    }
    const currRotation = (() => {
        if (alg[0] !== 'y') {
            return 0;
        } else if (alg[1] === '\'') {
            return 3;
        } else if (alg[1] === '2') {
            return 2;
        }
        return 1;
    })();

    // These are flipped because the "auf" arg is the AUF applied at scramble time
    // (We want to apply a rotation to reverse that AUF)
    const addedRotation = (() => {
        if (auf === "") {
            return 0;
        } else if (auf === "U") {
            return 3;
        } else if (auf === "U2") {
            return 2;
        }
        return 1;
    })();

    // Strip away the current rotation, if there is any
    if (alg[0] === 'y') {
        if (alg[1] === '\'' || alg[1] === '2') {
            alg = alg.slice(2);
        } else {
            alg = alg.slice(1);
        }
        alg = alg.trimStart();
    }
    const newRotation = (() => {
        switch ((currRotation + addedRotation) % 4) {
            case 0: return "";
            case 1: return "y ";
            case 2: return "y2 ";
            default: return "y' ";
        }
    })();
    return `${newRotation}${alg}`;
}

// Applies a rotation to a face mapping to remap faces
const rotateFaceMapping = (faceMapping: FaceMapping, rotation: string) => {
    const amount = (() => {
        if (rotation.length === 1) {
            return 1;
        } else if (rotation[1] === '2') {
            return 2;
        }
        return 3;
    })();
    
    // Perform the rotation `amount` times
    let temp: string;
    for (let i = 0; i < amount; i++) {
        switch (rotation[0]) {
            case 'x':
                temp = faceMapping.F;
                faceMapping.F = faceMapping.D;
                faceMapping.D = faceMapping.B;
                faceMapping.B = faceMapping.U;
                faceMapping.U = temp;
                break;
            case 'y':
                temp = faceMapping.F;
                faceMapping.F = faceMapping.R;
                faceMapping.R = faceMapping.B;
                faceMapping.B = faceMapping.L;
                faceMapping.L = temp;
                break;
            case 'z':
                temp = faceMapping.U;
                faceMapping.U = faceMapping.L;
                faceMapping.L = faceMapping.D;
                faceMapping.D = faceMapping.R;
                faceMapping.R = temp;
                break;
            default:
                break;
        }
    }
    return faceMapping;
}

// Convert sequence of moves into only FRUBLD face turns (no slice/wide moves, etc.)
export const faceTurnsOnly = (alg: string) => {
    // Mapping of which face is currently in which position
    // e.g. after a y rotation, an F move will actually be an R move
    let mapping = structuredClone(INITIAL_FACE_MAPPING);
    let moves = alg.split(' ');

    // First, translate slice moves and wide moves into only face turns and rotations
    moves = moves.flatMap(move => {
        switch (move) {
            case "f": return ["B", "z"];
            case "r": return ["L", "x"];
            case "u": return ["D", "y"];
            case "b": return ["F", "z'"];
            case "l": return ["R", "x'"];
            case "d": return ["U", "y'"];
            case "f'": return ["B'", "z'"];
            case "r'": return ["L'", "x'"];
            case "u'": return ["D'", "y'"];
            case "b'": return ["F'", "z"];
            case "l'": return ["R'", "x"];
            case "d'": return ["U'", "y"];
            case "f2": return ["B2", "z2"];
            case "r2": return ["L2", "x2"];
            case "u2": return ["D2", "y2"];
            case "b2": return ["F2", "z2"];
            case "l2": return ["R2", "x2"];
            case "d2": return ["U2", "y2"];
            case "M": return ["L'", "R", "x'"];
            case "S": return ["F'", "B", "z"];
            case "E": return ["D'", "U", "y'"];
            case "M'": return ["L", "R'", "x"];
            case "S'": return ["F", "B'", "z'"];
            case "E'": return ["D", "U'", "y"];
            case "M2": return ["L2", "R2", "x2"];
            case "S2": return ["F2", "B2", "z2"];
            case "E2": return ["D2", "U2", "y2"];
            default: return [move];
        }
    });

    // Now, handle cube rotations to translate into only face turns
    const finalMoves = [];
    for (const move of moves) {
        switch (move[0]) {
            case 'x':
            case 'y':
            case 'z':
                mapping = rotateFaceMapping(mapping, move);
                break;
            case 'F':
            case 'R':
            case 'U':
            case 'B':
            case 'L':
            case 'D':
                if (move.length === 1) {
                    finalMoves.push(mapping[move[0]]);
                } else {
                    finalMoves.push(`${mapping[move[0]]}${move[1]}`);
                }
                break;
            default:
                break;
        }
    }
    return finalMoves.join(' ');
}

const ALL_FACE_MOVES = [
    "R", "R'", "R2", "U", "U'", "U2", "F", "F'", "F2",
    "L", "L'", "L2", "D", "D'", "D2", "B", "B'", "B2",
];

// Non-U/D moves that break F2L so min2phase cannot trivially solve around LL cases
const F2L_BREAKING_MOVES = [
    "R", "R'", "R2", "F", "F'", "F2", "L", "L'", "L2", "B", "B'", "B2",
];

const generateRandomAxisMoves = (count: number, breakStart: boolean, breakEnd: boolean): string[] => {
    const result: string[] = [];
    let lastAxis = -1;
    for (let i = 0; i < count; i++) {
        const pool = (i === 0 && breakStart) || (i === count - 1 && breakEnd)
            ? F2L_BREAKING_MOVES
            : ALL_FACE_MOVES;
        while (true) {
            const chosenMove = pool[Math.floor(Math.random() * pool.length)];
            const chosenAxis = FACE_AXIS[chosenMove[0]];
            if (chosenAxis !== lastAxis) {
                result.push(chosenMove);
                lastAxis = chosenAxis;
                break;
            }
        }
    }
    return result;
}

// Generates a "random" looking scramble to produce the inverse state of an algorithm
export const randomAlgScramble = (alg: string, numRandom: number, randomization: Randomization): [string, string] => {
    if (!alg) {
        return ["", ""];
    }
    const scramble: string[] = [];
    alg = cleanAlg(alg);

    // Apply randomization according to which randomization mode is selected
    const auf1 = AUF_ALGS[Math.floor(Math.random() * AUF_ALGS.length)];
    const auf2 = AUF_ALGS[Math.floor(Math.random() * AUF_ALGS.length)];
    const auf3 = AUF_ALGS[Math.floor(Math.random() * AUF_ALGS.length)];
    switch (randomization) {
        case "AUF":
            scramble.push(auf1);
            break;
        case "EPLL":
            const epll = EPLL_ALGS[Math.floor(Math.random() * EPLL_ALGS.length)];
            scramble.push(auf1);
            scramble.push(faceTurnsOnly(cleanAlg(epll)));
            scramble.push(auf2);
            break;
        case "PLL":
            const pll = PLL_ALGS[Math.floor(Math.random() * PLL_ALGS.length)];
            scramble.push(auf1);
            scramble.push(faceTurnsOnly(cleanAlg(pll)));
            scramble.push(auf2);
            break;
    }

    // Convert to face turns before reversing so rotations in the alg (or randomization
    // algs) aren't dropped or shifted out of order by reverseMoveString.
    const reversedAlgMoves = simplifyMoves(reverseMoveString(faceTurnsOnly(alg)).split(' '));
    const reversedAlgStr = reversedAlgMoves.join(' ');
    scramble.push(reversedAlgStr);
    // Another AUF after the reversed algorithm (so user doesn't always see in same orientation)
    scramble.push(auf3);

    const baseScramble = simplifyMoves(cleanAlg(scramble.join(' ')).split(' ')).join(' ');
    if (numRandom <= 0) {
        const cube = min2phase.fromScramble(baseScramble);
        const sol = cleanAlg(min2phase.solve(cube));
        const simplified = simplifyMoves(reverseMoves(sol ? sol.split(' ') : [])).join(' ');
        return [simplified, auf3];
    }

    // Split random moves across both sides of the target state (M1 * S * M2) and forbid
    // min2phase from starting/ending on the boundary axes so the random moves cannot cancel
    // back into the raw reversed algorithm: S = M1^-1 * sol^-1 * M2^-1.
    const prefixCount = Math.floor(numRandom / 2);
    const suffixCount = numRandom - prefixCount;
    let bestScramble = "";

    for (let attempt = 0; attempt < 8; attempt++) {
        const prefixMoves = generateRandomAxisMoves(prefixCount, true, false);
        const suffixMoves = generateRandomAxisMoves(suffixCount, false, true);
        const fullScramble = cleanAlg(`${prefixMoves.join(' ')} ${baseScramble} ${suffixMoves.join(' ')}`);
        const cube = min2phase.fromScramble(fullScramble);
        const firstAxisFilter = suffixMoves.length > 0
            ? FACE_AXIS[suffixMoves[suffixMoves.length - 1][0]]
            : undefined;
        const lastAxisFilter = prefixMoves.length > 0
            ? FACE_AXIS[prefixMoves[0][0]]
            : undefined;
        const rawSolution = min2phaseSearch.solution(
            cube,
            21,
            1e9,
            0,
            0,
            firstAxisFilter,
            lastAxisFilter,
        );
        if (!rawSolution || rawSolution.startsWith("Error")) {
            continue;
        }
        const solutionMoves = cleanAlg(rawSolution).split(' ').filter(Boolean);
        const combined = simplifyMoves([
            ...reverseMoves(prefixMoves),
            ...reverseMoves(solutionMoves),
            ...reverseMoves(suffixMoves),
        ]);
        const candidate = combined.join(' ');
        bestScramble = candidate;

        if (!reversedAlgStr || (candidate !== reversedAlgStr && !candidate.includes(reversedAlgStr))) {
            break;
        }
    }

    if (!bestScramble) {
        const cube = min2phase.fromScramble(baseScramble);
        const sol = cleanAlg(min2phase.solve(cube));
        bestScramble = simplifyMoves(reverseMoves(sol ? sol.split(' ') : [])).join(' ');
    }

    // Return both the scramble and the final random AUF applied (so we can add the necessary
    // rotation to the start of the solution)
    return [bestScramble, auf3];
}

// Applies the reverse of an alg to the solved cube
export const getAlgStickers = (alg: string, initialStickers?: Stickers) => {
    alg = cleanAlg(alg);
    let stickers = structuredClone(initialStickers ?? DEFAULT_STICKERS);
    // Regex for matching all possible Rubik's Cube move notations, empty list on null
    const moves = alg.match(/[LMRUEDFSBlrudfbxyz][']?2?/g) || [];

    for (const move of reverseMoves(moves)) {
        applyMove(stickers, move);
    }
    return stickers;
}

export const reverseMoveString = (moves: string) => {
    return reverseMoves(moves.split(' ')).join(' ');
}

export const reverseMoves = (moves: string[]) => {
    const newMoves: string[] = [];
    for (const move of [...moves].reverse()) {
        // Cases for CCW, 180, and CW, respectively
        if (move.length > 1 && move.charAt(1) == '\'') {
            newMoves.push(move.charAt(0));
        } else if (move.length > 1 && move.charAt(1) == '2') {
            newMoves.push(move);
        } else if (move.length == 1) {
            newMoves.push(`${move}'`);
        } else {
            // Something went wrong -- handle with empty string, which will do nothing
            newMoves.push("");
        }
    }
    return newMoves;
}

// Cycles face stickers of layer clockwise 90 degrees in place
export const cycleFace = (face: Face) => {
    let temp = face.top.left;
    face.top.left = face.bottom.left;
    face.bottom.left = face.bottom.right;
    face.bottom.right = face.top.right;
    face.top.right = temp;
    temp = face.top.middle;
    face.top.middle = face.middle.left;
    face.middle.left = face.bottom.middle;
    face.bottom.middle = face.middle.right;
    face.middle.right = temp;
}

// Cycles entire layer clockwise 90 degrees
export const cycleLayer = (stickers: Stickers, layer: Layer) => {
    let temp: Color;
    switch (layer) {
        case "L":
            cycleFace(stickers.l);
            temp = stickers.u.top.left;
            stickers.u.top.left = stickers.b.bottom.right;
            stickers.b.bottom.right = stickers.d.top.left;
            stickers.d.top.left = stickers.f.top.left;
            stickers.f.top.left = temp;
            temp = stickers.u.bottom.left;
            stickers.u.bottom.left = stickers.b.top.right;
            stickers.b.top.right = stickers.d.bottom.left;
            stickers.d.bottom.left = stickers.f.bottom.left;
            stickers.f.bottom.left = temp;
            temp = stickers.u.middle.left;
            stickers.u.middle.left = stickers.b.middle.right;
            stickers.b.middle.right = stickers.d.middle.left;
            stickers.d.middle.left = stickers.f.middle.left;
            stickers.f.middle.left = temp;
            break;
        case "M":
            temp = stickers.b.bottom.middle;
            stickers.b.bottom.middle = stickers.d.top.middle;
            stickers.d.top.middle = stickers.f.top.middle;
            stickers.f.top.middle = stickers.u.top.middle;
            stickers.u.top.middle = temp;
            temp = stickers.b.top.middle;
            stickers.b.top.middle = stickers.d.bottom.middle;
            stickers.d.bottom.middle = stickers.f.bottom.middle;
            stickers.f.bottom.middle = stickers.u.bottom.middle;
            stickers.u.bottom.middle = temp;
            temp = stickers.b.middle.middle;
            stickers.b.middle.middle = stickers.d.middle.middle;
            stickers.d.middle.middle = stickers.f.middle.middle;
            stickers.f.middle.middle = stickers.u.middle.middle;
            stickers.u.middle.middle = temp;
            break;
        case "R":
            cycleFace(stickers.r);
            temp = stickers.u.top.right;
            stickers.u.top.right = stickers.f.top.right;
            stickers.f.top.right = stickers.d.top.right;
            stickers.d.top.right = stickers.b.bottom.left;
            stickers.b.bottom.left = temp;
            temp = stickers.u.bottom.right;
            stickers.u.bottom.right = stickers.f.bottom.right;
            stickers.f.bottom.right = stickers.d.bottom.right;
            stickers.d.bottom.right = stickers.b.top.left;
            stickers.b.top.left = temp;
            temp = stickers.u.middle.right;
            stickers.u.middle.right = stickers.f.middle.right;
            stickers.f.middle.right = stickers.d.middle.right;
            stickers.d.middle.right = stickers.b.middle.left;
            stickers.b.middle.left = temp;
            break;
        case "U":
            cycleFace(stickers.u);
            temp = stickers.f.top.left;
            stickers.f.top.left = stickers.r.top.left;
            stickers.r.top.left = stickers.b.top.left;
            stickers.b.top.left = stickers.l.top.left;
            stickers.l.top.left = temp;
            temp = stickers.f.top.right;
            stickers.f.top.right = stickers.r.top.right;
            stickers.r.top.right = stickers.b.top.right;
            stickers.b.top.right = stickers.l.top.right;
            stickers.l.top.right = temp;
            temp = stickers.f.top.middle;
            stickers.f.top.middle = stickers.r.top.middle;
            stickers.r.top.middle = stickers.b.top.middle;
            stickers.b.top.middle = stickers.l.top.middle;
            stickers.l.top.middle = temp;
            break;
        case "E":
            temp = stickers.l.middle.left;
            stickers.l.middle.left = stickers.b.middle.left;
            stickers.b.middle.left = stickers.r.middle.left;
            stickers.r.middle.left = stickers.f.middle.left;
            stickers.f.middle.left = temp;
            temp = stickers.l.middle.right;
            stickers.l.middle.right = stickers.b.middle.right;
            stickers.b.middle.right = stickers.r.middle.right;
            stickers.r.middle.right = stickers.f.middle.right;
            stickers.f.middle.right = temp;
            temp = stickers.l.middle.middle;
            stickers.l.middle.middle = stickers.b.middle.middle;
            stickers.b.middle.middle = stickers.r.middle.middle;
            stickers.r.middle.middle = stickers.f.middle.middle;
            stickers.f.middle.middle = temp;
            break;
        case "D":
            cycleFace(stickers.d);
            temp = stickers.f.bottom.left;
            stickers.f.bottom.left = stickers.l.bottom.left;
            stickers.l.bottom.left = stickers.b.bottom.left;
            stickers.b.bottom.left = stickers.r.bottom.left;
            stickers.r.bottom.left = temp;
            temp = stickers.f.bottom.right;
            stickers.f.bottom.right = stickers.l.bottom.right;
            stickers.l.bottom.right = stickers.b.bottom.right;
            stickers.b.bottom.right = stickers.r.bottom.right;
            stickers.r.bottom.right = temp;
            temp = stickers.f.bottom.middle;
            stickers.f.bottom.middle = stickers.l.bottom.middle;
            stickers.l.bottom.middle = stickers.b.bottom.middle;
            stickers.b.bottom.middle = stickers.r.bottom.middle;
            stickers.r.bottom.middle = temp;
            break;
        case "F":
            cycleFace(stickers.f);
            temp = stickers.u.bottom.left;
            stickers.u.bottom.left = stickers.l.bottom.right;
            stickers.l.bottom.right = stickers.d.top.right;
            stickers.d.top.right = stickers.r.top.left;
            stickers.r.top.left = temp;
            temp = stickers.u.bottom.right;
            stickers.u.bottom.right = stickers.l.top.right;
            stickers.l.top.right = stickers.d.top.left;
            stickers.d.top.left = stickers.r.bottom.left;
            stickers.r.bottom.left = temp;
            temp = stickers.u.bottom.middle;
            stickers.u.bottom.middle = stickers.l.middle.right;
            stickers.l.middle.right = stickers.d.top.middle;
            stickers.d.top.middle = stickers.r.middle.left;
            stickers.r.middle.left = temp;
            break;
        case "S":
            temp = stickers.u.middle.left;
            stickers.u.middle.left = stickers.l.bottom.middle;
            stickers.l.bottom.middle = stickers.d.middle.right;
            stickers.d.middle.right = stickers.r.top.middle;
            stickers.r.top.middle = temp;
            temp = stickers.u.middle.right;
            stickers.u.middle.right = stickers.l.top.middle;
            stickers.l.top.middle = stickers.d.middle.left;
            stickers.d.middle.left = stickers.r.bottom.middle;
            stickers.r.bottom.middle = temp;
            temp = stickers.u.middle.middle;
            stickers.u.middle.middle = stickers.l.middle.middle;
            stickers.l.middle.middle = stickers.d.middle.middle;
            stickers.d.middle.middle = stickers.r.middle.middle;
            stickers.r.middle.middle = temp;
            break;
        case "B":
            cycleFace(stickers.b);
            temp = stickers.u.top.left;
            stickers.u.top.left = stickers.r.top.right;
            stickers.r.top.right = stickers.d.bottom.right;
            stickers.d.bottom.right = stickers.l.bottom.left;
            stickers.l.bottom.left = temp;
            temp = stickers.u.top.right;
            stickers.u.top.right = stickers.r.bottom.right;
            stickers.r.bottom.right = stickers.d.bottom.left;
            stickers.d.bottom.left = stickers.l.top.left;
            stickers.l.top.left = temp;
            temp = stickers.u.top.middle;
            stickers.u.top.middle = stickers.r.middle.right;
            stickers.r.middle.right = stickers.d.bottom.middle;
            stickers.d.bottom.middle = stickers.l.middle.left;
            stickers.l.middle.left = temp;
            break;
    }
}

export const applyMove = (stickers: Stickers, move: string) => {
    switch (move) {
        case "L":
            cycleLayer(stickers, "L");
            break;
        case "L'":
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            break;
        case "L2":
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            break;
        case "M":
            cycleLayer(stickers, "M");
            break;
        case "M'":
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "M2":
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "R":
            cycleLayer(stickers, "R");
            break;
        case "R'":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            break;
        case "R2":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            break;
        case "U":
            cycleLayer(stickers, "U");
            break;
        case "U'":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            break;
        case "U2":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            break;
        case "E":
            cycleLayer(stickers, "E");
            break;
        case "E'":
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "E2":
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "D":
            cycleLayer(stickers, "D");
            break;
        case "D'":
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            break;
        case "D2":
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            break;
        case "F":
            cycleLayer(stickers, "F");
            break;
        case "F'":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            break;
        case "F2":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            break;
        case "S":
            cycleLayer(stickers, "S");
            break;
        case "S'":
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "S2":
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "B":
            cycleLayer(stickers, "B");
            break;
        case "B'":
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            break;
        case "B2":
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            break;
        case "l":
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "M");
            break;
        case "l'":
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "l2":
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "r":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "r'":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            break;
        case "r2":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            break;
        case "u":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "u'":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            break;
        case "u2":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "d":
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "E");
            break;
        case "d'":
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "d2":
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            break;
        case "f":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            break;
        case "f'":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "f2":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "b":
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "b'":
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "S");
            break;
        case "b2":
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            break;
        case "x":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            break;
        case "x'":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "L");
            break;
        case "x2":
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "R");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "M");
            cycleLayer(stickers, "L");
            cycleLayer(stickers, "L");
            break;
        case "y":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            break;
        case "y'":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "D");
            break;
        case "y2":
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "U");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "E");
            cycleLayer(stickers, "D");
            cycleLayer(stickers, "D");
            break;
        case "z":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            break;
        case "z'":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "B");
            break;
        case "z2":
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "F");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "S");
            cycleLayer(stickers, "B");
            cycleLayer(stickers, "B");
            break;
    }
}
