import type { UnitLab } from "@/lib/lessonDecks/lab";
import type { Slide } from "@/lib/lessonDecks/types";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 3, Unit 18 "Exploring the
// Ocean" (src/lib/lessonDecks/lab.ts puts it into the decks). Children are 8-10 (SKY 1).
// Every lesson gets one fluency routine (the unit's language said again and again as whole
// sentences, a little faster each round, with Unit 17's phrases mixed back in) and one
// short writing routine (plan, write, check, then say it). Lessons 2, 4 and 6 end with a
// recorded talk for home that repeats the class routine. Time comes from games, warm-ups and
// repeats, never from the book pages or the grammar. All text is original.

const fixTip =
  "Say every final -s and -ed clearly yourself: children copy what they hear, and many Vietnamese learners drop final sounds.";

const feedbackSea =
  "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). For grammar, prompt the child to fix it instead of saying it for them: start the phrase and pause ('The water hurt...?' with rising voice), point to the frame on the board, or hold up a finger for the missing -s or -ed. Example: a child says 'The water hurt my eyes' about today: say 'Today the water ...?' and wait for 'hurts'. For a sound, a quick recast is fine: say 'goggles' clearly and the child echoes it. After the last round, stop for one minute: put two mistakes on the board and let the class fix them. " +
  fixTip;

const feedbackRetell =
  "During a telling, listen and do not stop the talk. Note two or three mistakes (no names). Between round 1 and round 2, stop for one minute: write two sentences with a mistake on the board ('The explorer want to see the ocean.' 'The result was that she see amazing fish.') and let the class fix them; children then use the fixed form in round 2. Prompt, do not tell: start the phrase and pause ('The explorer wanted ...?'), point to the frame, or hold up a finger for the missing -ed. For a sound, say it right and let the child echo it. " +
  fixTip;

const feedbackWant =
  "During a round, listen and do not stop the talk. Note two or three mistakes (no names). Prompt the child to fix grammar: with he, she or it, hold up a finger and say 'She want...?' with rising voice until the child adds -s ('wants'); for 'She wants go', point to the word to on the frame card; for 'Does she has to ...?', repeat it with rising voice, then say 'Does she ...?' and pause for 'have'. For a sound, a quick recast is fine ('needs' with its clear -z, then the child echoes). After the last round, stop for one minute: put two mistakes on the board and let the class fix them. " +
  fixTip;

const feedbackAlthough =
  "During a round, listen and do not stop the talk. Note two or three mistakes (no names). Prompt the child to fix it: for 'Although it was cold, but we swam', cover the word but with your finger and say 'Although it was cold, ...?' and pause; for 'We swam. Although it was cold.', point to the frame and say 'We swam although ...?'; for a dropped -ed ('Although the water freeze'), hold up a finger for the ending. Between round 1 and round 2, stop for one minute: put two mistakes on the board and let the class fix them. For a sound, say it right and let the child echo it. " +
  fixTip;

const feedbackTalk =
  "During a round, listen and do not stop the talk. Note two or three mistakes (no names). Between round 1 and round 2, stop for one minute: put two mistakes on the board ('Our group want to explore the deep sea.' 'We need take a camera.') and let the class fix them; children then say the fixed form in rounds 2 and 3. Prompt, do not tell: start the phrase and pause ('Our group wants ...?'), point to the word to on the frame, or hold up a finger for the missing -s. For a sound, say it right and let the child echo it. " +
  fixTip;


const drillFeedback =
  "Prompt, do not tell: for 'She want to swim' hold up a finger for the -s; for 'She wants swim' point to the word to on the frame card; for 'Does she has to go?' say 'Does she ...?' and pause for 'have'; for 'If I will live under the sea' or 'If I would live under the sea' cover the word will / would and say 'If I ...?' with a rising voice until the child says 'lived'; for 'I would goes' say 'I would ...?' and pause for the plain verb. For 'Although it was cold, but we swam' cover the word but. Say the final -s, -ed and the n't of wouldn't clearly yourself and let the child echo: Vietnamese learners often drop final sounds. In round 3 do not correct every slip: note the two that matter and use them in the one-minute fix next lesson.";

// One grammar drill: a sentence changed fast by a sign, in chorus, then pairs, then real talk.
function drill(o: {
  title: string;
  goal: string;
  chunks: string[];
  recycle: string[];
  prompts: string[];
  real: string;
  slips: string;
  support: string[];
  stretch: string;
  stretchFrames: string[];
  signNote?: string;
  extra?: string;
}): Slide {
  return {
    kind: "fluency",
    title: o.title,
    routine: "grammar drill",
    mode: "pairs",
    minutes: 7,
    goal: o.goal,
    chunks: o.chunks,
    recycle: o.recycle,
    rounds: [
      { seconds: 60, say: "Chorus: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / so / when / although, T = change the time or tense, P = change the person). The class says the new sentence together." + (o.signNote ? " " + o.signNote : "") },
      { seconds: 90, say: "Pairs: A holds up a sign card and says a sentence, B changes it. Swap at the clap. Use two signs together when you can: X + or T P." },
      { seconds: 90, say: o.real },
    ],
    steps: [
      "Listen to the sentence. Look at the sign. Change the sentence and say the WHOLE new sentence, with the -s and the -ed where they belong.",
      "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names, often " + o.slips + "), fix them together, then go on.",
      "In round 2 swap roles at the clap: the person with the card checks that the new sentence is right.",
      "In round 3 the drill becomes real talk: say something true about your own life, and remember one thing your partner said to tell the class.",
    ],
    prompts: o.prompts,
    feedback: drillFeedback,
    teacherNote:
      "A drill only helps when the last step is real: round 3 has the children talk about their own lives, so the form is used for meaning. Keep it brisk (about two seconds a sentence in chorus) and use the signs one at a time first, then two together. Mark nothing in writing: this is about speed and accuracy in speech." + (o.extra ? " " + o.extra : ""),
    tiers: [
      { level: "Support", task: "Use only the ? and X signs with the frames on the board, and say the new sentence once.", frames: o.support },
      { level: "Core", task: "Change every sentence, with the + sign and a reason, and change the person too." },
      { level: "Stretch", task: o.stretch, frames: o.stretchFrames },
    ],
  };
}

