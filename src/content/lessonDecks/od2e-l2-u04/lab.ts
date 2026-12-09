import type { UnitLab } from "@/lib/lessonDecks/lab";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 2, Unit 4 "Mix It Up"
// (src/lib/lessonDecks/lab.ts puts it into the decks). The class is Sanrio Grade 6: children
// in grades 6-7 (ages 11-13) working on a book written for younger children, so the Lab keeps
// the book's grammar and theme but raises the talk and the writing: longer chunks with reasons
// and examples (because, although, so, when), topics from their own lives, a grammar drill in
// every lesson, full paragraphs in half the lessons and talks of 90-120 seconds that children
// record on their own. Time comes from dropping or trimming games for little ones, never from
// the book pages or the grammar. All text is original.

const fixCause =
  "Listen and do not stop the talk. Note two or three mistakes you hear (no names): the usual ones are a missing -s ('the ice melt'), 'When it is hot, the ice' with no effect, a missing 'so', and 'because' with no reason after it. Between rounds 1 and 2 stop for one minute: write the mistakes on the board and let the class fix them; students then say it again with the fixed form. For grammar, prompt the student to fix it instead of saying it for them: start the phrase and pause ('When it is hot, the ice mel...?'), point to the frame, or tap your wrist for the missing -s. For a sound, say it right and let the student echo it. Say every final -s yourself, clearly.";

const fixWas =
  "Listen and do not stop the talk. Note two or three mistakes you hear (no names): the usual ones are 'They was', 'I were', 'Yes, it were', 'Was the students happy?' and a missing be ('The ice hard'). Between rounds 1 and 2 stop for one minute: write the mistakes on the board and let the class fix them; students then say it again with the fixed form. For grammar, prompt the student to fix it: start the phrase and pause ('The cups w...?'), point to the was / were frame, or repeat the error with a rising voice ('They WAS?'). For a sound, say it right and let the student echo it. Say was, were and the -n't of wasn't and weren't clearly yourself.";

const fixDrill =
  "Prompt, do not tell: start the sentence and pause, point to the sign card, or repeat the mistake with a rising voice and let the student fix it. For a sound, say it right once and let the student echo it. Say every final -s and every -n't clearly yourself, and ask for the whole new sentence each time, not a single word.";

