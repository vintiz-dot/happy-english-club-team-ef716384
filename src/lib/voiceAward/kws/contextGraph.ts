/**
 * The keyword graph of the phrase spotter (10 Dec 2026): an Aho-Corasick automaton over token ids,
 * a port of sherpa-onnx's ContextGraph (Apache-2.0, Xiaomi Corp. 2023). Each phrase is a path of
 * tokens; a step along a path adds that phrase's boost to the hypothesis, a step off every path takes
 * what was added back (the fail link), and a state that ends a phrase carries the phrase and the
 * acoustic threshold it must reach.
 *
 * Pure: imports nothing.
 */

export interface ContextState {
  token: number; // -1 at the root
  tokenScore: number;
  nodeScore: number;
  outputScore: number;
  level: number;
  acThreshold: number;
  isEnd: boolean;
  phrase: string;
  next: Map<number, ContextState>;
  fail: ContextState | null;
  output: ContextState | null;
}

export interface GraphPhrase {
  tokens: number[];
  /** What is reported when it is heard. */
  phrase: string;
  /** Boost per token (0 = the graph's default). */
  score?: number;
  /** Mean acoustic probability its tokens must reach (0 = the graph's default). */
  threshold?: number;
}

function node(token: number, tokenScore: number, nodeScore: number, outputScore: number, level = 0, acThreshold = 0, isEnd = false, phrase = ""): ContextState {
  return { token, tokenScore, nodeScore, outputScore, level, acThreshold, isEnd, phrase, next: new Map(), fail: null, output: null };
}

export class ContextGraph {
  readonly root: ContextState;

  constructor(phrases: GraphPhrase[], private readonly contextScore: number, private readonly acThreshold: number) {
    this.root = node(-1, 0, 0, 0);
    this.root.fail = this.root;
    this.build(phrases);
  }

  private build(phrases: GraphPhrase[]): void {
    for (const p of phrases) {
      let cur = this.root;
      const score = p.score ? p.score : this.contextScore;
      const ac = p.threshold ? p.threshold : this.acThreshold;
      for (let j = 0; j < p.tokens.length; j++) {
        const token = p.tokens[j];
        const last = j === p.tokens.length - 1;
        const have = cur.next.get(token);
        if (!have) {
          cur.next.set(token, node(token, score, cur.nodeScore + score, last ? cur.nodeScore + score : 0, j + 1, last ? ac : 0, last, last ? p.phrase : ""));
        } else {
          const tokenScore = Math.max(score, have.tokenScore);
          have.tokenScore = tokenScore;
          have.nodeScore = cur.nodeScore + tokenScore;
          const isEnd = last || have.isEnd;
          have.outputScore = isEnd ? have.nodeScore : 0;
          have.isEnd = isEnd;
          if (last) { have.phrase = p.phrase; have.acThreshold = ac; }
        }
        cur = cur.next.get(token)!;
      }
    }
    this.fillFailOutput();
  }

  private fillFailOutput(): void {
    const queue: ContextState[] = [];
    for (const n of this.root.next.values()) { n.fail = this.root; queue.push(n); }
    while (queue.length) {
      const cur = queue.shift()!;
      for (const [token, child] of cur.next) {
        let fail = cur.fail!;
        if (fail.next.has(token)) fail = fail.next.get(token)!;
        else {
          fail = fail.fail!;
          while (!fail.next.has(token)) {
            fail = fail.fail!;
            if (fail.token === -1) break;
          }
          if (fail.next.has(token)) fail = fail.next.get(token)!;
        }
        child.fail = fail;
        let output: ContextState | null = fail;
        while (output && !output.isEnd) {
          output = output.fail!;
          if (output.token === -1) { output = null; break; }
        }
        child.output = output;
        child.outputScore += output ? output.outputScore : 0;
        queue.push(child);
      }
    }
  }

  /** One token further: the score to add and the state reached. */
  forwardOneStep(state: ContextState, token: number): { score: number; state: ContextState } {
    let to: ContextState;
    let score: number;
    const direct = state.next.get(token);
    if (direct) {
      to = direct;
      score = to.tokenScore;
    } else {
      to = state.fail!;
      while (!to.next.has(token)) {
        to = to.fail!;
        if (to.token === -1) break;
      }
      if (to.next.has(token)) to = to.next.get(token)!;
      score = to.nodeScore - state.nodeScore;
    }
    return { score: score + to.outputScore, state: to };
  }

  /** Does this state end a phrase (itself, or through its output link)? */
  matched(state: ContextState): ContextState | null {
    if (state.isEnd) return state;
    return state.output;
  }
}