// The unit's one Level 4 step (Oxford Discover 4 grammar): the second conditional.
const stepTitle = "Level 4 step: The second conditional (If ... would)";
const step: Slide = {
  kind: "grammar",
  title: stepTitle,
  hook: "Dreaming? Put If + past simple in the first part and would + verb in the second.",
  form: [
    { label: "If part", pattern: "If + past simple: If I lived under the sea, ..." },
    { label: "Result part", pattern: "would + plain verb: ... I would ride a dolphin to school." },
    { label: "Either order", pattern: "I would ride a dolphin to school if I lived under the sea. (no comma in the middle)" },
    { label: "Question and answer", pattern: "What would you do if you saw a shark? Would you swim away? Yes, I would. / No, I wouldn't." },
    { label: "Rules with must", pattern: "must / mustn't / don't have to + plain verb: A diver must check the air. You mustn't touch the coral. You don't have to wear a coat." },
  ],
  explanation: [
    "We use the second conditional to talk about things that are not true now, or that probably will not happen: dreams, wishes and 'what if' ideas. I do not live under the sea, but I can imagine it: 'If I lived under the sea, I would ride a dolphin to school.'",
    "It grows out of this unit's grammar. You already say 'I want to see a whale.' Now you can say 'If I saw a whale, I would take a photo.' Look at the verb after If: it is in the past (lived, had, saw), but the meaning is NOT about the past. It is a dream about now. The second part always has would and then the plain verb, with no -s and no to. With the verb be we say were for every person: 'If I were a diver, I would check my air every time.'",
    "Do not mix this up with the first conditional from Unit 4. 'If it rains, we will stay home' is a real plan. 'If I had a submarine, I would explore the deep sea' is a dream. You will meet this grammar again in Oxford Discover 4. Also remember the unit's rules: have to is a rule, must is a strong rule, mustn't means 'do not' and don't have to means 'you can choose'.",
  ],
  examples: [
    { text: "If I lived under the sea, I would ride a dolphin to school.", note: "A dream: the If part is past simple." },
    { text: "If I had a submarine, I would explore the deep sea.", note: "had + would explore." },
    { text: "She would take a camera if she went to the coral reef.", note: "The two parts can change places; no comma." },
    { text: "What would you do if you saw a shark? I would swim away.", note: "A question with would." },
    { text: "Would you dive in the dark? No, I wouldn't. I would be scared.", note: "Short answer with wouldn't." },
    { text: "A diver must check the air, but he doesn't have to wear a coat. He mustn't touch the coral.", note: "Rules: must, don't have to and mustn't." },
  ],
  pitfalls: [
    { wrong: "If I will live under the sea, I would ride a dolphin.", right: "If I lived under the sea, I would ride a dolphin.", why: "After If we use the past simple for a dream, not will." },
    { wrong: "If I would have a submarine, I would explore.", right: "If I had a submarine, I would explore.", why: "would belongs only in the result part. The If part has the past simple." },
    { wrong: "She would goes to the reef.", right: "She would go to the reef.", why: "After would the verb is always plain: no -s, no -ed, no to." },
  ],
};