export const odL2U4Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l2-u04-l1": {
      objectives: ["I can explain a cause and an effect in one long sentence with when, so and because, without stopping."],
      drop: ["Simon says: pour, open, closed", "What's missing? Spell it!", "Calm close: whisper chant"],
      add: [
        {
          after: "Omar's day: write the effects (SB 37 D)",
          slide: {
            kind: "writing",
            title: "Ice changes: plan, write, check",
            routine: "paragraph",
            genre: "explanation",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the supporting details, the example and the closing sentence.",
              "Plan: fill the five boxes with a few words each, not whole sentences. Say one sentence for each box to your partner.",
              "Write: turn your notes into one paragraph of six to eight sentences. Use First, For example, However and In conclusion.",
              "Check: tick the checklist. Swap with a partner: they underline one cause and one effect and tell you one detail they liked.",
              "Teacher: while students write, look only at so / because and the -s on melts and freezes. Put a dot in the margin of a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: Ice changes",
              text: "Ice is a good example of how things change. First, I put some ice cubes in a cup on the kitchen table. When the room is warm, the ice melts, so the cup soon has water in it. For example, after twenty minutes the cubes are small and round. However, when I put the cup in the freezer, the water freezes, so it becomes solid ice again. This is important because it shows that a change can go both ways. In conclusion, heat melts ice and cold freezes water.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What changes, and why is it a good example?" },
              { label: "Detail 1: First, ...", prompt: "What do you start with? What do you do?" },
              { label: "Detail 2: For example, ...", prompt: "What is the cause? What is the effect? Give one example you can see." },
              { label: "Detail 3: However, ...", prompt: "What happens the other way? Why?" },
              { label: "Closing: In conclusion, ...", prompt: "What does the change show? Say it in one sentence." },
            ],
            frames: ["___ is a good example of how things change.", "When ___, the ___ ___s, so ___.", "However, when ___, ___.", "In conclusion, ___."],
            checklist: [
              "A topic sentence at the start and a closing sentence with In conclusion",
              "At least two causes and effects joined with when, so or because",
              "-s on melts, freezes and other verbs with it",
              "One example and one however sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then explain it again in your own words, without looking, in one minute.",
            teacherNote: "A full paragraph about cause and effect: six to eight sentences, planned in five boxes, joined by First, For example, However and In conclusion. The sentence work and the cause and effect talk in this lesson feed it. Mark only so / because and the -s on melts and freezes; the dot shows the line, the student finds the mistake.",
            tiers: [
              { level: "Support", task: "Use the four frames and write one sentence for each box; copy a linking word from the board.", frames: ["When ___, the ___ ___s, so ___.", "In conclusion, ___."] },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences with the linking words." },
              { level: "Stretch", task: "Add a sentence with although and one more example: 'Although the cup is cold, the ice still melts.'" },
            ],
          },
        },
        {
          after: "Cause and effect talk",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no, join it",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change a cause and effect sentence fast and right: ask it, say no, join it with because or although, change the time or the person. Then use it about your own life.",
            chunks: [
              "When the sun is hot, the ice melts, so the puddle gets bigger.",
              "When the sun is hot, does the ice melt? Yes, it does, because heat changes it.",
              "When it is cold, the ice doesn't melt, so the drink stays cold.",
              "I pour the juice into the cup, so the cup is full, although the bottle is still open.",
              "Yesterday the ice was hard, but now it is water because the room is warm.",
              "When we mix salt and water, the salt disappears, but it is still in the water.",
            ],
            recycle: ["It was cold, so we wore warm clothes.", "Snow melts when the weather gets warmer."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / although / so, T = now or yesterday, P = change the person). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I pour, she pours, we pour." },
              { seconds: 90, say: "Real talk: use the same pattern about your own life. 'When I have a lot of homework, I sleep late, so I am tired at school.' Ask your partner a question about their routine and answer with a reason." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask with Does / Do, X = say no with doesn't / don't, + = add because, although or so, T = say it with was, P = change I / he / we.",
              "Say the WHOLE new sentence, with -s on verbs for he, she and it.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'the ice melt', 'does it melts?' or a missing 'so'), fix them together, then go on.",
              "In round 3 the drill becomes real: say cause and effect sentences about your school, your friends or your phone, and remember one to tell the class.",
            ],
            prompts: ["The ice melts. (?)", "The ice melts. (X)", "The ice melts, the cup is full. (+ so)", "The ice is hard. (T)", "I pour juice. (P: she)"],
            feedback: fixDrill,
            teacherNote: "A drill helps only when the last step is real: in round 3 students use the pattern for their own causes and effects. Grades 6-7 can take the full set: questions, negatives, joining with because and although, a change of time and a change of person. Keep it brisk; a drill that drags loses its point. The chunks are longer than the book's examples on purpose.",
            tiers: [
              { level: "Support", task: "Use only ? and X with the frames on the board.", frames: ["When ___, does the ___ ___? Yes, it does.", "When ___, the ___ doesn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, you, we and they." },
              { level: "Stretch", task: "Use two signs at once and add a follow-up question: 'When the room is cold, the ice doesn't melt, so the drink stays cold. Does yours stay cold too?'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no, join it",
          slide: {
            kind: "fluency",
            title: "Cause and effect talk (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "When the canteen is crowded, we wait longer, so we have less time to eat.",
              "When I keep my phone in my bag, I focus better, so my homework is faster.",
              "I pour the juice into a cold glass because it tastes better in hot weather.",
              "The bag is closed, so the sugar stays dry, although the kitchen is humid.",
              "When I mix salt and water, I get a mixture, and I can't see the salt any more.",
            ],
            recycle: [
              "The ice was hard. Now it is water.",
              "A cat creeps up slowly because it wants to surprise a bird.",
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
              text: "When the canteen is crowded, we wait longer, so we have less time to eat. When I keep my phone in my bag, I focus better, so my homework is faster. I pour the juice into a cold glass because it tastes better in hot weather. The bag is closed, so the sugar stays dry, although the kitchen is humid.",
            },
            prompts: ["(card: ice in the sun)", "(card: a phone in a bag)", "(card: a crowded canteen)", "(card: a closed bag)", "(card: salt in water)"],
            feedback: fixCause,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Point to the frame on the board and say it with a friend.", frames: ["When ___, the ___ ___s, so ___.", "I ___ the ___ because ___."] },
              { level: "Core", task: "Say the sentence alone, without looking at the board, with a reason." },
              { level: "Stretch", task: "Add a contrast: 'When it is hot, the ice melts, although the cup is still cold.'" },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l2-u04-l2": {
      objectives: ["I can retell the ice cream play and give my opinion of it with reasons, faster each time."],
      trim: { "Act it out: rehearse and perform": 8 },
      drop: ["Stir and pour chant: faster!", "First, next, then: steps in order", "Calm close: one thing I noticed"],
      add: [
        {
          after: "Cause and effect chart: Think boxes (SB 38-39)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: the ice cream play, longer sentences",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change a sentence about the play fast and right: ask it, say no, join it with because or although, change the time or the person. Then talk about your own cooking.",
            chunks: [
              "When the children ask for help, Mr. Jenkins shows them how to make ice cream.",
              "Do the children mix the cream and the sugar? Yes, they do, because the recipe says so.",
              "The ice cream doesn't freeze quickly, so they wait for an hour.",
              "At the start the children were hungry, but at the end they were happy.",
              "He mixes the cream first, although the sugar is already on the table.",
              "When we cook at home, we always read the steps first, so nothing goes wrong.",
            ],
            recycle: ["When it is hot, the ice melts.", "The ice was hard. Now it is water."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / although / so, T = change the time to was / were, P = change the person). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person: he mixes, they mix, I mix." },
              { seconds: 90, say: "Real talk: tell your partner about something you cook or make at home, with a reason and a follow-up question: 'When I make noodles, I add an egg because it tastes better. How do you make yours?'" },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask with Do / Does, X = say no with don't / doesn't, + = add because, although or so, T = say it with was / were, P = change he / they / I.",
              "Say the WHOLE new sentence. Remember the -s for he, she and it: mixes, asks, shows.",
              "Teacher: after round 1, stop for one minute: put two mistakes on the board (often 'he show', 'do he mix?' or 'because' with no reason), fix them together, then go on.",
              "In round 3, use the pattern for your own cooking or your own family's habits.",
            ],
            prompts: ["The children mix the cream. (?)", "They wait for an hour. (X)", "They are hungry, they ask for help. (+ so)", "The children are hungry. (T)", "They ask for help. (P: he)"],
            feedback: fixDrill,
            teacherNote: "This lesson has no new grammar slide, so the drill takes the structures of the play: cause and effect, third-person -s and was / were for the start and end of the story. Round 3 is the real part: students describe their own cooking with a reason. Keep the pace up and do not stop a round to teach; correct in the one-minute fix.",
            tiers: [
              { level: "Support", task: "Use ? and X with the frames on the board.", frames: ["Do the ___ ___? Yes, they do.", "They don't ___, so ___."] },
              { level: "Core", task: "Change every sentence with all five signs." },
              { level: "Stretch", task: "Join two signs and add a follow-up question: 'The ice cream doesn't freeze quickly, although the freezer is cold. Why do you think so?'" },
            ],
          },
        },
        {
          after: "Act it out: rehearse and perform",
          slide: {
            kind: "fluency",
            title: "Ice cream play: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "Tell the same story three times. Each time it is shorter, smoother and faster, and you add a reason and your opinion.",
            chunks: [
              "First, the children want ice cream, but they can't find any in the freezer.",
              "Next, they ask Mr. Jenkins for help because he knows how to make it.",
              "Then they mix the cream and the sugar, and they wait until it is cold.",
              "At the end, the ice cream is cold and sweet, so everyone is happy, although it takes a long time.",
            ],
            recycle: [
              "When it is cold, the water freezes.",
              "A cat always sleeps in the sun because it loves warm places.",
            ],
            rounds: [
              { seconds: 80, say: "Round 1: Partner A tells the play, then Partner B. Use the four picture cards and add one reason. Then change partners." },
              { seconds: 65, say: "Round 2: Partner A tells it again in less time, then Partner B. Add your opinion: 'I think the best part is ___ because ___.' Then change partners." },
              { seconds: 50, say: "Round 3: Partner A tells it fast, then Partner B. Can you tell it without stopping?" },
            ],
            steps: [
              "Put the four picture cards in order. Say one long sentence for each card, with a reason.",
              "In each round, Partner A tells the story, then Partner B tells it. The time is on the screen.",
              "Teacher: after round 1, stop for one minute. Put two sentences you heard with a mistake on the board and let the class fix them; then go on.",
              "When the bell rings, find a new partner.",
              "The listener asks one follow-up question at the end: 'Why did they ...?'",
            ],
            model: {
              title: "Example talk",
              text: "First, the children want ice cream, but they can't find any in the freezer. Next, they ask Mr. Jenkins for help because he knows how to make it. Then they mix the cream and the sugar, and they wait until it is cold. At the end, the ice cream is cold and sweet, so everyone is happy, although it takes a long time.",
            },
            prompts: ["(card: the children are hungry)", "(card: they ask for help)", "(card: they mix the cream and the sugar)", "(card: everyone eats)"],
            feedback: fixCause,
            teacherNote: "The same story three times on purpose: the second and third tellings free students to speak faster and add detail because they are not searching for words. The correction minute between the first and second telling lifts accuracy as well as speed. Keep the picture cards on the board for Support students. Listen for the 3rd person -s: 'wants', 'asks', 'mixes'.",
            tiers: [
              { level: "Support", task: "Point to each card and say one sentence with the frames.", frames: ["First, ___.", "Next, ___ because ___.", "Then ___.", "At the end, ___."] },
              { level: "Core", task: "Tell all four parts with a reason and without the frames." },
              { level: "Stretch", task: "Add your opinion and a contrast: 'I think the play is useful because it shows the steps, although the ending is short.'" },
            ],
          },
        },
        {
          after: "What do you think about the play?",
          slide: {
            kind: "writing",
            title: "My cold drink steps: plan, write, check",
            routine: "paragraph",
            genre: "instructions",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, each step, the reason and the closing sentence.",
              "Plan: fill the five boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph of six to eight sentences. Use First, Next, Then, After that, Finally and In conclusion.",
              "Check: tick the checklist. Your partner follows your steps and tells you if one step is missing.",
              "Teacher: look only at the order words, the commas and the reason with because or so. Put a dot next to a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: How to make a cold drink",
              text: "A cold fruit drink is easy to make, and it is perfect after sport. First, wash two oranges and cut them in half. Next, squeeze the juice into a big cup, and add a spoon of sugar because oranges can be sour. Then stir the drink well until the sugar disappears. After that, put in some ice, so the drink stays cold for a long time. Finally, pour it into a glass. In conclusion, anyone can make this drink in ten minutes.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What drink or treat is it? Why is it a good one?" },
              { label: "First and Next", prompt: "What are the first two steps? Give a reason for one of them." },
              { label: "Then and After that", prompt: "What are the middle steps? What changes?" },
              { label: "Finally", prompt: "What is the last step? How is the drink at the end?" },
              { label: "Closing: In conclusion, ...", prompt: "Who can make it, and how long does it take?" },
            ],
            frames: ["A ___ is easy to make, and it is perfect for ___.", "First, ___. Next, ___ because ___.", "Then ___. After that, ___, so ___.", "In conclusion, ___."],
            checklist: [
              "First, Next, Then, After that and Finally in the right order",
              "A reason with because or so for at least two steps",
              "A comma after each order word and before so",
              "A topic sentence and a closing sentence",
            ],
            sayIt: "Read your steps to a partner. Then tell them again without looking.",
            teacherNote: "From the play to a real how-to: students write the steps of a cold treat in six to eight sentences, joined by the order words, with a reason for some steps. Keep to a cold food they know, so the words are theirs. Mark only the order words and the reasons. This paragraph is also the script for the recorded talk 'How to make a cold treat'.",
            tiers: [
              { level: "Support", task: "Copy the four frames, change the food or drink and write one sentence for each box." },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences with a reason for two steps." },
              { level: "Stretch", task: "Add an effect with 'so' and a contrast with although: 'The ice melts, so the drink is cold, although the sun is hot.'" },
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
              { word: "popcorn", from: "Unit 3" },
              { word: "liquid", from: "Unit 3" },
              { word: "freezer", from: "This unit" },
              { word: "plastic bags", from: "This unit" },
              { word: "ice pop", from: "Unit 3" },
              { word: "sugar", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "How to make a cold treat",
        prompt: "Explain how to make a cold treat or drink step by step, and say why each step matters. Use First, Next, Then, because and so, and give an example of what changes.",
        length: "90-120 seconds",
        steps: [
          "Choose a cold treat or drink you really know how to make. Write three or four notes, not full sentences.",
          "Practice twice aloud with a timer. Aim for 90 to 120 seconds, with a reason for at least two steps.",
          "Record it once in a quiet place. Look at the camera and speak clearly.",
          "Watch it once. Did you give a reason or an example for each step? Record again if something is missing.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell the steps with First, Next and Then, give reasons with because and so, add one example of a change, and keep talking without long stops.",
        words: ["cream", "sugar", "pour", "mixture", "freezer"],
        grammar: ["First, Next, Then", "The ___ ___s, so ___.", "I ___ because ___."],
        rubric: [
          { label: "Steps in order", description: "Tells at least three steps with First, Next and Then.", weight: 3 },
          { label: "Reasons and examples", description: "Gives a reason with because or so for at least two steps, and one example.", weight: 2 },
          { label: "Cause and effect", description: "Says what changes, with 'so' or 'when': It freezes, so it is cold.", weight: 2 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Clear endings", description: "The -s at the end of freezes, melts and mixes can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["First, I ___.", "Next, I ___ because ___.", "Then I ___."], tips: ["Look at your notes, not at a script."] },
          { level: "Core", who: "Most students", frames: ["First, I pour ___ into ___.", "Next, I put in ___ because ___.", "Then I put it in the freezer, so ___."], tips: ["Say what changes at the end."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["When it is ___, the ___ ___s, although ___.", "It tastes good because ___."], tips: ["Add a contrast with although and give your opinion."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l2-u04-l3": {
      objectives: ["I can ask and answer questions with was and were and give reasons, fast, round the circle."],
      trim: { "Yesterday and today: what changed?": 4 },
      drop: ["Yesterday chant"],
      add: [
        {
          after: "Was or were? Hands up",
          slide: {
            kind: "fluency",
            title: "Grammar drill: was, were, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it with Was / Were, say it with wasn't / weren't, join it with because or although, change the time or the person. Then talk about your own week.",
            chunks: [
              "Yesterday the cafeteria was crowded because the pizza was free.",
              "Was the cafeteria crowded yesterday? Yes, it was, because the pizza was free.",
              "The cakes weren't ready, so we were hungry for a long time.",
              "Last weekend my friends and I were at the mall, although it was raining.",
              "Where were you at lunchtime? We were in the library because it was quiet.",
              "I wasn't at school on Monday, but my brother was.",
            ],
            recycle: ["When it is hot, the ice melts.", "The ice was hard. Now it is water."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no with wasn't / weren't, + = join with because / although / so, T = change yesterday to today, P = change the person: I, you, we, they). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner about their weekend, their last holiday or yesterday's lunch. Answer with a full sentence and a reason: 'I was at my grandmother's because it was her birthday.'",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = Was / Were first, X = wasn't / weren't, + = add because, although or so, T = say it with is / are, P = change the person.",
              "Say the WHOLE new sentence. One thing and I: was. More than one and you: were.",
              "Teacher: after round 1, stop for one minute: put two mistakes on the board (often 'They was', 'Was the cakes ready?' or 'Yes, it were'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about your partner's real week and remember one answer to tell the class.",
            ],
            prompts: ["The cafeteria was crowded. (?)", "The cakes were ready. (X)", "I was at the mall. It was raining. (+ although)", "The cafeteria was crowded. (T)", "I was at school. (P: they)"],
            feedback: fixWas,
            teacherNote: "A drill helps only when the last step is real: in round 3 students use was and were about their own week. Grades 6-7 can take the full set: questions, short answers, negatives, joining with because and although, a change of time and a change of person. Watch the plural: 'the cakes were', 'you were' (one person, but still were). Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I, he and they, with the frames on the board.", frames: ["Was the ___ ___? Yes, it was.", "The ___ weren't ___."] },
              { level: "Core", task: "Change every sentence with all five signs." },
              { level: "Stretch", task: "Use two signs at once and add a follow-up question: 'The cakes weren't ready, although the oven was hot. Why do you think that was?'" },
            ],
          },
        },
        {
          after: "Picture questions (SB 41 E)",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: Thing that changes: 4-3-2 with three partners",
            repeatOf: { unit: 3, title: "Thing that changes: 4-3-2 with three partners" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "You gave this talk in Unit 3. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "Chocolate is a solid, but it changes easily.",
              "When it is hot, it melts, because the heat makes it soft.",
              "It was hard in my bag. Now it is soft, so I put it in the fridge.",
              "For example, on a hot day in my city, a chocolate bar changes in minutes.",
            ],
            recycle: ["The ice was hard. Now it is water.", "The puddles were ice. Now they are water."],
            rounds: [
              {
                seconds: 90,
                say: "Partner 1: give your talk about one thing that changes. The listener counts the steps on their fingers.",
              },
              { seconds: 70, say: "Partner 2: the same talk in less time." },
              { seconds: 50, say: "Partner 3: fast and smooth! The listener asks one question at the end: 'What changes it?'" },
            ],
            steps: [
              "Remember: this is the talk from Unit 3. Look at the phrases for 30 seconds, then put them away if you can.",
              "Pick one thing: chocolate, butter, a candle, ice cream or a snowman. Say what it is, what happens, why, and what it was.",
              "Stand in two lines facing each other. Line A talks first.",
              "When the bell rings, line B moves one step to the left: a new partner.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "Chocolate is a solid, but it changes easily. When it is hot, it melts, because the heat makes it soft. It was hard in my bag. Now it is soft, so I put it in the fridge. For example, on a hot day in my city, a chocolate bar changes in minutes.",
            },
            feedback: "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between rounds 1 and 2, stop for one minute: write them on the board and let the class fix them, then go on; students who say it again use the fixed form. For grammar, prompt the student to fix it: start the phrase and pause ('The ice cubes w...?'), point to the one-thing / more-than-one frame, or raise your voice on the error ('The ice cubes WAS?'). Do not say it for them. The mistakes to listen for: 'The ice were hard' and 'They was cold' (was / were), 'You was late' (you takes were), 'The ice hard' (missing was), 'Now it was water' (now needs is), and 'It not was' for 'It wasn't'. For a sound (the final -s of 'cubes', the /nt/ of 'wasn't'), just say it right and let the student echo it. Say every ending clearly yourself: students copy what they hear.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Say three sentences with the frames.",
                frames: ["___ is a ___.", "When it is hot, it ___s because ___."],
              },
              { level: "Core", task: "Say all four sentences without the board." },
              {
                level: "Stretch",
                task: "Add a contrast: 'It melts because the heat changes it, although it stays chocolate.'",
              },
            ],
          },
        },
        {
          after: "A mixture: what was in it? (SB 41 F)",
          slide: {
            kind: "writing",
            title: "My party day: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details with an example, the however sentence and the closing sentence.",
              "Plan: fill the five boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph of six to eight sentences. Use First, Also, For example, However and In conclusion.",
              "Check: tick the checklist. Your partner underlines every was and were and tells you if they agree.",
              "Teacher: look only at was / were and wasn't / weren't. Put a dot next to a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: My party day",
              text: "Last Saturday was my cousin's birthday, and the party was at her house. First, the garden was full of balloons because everyone was excited. For example, my aunt was in the kitchen, and the cakes were on the table. However, the music wasn't loud, so we could talk to each other. Also, the juice wasn't cold, although the weather was hot. In conclusion, the party was great because all my friends were there.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "When and where was the event? What was it for?" },
              { label: "Detail 1: First, ...", prompt: "What was the place like? Why?" },
              { label: "Detail 2: For example, ...", prompt: "Who was there? Where were things and people? Give one example." },
              { label: "Detail 3: However, ...", prompt: "What wasn't perfect? Use wasn't or weren't." },
              { label: "Closing: In conclusion, ...", prompt: "Was it a good day? Why?" },
            ],
            frames: ["Last ___ was ___, and the ___ was ___.", "First, ___ was ___ because ___ were ___.", "However, the ___ wasn't ___, so ___.", "In conclusion, ___ was ___ because ___."],
            checklist: [
              "One thing and I: was. More than one, and you: were.",
              "At least one wasn't or weren't sentence",
              "At least two reasons with because, so or although",
              "A topic sentence and a closing sentence with In conclusion",
            ],
            sayIt: "Read your paragraph to a partner. Then tell it again without looking, in one minute.",
            teacherNote: "A full paragraph about a real day: six to eight sentences, planned in five boxes, with because, so, although and However. It uses this lesson's was and were in a whole text. Mark only was / were and the negatives; the dot shows the line, the student finds the mistake. Vietnamese has no be before an adjective, so watch for 'The juice cold'.",
            tiers: [
              { level: "Support", task: "Copy the four frames and fill in one word in each; add two more sentences with the starters on the board." },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences, with two reasons." },
              { level: "Stretch", task: "Add a sentence with a contrast and a comparison: 'The party was more fun than last year's because we were outside.'" },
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
              { word: "salt", from: "This unit" },
              { word: "popcorn", from: "Unit 3" },
              { word: "plastic bags", from: "This unit" },
              { word: "worm", from: "Unit 2" },
              { word: "swim", from: "Unit 1" },
              { word: "icicle", from: "Unit 3" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l2-u04-l4": {
      objectives: ["I can talk about my favorite mixture for a minute, with reasons and examples, and use isn't, aren't, wasn't and weren't correctly."],
      trim: { "Shared writing: write it together": 5, "Write: my favorite mixture (SB 43, WB 35)": 10 },
      drop: ["Food chant"],
      add: [
        {
          after: "Join the words (SB 43 F)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: contractions in whole sentences",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change the sentence fast and right: say it with a contraction, ask it, join it with because or although, change the time or the person. Then talk about your own food.",
            chunks: [
              "The grapes weren't cold yesterday because they weren't in the fridge.",
              "The soup isn't ready, so we aren't eating yet.",
              "Is the salad a solid mixture? Yes, it is, but the dressing isn't solid.",
              "My brother wasn't at lunch, although the pasta was his favorite.",
              "Aren't the vegetables fresh? Yes, they are, because they come from our garden.",
              "The sauce isn't hot, but the noodles are, so we're careful.",
            ],
            recycle: ["When it is hot, the ice melts.", "The cakes weren't ready, so we were hungry."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say it with isn't / aren't / wasn't / weren't, + = join with because / although / so, T = change the time: is to was, P = change the person). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Check each contraction: is + not = isn't." },
              { seconds: 90, say: "Real talk: tell your partner about food you like and food you don't, with a reason: 'I don't eat spicy food because it isn't good for my stomach, although my dad loves it.' Ask a follow-up question." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask first, X = use a contraction, + = add because, although or so, T = say it with was / were, P = change the person.",
              "Say the WHOLE new sentence. Say the -n't clearly: isn't, aren't, wasn't, weren't.",
              "Teacher: after round 1, stop for one minute: put two mistakes on the board (often 'is'nt', 'they weren't be' or 'Isn't the vegetables fresh?'), fix them together, then go on.",
              "In round 3 the drill becomes real: talk about your own meals and remember one thing your partner said.",
            ],
            prompts: ["The soup is ready. (X)", "The grapes were cold. (X)", "The sauce is hot. The noodles are hot. (+ but)", "The soup isn't ready. (T)", "The salad is a mixture. (P: they)"],
            feedback: fixDrill,
            teacherNote: "The point of the drill is that a contraction is a whole word said in a whole sentence, not a spelling rule on a page. Grades 6-7 can take all four: isn't, aren't, wasn't, weren't, with because and although joining two clauses. Round 3 is real: food opinions with reasons. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only X with is and was, with the frames on the board.", frames: ["The ___ isn't ___.", "The ___ wasn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs." },
              { level: "Stretch", task: "Use two signs at once and add a follow-up question: 'The soup isn't ready, although the pot is hot. Is yours ready?'" },
            ],
          },
        },
        {
          after: "Say it first: my favorite mixture",
          slide: {
            kind: "fluency",
            title: "Mixture talk 3-2-1: three partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "Give the same mixture talk to three partners. Each talk is shorter and smoother, with reasons and examples.",
            chunks: [
              "My favorite mixture is a fruit salad because it is fresh and easy to make.",
              "It has apples, bananas and grapes in it, although the grapes are the most expensive.",
              "It isn't a liquid. It is a solid mixture, but the juice at the bottom is a liquid.",
              "The grapes were cold because they were in the fridge, so the salad tasted great.",
            ],
            recycle: [
              "When it is hot, the ice melts.",
              "A cat always sleeps in the sun because it loves warm places.",
            ],
            rounds: [
              { seconds: 80, say: "Partner 1: tell your mixture talk. The listener counts the reasons on their fingers." },
              { seconds: 65, say: "Partner 2: the same talk in less time." },
              { seconds: 50, say: "Partner 3: fast and smooth! The listener asks one follow-up question at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. Line A talks first.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board and fix them together; then go on.",
              "When the bell rings, line B moves one step to the left: a new partner.",
              "Line B talks next with the same three rounds.",
            ],
            model: {
              title: "Example talk",
              text: "My favorite mixture is a fruit salad because it is fresh and easy to make. It has apples, bananas and grapes in it, although the grapes are the most expensive. It isn't a liquid. It is a solid mixture, but the juice at the bottom is a liquid. The grapes were cold because they were in the fridge, so the salad tasted great.",
            },
            feedback: "During the talk listen and do not stop it. Note two or three mistakes (no names): the usual ones are a missing -s on foods ('apple, banana'), 'is'nt' or 'isnt' for isn't, 'They was', and a reason with no because. Between rounds 1 and 2 stop for one minute and let the class fix them on the board. Prompt grammar so the student fixes it: start the phrase and pause ('It is...?', then point to isn't on the board), point to the frame, or tap your wrist for the missing -s. For a sound, say it right and let the student echo it. Say the final -s of 'grapes' and the -n't of 'isn't' clearly yourself.",
            teacherNote: "Same talk, less time, new listener: the 4/3/2 activity, with a longer first talk for grades 6-7. The new partner keeps the repetition real. Do not add new language between rounds; the gain comes from saying the same thing more fluently, and the one-minute fix makes it more accurate too.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames, with one reason.", frames: ["My favorite mixture is ___ because ___.", "It has ___ and ___ in it."] },
              { level: "Core", task: "Say four or five sentences without the board, with two reasons." },
              { level: "Stretch", task: "Add a contrast and a was / were sentence: 'It isn't expensive, although the grapes were. The grapes were cold because they were in the fridge.'" },
            ],
          },
        },
        {
          after: "Shared writing: write it together",
          slide: {
            kind: "writing",
            title: "Listen and rebuild: the fruit salad",
            routine: "dictogloss",
            mode: "groups",
            minutes: 5,
            steps: [
              "Remember: isn't = is + not, and the o goes. Weren't = were + not.",
              "Listen to the text once. Do not write.",
              "Listen again and write key words. Then rebuild the text in your group.",
              "Compare with the original. Say it aloud together.",
            ],
            text: { title: "Fruit salad", text: "My fruit salad has apples, grapes and bananas in it. The grapes were cold, but the apples weren't cold, so I ate the grapes first. It isn't a liquid because the fruit is solid, although the juice at the bottom is a liquid. It is my favorite mixture because it is quick to make, and it tastes sweet!" },
            frames: ["My ___ has ___ in it.", "The ___ were ___, but the ___ weren't ___, so ___.", "It isn't a ___ because ___."],
            checklist: ["isn't and weren't have the apostrophe in the right place", "-s on apples, grapes, bananas", "A capital letter and a full stop in every sentence"],
            sayIt: "Read your text to the other group, then say it again without looking.",
            teacherNote: "Dictogloss works best straight after a short rule reminder, so students listen for the contractions and the plurals. The text is longer than for younger classes and has reasons with because and although. Read at normal speed, twice, and do not repeat a third time. Groups will not match word for word: compare the meaning and the grammar, not the exact words.",
            tiers: [
              { level: "Support", task: "Write the key words you hear and use the frames on the board." },
              { level: "Core", task: "Rebuild the whole text with your group." },
              { level: "Stretch", task: "Rebuild the text, then change the foods and the reasons." },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Yesterday's food",
        prompt: "Tell us about a meal or a snack you had yesterday. What was it? Who was there? What was in it? Give your opinion with reasons and one example.",
        length: "90-120 seconds",
        steps: [
          "Remember yesterday's meal. Write four or five notes, not full sentences: the food, the place, the people, your opinion and why.",
          "Practice twice aloud with a timer. Aim for 90 to 120 seconds and use was and were: The soup was hot. The vegetables were fresh.",
          "Record it once in a quiet place. Look at the camera and speak clearly.",
          "Watch it once. Did you give a reason and an example for your opinion? Record again if something is missing.",
        ],
        maxSeconds: 180,
        kidSummary: "Say what the food was, who was there and what was in it, with was and were. Give your opinion with a reason and an example, and keep talking without long stops.",
        words: ["salad", "fruit", "vegetables", "pasta", "tea", "coffee"],
        grammar: ["It was ___. They were ___.", "It wasn't ___. They weren't ___.", "I liked it because ___."],
        rubric: [
          { label: "Was and were", description: "Uses was for one thing and were for more than one: The soup was hot. The vegetables were fresh.", weight: 3 },
          { label: "Reasons and examples", description: "Gives at least two reasons with because, so or although and one example.", weight: 2 },
          { label: "Food words", description: "Uses words from the unit: salad, fruit, vegetables, pasta.", weight: 1 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Negatives", description: "Says at least one wasn't or weren't sentence clearly.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["Yesterday I had ___.", "It was ___ because ___."], tips: ["Keep your notes in front of you."] },
          { level: "Core", who: "Most students", frames: ["Yesterday I had ___. It was ___ because ___.", "The ___ were ___.", "It wasn't ___, so ___."], tips: ["Say one thing and then more than one thing."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["The ___ were ___, but the ___ wasn't ___.", "I liked it because ___, although ___."], tips: ["Compare two foods with 'but' and give an example to support your opinion."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l2-u04-l5": {
      objectives: ["I can present my mixture book and explain what is in it and why, without stopping."],
      drop: ["Solid, liquid, gas: freeze and melt", "Solid or liquid? Was or were?"],
      add: [
        {
          after: "Act it out: Billy, Gus, Dot and the narrator",
          slide: {
            kind: "fluency",
            title: "Grammar drill: solid, liquid, was and were",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it, say no, join it with because or although, change the time or the person. Then talk about things that change in your own life.",
            chunks: [
              "The chocolate was solid in the fridge, but now it is a liquid because the kitchen is hot.",
              "Is the juice a liquid? Yes, it is, although it was ice yesterday.",
              "The cups weren't empty, so the table was wet.",
              "When you mix sand and water, you get a mixture, and the sand isn't a liquid.",
              "My mixture book isn't finished, but the pictures were ready yesterday.",
              "Was the water cold? No, it wasn't, because the glass was in the sun.",
            ],
            recycle: ["When it is cold, the water freezes.", "The grapes were cold, but the apples weren't."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / although / so, T = change the time: is to was, P = change the person). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too.",
              },
              {
                seconds: 65,
                say: "Real talk: tell your partner about something that changed in your life this year, with a reason: 'My school was small, but now it is bigger because they built a new building.' Ask a follow-up question.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask first, X = say no with isn't / wasn't / weren't, + = add because, although or so, T = say it with was / were, P = change the person.",
              "Say the WHOLE new sentence. Solid or liquid, now or before: choose is / are or was / were.",
              "Teacher: after round 1, stop for one minute: put two mistakes on the board (often 'The cups was', 'it were' or 'because' with no reason), fix them together, then go on.",
              "In round 3 the drill becomes real: talk about a change in your school, your city or your habits.",
            ],
            prompts: ["The water is a liquid. (?)", "The cups were empty. (X)", "The ice is hard. The water is soft. (+ but)", "The juice is a liquid. (T)", "The book is finished. (P: the books)"],
            feedback: fixDrill,
            teacherNote: "The wrap-up lesson has no new grammar slide, so the drill takes the unit together: is / are, was / were, negatives and joining clauses, with solid and liquid as the theme. Round 3 is where it becomes real: students talk about changes they know. Keep it brisk and correct in the one-minute fix.",
            tiers: [
              { level: "Support", task: "Use ? and X with the frames on the board.", frames: ["Is the ___ a ___? Yes, it is.", "The ___ wasn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs." },
              { level: "Stretch", task: "Use two signs at once and add a follow-up question: 'The chocolate was solid, although the room wasn't cold. What happened next?'" },
            ],
          },
        },
        {
          after: "Make my mixture book (SB 45 B)",
          slide: {
            kind: "writing",
            title: "Grow my mixture sentence",
            routine: "expand it",
            mode: "solo",
            minutes: 5,
            steps: [
              "Read the short sentence with the teacher.",
              "Make it bigger: add a reason, a contrast or a detail in the brackets.",
              "Write your big sentence in your book. Read it to your partner.",
            ],
            items: [
              { q: "The ice is water now. (add: because the room is hot)", answer: "The ice is water now because the room is hot." },
              { q: "I like it. (add: although it isn't sweet)", answer: "I like it, although it isn't sweet." },
              { q: "It is a liquid. (add: a thick, cold liquid with fruit in it)", answer: "It is a thick, cold liquid with fruit in it." },
              { q: "You need a cup. (add: and a spoon, so you can stir it)", answer: "You need a cup and a spoon, so you can stir it." },
              { q: "The fruit was cold. (add: but the milk wasn't)", answer: "The fruit was cold, but the milk wasn't." },
            ],
            frames: ["It is a mixture of ___ and ___ because ___.", "I like it, although ___.", "You need ___ and ___, so you can ___."],
            checklist: ["A capital letter at the start", "A full stop at the end", "A comma before but, so or although", "-s on more than one: apples, grapes"],
            sayIt: "Read your big sentence to your partner, then say it again without looking.",
            tiers: [
              { level: "Support", task: "Do items 1, 2 and 4 with the frames on the board." },
              { level: "Core", task: "Do all five items, then write one big sentence of your own for your book." },
              { level: "Stretch", task: "Write two big sentences of your own with because, although or so, and a was / were sentence." },
            ],
          },
        },
        {
          after: "Show and tell: my mixture book (SB 45 C)",
          slide: {
            kind: "fluency",
            title: "Show and tell again: new group",
            routine: "task repeat",
            mode: "groups",
            minutes: 9,
            goal: "Present the same show and tell to a new group. Make it smoother each time, with reasons and an example.",
            chunks: [
              "This is my mixture. It is a mixture of milk and fruit, and I made it because I love smoothies.",
              "It is a liquid, although the fruit in it is solid.",
              "To make it, you need a cup, a spoon and some ice, so you can keep it cold.",
              "I like it because it is cold and sweet, but it isn't too expensive.",
            ],
            recycle: [
              "The ice was hard. Now it is water.",
              "A cat creeps up slowly because it wants to surprise a bird.",
            ],
            rounds: [
              { seconds: 75, say: "Group 1: plan for one minute with your book. Then present it." },
              { seconds: 60, say: "New group. Present the same show and tell again, smoother, and add one example." },
              { seconds: 50, say: "Last new group. Present it fast and clear. The listeners ask one follow-up question." },
            ],
            steps: [
              "Hold your mixture book. Plan what you will say: what it is, what is in it, solid or liquid, why you like it.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
              "When the bell rings, move to a new group.",
              "The listeners ask one question at the end: 'What is in it?' or 'Why do you like it?'",
            ],
            model: {
              title: "Example talk",
              text: "This is my mixture. It is a mixture of milk and fruit, and I made it because I love smoothies. It is a liquid, although the fruit in it is solid. To make it, you need a cup, a spoon and some ice, so you can keep it cold. I like it because it is cold and sweet, but it isn't too expensive.",
            },
            prompts: ["This is ___.", "It is a mixture of ___ and ___.", "To make it, you need ___.", "I like it because ___, although ___."],
            feedback: fixCause,
            teacherNote: "Task repetition: the same task with a new audience lets the student spend attention on getting the words right instead of finding them. The planning minute before round 1 helps; the correction minute between rounds 1 and 2 lifts accuracy. Listen for 'a mixture of' and for the -s on plural foods and on verbs like 'needs'.",
            tiers: [
              { level: "Support", task: "Point to your book and say three sentences with the frames.", frames: ["This is ___.", "It has ___ in it because ___."] },
              { level: "Core", task: "Say four or five sentences with a reason, without the frames." },
              { level: "Stretch", task: "Add the steps and a contrast: 'First, ___. Next, ___. It is easy, although it takes time.'" },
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
              { word: "ice", from: "Unit 3" },
              { word: "kettle", from: "Unit 3" },
              { word: "fruit", from: "This unit" },
              { word: "salt", from: "This unit" },
              { word: "ice pop", from: "Unit 3" },
              { word: "plastic bags", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l2-u04-l6": {
      objectives: ["I can talk about how things were before and how they are now, with reasons, fast and right."],
      drop: ["Hop to the answer: was or were?", "Movement break: candle and star"],
      add: [
        {
          after: "Find the differences: the kitchen yesterday",
          slide: {
            kind: "fluency",
            title: "Grammar drill: before and now, was and were",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change the sentence fast and right: ask it, say no, join it with because or although, change the time or the person. Then talk about how things changed in your own life.",
            chunks: [
              "The ice was hard, but now it is soft because the room is warm.",
              "Were the bags open? No, they weren't, so the sugar was safe.",
              "You were kind to your friend, although you were tired.",
              "Before the lesson the board was clean. Now it is full of notes.",
              "Where was the salt? It was in the sink, so the soup wasn't salty.",
              "My phone was on the table, but my headphones weren't, so I couldn't listen.",
            ],
            recycle: ["When it is hot, the ice melts.", "The grapes were cold, but the apples weren't."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no with wasn't / weren't, + = join with because / although / so, T = before to now: was to is, P = change the person). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too." },
              { seconds: 90, say: "Real talk: tell your partner how something was before and how it is now, with a reason: 'My room was messy last week, but now it is tidy because my mother helped me.' Ask a follow-up question." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = Was / Were first, X = wasn't / weren't, + = add because, although or so, T = say it with is / are, P = change the person.",
              "Say the WHOLE new sentence. One thing and I: was. More than one and you: were.",
              "Teacher: after round 1, stop for one minute: put two mistakes on the board (often 'The cups was', 'You was' or 'Were the ice cream soft?'), fix them together, then go on.",
              "In round 3 the drill becomes real: talk about something that changed in your life, with a reason.",
            ],
            prompts: ["The ice was hard. (?)", "The bags were open. (X)", "The kitchen was messy. The cups were on the floor. (+ because)", "The ice was hard. (T)", "I was tired. (P: we)"],
            feedback: fixWas,
            teacherNote: "The Grammar Champions drill takes the whole unit's grammar with a before-and-now theme. Round 3 is the real part: students describe a true change with a reason. Watch 'you were' for one person and the plural 'the cups were'. Keep it brisk; the sprint and the written fix-it that follow practice the same forms.",
            tiers: [
              { level: "Support", task: "Use ? and X with I, he and they, with the frames on the board.", frames: ["Was the ___ ___? Yes, it was.", "The ___ weren't ___."] },
              { level: "Core", task: "Change every sentence with all five signs." },
              { level: "Stretch", task: "Use two signs at once and add a follow-up question: 'The bags weren't open, although the door was. Why do you think so?'" },
            ],
          },
        },
        {
          after: "Champion talk: 3 rounds",
          slide: {
            kind: "fluency",
            title: "Champion talk: was, were, wasn't, weren't (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "The cups were on the table, but the plate wasn't, so we ate from the bowl.",
              "Was the ice cream soft? Yes, it was, because the freezer wasn't cold.",
              "Were the bags open? No, they weren't, so the sugar stayed dry.",
              "The ice was hard. Now it is water because the sun is hot.",
              "You were kind, and I was happy, although the day was long.",
            ],
            recycle: [
              "When it is hot, the ice melts.",
              "A cat always sleeps in the sun because it loves warm places.",
            ],
            rounds: [
              {
                seconds: 70,
                say: "Round 1: Partner A talks about the topic with whole sentences from the box, then Partner B. The listener asks one question.",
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
              text: "The cups were on the table, but the plate wasn't, so we ate from the bowl. The ice was hard. Now it is water because the sun is hot. You were kind, and I was happy, although the day was long.",
            },
            feedback: fixWas,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with the was / were frames on the board.", frames: ["The ___ was ___.", "The ___ were ___, but ___."] },
              { level: "Core", task: "Say the sentence without the board." },
              { level: "Stretch", task: "Change the sentence and add a reason: 'The cups were on the floor, but the plate wasn't, because I was in a hurry.'" },
            ],
          },
        },
        {
          after: "Write about yesterday: was and were",
          slide: {
            kind: "writing",
            title: "Fix the messy kitchen notes",
            routine: "fix it",
            mode: "pairs",
            minutes: 6,
            steps: [
              "A cook wrote notes about the messy kitchen, but made mistakes! Some notes have two.",
              "Read each note with your partner and find every mistake.",
              "Write it the right way and read it to the cook (the teacher).",
            ],
            items: [
              { q: "The cups was on the floor, so the kitchen were messy.", answer: "The cups were on the floor, so the kitchen was messy." },
              { q: "You was kind, although you wasnt happy.", answer: "You were kind, although you weren't happy." },
              { q: "Were the ice cream soft because the room was hot?", answer: "Was the ice cream soft because the room was hot?" },
              { q: "The bags wasnt open, so the sugar were safe.", answer: "The bags weren't open, so the sugar was safe." },
              { q: "Yes, it were, but the cakes was not cold.", answer: "Yes, it was, but the cakes weren't cold." },
            ],
            checklist: ["One thing: was. More than one, and you: were.", "Contractions: wasn't, weren't (apostrophe in the right place)", "Short answers: Yes, it was. / No, they weren't.", "A comma before so, but and although"],
            sayIt: "Say all five fixed notes to your partner, fast.",
            teacherNote: "Two or three error types in each note: was / were agreement, the apostrophe in contractions and the short answer. Do the first one together. 'You were' needs saying out loud: it takes were even for one person.",
            tiers: [
              { level: "Support", task: "Fix notes 1, 2 and 4 with the frames on the board." },
              { level: "Core", task: "Fix all five notes." },
              { level: "Stretch", task: "Write a new note with two mistakes for your partner to fix." },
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
              { word: "ice pop", from: "Unit 3" },
              { word: "candle", from: "Unit 3" },
              { word: "tea", from: "This unit" },
              { word: "popcorn", from: "Unit 3" },
              { word: "salad", from: "This unit" },
              { word: "berries", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: How do things change?",
            prompt: "Talk for one minute about the Big Question: How do things change? Say what you learned in Units 3 and 4, give an example, and say what you think.",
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
                  "In Unit 3, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Units 3 and 4.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: ["flow", "solid", "liquid", "gas", "heat", "steam", "ice", "freeze"],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Yesterday and now",
        prompt: "Choose something that changed, such as your school, your city, a snack or a friend. Tell us how it was before and how it is now, and explain why with reasons and examples.",
        length: "90-120 seconds",
        steps: [
          "Choose two or three things that changed. Write short notes: what it was before, what it is now and why.",
          "Practice twice aloud with a timer. Aim for 90 to 120 seconds and use was, were, is and are.",
          "Record it once in a quiet place. Show each thing to the camera if you can.",
          "Watch it once. Did you give a reason and an example for each change? Record again if something is missing.",
        ],
        maxSeconds: 180,
        kidSummary: "Say how things were before and how they are now, with was, were, is and are. Explain why with reasons and examples, and keep talking without long stops.",
        words: ["freezer", "open", "closed", "mixture", "pour"],
        grammar: ["It was ___. Now it is ___.", "They were ___. Now they are ___.", "It wasn't ___, so ___."],
        rubric: [
          { label: "Was and were", description: "Uses was for one thing and were for more than one; is / are for now.", weight: 3 },
          { label: "Before and now", description: "Says how at least two things were before and how they are now.", weight: 2 },
          { label: "Reasons and examples", description: "Gives a reason with because, so or although for at least two changes, and one example.", weight: 2 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Negatives", description: "Says wasn't or weren't clearly at least once.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["The ___ was ___. Now it is ___.", "That is because ___."], tips: ["Keep your notes in front of you."] },
          { level: "Core", who: "Most students", frames: ["The ___ was ___. Now it is ___ because ___.", "The ___ were ___. Now they are ___."], tips: ["Use one thing and more than one thing."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["It wasn't ___, but now it is ___.", "It changed because ___, although ___."], tips: ["Add a contrast with although and a specific example."] },
        ],
      },
    },
  },
};
