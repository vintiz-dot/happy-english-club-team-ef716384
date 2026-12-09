import type { UnitLab } from "@/lib/lessonDecks/lab";
import type { Slide } from "@/lib/lessonDecks/types";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 3, Unit 13 "Simple Machines
// and Inventions" (src/lib/lessonDecks/lab.ts puts it into the decks). Children are 8-10.
// Every lesson gets one fluency routine (the unit's phrases said again and again as whole
// sentences, a little faster each round, with Unit 12's phrases mixed back in) and one
// writing routine (plan, write, check, then say it aloud). Two lessons end with a recorded
// talk for home. Time comes from games, repeats and warm-ups, never from the book pages,
// the grammar or the checks. All text is original.

const fixGrammar =
  "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between rounds 1 and 2, stop for one minute: write them on the board and let the class fix them. Then the next round uses the fixed form. For grammar, make the child fix it: point to the frame, start the phrase and pause ('My dad ...?'), hold up a finger for the missing -s, or repeat the error with a rising voice. Typical slips here: 'My dad use' and 'It help us' (the -s), 'People use it for make work easy' (it is 'to make'). For a sound, say it right and let the child echo it. Say every final -s and -ed clearly yourself: children copy what they hear.";

const fixAgree =
  "Listen for the two small words and the helper. Between rounds 1 and 2, stop for one minute and put two mistakes on the board (no names). The class fixes them, then the next round uses the fixed form. Prompt, do not tell: start the phrase and pause ('I don't, ...?'), point to the frame, or hold up a finger for the helper word. Typical slips: 'I don't, too' (needs either), 'I can, either' (needs too), 'I like, too' (the helper 'do' is missing: 'I do, too'), and 'She is happy, and I do, too' (the helper must match: 'I am, too'). Recast sounds quickly: say 'either' clearly and let the child echo it. Say final -s clearly yourself ('uses', 'doesn't').";

const fixPlural =
  "Listen for the verb after two things joined with 'and'. Between rounds 1 and 2, stop for one minute and put two mistakes on the board (no names). The class fixes them. Prompt, do not tell: say 'A ramp and a lever ... ?' and pause, or hold up two fingers for the two things. Typical slips: 'A ramp and a lever is', 'We was', a missing -s on 'inventions', 'People use it for make work easy' (it is 'to make'). Say your own plural endings and 'are' / 'were' clearly, and let a child echo the sound if they miss it.";

const drillFeedback =
  "Prompt, do not tell: for 'I don't, too' hold up the X card and say 'I don't, ...?' so the child hears 'either'; for 'My dad use' tap your wrist for the -s; for 'I can swim, and I do, too' point to the helper in the first sentence ('I can ...' needs 'can'). Vietnamese has no helper word and no -s, so these slips are natural: say your own -s and n't clearly. For a sound (either, uses, doesn't) recast: say it right and let the child echo. In round 3 do not stop for every slip: note the two that matter and use them in the one-minute fix next lesson.";

const drillFeedbackStep =
  "Prompt, do not tell: for 'I don't, too' hold up the X card and say 'I don't, ...?' so the child hears 'either'; for 'My dad use' tap your wrist for the -s; for 'I can swim, and I do, too' point to the helper in the first sentence. For 'So I do' say 'So ...?' and wait: the helper comes BEFORE 'I' (So do I). For 'Neither don't I' say 'Neither ... I?' and tap the n't: 'neither' already says no, so the helper has no n't. For 'used for move' hold up the -ing card: after 'for' the verb ends in -ing. Vietnamese has no helper word and no -s, so these slips are natural: say your own -s and n't clearly, and recast a sound (either, neither) quickly. In round 3 do not stop for every slip: note the two that matter and use them in the one-minute fix next lesson.";

const chorus =
  "Chorus: the teacher says a sentence and shows a sign card (? = ask it, X = say no, + = join with because / so / when / although, T = change the time or tense, P = change the person). The class says the new sentence together.";

const chorusStep =
  "Chorus: the teacher says a sentence and shows a sign card (? = ask it, X = say no, + = join with because / so / when / although, T = change the time or tense, P = change the person, S = answer it with too, either, So do I or Neither do I). The class says the new sentence together.";

// One grammar drill: a sentence changed fast by a sign, in chorus, then pairs, then real talk.
function drill(o: {
  title: string;
  goal: string;
  chunks: string[];
  recycle: string[];
  prompts: string[];
  chorus: string;
  pairs: string;
  real: string;
  slips: string;
  feedback: string;
  push: string;
  support: string[];
  stretch: string;
  stretchFrames: string[];
}): Slide {
  return {
    kind: "fluency",
    title: o.title,
    routine: "grammar drill",
    mode: "pairs",
    minutes: 6,
    goal: o.goal,
    chunks: o.chunks,
    recycle: o.recycle,
    rounds: [
      { seconds: 60, say: o.chorus },
      { seconds: 75, say: o.pairs },
      { seconds: 75, say: o.real },
    ],
    steps: [
      "Listen to the sentence. Look at the sign. Change the sentence and say the WHOLE new sentence, with the -s and the helper word where they belong.",
      "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names, often " + o.slips + "), fix them together, then go on.",
      "In round 2 swap roles at the clap: the child with the card checks that the new sentence is right.",
      "In round 3 the drill becomes real talk: say what is true for you, and remember one thing your partner said to tell the class.",
    ],
    prompts: o.prompts,
    feedback: o.feedback,
    teacherNote:
      "A drill only helps when the last step is real: round 3 has children talk about their own lives, so the form is used for meaning. For ages 8-10 keep the pace brisk and the signs few: one sign at a time in round 1, two together in round 2 only for children who are ready. Mark nothing in writing: this is about speed and accuracy in speech. " + o.push,
    tiers: [
      { level: "Support", task: "Use only the ? and X signs with the frames on the board, and say the new sentence once.", frames: o.support },
      { level: "Core", task: "Change every sentence, with the + sign and a reason, and change the person too." },
      { level: "Stretch", task: o.stretch, frames: o.stretchFrames },
    ],
  };
}