export const odL3U18Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l3-u18-l1": {
      objectives: ["I can say why people use goggles and what sea animals do, fast and without stopping."],
      trim: {
        "Stand on the line": 3,
        "Sea sort: animal or plant? Group, describe, name": 4,
        "Have you seen it? (SB 176 B)": 8,
        "Where in the world? (SB 177 Think)": 3,
        "Who am I? Clue game": 3,
      },
      add: [
        {
          after: "Why do people use goggles? (SB 176 C)",
          slide: {
            kind: "fluency",
            title: "Goggles talk: say it all in one breath (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "People use goggles because the water hurts their eyes.",
              "Without goggles, the water gets in my eyes.",
              "I wore goggles when I swam in the pool.",
              "The otter floats on its back and eats.",
              "I want to see a humpback whale!",
            ],
            recycle: [
              "First, go along the river. Then walk up the hill.",
              "A gardener looks after the garden.",
              "Glass is clear, but it breaks easily.",
              "We never use a helicopter because it is too expensive.",
            ],
            rounds: [
              {
                seconds: 60,
                say: "Round 1: Partner A talks about the cues with whole sentences from the box, then Partner B. The listener asks one question.",
              },
              {
                seconds: 45,
                say: "Round 2: New partner. The same talk again in less time. Add one more idea with 'and' or 'because'.",
              },
              {
                seconds: 30,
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
              text: "People use goggles because the water hurts their eyes. Without goggles, the water gets in my eyes. I wore goggles when I swam in the pool. The otter floats on its back and eats.",
            },
            prompts: ["(card: goggles)", "(card: pool)", "(card: otter)", "(card: whale)", "(card: eyes)"],
            feedback: feedbackSea,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with a friend, with the frames on the board.", frames: ["People use goggles because ___.", "I wore goggles when I ___."] },
              { level: "Core", task: "Say the sentence alone, without looking at the board." },
              { level: "Stretch", task: "Add a second reason: 'People use goggles because the water hurts their eyes, and they want to see the fish.'", frames: ["People use ___ because ___, and ___."] },
            ],
          },
        },
        {
          after: "Goggles talk: say it all in one breath (3 partners)",
          slide: drill({
            title: "Grammar drill: want to, need to, ask it, say no",
            goal: "Say a want to or need to sentence about the sea, then change it fast with a sign.",
            chunks: [
              "I want to see a whale.",
              "Divers need to wear goggles because the water hurts their eyes.",
              "My sister wants to swim in the sea.",
              "Does he need to take a boat? No, he doesn't.",
              "We don't have to wear coats because the water is warm.",
              "I want to dive, but I have to wait for my teacher.",
            ],
            recycle: ["By the time the explorers arrived, the ship had left.", "If we move to the city, I will go to a new school.", "Have you watered them yet?"],
            prompts: ["I want to see a whale.  (sign: ?)", "Divers need to wear goggles.  (sign: X)", "She wants to swim.  (sign: +)", "He needs a boat.  (sign: T)", "I have to wait.  (sign: P)"],
            real: "Real talk with a new partner: What do you want to do at the sea? What do you have to do before school? Answer in whole sentences. Then tell the class one thing your partner wants to do.",
            slips: "'She want to swim', 'She wants swim', 'Does she has to'",
            support: ["I want to ___.", "Do you want to ___? Yes, I do. / No, I don't."],
            stretch: "Use T to say what you wanted, and then say what you would like: 'I wanted to see a whale, but I had to wait. I would like to see a whale one day.'",
            stretchFrames: ["I wanted to ___, but I had to ___.", "I would like to ___ one day."],
            extra: "The Stretch gives a first taste of would, which grows into the second conditional in lesson 3.",
          }),
        },
        {
          after: "Sea sort: animal or plant? Group, describe, name",
          slide: {
            kind: "writing",
            title: "My favorite sea animal: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details and the closing sentence.",
              "Plan: pick one sea animal. Fill the four boxes with a few words each, not whole sentences. Ask yourself: where, what, why?",
              "Write: turn your notes into one paragraph. Use because and also.",
              "Check: tick the checklist. Swap with a partner: they underline one because sentence and tell you one fact they liked.",
              "Teacher: while they write, look only at the plural -s (otters) and the -s after one animal (it floats, it eats). Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: The otter",
              text: "The otter is my favorite sea animal because it is so clever. It lives in the cold ocean, and it floats on its back. Also, it uses a rock to open a hard shell, and then it eats the food inside. Otters sleep in the kelp, so the waves cannot carry them away. Because otters are smart and playful, I want to see one someday.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is your favorite sea animal? Say why you like it." },
              { label: "Detail 1: where it lives", prompt: "Where does it live? What is the water like?" },
              { label: "Detail 2: what it does", prompt: "What does it eat? What does it do? Use 'Also, ...'" },
              { label: "Closing", prompt: "End with what you want to do. 'I want to see one someday.'" },
            ],
            frames: ["The ___ is my favorite sea animal because ___.","It lives in ___.","Also, it ___.","I want to ___ someday."],
            checklist: [
              "My first sentence says my animal and why I like it",
              "Details: where it lives and what it does (what it eats, too)",
              "One animal: it floats, it eats. More than one animal: otters sleep, the -s on the noun",
              "A capital letter at the start and a full stop at the end of every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. It grows the earlier expand-a-sentence work (where, what, why) into a whole description paragraph with the unit's sea words and because. Mark only two targets, the plural -s and the -s after one animal, with a dot on the line; the child finds and fixes the mistake. Do the topic sentence together on the board first.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["The ___ is my favorite sea animal because ___.","It lives in ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence that compares: 'The otter is smaller than the whale, but it is clever.'" },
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
              { word: "subway", from: "Unit 10" },
              { word: "island", from: "Unit 17" },
              { word: "glass", from: "Unit 14" },
              { word: "fire engine", from: "Unit 10" },
              { word: "gardener", from: "Unit 16" },
              { word: "soil", from: "Unit 15" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      drop: ["Dive into what we know"],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l3-u18-l2": {
      objectives: ["I can retell an explorer's problem, idea and result three times, faster each time."],
      trim: {
        "Picture walk": 5,
        "What do I know about diving?": 3,
        "Monitor and clarify: question-mark notes": 6,
        "Read it in different ways": 6,
        "Gist talk": 4,
        "Organize: problem, idea, result": 4,
        "Poster talks": 8,
        "A short biography": 6,
      },
      add: [
        {
          after: "Gist talk",
          slide: {
            kind: "fluency",
            title: "Explorer story: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Retell the same explorer story three times. Each time is shorter, smoother and faster.",
            chunks: [
              "The explorer wanted to see the deep ocean.",
              "The problem was that people could not breathe underwater.",
              "Her idea was to find a way to bring air down.",
              "The result was that she saw amazing sea life.",
              "I think exploring is important because we learn about the sea.",
            ],
            recycle: [
              "The journey started in ... and ended in ...",
              "I put the beans in the vegetable box.",
              "My grandmother wears eyeglasses when she reads.",
              "In my ending, Hector uses the sun's energy.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells the story with the key-word cards: problem, idea, result. Then Partner B tells it. The listener counts the three parts on their fingers. Then change partners." },
              { seconds: 45, say: "Round 2: New partner. Partner A tells it again in less time, then Partner B. The listener says one thing that was better this time. Then change partners." },
              { seconds: 30, say: "Round 3: New partner. Partner A tells it fast and smooth, then Partner B. The listener asks one follow-up question at the end." },
            ],
            steps: [
              "Look at the key-word cards on the board: wanted, problem, idea, result. Use them, not your notes.",
              "Teacher: after round 1, stop for one minute. Write two mistakes you heard on the board (no names) and let the class fix them; then go on with round 2.",
              "In each round, Partner A tells the story, then Partner B tells it. When the bell rings, find a new partner.",
              "Listener jobs: count the three parts, then say what was better, then ask one question.",
            ],
            model: {
              title: "Example talk",
              text: "The explorer wanted to see the deep ocean. The problem was that people could not breathe underwater. Her idea was to find a way to bring air down. The result was that she saw amazing sea life.",
            },
            prompts: ["(card: wanted)", "(card: problem)", "(card: idea)", "(card: result)"],
            feedback: feedbackRetell,
            teacherNote: "It is the same story three times on purpose: by the second and third telling the children are not searching for words, so they speak faster and more smoothly. Fluency alone does not fix grammar, so the one-minute fix between round 1 and round 2 is the key step: children can use a correction straight away when it comes between the first and second telling. Use the explorer from the lesson's reading; the chunks only give the shape. Listen for -ed on wanted and -s on 'the result was'.",
            tiers: [
              { level: "Support", task: "Point to each key-word card and say one sentence for it.", frames: ["The explorer wanted to ___.", "The problem was that ___.", "Her idea was to ___.", "The result was that ___."] },
              { level: "Core", task: "Tell all three parts without the frames." },
              { level: "Stretch", task: "Add why it matters: 'I think it is important because ...'", frames: ["I think exploring is important because ___."] },
            ],
          },
        },
        {
          after: "Explorer story: tell it again, faster",
          slide: drill({
            title: "Grammar drill: wanted to, had to, ask it, say no",
            goal: "Say a want to or have to sentence about the explorer, then change the time with the T sign.",
            chunks: [
              "The explorer wanted to see the deep ocean.",
              "She needed to carry air, so she wore a tank.",
              "Divers had to learn the rules before they dived.",
              "Did she want to go alone? No, she didn't.",
              "She didn't have to go, but she wanted to.",
              "I want to explore, although it is dangerous.",
            ],
            recycle: ["We have grown tomatoes since May.", "By the time the explorers arrived, the ship had left."],
            prompts: ["The explorer wants to dive.  (sign: T)", "Divers need to check the air.  (sign: ?)", "She has to wear a tank.  (sign: X)", "He wants to go.  (sign: +)", "They want to swim.  (sign: P)"],
            real: "Real talk with a new partner: What did you want to do last weekend? What did you have to do? Use wanted to and had to. Then tell the class one thing your partner wanted to do.",
            slips: "'She wanted to saw', 'Did she wanted', the dropped -ed on wanted",
            support: ["She wanted to ___.", "Did she want to ___? Yes, she did. / No, she didn't."],
            stretch: "Say what would change the story: 'She wanted to stay longer. If she had more air, she would stay down longer.'",
            stretchFrames: ["If she had ___, she would ___."],
            extra: "The Stretch previews if + past simple, would + verb; the full step comes in lesson 3.",
          }),
        },
        {
          after: "Organize: problem, idea, result",
          slide: {
            kind: "writing",
            title: "A diver's day: listen and rebuild",
            routine: "dictogloss",
            mode: "groups",
            minutes: 6,
            steps: [
              "Rule reminder: wanted to + plain verb ('She wanted to see') and -ed for the past.",
              "Listen to the text the first time. Do not write.",
              "Listen the second time and write key words: verbs, sea words and numbers.",
              "In your group, rebuild the text. Check it against the checklist, then read your text aloud.",
            ],
            text: {
              title: "A diver's day",
              text: "A young diver loved the sea. She wanted to see the deep water, but she had a problem. She could not stay down for long. So she wore a tank and swam slowly past the kelp. At last she saw bright coral and a shy octopus. She smiled and said, 'The ocean is amazing!'",
            },
            checklist: [
              "Every sentence starts with a capital letter and ends with a full stop",
              "-ed or a past form on the verbs (wanted, loved, swam)",
              "wanted to + the plain verb (wanted to see, not wanted to saw)",
            ],
            sayIt: "Read your group's text aloud together, then close the page and say it again from your key words.",
            teacherNote: "Dictogloss (read twice, rebuild in groups) makes children notice the exact grammar they did not hear. Read at natural speed, with clear final -ed and -s. Children's versions will differ from the original: accept any version with the same meaning and correct grammar, and show the original text last.",
            tiers: [
              { level: "Support", task: "Get the key words on the board and rebuild three sentences.", frames: ["A diver ___ the sea.", "She wanted to ___."] },
              { level: "Core", task: "Rebuild the whole text with your group." },
              { level: "Stretch", task: "Rebuild it and write a new ending with 'although'." },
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
              { word: "waterfall", from: "Unit 17" },
              { word: "glass", from: "Unit 14" },
              { word: "pitcher", from: "Unit 14" },
              { word: "ambulance", from: "Unit 10" },
              { word: "helicopter", from: "Unit 10" },
              { word: "hail", from: "Unit 17" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My explorer story",
        prompt: "Tell the story of an ocean explorer, from our reading or from your own idea. Say the problem, the idea and the result. Show a drawing of the explorer.",
        length: "60-90 seconds",
        steps: [
          "Look at your notes and the key words from class: wanted, problem, idea, result.",
          "Practise your story three times to a grown-up or a toy. Each time say it a little faster and smoother.",
          "Record it once. Look at the camera and keep talking, even if you make a small mistake.",
          "The last time, say it without looking at your notes.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell the problem, the idea and the result of an explorer's story, and keep talking without long stops.",
        words: ["explorer", "diver", "goggles", "coral", "octopus", "freezing"],
        grammar: ["wanted to + verb", "The problem was ... / The result was ..."],
        rubric: [
          { label: "Three parts", description: "Tells the problem, the idea and the result of the story in order.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "wanted to", description: "Uses wanted to + a plain verb correctly at least once, with clear -ed.", weight: 2 },
          { label: "Sea words", description: "Uses words from the unit: diver, goggles, coral, octopus.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["The explorer wanted to ___.", "The problem was that ___.", "The result was that ___."], tips: ["Point to your drawing as you speak."] },
          { level: "Core", who: "Most children", frames: ["The explorer wanted to ___ but the problem was that ___.", "Her idea was to ___.", "The result was that ___."], tips: ["Say who and what in every part."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Although it was hard, she wanted to ___.", "I think exploring is important because ___."], tips: ["Add your opinion and use 'although' once."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l3-u18-l3": {
      objectives: ["I can ask and answer questions with want to, need to and have to, fast and without stopping."],
      trim: {
        "Which ocean animal? (SB 180 Think)": 3,
        "A floating research lab (SB 180 B)": 4,
        "Song time (SB 181 D)": 5,
        "Pack for an exploration": 7,
        "Discover the rule": 8,
        "Our big idea": 3,
      },
      add: [
        {
          after: "want to, need to, have to",
          slide: step,
        },
        {
          after: stepTitle,
          slide: drill({
            title: "Grammar drill: want to, need to, then If ... would",
            goal: "Say want to, need to and have to sentences fast, then make a dream sentence with If ... would.",
            chunks: [
              "She wants to swim with a dolphin.",
              "Divers need to check their air.",
              "Does he have to wear a life jacket? Yes, he does.",
              "We don't have to hurry, but we must be careful.",
              "If I lived under the sea, I would ride a dolphin to school.",
              "If I had a submarine, I would explore the deep sea.",
              "What would you do if you saw a shark?",
            ],
            recycle: ["If we move to the city, I will go to a new school.", "By the time the explorers arrived, the ship had left.", "First the seeds are planted. Then they are watered."],
            prompts: ["She wants to swim.  (sign: ?)", "Divers need to check the air.  (sign: X)", "We have to wear jackets.  (sign: P)", "I live under the sea.  (sign: If)", "I have a submarine.  (sign: If)"],
            signNote: "In the last part of the round use the new sign If: say a sentence and the class turns it into a dream (I live ... -> If I lived ..., I would ...).",
            real: "Real talk, the Level 4 step: ask your partner 'What would you do if you lived under the sea?' and answer 'If I lived under the sea, I would ...'. Then ask 'What would you take if you explored the ocean?' Tell the class one thing your partner would do.",
            slips: "'If I will live', 'If I would live', 'I would goes', the missing -s on wants and needs",
            support: ["I want to ___.", "If I ___, I would ___."],
            stretch: "Join the step with rules: 'If I were a diver, I would check my air every time, because a diver must be careful. I mustn't touch the coral, but I don't have to wear a coat.'",
            stretchFrames: ["If I ___, I would ___, because I must ___.", "I mustn't ___, but I don't have to ___."],
            extra: "The first lesson with the step: do rounds 1 and 2 on the unit's want / need / have to, and keep the If ... would for round 3 and the Stretch so that nobody is lost.",
          }),
        },
        {
          after: "Want and need chart (SB 181 G)",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: 4-3-2: my trip with before and after",
            repeatOf: { unit: 17, title: "4-3-2: my trip with before and after" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "You gave this talk in Unit 17. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "Before we left, we packed a map and a big bag.",
              "After we crossed the river, we had lunch.",
              "We saw the waterfall after we walked along the coast.",
              "Before it got dark, we sat around the fire.",
              "After we came home, I wrote in my journal.",
            ],
            recycle: ["Walk around the pond and then across the bridge.", "How do I get to the library?"],
            rounds: [
              {
                seconds: 60,
                say: "Round 1: Partner A tells about the trip, then Partner B. Use before and after. The listener does not speak. Then change partners.",
              },
              {
                seconds: 50,
                say: "Round 2: Partner A tells the same trip again in less time, then Partner B. Then change partners.",
              },
              { seconds: 40, say: "Round 3: Partner A tells it a third time, faster and smoother, then Partner B!" },
            ],
            steps: [
              "Remember: this is the talk from Unit 17. Look at the phrases for 30 seconds, then put them away if you can.",
              "Plan quickly: draw three small pictures of your trip, in order. Say one before or after sentence for each.",
              "Round 1: Partner A tells the trip, then Partner B. The listener has a job: count how many before / after sentences they hear. Then change partners.",
              "Rounds 2 and 3: Partner A tells it, then Partner B, then change partners. Same trip, less time.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "Before we left, we packed a map and a big bag. After we crossed the river, we had lunch. We saw the waterfall after we walked along the coast. Before it got dark, we sat around the fire.",
            },
            prompts: [
              "(picture 1: packing)",
              "(picture 2: the journey)",
              "(picture 3: the best part)",
            ],
            feedback: "During a round, do not stop the talk. Listen for the past -ed ending (we crossed, we packed), the subject after before / after ('Before arrive at the coast' should be 'Before we arrived'), and the comma when the sentence starts with Before or After. Between rounds 1 and 2, stop for one minute and put two of these on the board; the class fixes them. Prompt the child to self-correct: start the phrase and pause ('After we cross... ?'), hold up a finger for the missing -ed, or repeat the error with a rising voice and wait. For a sound, say it right and let the child echo it. Say every final -ed and -s clearly yourself. Example for this unit: if a child says 'Before we leave, we pack a map' for a past trip, say 'Before we ...?' and hold up a finger for -ed, or repeat 'Before we leave?' with a rising voice.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Point to your three pictures and say one sentence for each.",
                frames: ["Before we ___, we ___.", "After we ___, we ___."],
              },
              { level: "Core", task: "Tell about your whole trip with before and after, without looking at the frames." },
              {
                level: "Stretch",
                task: "Add a feeling and a reason: 'After we saw the waterfall, I felt happy because it was beautiful.'",
                frames: ["After ___, I felt ___ because ___."],
              },
            ],
          },
        },
        {
          after: "Learn Grammar and circle (SB 181 F)",
          slide: {
            kind: "writing",
            title: "What a diver needs: plan, write, check",
            routine: "paragraph",
            genre: "explanation",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the needs and the closing sentence.",
              "Plan: think of an explorer or a diver. Fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph. Use want to, need to and have to, and give each need a reason with because or so.",
              "Check: tick the checklist. Swap with a partner: they underline one want to, need to or have to and tell you one thing they learned.",
              "Teacher: while they write, look only at the -s on wants, needs and has to with he, she or it, and at to + a plain verb. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: What a diver needs",
              text: "A diver wants to see amazing sea life, but the ocean is a hard place for people. First, she needs to wear a tank, so she can breathe underwater. She also has to wear goggles because the water hurts her eyes. A good diver doesn't have to be fast, but she has to check her air often. Divers need to be careful, so they follow every rule. That is why diving is exciting and safe.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "Who wants to do what? Say what the person wants to do and why it is hard." },
              { label: "Need 1: First, ...", prompt: "What does the person need to take or wear? Why? Use because or so." },
              { label: "Need 2: also / have to ...", prompt: "What does the person have to do? What doesn't the person have to do?" },
              { label: "Closing: That is why ...", prompt: "End with 'That is why ...' or 'Divers need to be careful, so ...'" },
            ],
            frames: ["___ wants to ___, but ___.","First, ___ needs to ___, so ___.","___ has to ___ because ___.","___ doesn't have to ___."],
            checklist: [
              "My first sentence says what the person wants to do",
              "wants, needs, has to with he, she or it: the -s is there",
              "to + a plain verb: needs to wear, not needs to wears",
              "A reason with because or so for each need",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. It uses the grammar of the day (want to, need to, have to) in an explanation: each need has a reason. It grows the earlier fix-it work on the same slips into a whole paragraph. Mark only two targets, the -s on wants, needs and has to and the word to, with a dot on the line; the child finds and fixes the mistake. The model is about a made-up diver, so children choose their own explorer.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["___ wants to ___, but ___.","___ needs to ___, so ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence with doesn't have to and a reason: 'She doesn't have to bring a coat because the water is warm.'" },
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
              { word: "island", from: "Unit 17" },
              { word: "coast", from: "Unit 17" },
              { word: "fire engine", from: "Unit 10" },
              { word: "storm", from: "Unit 17" },
              { word: "glassblower", from: "Unit 14" },
              { word: "traffic jam", from: "Unit 10" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      drop: ["Choice or must? Traffic lights"],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l3-u18-l4": {
      objectives: ["I can join ideas with although and say it fast, with no stops."],
      drop: ["Adventure chain"],
      trim: {
        "Think: adventures (SB 182 Think)": 3,
        "Listening for detail (SB 182 A)": 6,
        "Compound nouns (SB 183 D)": 8,
        "Underline the two parts (SB 183 F)": 3,
        "Although chain": 3,
        "Pick your place": 3,
      },
      add: [
        {
          after: "Although chain",
          slide: {
            kind: "fluency",
            title: "Although talk: plan once, say it twice",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Say an although sentence about an explorer. Plan it once, then say it again to a new partner, smoother.",
            chunks: [
              "Although the water was freezing, the explorer wanted to swim.",
              "She needed to wear a suit, although it was hard to move.",
              "Although I feel nervous, I want to try.",
              "I like octopuses although I have never seen one.",
              "Although it was dangerous, the diver had to go down.",
            ],
            recycle: [
              "After we crossed the river, we wrote in the journal.",
              "After that, something important happens.",
              "Clara solved the problem by using glass in a new way.",
              "I have a lot of books in my bag.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: One minute to plan. Then Partner A tells three although sentences about an explorer, then Partner B. Use the chunks on the board for ideas. Then change partners." },
              { seconds: 45, say: "Round 2: New partner. Partner A says the same three sentences again, smoother, with no stops. Then Partner B. Then change partners." },
              { seconds: 30, say: "Round 3: New partner. Partner A says them again, fast and smooth. Then Partner B. The listener ticks each although sentence." },
            ],
            steps: [
              "Plan: choose three although ideas. Write one key word for each, not whole sentences.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and let the class fix them; then go on with round 2.",
              "In each round, Partner A talks, then Partner B talks. When the bell rings, find a new partner.",
              "Listener job: tick each although sentence and say if the comma is in the right place.",
            ],
            model: {
              title: "Example talk",
              text: "Although the water was freezing, the explorer wanted to swim. She needed to wear a suit, although it was hard to move. Although I feel nervous, I want to try. I like octopuses although I have never seen one.",
            },
            feedback: feedbackAlthough,
            teacherNote: "Task repetition: the same task with a new partner and less planning lets children spend their attention on fluency and form in rounds 2 and 3. Do not add new language between rounds. Listen for 'Although ..., but ...' (a common mistake: Vietnamese uses a pair of linking words) and for the comma pause after a first although part.",
            tiers: [
              { level: "Support", task: "Say two although sentences with the frames.", frames: ["Although ___, I want to ___.", "I like ___ although ___."] },
              { level: "Core", task: "Say three sentences without the board." },
              { level: "Stretch", task: "Say three sentences and add a reason: 'Although it was hard, I wanted to try because I love the sea.'.", frames: ["Although ___, ___ because ___."] },
            ],
          },
        },
        {
          after: "Joining ideas with although",
          slide: drill({
            title: "Grammar drill: although, ask it, say no, then If ... would",
            goal: "Join two ideas with although, change the sentence fast with a sign, then use If ... would in real talk.",
            chunks: [
              "Although the water was cold, we swam.",
              "We swam although the water was cold.",
              "Although she felt nervous, she wanted to dive.",
              "Did you swim although it was cold? Yes, I did.",
              "Although it is dangerous, explorers must wear a tank.",
              "If I met a shark, I would feel nervous, although I would stay calm.",
            ],
            recycle: ["I was reading when a beetle landed on my book.", "By the time the explorers arrived, the ship had left."],
            prompts: ["Although it was cold, we swam.  (sign: P)", "We swam although it was cold.  (sign: ?)", "She felt nervous, but she dived.  (sign: +)", "I like octopuses.  (sign: X)", "If I met a shark, I would swim away.  (sign: X)"],
            real: "Real talk, the Level 4 step: ask your partner 'If you met a shark, what would you do?' and answer 'If I met a shark, I would ... although I would feel ...'. Tell the class one thing your partner would do.",
            slips: "'Although it was cold, but we swam', 'If I will meet', 'I would goes'",
            support: ["Although ___, I ___.", "If I ___, I would ___."],
            stretch: "Join although with the step: 'If I swam with a shark, I would feel nervous, although I would stay still.'",
            stretchFrames: ["If I ___, I would ___, although ___."],
          }),
        },
        {
          after: "Underline the two parts (SB 183 F)",
          slide: {
            kind: "writing",
            title: "An adventure I tried: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the where and when, the feeling, the although sentence and the closing sentence.",
              "Plan: think of one adventure you tried. Fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph. Use At first, Then and Next time, and use although two or three times.",
              "Check: tick the checklist. Swap with a partner: they underline your although sentences and tell you one thing they liked.",
              "Teacher: while they write, look only at the comma after an although part and the -ed on past verbs. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: My first swim in the sea",
              text: "Last summer, I went to the sea with my uncle, although I felt nervous about the deep water. At first, the water was freezing, so I wanted to go home. Although my legs were shaking, I put on my goggles and swam slowly. Then I saw a small yellow fish near the coral, and I felt happy! It was a great adventure, although I was very tired at the end. Next time, I want to swim with my cousin.",
            },
            organiser: [
              { label: "Where and when", prompt: "What was your adventure? Where did you go, and when? Who was with you?" },
              { label: "The hard part", prompt: "How did you feel? What was hard or scary? Use 'Although ...'" },
              { label: "What happened", prompt: "What did you do? Use At first, Then. Say what you saw." },
              { label: "Closing: Next time, ...", prompt: "How did it end? What do you want to do next time?" },
            ],
            frames: ["Last ___, I went to ___, although I felt ___.","Although ___, I ___.","I ___ although ___.","Next time, I want to ___."],
            checklist: [
              "My first sentence says where I went and when",
              "Although at the start has a comma after the first part; no but in the same sentence",
              "-ed on the past verbs: wanted, looked, walked",
              "A capital letter at the start and a full stop at the end of every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. It grows the earlier sentence-combining work (although first and although in the middle) into a whole recount paragraph, and it is the script for the lesson's recorded talk. Mark only two targets, the comma after an although part and the -ed on past verbs, with a dot on the line; the child finds and fixes the mistake. The book's own writing page today is about what explorers do, so this is the child's own story, not a second copy of it.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["Last ___, I went to ___.","Although ___, I ___.","Next time, I want to ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences, with although two or three times." },
              { level: "Stretch", task: "Add a sentence with a reason: 'I was brave because I wanted to see the fish.'" },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Although I was nervous, I tried it",
        prompt: "Tell us about something you did although it was hard or scary: a swim, a climb, a first day, a trip. Say what it was, how you felt and what happened.",
        length: "60-90 seconds",
        steps: [
          "Choose one adventure. Write three key words, not sentences.",
          "Say your talk three times to a grown-up or a toy. Each time, a little faster and smoother, like in class.",
          "Record it once. Use although at least two times, and say one dream sentence: 'If I ..., I would ...'.",
          "The last time, say it without looking at your key words.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell about an adventure with although, and keep talking without long stops.",
        words: ["adventure", "freezing", "nervous", "dangerous", "explore", "ocean"],
        grammar: ["Although + idea 1, idea 2.", "Idea 2 although idea 1.", "If + past simple, would + verb"],
        rubric: [
          { label: "Although sentences", description: "Uses although to join two ideas at least twice, with no but in the same sentence.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences.", weight: 3 },
          { label: "Story", description: "Says what the adventure was, how the child felt and what happened.", weight: 2 },
          { label: "Clear endings", description: "The -ed on past verbs and -s on plural words can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["Although it was ___, I ___.", "I felt ___ and it was ___."], tips: ["Say one although sentence, then one more."] },
          { level: "Core", who: "Most children", frames: ["Although I felt ___, I ___.", "I ___ although ___.", "At the end, I felt ___."], tips: ["Use although at the start and in the middle."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Although ___, I wanted to ___ because ___.", "Next time, I want to ___."], tips: ["Add a reason and what you want to do next time."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l3-u18-l5": {
      objectives: ["I can talk about my exploration plan three times, faster each time."],
      trim: {
        "Read the interview (SB 184 A)": 6,
        "Answer and trace the route (SB 184 B)": 4,
        "Interview role play": 4,
        "Group presentations: Planning an Exploration": 12,
        "Project: plan an exploration (SB 185 C)": 6,
        "Big Question review (SB 185 A-C)": 8,
        "Test our big ideas": 3,
      },
      add: [
        {
          after: "Project: plan an exploration (SB 185 C)",
          slide: {
            kind: "fluency",
            title: "Exploration talk 4-3-2: three partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 11,
            goal: "Give the same exploration talk to three friends. Each talk is shorter and smoother.",
            chunks: [
              "Our group wants to explore the deep sea.",
              "We chose it because we want to see new animals.",
              "We need to take a camera, so we can show everyone.",
              "We have to be careful because the water is deep.",
              "Although it is dangerous, we want to go!",
            ],
            recycle: [
              "Let's go to ... because ...",
              "The story made me feel happy because gardens help people.",
              "I run faster than you.",
              "There are a few pencils and a little glue.",
            ],
            rounds: [
              { seconds: 120, say: "Partner 1: give your exploration talk. The listener counts the reasons on their fingers." },
              { seconds: 90, say: "Partner 2: the same talk in less time. The listener says one thing that was better." },
              { seconds: 60, say: "Partner 3: fast and smooth! The listener asks one follow-up question at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. Line A gives the talk three times, once to each new partner; line B listens. Then line B gives the talk the same way.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and let the class fix them; then go on.",
              "When the bell rings, line B moves one step to the left: a new partner for line A.",
              "Swap jobs: line B gives the talk, and line A moves at each bell.",
            ],
            model: {
              title: "Example talk",
              text: "Our group wants to explore the deep sea. We chose it because we want to see new animals. We need to take a camera, so we can show everyone. We have to be careful because the water is deep.",
            },
            feedback: feedbackTalk,
            teacherNote: "This is the 4/3/2 routine scaled for 8-10 year olds: same talk, less time, a new listener each time, so the repetition feels real. It builds fluency; the one-minute fix after round 1 is what builds accuracy, so do not skip it. It is also the rehearsal for the group presentations that follow: children say the group's plan to the whole class more smoothly. Do not add new language between rounds.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["Our group wants to explore ___.", "We chose it because ___.", "We need to take ___."] },
              { level: "Core", task: "Say four or five sentences without the board." },
              { level: "Stretch", task: "Add a danger and a reason: 'Although it is dangerous, we want to go because ...'", frames: ["Although ___, we want to ___ because ___."] },
            ],
          },
        },
        {
          after: "Exploration talk 4-3-2: three partners",
          slide: drill({
            title: "Grammar drill: our plan, ask it, say no, If we explored",
            goal: "Say plan sentences with want to, need to and have to, change them fast, then dream with If we explored ... we would ...",
            chunks: [
              "Our group wants to explore the deep sea.",
              "We need to take a camera because we want to show everyone.",
              "We have to be careful, although it is exciting.",
              "Do you want to go to the Arctic? No, I don't.",
              "If we explored the deep sea, we would take a strong light.",
              "If we found a new fish, we would give it a name.",
              "What would you take if you explored the ocean?",
            ],
            recycle: ["By the time the explorers arrived, the ship had left.", "We are flying to Tokyo on Monday.", "It must be solar power."],
            prompts: ["Our group wants to explore.  (sign: ?)", "We need a camera.  (sign: X)", "We have to be careful.  (sign: +)", "He wants to dive.  (sign: P)", "We explore the sea.  (sign: If)"],
            signNote: "Add the sign If: the class turns a plan into a dream (We explore ... -> If we explored ..., we would ...).",
            real: "Real talk, the Level 4 step: ask your partner 'If you explored a new place, where would you go and what would you take?' and answer 'If I explored ..., I would take ...'. Tell the class one thing your partner would take.",
            slips: "'If we will explore', 'we would takes', 'Our group want'",
            support: ["We want to ___.", "If we ___, we would ___."],
            stretch: "Add a rule with must: 'If we explored the deep sea, we would take a strong light, because we must see in the dark. We mustn't touch the animals.'",
            stretchFrames: ["If we ___, we would ___, because we must ___.", "We mustn't ___."],
          }),
        },
        {
          after: "How to write an interview (Learn box)",
          slide: {
            kind: "writing",
            title: "Write three interview questions",
            routine: "model, then write",
            mode: "solo",
            minutes: 4,
            steps: [
              "Read the model. Find the three question words and the question marks.",
              "Plan: think of an explorer and write one key word for each question.",
              "Write three questions. Check them against the checklist. Then ask a partner your questions.",
            ],
            text: {
              title: "A short interview",
              text: "Interviewer: Good morning! Thank you for talking to us. Where did you go? Explorer: I went to the deep sea. Interviewer: Why did you want to go? Explorer: I wanted to see new animals. Interviewer: What did you need to take? Explorer: I needed to take a light, because it is dark down there.",
            },
            frames: ["Where did you ___?", "Why did you want to ___?", "What did you need to take?"],
            checklist: [
              "Each question starts with a question word: Where, Why or What",
              "A question mark at the end, and did + a plain verb (Where did you go?)",
              "Capital letters at the start",
            ],
            sayIt: "Ask your partner your three questions out loud, then say them again without looking.",
            teacherNote: "Modelled writing: children notice what a good interview does, then copy the pattern with their own ideas. Many learners drop the do / did in questions ('Where you went?'): point to did in the model. The three questions are a warm-up for the interview role play.",
            tiers: [
              { level: "Support", task: "Copy and complete the three frames with your own words." },
              { level: "Core", task: "Write three questions of your own." },
              { level: "Stretch", task: "Write four questions, including one with although or because." },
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
              { word: "fog", from: "Unit 17" },
              { word: "glass", from: "Unit 14" },
              { word: "pitcher", from: "Unit 14" },
              { word: "elevator", from: "Unit 10" },
              { word: "clouds", from: "Unit 17" },
              { word: "vase", from: "Unit 14" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      drop: ["Two units in 60 seconds"],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l3-u18-l6": {
      objectives: ["I can say sentences with want to, need to and have to, fast and right."],
      trim: {
        "Remember it!": 3,
        "Pack the submarine": 3,
        "Grammar detectives: Is / Is Not": 8,
        "Write it: my exploration plan": 10,
      },
      add: [
        {
          after: "Grammar: want to, need to, have to",
          slide: drill({
            title: "Grammar drill: champions, want to, need to, If ... would",
            goal: "Say want, need and have to sentences fast and right, then dream with If ... would and rules with must.",
            chunks: [
              "The explorer wants to find a new kind of fish.",
              "Does she have to carry the rope? Yes, she does.",
              "He doesn't need to take a coat because the water is warm.",
              "We must wear life jackets, and we mustn't touch the coral.",
              "If I found a treasure chest, I would give it to a museum.",
              "If the sea were warm all year, we would swim every day.",
              "Would you go down in a submarine? Yes, I would. / No, I wouldn't.",
            ],
            recycle: ["If we move to the city, I will go to a new school.", "Have you watered them yet?", "By the time the explorers arrived, the ship had left."],
            prompts: ["She wants to find a fish.  (sign: ?)", "He needs a coat.  (sign: X)", "We have to wear jackets.  (sign: T)", "I find a treasure chest.  (sign: If)", "You touch the coral.  (sign: mustn't)"],
            signNote: "Use the two new signs: If (make a dream sentence) and mustn't (make a rule).",
            real: "Real talk, both grammars: tell your partner what you want to do and have to do this week, then ask 'If you found a treasure chest, what would you do?' and answer 'If I found a treasure chest, I would ...'. Tell the class one thing your partner would do.",
            slips: "'She want to', 'does she has to', 'If I will find', 'I would giving'",
            support: ["I want to ___.", "If I ___, I would ___."],
            stretch: "Make a long champion sentence: 'If I explored the deep sea, I would take a light because I need to see in the dark, but I wouldn't touch the coral, and I don't have to take a coat.'",
            stretchFrames: ["If I ___, I would ___ because I need to ___.", "I wouldn't ___, and I don't have to ___."],
          }),
        },
        {
          after: "Pack the submarine",
          slide: {
            kind: "fluency",
            title: "Champion talk: want, need, have to (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "The explorer wants to find a new kind of fish.",
              "Divers need to check their air, so they are safe.",
              "We have to wear life jackets on the boat.",
              "Does she have to carry the rope? Yes, she does.",
              "He doesn't need to take a coat. The water is warm.",
            ],
            recycle: [
              "Don't walk across the ice! It may break.",
              "Yes, I am. I'm happy with my tomato plants.",
              "Before lamps were invented, people used candles.",
              "A bicycle does not need fuel.",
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
              text: "The explorer wants to find a new kind of fish. Divers need to check their air, so they are safe. We have to wear life jackets on the boat. He doesn't need to take a coat. The water is warm.",
            },
            prompts: ["(card: find a new fish)", "(card: check air)", "(card: life jackets)", "(card: carry the rope)", "(card: take a coat)"],
            feedback: feedbackWant,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with a friend, with the frames on the board.", frames: ["The explorer wants to ___.", "Divers need to ___."] },
              { level: "Core", task: "Say the sentence alone, without the board." },
              { level: "Stretch", task: "Add because or so: 'We have to wear life jackets, so we are safe.'", frames: ["We have to ___, so ___."] },
            ],
          },
        },
        {
          after: "Explorer cards: ask and fill in",
          slide: {
            kind: "writing",
            title: "Grow the explorer sentence",
            routine: "expand it",
            mode: "solo",
            minutes: 5,
            steps: [
              "Think and plan: read the short sentence. What can you add: where, what or why?",
              "Write your bigger sentence. Use because or so for the reason.",
              "Check it with the checklist. Then read it to your partner.",
            ],
            items: [
              { q: "The explorer wants to dive. (add: where and why)", answer: "The explorer wants to dive in the warm sea because she wants to see coral." },
              { q: "Divers need to check. (add: what and why)", answer: "Divers need to check their air because they cannot breathe underwater." },
              { q: "We have to wear. (add: what, where and so)", answer: "We have to wear life jackets on the boat, so we are safe." },
              { q: "She doesn't need to take. (add: what and why)", answer: "She doesn't need to take a coat because the water is warm." },
            ],
            frames: ["___ wants to ___ because ___.", "We have to ___, so ___."],
            checklist: [
              "wants, needs, has to with he, she or it: the -s is there",
              "to + a plain verb, and doesn't + a plain verb",
              "A comma before so; because and so each join my reason",
            ],
            sayIt: "Read your sentence to your partner, then say it again without looking.",
            teacherNote: "Expanding a short sentence is a quick way to practise the grammar in writing before the longer plan. Choose two or three error types for feedback, not everything: the -s on wants and needs, the word to, and the comma before so. Do item 1 together first.",
            tiers: [
              { level: "Support", task: "Expand items 1 and 2 with the frames on the board." },
              { level: "Core", task: "Expand all four items." },
              { level: "Stretch", task: "Write two more sentences about your own exploration with because and so, and one dream sentence: 'If I explored the deep sea, I would ...'." },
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
              { word: "river", from: "Unit 17" },
              { word: "subway", from: "Unit 10" },
              { word: "fog", from: "Unit 17" },
              { word: "glass", from: "Unit 14" },
              { word: "fire engine", from: "Unit 10" },
              { word: "humpback whale", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: Why do we explore?",
            prompt: "Talk for one minute about the Big Question: Why do we explore? Say what you learned in Units 17 and 18, give an example, and say what you think.",
            length: "1 minute",
            tiers: [
              {
                level: "Support",
                who: "If you need the frames",
                frames: [
                  "I learned that ___.",
                  "For example, ___.",
                  "I think ___ because ___.",
                ],
                tips: ["Look at the frames, then look at the camera and talk."],
              },
              {
                level: "Core",
                who: "Most children",
                frames: [
                  "In Unit 17, we found out that ___.",
                  "Another thing is that ___.",
                  "In my opinion, ___ because ___.",
                ],
                tips: [
                  "Keep going for the whole minute. If you stop, say 'and another thing...'",
                ],
              },
              {
                level: "Stretch",
                who: "If you can talk easily",
                frames: ["What surprised me most was ___.", "On the other hand, ___."],
                tips: ["Join your ideas with because, so, but and for example."],
              },
            ],
            steps: [
              "Do not write it first: this check is about talking, not reading.",
              "Think for 30 seconds about the question.",
              "Press record and talk for one minute. Keep going, even if you make a small mistake.",
            ],
            maxSeconds: 75,
            rubric: [
              { label: "Keeps going", description: "Talks for the whole minute with few long stops.", weight: 3 },
              {
                label: "Whole sentences",
                description: "Says whole sentences, joined with and, because, but or so.",
                weight: 2,
              },
              { label: "Unit words", description: "Uses words from Units 17 and 18.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: ["island", "windy", "waterfall", "clouds", "hail", "coast", "fog", "storm"],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My explorer kit",
        prompt: "Pack a bag (a real one or a drawing) for an exploration. Tell us where you want to go, what you need to take, and what you have to do before you go.",
        length: "60-90 seconds",
        steps: [
          "Pack your bag or draw it. Choose three things for your exploration.",
          "Say your talk three times to a grown-up or a toy. Each time, a little faster and smoother, like in class.",
          "Record it once. Show each thing as you talk, and say one dream sentence: 'If I explored the deep sea, I would ...'.",
          "The last time, say it without looking at your drawing.",
        ],
        maxSeconds: 180,
        kidSummary: "Say what you want to do, what you need to take and what you have to do, and keep talking without long stops.",
        words: ["explore", "goggles", "camera", "rope", "life jacket", "dangerous"],
        grammar: ["want to + verb", "need to + verb", "have to + verb", "because / so", "If + past simple, would + verb"],
        rubric: [
          { label: "want, need, have to", description: "Uses want to, need to and have to with the little word to and a plain verb.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences, not single words.", weight: 3 },
          { label: "Reasons", description: "Gives a reason with because or so at least twice.", weight: 2 },
          { label: "Clear endings", description: "The -s on wants, needs and has to can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["I want to explore ___.", "I need to take ___.", "I have to ___."], tips: ["Hold up each thing from your bag."] },
          { level: "Core", who: "Most children", frames: ["I want to explore ___ because ___.", "I need to take ___, so ___.", "I have to ___ before I go."], tips: ["Give a reason for each thing."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["My friend doesn't need to take ___ because ___.", "Although it is ___, I want to ___."], tips: ["Tell about a friend too, and use although once."] },
        ],
      },
    },
  },
};