export const odL3U13Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l3-u13-l1": {
      objectives: ["I can say 'I use a ___ to ...' about the machines around me, fast and smooth."],
      trim: {
        "Machine mime": 3,
        "Sort the words (SB 128 B)": 4,
        "Big Question Chart: know and want to know (SB 126 D)": 4,
        "Listen, point, say (SB 128 A)": 6,
        "Think and answer (SB 126 C)": 5,
      },
      add: [
        {
          after: "Classify and categorize (SB 129 D)",
          slide: {
            kind: "writing",
            title: "A machine I use every day: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details and the closing sentence.",
              "Plan: fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph. Start with your topic sentence.",
              "Check: tick the checklist. Swap with a partner: they underline one 'to + verb' and tell you one thing they liked.",
              "Teacher: while they write, look only at 'I use it to + verb' and the -s after he / she / it. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: My bicycle",
              text: "My favorite machine is the bicycle, and I use it every day. It has two wheels, a seat and a chain, and it is made of metal. I use it to ride to school with my sister. The wheels turn when I push the pedals, so we go fast. A bicycle is useful because it saves time and it does not need electricity. I think it is a great invention!",
            },
            organiser: [
              { label: "Topic sentence", prompt: "Which machine do you use? How often?" },
              { label: "Detail 1: What it looks like", prompt: "What parts does it have? What is it made of?" },
              { label: "Detail 2: What it is for", prompt: "I use it to ... (a verb). Who uses it with you?" },
              { label: "Closing", prompt: "Why is it useful? What do you think of it?" },
            ],
            frames: ["My favorite machine is the ___, and I use it ___.", "It has ___ and it is made of ___.", "I use it to ___.", "A ___ is useful because ___."],
            checklist: [
              "My first sentence says the machine and how often I use it",
              "I use it to + a verb (to ride, to cut, to lift)",
              "-s after he / she / it: it has, it helps, it saves",
              "A capital letter and a full stop in every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. A description paragraph needs only a topic sentence, details and a closing sentence. Mark only two targets (the verb after 'to' and the -s after it) with a dot on the line; the child finds and fixes the mistake. This replaces the sentence-expanding slide: the pairs have already grown sentences, and now they join them.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box. Aim for four sentences.", frames: ["My favorite machine is the ___.", "I use it to ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence about a second machine that helps the first one, or a sentence with because.", frames: ["A ___ helps the ___ because ___."] },
            ],
          },
        },
        {
          after: "Inventions I use every day (SB 129 F)",
          slide: {
            kind: "fluency",
            title: "Machine talk: I use it to ... (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "I use a lever to lift heavy things.",
              "A ramp helps people go up without stairs.",
              "My dad uses an axe to cut wood.",
              "A seesaw goes up and down.",
              "Do you use a light bulb every night? Yes, I do.",
            ],
            recycle: [
              "It's as loud as a drum.",
              "A conductor is a person who shows the players how to play.",
              "The sailboat uses wind to move.",
              "A beetle has a hard shell.",
            ],
            rounds: [
              {
                seconds: 70,
                say: "Round 1: Partner A talks about the cues with whole sentences from the box, then Partner B. The listener asks one question.",
              },
              {
                seconds: 55,
                say: "Round 2: New partner. The same talk again in less time. Add one more idea with 'and' or 'because'.",
              },
              {
                seconds: 40,
                say: "Round 3: New partner. The same talk, fast and smooth. The listener tells you one thing they heard.",
              },
            ],
            steps: [
              "Warm up: say the phrases in the box together once, fast.",
              "Stand in two lines facing a partner (line A and line B). In every round A talks first, then B. Keep going; do not stop to fix small things.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
              "At the bell: new partner. Line B moves one step. The same talk, with a little less time.",
            ],
            model: {
              title: "Example talk",
              text: "I use a lever to lift heavy things. A ramp helps people go up without stairs. My dad uses an axe to cut wood. A seesaw goes up and down.",
            },
            prompts: ["(card: lever)", "(card: ramp)", "(card: axe)", "(card: seesaw)", "(card: light bulb)", "(card: doorknob)", "(card: wedge)", "(card: screw)"],
            feedback: fixGrammar,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Use the frame on the board and one machine.", frames: ["I use a ___.", "A ___ helps us ___."] },
              { level: "Core", task: "Say a whole sentence with 'to' and do not look at the board." },
              { level: "Stretch", task: "Add a because: 'I use a lever to lift a box because it is heavy.'", frames: ["I use a ___ to ___ because ___."] },
            ],
          },
        },
        {
          after: "Machine talk: I use it to ... (3 partners)",
          slide: drill({
            title: "Grammar drill: I use it to ... me, too",
            goal: "Change the sentence fast and right: ask it, say no, join it with a reason, change the time or the person, and agree with a friend. Then talk about the machines you really use.",
            chunks: [
              "I use a lever to lift heavy things, and my dad does, too.",
              "Do you use a ramp at school? Yes, I do. / No, I don't.",
              "I don't use an axe, and my sister doesn't, either.",
              "We use a light bulb at night because it is dark.",
              "Yesterday I used a seesaw, and my friend did, too.",
              "A ramp is used for moving heavy things.",
            ],
            recycle: ["It was so loud that I covered my ears.", "There are too many cars and not enough buses."],
            prompts: ["A seesaw goes up and down. (?)", "I use a lever. (X)", "I use a light bulb. (+ because)", "I use a ramp. (T: yesterday)", "My dad uses an axe. (P: we)"],
            chorus,
            pairs: "Pairs: A holds up a sign card and says a sentence, B changes it. Swap at the clap. When B's new sentence is true for A, A agrees with 'I do, too.' or 'I don't, either.' When you can, use two signs together (X + or T P).",
            real: "Real talk: tell your partner two machines you use at home or at school and what you use them to do. Your partner agrees with 'I do, too.' or 'I don't, either.' or says 'Really? I do.' Fast finishers: say what one machine is used for.",
            slips: "'I don't, too', 'My dad use' or 'I can, either'",
            feedback: drillFeedback,
            push: "The last chunk and the Stretch tier give the children 'is used for + verb-ing', a Level 4 pattern, a few days before lesson 3 teaches it.",
            support: ["Do you use a ___? Yes, I do.", "I don't use a ___, and my ___ doesn't, either."],
            stretch: "Use two signs at once, then say what the machine is used for: 'A ramp is used for moving heavy things, so I use it to ...'",
            stretchFrames: ["A ___ is used for ___ing.", "I use it to ___, and my ___ does, too."],
          }),
        },
        {
          after: "@objectives",
          slide: {
            kind: "activity",
            title: "Picture recall: say it again",
            tag: "Review",
            mode: "whole",
            minutes: 3,
            steps: [
              "Look at a picture. Say the word, then a whole sentence with it. Then the teacher taps the picture to show the word.",
              "Pairs: point to a picture and ask 'What's this?' or 'What can you say about it?'. Your partner answers with a whole sentence.",
            ],
            pictures: [
              { word: "flute", from: "Unit 12" },
              { word: "clarinet", from: "Unit 12" },
              { word: "wind farm", from: "Unit 9" },
              { word: "electricity", from: "Unit 9" },
              { word: "katydid", from: "Unit 5" },
              { word: "djembe", from: "Unit 12" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      drop: ["Mystery bag of helpers"],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l3-u13-l2": {
      objectives: ["I can retell how a simple machine works, faster and smoother each time."],
      trim: {
        "Which group?": 3,
        "Before we read: predict (SB 130)": 6,
        "Reading circle: the Think boxes (SB 130-131)": 10,
        "Which machine is best?": 6,
        "Draw it, explain it": 10,
        "Who am I? Back-card game": 5,
        "Classify what we read": 7,
        "A famous inventor": 3,
        "Home talk: the invention they could not live without": 5,
      },
      add: [
        {
          after: "Listen and read (SB 130-131)",
          slide: {
            kind: "writing",
            title: "How a ramp works: plan, write, check",
            routine: "paragraph",
            genre: "explanation",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the three steps and the closing sentence.",
              "Plan: choose a simple machine from the reading. Fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph. Use First, Next and So to show the order.",
              "Check: tick the checklist. Swap with a partner: they underline First, Next and So and tell you one thing they liked.",
              "Teacher: while they write, look only at the -s after he / she / it and the order words. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: The ramp",
              text: "A ramp is a simple machine that helps us move heavy things up. It is a flat board that goes up, like a hill. First, you put one end of the ramp on a truck. Next, you push the box up the board. So you do not need to lift it. A ramp makes the work easier because you use less force. Workers use ramps every day to load boxes.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is the machine? What does it help us do?" },
              { label: "Detail 1: First, ...", prompt: "What do you do first?" },
              { label: "Detail 2: Next, ... So ...", prompt: "What do you do next? What happens because of it?" },
              { label: "Closing", prompt: "Why is it useful? Who uses it?" },
            ],
            frames: ["A ___ is a simple machine that helps us ___.", "First, you ___.", "Next, you ___. So ___.", "A ___ makes the work easier because ___."],
            checklist: [
              "My first sentence says what the machine is and what it helps us do",
              "First, Next and So show the order of the steps",
              "-s after he / she / it: it helps, it makes, it moves",
              "You + a base verb for the steps: you push, you put",
            ],
            sayIt: "Read your paragraph to your partner. Then explain it again without looking, using your hands to show the machine.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. An explanation paragraph says what a thing is, how it works in order, and why it helps. Mark only two targets (the -s after it and the order words) with a dot on the line; the child finds and fixes the mistake. This paragraph is also the script for this lesson's recorded talk, 'How my machine works': the child reads it three times, then tells it without the page.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box. Aim for four sentences.", frames: ["A ___ is a simple machine.", "First, you ___. Next, you ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence that says what would happen without the machine: 'Without a ramp, workers would have to lift every box.'", frames: ["Without a ___, people would have to ___."] },
            ],
          },
        },
        {
          after: "Draw it, explain it",
          slide: {
            kind: "fluency",
            title: "Machine retell: faster and smoother",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Explain how one machine works three times, to a new partner each time. In every round, both partners tell it. Each round is shorter, smoother and faster.",
            chunks: [
              "This is a ramp. It helps us go up without stairs.",
              "First, you push the box. Next, it goes up the ramp. So the work is easier.",
              "A lever helps us lift heavy things.",
              "It makes the work easier because we push less.",
            ],
            recycle: [
              "The ___ is made of ___.",
              "An astronaut is a person who travels into space.",
              "Coal and oil make pollution.",
              "A kangaroo is not an insect.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells how the machine works, then Partner B. Use your drawing. Then change partners." },
              { seconds: 60, say: "Round 2: New partner. Partner A tells it again in less time, then Partner B. Use the fixed sentences. Then change partners." },
              { seconds: 45, say: "Round 3: New partner. Partner A tells it fast, then Partner B. The listener gives a thumbs up if you did not stop." },
            ],
            steps: [
              "Look at your drawing from the last activity. Say what the machine is and what it does.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (for example 'It help us'), fix them together, then go on.",
              "In each round, Partner A talks, then Partner B talks. The listener has a job: count how many machine words they hear.",
              "In round 3, say it in less time. Keep the order: what it is, how it works, why it helps.",
            ],
            model: {
              title: "Example talk",
              text: "This is a ramp. It helps us go up without stairs. First, you push the box. Next, it goes up the ramp. So the work is easier. A lever helps us lift heavy things. It makes the work easier because we push less.",
            },
            prompts: ["(drawing: ramp)", "(drawing: lever)", "(drawing: wheel and axle)", "First, ... Next, ... So ..."],
            feedback: fixGrammar,
            teacherNote: "The same explanation told three times to new listeners builds fluency, because the speaker is no longer searching for ideas and can speed up. Fluency alone does not fix grammar, so the one-minute correction between round 1 and round 2 matters: the children tell it again with the fixed sentences. Listen for 'it help' (needs -s) and a missing 'so'. Do not add new content between rounds.",
            tiers: [
              { level: "Support", task: "Point to the drawing and say three short sentences with the frames.", frames: ["This is a ___. It helps us ___.", "First, ___. Next, ___."] },
              { level: "Core", task: "Explain it in order without the frames." },
              { level: "Stretch", task: "Add a comparison: 'A ramp is easier than stairs because it is not as steep.'", frames: ["It makes the work easier because ___."] },
            ],
          },
        },
        {
          after: "Machine retell: faster and smoother",
          slide: drill({
            title: "Grammar drill: machines, ask it, say no, agree",
            goal: "Change the sentence about a machine fast and right: ask it, say no, join it with a reason, change the time or the person, and agree about a thing with too and either. Then talk about a machine you know.",
            chunks: [
              "A lever helps us lift heavy things, and a ramp does, too.",
              "A ramp doesn't have wheels, and a lever doesn't, either.",
              "Does a wedge cut things? Yes, it does, because it is thin and sharp.",
              "First you push the box, and next it goes up the ramp, so the work is easier.",
              "I can't lift this box, and my friend can't, either.",
              "A screw is used for holding things together.",
            ],
            recycle: ["It must be solar power. It can't be wind.", "We are flying to Tokyo on Monday."],
            prompts: ["A lever helps us lift. (?)", "A ramp has wheels. (X)", "A wedge cuts things. (+ because)", "I use a lever. (T: tomorrow)", "My brother lifts boxes. (P: they)"],
            chorus,
            pairs: "Pairs: A holds up a sign card and says a sentence about a machine, B changes it. Swap at the clap. If the new sentence is true for another machine too, say 'does, too' or 'doesn't, either'. When you can, use two signs together.",
            real: "Real talk: tell your partner how a machine at home or at school helps you, with First, Next and So. Your partner says if another machine does the same, with 'too' or 'either'. Fast finishers: say what the machine is used for.",
            slips: "'A ramp don't', 'It help us' or 'a lever does, either'",
            feedback: drillFeedback,
            push: "The last chunk and the Stretch tier give the children 'is used for + verb-ing', a Level 4 pattern, before lesson 3 teaches it.",
            support: ["Does a ___ ___? Yes, it does.", "A ___ doesn't ___, and a ___ doesn't, either."],
            stretch: "Use two signs at once, then say what the machine is used for: 'A wedge is used for cutting things, so I ...'",
            stretchFrames: ["A ___ is used for ___ing.", "A ___ helps us ___, and a ___ does, too."],
          }),
        },
        {
          after: "@objectives",
          slide: {
            kind: "activity",
            title: "Picture recall: say it again",
            tag: "Review",
            mode: "whole",
            minutes: 3,
            steps: [
              "Look at a picture. Say the word, then a whole sentence with it. Then the teacher taps the picture to show the word.",
              "Pairs: point to a picture and ask 'What's this?' or 'What can you say about it?'. Your partner answers with a whole sentence.",
            ],
            pictures: [
              { word: "violin", from: "Unit 12" },
              { word: "tuba", from: "Unit 12" },
              { word: "pollution", from: "Unit 9" },
              { word: "grasshopper", from: "Unit 5" },
              { word: "snare drum", from: "Unit 12" },
              { word: "wind farm", from: "Unit 9" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "How my machine works",
        prompt: "Choose a simple machine or an invention at home. Show it or draw it. Tell us what it is, how it works, and how it helps.",
        length: "60-90 seconds",
        steps: [
          "Choose one machine or invention and look at it or your drawing.",
          "Practise three times: what it is, how it works (First, Next, So), and how it helps.",
          "Record it once, with a smile. Show the machine to the camera.",
          "Keep going. If you cannot find a word, use other words and do not stop. You can say 'I mean ...' and go on.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell what your machine is, how it works in order, and how it helps. Keep talking without long stops.",
        words: ["lever", "ramp", "wedge", "screw", "wheel and axle", "light bulb", "doorknob", "slide", "axe", "seesaw"],
        grammar: ["A ___ helps us ___.", "First, ... Next, ... So ...", "It makes the work easier because ..."],
        rubric: [
          { label: "How it works", description: "Explains what the machine is and how it works in order, with First, Next and So.", weight: 3 },
          { label: "Machine words", description: "Uses words from the unit, such as lever, ramp, wheel and axle.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops. If a word is missing, uses other words and goes on.", weight: 3 },
          { label: "Verb endings", description: "Says the -s clearly in 'it helps', 'it makes', 'my dad uses'.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["This is a ___. It helps us ___.", "First, ___. Next, ___."], tips: ["Point to each part of the machine as you talk."] },
          { level: "Core", who: "Most children", frames: ["This is a ___. It helps us ___.", "First, you ___. Next, ___. So ___.", "It makes the work easier because ___."], tips: ["Say the steps in order and give a reason."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Without a ___, people would have to ___.", "A ___ is better than a ___ because ___."], tips: ["Compare your machine with another one and say what life would be like without it."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l3-u13-l3": {
      objectives: ["I can agree with a friend fast: 'I do, too.' and 'I don't, either.'", "I can say 'So do I' and 'Neither can I', and say what a thing is used for."],
      trim: { "Fix the sentence": 3, "Our big idea": 6, "Group the inventions (SB 132 A)": 6 },
      drop: ["Agreement chain", "Stand up if ..."],
      add: [
        {
          after: "Agreeing with too and either",
          slide: {
            kind: "grammar",
            title: "Level 4 step: So do I and used for",
            hook: "At Level 4 you do not only say 'too' and 'either'. You can start with 'So' or 'Neither', and you can say what a thing is used for.",
            form: [
              { label: "Agree with a positive", pattern: "A: I + verb. B: So + helper + I. (I like ramps. So do I. / I can swim. So can I.)" },
              { label: "Agree with a negative", pattern: "A: I don't / can't ... B: Neither + helper + I. (I don't like noise. Neither do I. / I can't fix it. Neither can I.)" },
              { label: "Do not agree", pattern: "A: I like ramps. B: I don't. / A: I don't like noise. B: I do." },
              { label: "Used for", pattern: "A thing + is used for + verb-ing. Things + are used for + verb-ing. (A ramp is used for moving heavy things.)" },
              { label: "Ask", pattern: "What is a ___ used for? It is used for ___ing." },
            ],
            explanation: [
              "In this unit you say 'I do, too' and 'I don't, either'. 'So do I' and 'Neither do I' mean the same, but the little word comes first. After 'So' or 'Neither' the helper word comes BEFORE 'I': So do I, So can I, Neither do I, Neither can I. Use the same helper as your friend: 'I can swim' needs 'So can I', and 'I like ramps' needs 'So do I'.",
              "'Neither' already means no, so the helper has no n't: 'I don't like noise. Neither do I.' If you do not agree, use a short answer: 'I do.' or 'I don't.' When we say what a thing is for, we use 'used for' and a verb with -ing: 'A ramp is used for moving heavy things.' It grows out of 'I use a ramp to move things': the same idea, said about the thing.",
              "These patterns come back in Oxford Discover 4, where children agree and disagree in longer talks and say how things are used. If you practise them now, they will feel easy then.",
            ],
            examples: [
              { text: "A: I use a lever to lift boxes. B: So do I.", note: "positive: So + do + I" },
              { text: "A: I can't fix a bike. B: Neither can I.", note: "negative: Neither + can + I" },
              { text: "A: I don't like loud machines. B: Neither do I.", note: "the helper matches: don't, so do" },
              { text: "A: I like slides. B: I don't. They are too fast for me.", note: "we do not agree, so a short answer" },
              { text: "A ramp is used for moving heavy things.", note: "used for + verb-ing" },
              { text: "Scissors are used for cutting paper.", note: "two things or a plural: are used for" },
            ],
            pitfalls: [
              { wrong: "I like ramps. So I do.", right: "I like ramps. So do I.", why: "After 'So' the helper word comes before 'I'." },
              { wrong: "I don't like noise. Neither don't I.", right: "I don't like noise. Neither do I.", why: "'Neither' already means no, so the helper has no n't." },
              { wrong: "A ramp is used for move heavy things.", right: "A ramp is used for moving heavy things.", why: "After 'for', the verb ends in -ing." },
            ],
          },
        },
        {
          after: "Level 4 step: So do I and used for",
          slide: drill({
            title: "Grammar drill: too, either, then So do I",
            goal: "Agree fast with too and either in rounds 1 and 2. Then say it the Level 4 way: So do I, Neither can I. In round 3, use them with a real friend.",
            chunks: [
              "My dad uses a ramp every day, and I do, too.",
              "I don't like loud machines, and my friend doesn't, either.",
              "I can ride a bike, and my cousin can, too.",
              "A: I use a lever to lift boxes. B: So do I.",
              "A: I can't fix a bike. B: Neither can I.",
              "A: I like loud machines. B: I don't. I think they are too noisy.",
              "A ramp is used for moving heavy things.",
            ],
            recycle: ["The drum was much louder than the flute.", "I will call you as soon as I get home."],
            prompts: ["My dad uses a ramp. (S: too)", "I don't like loud machines. (S: either)", "I can ride a bike. (S: So can I)", "I can't fix a bike. (S: Neither can I)", "I like inventions. (X: I don't.)", "A ramp moves heavy things. (used for)"],
            chorus: chorusStep,
            pairs: "Pairs: A holds up a sign card and says a sentence, B changes it or answers it with 'too', 'either', 'So do I' or 'Neither do I'. Swap at the clap. In rounds 1 and 2 the children use the unit's too and either; the S sign with So and Neither is the Level 4 step.",
            real: "Real talk: say two true things about you, one with 'I like' or 'I use' and one with 'I can't' or 'I don't'. Your partner answers with So do I, Neither do I, So can I or Neither can I, or says 'I do.' / 'I don't.' Then each of you says what one machine is used for.",
            slips: "'I do, either', 'So I do' or 'Neither don't I'",
            feedback: drillFeedbackStep,
            push: "Rounds 1 and 2 hold the unit's too and either; round 3 and the Stretch tier use the Level 4 step (So do I, Neither can I, is used for + verb-ing), so the new form is spoken before the lesson ends.",
            support: ["I use a ___, and my ___ does, too.", "A: I ___. B: So do I."],
            stretch: "Use two signs at once and add a reason: 'A: I can't live without a phone. B: Neither can I, because ... It is used for ___ing.'",
            stretchFrames: ["A: I ___. B: So / Neither ___ I.", "It is used for ___ing."],
          }),
        },
        {
          after: "Finish with too or either (SB 133 F)",
          slide: {
            kind: "writing",
            title: "Me and my cousin: plan, write, check",
            routine: "paragraph",
            genre: "opinion",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the three agreements and the closing sentence.",
              "Plan: think of a friend or a cousin. Fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph. Say what your friend does, then agree with too or either.",
              "Check: tick the checklist. Swap with a partner: they underline one too and one either and tell you one thing they liked.",
              "Teacher: while they write, look only at too / either and the helper word. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: Me and my cousin",
              text: "My cousin and I think the same about inventions. My cousin uses a tablet every day, and I do, too. She doesn't like loud machines, and I don't, either. She can fix a bike, and I can, too. I could not live without a light bulb, and my cousin couldn't, either. We both think that inventions make our lives easier because they save time.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "Who is it about? Do you think the same about inventions?" },
              { label: "Detail 1: positive + too", prompt: "Something your friend does, and you do, too." },
              { label: "Detail 2: negative + either", prompt: "Something your friend doesn't do, and you don't, either." },
              { label: "Closing", prompt: "What do you both think about inventions? Why?" },
            ],
            frames: ["My ___ and I think the same about ___.", "My ___ uses a ___, and I do, too.", "My ___ doesn't ___, and I don't, either.", "We both think ___ because ___."],
            checklist: [
              "Positive first: too at the end",
              "Negative first: either at the end",
              "The helper is the same: do / does, can, am / is / are",
              "A comma before 'and' and before too or either",
            ],
            sayIt: "Read your paragraph to your partner. Your partner says 'too' or 'either' before you finish each sentence.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. The children have just worked out the too / either rule in the book, so the paragraph makes them use it several times in one text, on a real person they know. Mark only two targets (too or either, and the helper word) with a dot on the line; the child finds and fixes the mistake. This replaces the sentence-combining slide: the sentences are the same, but now they build one opinion.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box. Aim for four sentences.", frames: ["My ___ uses a ___, and I do, too.", "My ___ doesn't ___, and I don't, either."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add one thing you do NOT agree about: 'My cousin likes ramps, but I like slides.'", frames: ["My ___ likes ___, but I ___."] },
            ],
          },
        },
        {
          after: "Silly sentences: agree with me! (SB 133 G)",
          slide: {
            kind: "fluency",
            title: "Agree chain: me, too! me, either!: talk (3 partners)",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "My dad uses a ramp every day, and I do, too.",
              "I don't like loud machines, and my friend doesn't, either.",
              "I can ride a bike. I can, too.",
              "I don't have a screwdriver. I don't, either.",
              "My friend went to the science fair, and I did, too.",
            ],
            recycle: [
              "A ___ is not as ___ as a ___.",
              "I would like this job because it is exciting.",
              "First, the water falls and hits the turbine.",
              "It is about a beetle that cannot sleep.",
            ],
            rounds: [
              {
                seconds: 70,
                say: "Round 1: Partner A talks about the cues with whole sentences from the box, then Partner B. The listener asks one question.",
              },
              {
                seconds: 55,
                say: "Round 2: New partner. The same talk again in less time. Add one more idea with 'and' or 'because'.",
              },
              {
                seconds: 40,
                say: "Round 3: New partner. The same talk, fast and smooth. The listener tells you one thing they heard.",
              },
            ],
            steps: [
              "Warm up: say the phrases in the box together once, fast.",
              "Stand in two lines facing a partner (line A and line B). In every round A talks first, then B. Keep going; do not stop to fix small things.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
              "At the bell: new partner. Line B moves one step. The same talk, with a little less time.",
            ],
            model: {
              title: "Example talk",
              text: "My dad uses a ramp every day, and I do, too. I don't like loud machines, and my friend doesn't, either. I can ride a bike. I can, too. I don't have a screwdriver. I don't, either.",
            },
            prompts: ["I use ___ every day.", "I don't like ___.", "I can ___.", "I went to ___ yesterday."],
            feedback: fixAgree,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a question chain; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Use the frames and agree with 'I do, too.' or 'I don't, either.'", frames: ["I ___.", "I do, too. / I don't, either."] },
              { level: "Core", task: "Agree with the right helper: can, am, did, do." },
              { level: "Stretch", task: "Agree and add a reason: 'I don't, either, because it is too loud.'", frames: ["I don't, either, because ___."] },
            ],
          },
        },
        {
          after: "@objectives",
          slide: {
            kind: "activity",
            title: "Picture recall: say it again",
            tag: "Review",
            mode: "whole",
            minutes: 3,
            steps: [
              "Look at a picture. Say the word, then a whole sentence with it. Then the teacher taps the picture to show the word.",
              "Pairs: point to a picture and ask 'What's this?' or 'What can you say about it?'. Your partner answers with a whole sentence.",
            ],
            pictures: [
              { word: "flute", from: "Unit 12" },
              { word: "clarinet", from: "Unit 12" },
              { word: "wind turbine", from: "Unit 9" },
              { word: "bee", from: "Unit 5" },
              { word: "djembe", from: "Unit 12" },
              { word: "pollution", from: "Unit 9" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l3-u13-l4": {
      objectives: ["I can talk about an invention for a minute and a half and say it better each time."],
      trim: {
        "Listen and number (SB 134 A)": 5,
        "Match the machine (SB 134 B)": 4,
        "How inventions make our lives better (SB 135 C)": 8,
        "Hard g sounds (SB 135 D)": 5,
        "Underline and circle (SB 135 E)": 4,
        "Sentence builder": 3,
        "Writing practice (Workbook)": 8,
        "Plan and pitch your invention": 10,
        "Big Question Review (SB 134-135)": 5,
        "Something I made (SB 134 Think)": 8,
      },
      add: [
        {
          after: "Two subjects with and: use a plural verb",
          slide: drill({
            title: "Grammar drill: two things, are, and So do I",
            goal: "Change sentences with two things joined by and (they take are or were). Then agree with So do I and Neither do I, and say what the things are used for.",
            chunks: [
              "A ramp and a lever are simple machines.",
              "Are a ramp and a lever simple machines? Yes, they are.",
              "A seesaw and a slide aren't in my house, and a ramp isn't, either.",
              "My brother and I were at the science fair, so we saw a robot.",
              "A: I think the wheel and the lever are great. B: So do I.",
              "A: I can't live without a phone. B: Neither can I.",
              "A lever and a wedge are used for lifting and cutting.",
            ],
            recycle: ["I was reading when a beetle landed on my book.", "A ramp is a machine that helps people go up."],
            prompts: ["A ramp and a lever are machines. (?)", "A pen and a ruler are on the desk. (X)", "The seesaw and the slide are fun. (+ because)", "My brother and I are at the fair. (T: yesterday)", "A ramp and a lever help us. (P: only a ramp)", "I can't live without a phone. (S: Neither can I)"],
            chorus: chorusStep,
            pairs: "Pairs: A holds up a sign card and says a sentence, B changes it. Swap at the clap. When you can, use two signs together, and answer a sentence about you with 'So do I' or 'Neither do I'.",
            real: "Real talk: choose two inventions. Say what they are used for and if you could live without them. Your partner says So do I or Neither do I, or does not agree and gives a reason.",
            slips: "'A ramp and a lever is', 'We was' or 'So I do'",
            feedback: drillFeedbackStep,
            push: "Rounds 1 and 2 hold this lesson's two-subjects grammar; round 3 and the Stretch tier bring back the Level 4 step (So do I, Neither do I, is used for + verb-ing).",
            support: ["A ___ and a ___ are ___.", "A: I think ___. B: So do I."],
            stretch: "Use two signs at once, then ask: 'The wheel and the lever are used for ___ing. Could you live without them?'",
            stretchFrames: ["A ___ and a ___ are used for ___ing.", "I could not live without them, and neither could my ___."],
          }),
        },
        {
          after: "How inventions make our lives better (SB 135 C)",
          slide: {
            kind: "fluency",
            title: "Invention talk 4-3-2",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "Give the same talk about one invention to three friends. In every round, both partners talk. Each round is shorter and smoother.",
            chunks: [
              "I think the wheel makes our lives better because it helps us move things.",
              "A ramp and a lever are simple machines that make work easier.",
              "Imagine life without a light bulb. We would have to use candles.",
              "I don't think we could live without a phone, and I don't think my friend could, either.",
            ],
            recycle: [
              "I use a ___ to ___.",
              "Next, they looked for a clue.",
              "Then electricity goes along the wires to our homes.",
              "The poet is saying that the night is very quiet.",
            ],
            rounds: [
              { seconds: 90, say: "Round 1: Partner A talks about an invention, then Partner B. The listener counts the reasons. Then change partners." },
              { seconds: 60, say: "Round 2: New partner. Partner A gives the same talk in less time, then Partner B. Then change partners." },
              { seconds: 45, say: "Round 3: New partner. Partner A, then Partner B: fast and smooth! The listener asks one follow-up question at the end." },
            ],
            steps: [
              "Choose one invention. Plan: say what it is, how it helps, and what life would be like without it.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together, then go on.",
              "When the bell rings, Partner A has finished and Partner B talks. After both have talked, change partners: move one step to the left.",
              "The listener's job: count the reasons, and ask 'Why?' or 'How does it help?' at the end.",
            ],
            model: {
              title: "Example talk",
              text: "I think the wheel makes our lives better because it helps us move things. A ramp and a lever are simple machines that make work easier. Imagine life without a light bulb. We would have to use candles. I don't think we could live without a phone, and I don't think my friend could, either.",
            },
            prompts: ["The invention I choose is ...", "It helps us ...", "Without it, we would have to ..."],
            feedback: fixPlural,
            teacherNote: "This is the 4/3/2 routine: the same talk with a shorter time and a new listener each time. It builds fluency; it does not fix errors on its own, so the one-minute correction between round 1 and round 2 is what gives the gain in accuracy. Do not add new content between rounds. Listen for 'A ramp and a lever is' (needs are) and a missing -s on 'inventions'.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["I think the ___ makes our lives better.", "It helps us ___."] },
              { level: "Core", task: "Talk for the whole time with a reason." },
              { level: "Stretch", task: "Compare two inventions and say what life would be like without both.", frames: ["The ___ and the ___ are both useful because ___.", "Without them, we would have to ___."] },
            ],
          },
        },
        {
          after: "Sentence builder",
          slide: {
            kind: "writing",
            title: "Fix the verb: two things, are or were",
            routine: "fix it",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Plan: read each sentence. Count the things before the verb. One thing, or two or more?",
              "Write: find the mistake and write the sentence the right way.",
              "Check: read your fixed sentences with the checklist. Then say them aloud.",
            ],
            items: [
              { q: "A ramp and a lever is simple machines.", answer: "A ramp and a lever are simple machines." },
              { q: "My brother and I was at the science fair.", answer: "My brother and I were at the science fair." },
              { q: "The seesaw and the slide is in the playground.", answer: "The seesaw and the slide are in the playground." },
              { q: "A pen, a ruler and a book is on my desk.", answer: "A pen, a ruler and a book are on my desk." },
            ],
            frames: ["A ___ and a ___ are ___.", "___ and I were ___."],
            checklist: ["Two things with 'and': are / were", "One thing alone: is / was", "A capital letter and a full stop"],
            sayIt: "Read your fixed sentences to your partner, then say them again without looking.",
            teacherNote: "Correction is clearer when it focuses on one error type with a short reason. Here it is just the verb after 'and'. In Vietnamese the verb does not change, so 'is' for two things is a very natural mistake. Do item 1 together and say why: two things, so are. The sayIt step makes the fixed form a spoken habit, not only a written one.",
            tiers: [
              { level: "Support", task: "Fix items 1 and 3 with the frames." },
              { level: "Core", task: "Fix all four sentences." },
              { level: "Stretch", task: "Write two new sentences with a mistake for your partner to fix, one with two things and one with three." },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l3-u13-l5": {
      objectives: ["I can say 'I do, too' and 'I don't, either' about inventions without stopping."],
      trim: {
        "Agree and run: the invention race": 5,
        "Remember it!": 4,
        "Grammar detectives: Is / Is Not": 8,
        "Same or different? The invention match": 10,
        "Champion talk: 3 rounds": 9,
        "Grammar mystery: Pip and Bolt": 6,
      },
      add: [
        {
          after: "Grammar: too and either",
          slide: drill({
            title: "Grammar drill: too, either, So do I, used for",
            goal: "Say it all: agree with too and either, answer with So do I and Neither do I, and say what things are used for. The last round is real talk.",
            chunks: [
              "I use a bike every day, and my dad does, too.",
              "I don't use a microwave, and my friend doesn't, either.",
              "A: I think the light bulb is great. B: So do I.",
              "A: I can't cook. B: Neither can I.",
              "A ramp is used for moving heavy things, and a lever is used for lifting them.",
              "What is a light bulb used for? It is used for making light.",
              "A: I use a phone every day. B: I don't. I prefer books.",
            ],
            recycle: ["It was so loud that I covered my ears.", "If we move to the city, I will go to a new school.", "I used to be afraid of the dark, but now I can sleep with the light off."],
            prompts: ["I use a bike every day. (S: So do I)", "I don't use a microwave. (S: Neither do I)", "I can't cook. (S: Neither can I)", "A ramp is used for moving things. (?)", "A ramp moves heavy things. (say it with used for)", "I like robots. (X: I don't.)"],
            chorus: chorusStep,
            pairs: "Pairs: A holds up a sign card and says a sentence, B changes it or answers it with too, either, So do I or Neither do I. Swap at the clap. Use two signs together when you can.",
            real: "Real talk, like the champion talk: say three true things about the inventions you use and do not use. Your partner answers with So do I, Neither do I, or 'I do.' / 'I don't.', and each of you says what one invention is used for.",
            slips: "'I don't, too', 'So I do' or 'used for move'",
            feedback: drillFeedbackStep,
            push: "This is the last lesson of the unit, so the drill holds both the unit's too and either and the Level 4 step (So do I, Neither do I, is used for + verb-ing) in one talk.",
            support: ["I use a ___, and my ___ does, too.", "A: I ___. B: So do I."],
            stretch: "Use two signs at once, then say what the thing is used for and why you need it: 'A: I could not live without a phone. B: Neither could I. It is used for ___ing, so ...'",
            stretchFrames: ["A: I ___. B: So / Neither ___ I.", "It is used for ___ing, so ___."],
          }),
        },
        {
          after: "Same or different? The invention match",
          slide: {
            kind: "fluency",
            title: "Same talk, new partner: inventions",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Do the same talk three times with new partners. In every round, both partners talk. Each time, agree faster and say it better.",
            chunks: [
              "I use a bike every day, and my dad does, too.",
              "I don't use a microwave, and my friend doesn't, either.",
              "We both think the light bulb is a great invention.",
              "I could not live without a phone, and I don't think you could, either.",
            ],
            recycle: [
              "I'd like to try the ___ because ...",
              "At the end, everybody laughed!",
              "Water is renewable, so we can use it again and again.",
              "I was eating breakfast.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells two things they use and one they don't, then Partner B. The listener agrees, or says 'Really? I do.' Then change partners." },
              { seconds: 60, say: "Round 2: New partner. Same talk, same ideas, in less time. Partner A, then Partner B. Then change partners." },
              { seconds: 45, say: "Round 3: New partner. Same talk once more, as smooth as you can! Partner A, then Partner B." },
            ],
            steps: [
              "Plan: choose two inventions you use and one you do not use.",
              "Partner A says three sentences, then Partner B says three. The listener agrees with 'too' or 'either', or says they are different.",
              "Teacher: after round 1, stop for one minute. Fix two mistakes on the board (no names), then go on with round 2.",
              "In round 3, finish with a 'We both ...' sentence. How many things do you have in common?",
            ],
            model: {
              title: "Example talk",
              text: "I use a bike every day, and my dad does, too. I don't use a microwave, and my friend doesn't, either. We both think the light bulb is a great invention. I could not live without a phone, and I don't think you could, either.",
            },
            prompts: ["I use a ___ every day.", "I don't use a ___.", "Really? I do. / I do, too.", "We both ___."],
            feedback: fixAgree,
            teacherNote: "Task repetition: the same task again with a new partner means the speaker can pay attention to form and speed, because the ideas are already there. Mix the pairs so no one repeats with the same friend. In rounds 2 and 3 the children should sound more natural. Listen for the helper (do, does, am, can) matching the first sentence, and for the word order of 'We both ...'.",
            tiers: [
              { level: "Support", task: "Say two sentences with the frames and agree with 'I do, too.' or 'I don't, either.'", frames: ["I use a ___.", "I do, too. / I don't, either."] },
              { level: "Core", task: "Say three sentences and agree with the right helper." },
              { level: "Stretch", task: "Add a reason to every agreement: 'I do, too, because it saves time.'", frames: ["I do, too, because ___.", "I don't, either, so ___."] },
            ],
          },
        },
        {
          after: "Champion talk: 3 rounds",
          slide: {
            kind: "writing",
            title: "Read, then write: two friends and inventions",
            routine: "model, then write",
            mode: "solo",
            minutes: 6,
            steps: [
              "Plan: read the model. Underline the words 'too', 'either' and 'both'. Then jot three key words about you and a friend.",
              "Write: write a short paragraph of four sentences about you and a friend. Use too, either and both, and finish with a 'We both ...' sentence.",
              "Check: use the checklist. Then read your sentences aloud to your partner.",
            ],
            text: {
              title: "Me and my cousin",
              text: "My cousin and I use a bike every day, and my dad does, too. My mom doesn't ride a bike, and my brother doesn't, either. We all use a light bulb at night because we like to read. We both think the wheel is a great invention.",
            },
            frames: ["My ___ uses ___, and I do, too.", "My ___ doesn't ___, and I don't, either.", "We both ___.", "A ___ is used for ___ing."],
            checklist: ["Positive first: too. Negative first: either", "The helper matches the first sentence", "One sentence with the Level 4 step: 'So do I' / 'Neither do I', or 'A ___ is used for ___ing.'", "A capital letter and a full stop in every sentence"],
            sayIt: "Read your three sentences to your partner. Then say them without looking.",
            teacherNote: "A short model, then a short piece of writing in the same pattern: children copy a pattern they have just read. This is a warm-up for the longer champion paragraph that follows, so keep it to four sentences. Praise the helper match ('does' after 'dad') and listen for a clear spoken 'either'.",
            tiers: [
              { level: "Support", task: "Copy the first frame and fill it in, then write one more sentence." },
              { level: "Core", task: "Write four sentences with too, either and both." },
              { level: "Stretch", task: "Write five sentences and add one 'because' reason.", frames: ["I do, too, because ___."] },
            ],
          },
        },
        {
          after: "@objectives",
          slide: {
            kind: "activity",
            title: "Picture recall: say it again",
            tag: "Review",
            mode: "whole",
            minutes: 3,
            steps: [
              "Look at a picture. Say the word, then a whole sentence with it. Then the teacher taps the picture to show the word.",
              "Pairs: point to a picture and ask 'What's this?' or 'What can you say about it?'. Your partner answers with a whole sentence.",
            ],
            pictures: [
              { word: "flute", from: "Unit 12" },
              { word: "clarinet", from: "Unit 12" },
              { word: "wind farm", from: "Unit 9" },
              { word: "electricity", from: "Unit 9" },
              { word: "ladybug", from: "Unit 5" },
              { word: "djembe", from: "Unit 12" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Me, too! Me, either! An invention talk",
        prompt: "Talk to a grown-up or a brother or sister about inventions. Say what you use and don't use, and agree or say you are different. Show the inventions!",
        length: "60-90 seconds",
        steps: [
          "Choose three inventions. Say one sentence about each: I use it or I don't use it.",
          "Practise three times with someone at home: they agree with 'too' or 'either', or say they are different.",
          "Record it once. Keep going. If you cannot find a word, use other words and do not stop.",
          "Say one sentence about what you have in common: 'We both ...'.",
          "Ask the grown-up to answer one of your sentences with 'So do I' or 'Neither do I'. Then say what one invention is used for: 'A ___ is used for ___ing.'",
        ],
        maxSeconds: 180,
        kidSummary: "Say what you use and don't use. Use too and either correctly, and keep talking without long stops.",
        words: ["lever", "ramp", "light bulb", "wheel and axle", "invention", "useful"],
        grammar: ["___, and I do, too.", "___ doesn't ___, and I don't, either.", "We both ___.", "A: I ___. B: So do I. / Neither do I.", "A ___ is used for ___ing."],
        rubric: [
          { label: "Too and either", description: "Uses 'too' after a positive sentence and 'either' after a negative one, with the right helper.", weight: 3 },
          { label: "Inventions and reasons", description: "Talks about three inventions with at least one reason.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops. If a word is missing, uses other words and goes on.", weight: 3 },
          { label: "Clear sounds", description: "Says 'either' and the final -s of 'uses', 'doesn't' and 'inventions' clearly.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["I use a ___, and my ___ does, too.", "I don't use a ___, and my ___ doesn't, either."], tips: ["Hold up each invention as you say it."] },
          { level: "Core", who: "Most children", frames: ["My ___ uses a ___, and I do, too.", "My ___ doesn't ___, and I don't, either, because ___.", "We both ___."], tips: ["Check that the helper matches the first sentence."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["I could not live without a ___, and I don't think you could, either.", "Before ___ was invented, people ___."], tips: ["Add what life was like before the invention."] },
        ],
      },
    },
  },
};
