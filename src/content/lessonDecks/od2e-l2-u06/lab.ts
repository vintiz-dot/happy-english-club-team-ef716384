import type { UnitLab } from "@/lib/lessonDecks/lab";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 2, Unit 6 "Travel Long Ago
// and Now" (src/lib/lessonDecks/lab.ts puts it into the decks). The class is Sanrio Grade 6:
// students in grades 6-7 (ages 11-13) working on a book written for younger children, so the
// Lab raises everything it adds: longer chunks with reasons and contrasts, opinions, and full
// paragraphs. Every lesson gets a grammar drill (the unit's past simple, -ed and "Did you ...?",
// changed fast and then used for real talk), one more fluency routine and one writing routine.
// Lessons 2, 4 and 6 end with a recorded talk (90-120 seconds, made alone). Time comes from
// dropping or trimming the games made for younger children, never from the book pages or the
// grammar. All text is original.

const correct =
  "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between round 1 and round 2, write them on the board and let the class fix them in one minute: students who then say it again use the fixed form. For grammar, prompt the student to fix it: point to the frame, start the phrase and pause ('Did you ...?'), hold up a finger for the missing -ed, or repeat the error with a rising voice ('Did you played?'). Do not say the right form for them. For a sound, just say it right and let them echo it. Say every final -ed and -s clearly yourself: Vietnamese speakers often leave off the -ed of 'visited' and 'traveled', so exaggerate it a little ('visit-ed', 'travel-d').";

const drillFeedback =
  "Prompt, do not tell. For 'Did you visited?' hold up one finger and say 'Did you ...?' with a rising voice. For a missing -ed in a statement about the past, tap your wrist (it is over) and wait. For 'She didn't arrived', point to didn't and say 'plain verb?'. For a missing -s in the present ('she visit'), tap the table once. Say the final -ed (visit-ed, travel-d, ask-t) and the n't of didn't clearly yourself. In round 3, do not correct during an answer: note the mistake and give it back in the next fix minute.";

const drillSigns =
  "Whole class: the teacher says a sentence and shows a sign (? = make it a question, X = make it negative, + = join with because, although, so or when, T = change the time, P = change the person). The class says the new sentence together.";

export const odL2U6Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l2-u06-l1": {
      objectives: ["I can talk about how I travel and why, and say what I did on a trip, in sentences with a reason."],
      drop: ["Run and touch", "Travel says: act the words", "Chant: Here we go!"],
      trim: { "Old way, new way: the picture puzzle": 4 },
      add: [
        {
          after: "Complete the sentences (SB 56 B)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say it in the past",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change a travel sentence fast and right: ask it, say no, join it with a reason, then say it about last summer. Then talk about your own trips.",
            chunks: [
              "I visit my aunt in Hue every summer because I love the food there.",
              "Do you visit your aunt every summer? Yes, I do. / No, I don't.",
              "We usually travel by train because it is cheaper than a plane.",
              "Last summer I visited my aunt, and we traveled by train.",
              "Did you travel by train? No, I didn't. We traveled by bus because the train was full.",
              "Although the bus is crowded, it is the fastest way to my school.",
            ],
            recycle: ["Long ago, people wrote letters, but now we send messages."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = make it a question, X = make it negative, + = join with because, although, so or when, T = change the time, P = change the person). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a travel sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, my cousin.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner about their own trips and how they come to school. Answer in full, give a reason and ask a follow-up question.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Do or Did, X = don't or didn't, + = join with because, although or so, T = now or last summer, P = a new person.",
              "Say the WHOLE new sentence, with the -s of he and she in the present and the -ed in the past.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (no names), fix them together, then go on.",
              "In round 3 the drill becomes real: find out how your partner travels and where they went last holiday, and remember one answer to tell another pair.",
            ],
            prompts: ["I go to school by bike. (?)", "My cousin lives in Da Nang. (X)", "We take the bus to the market. (T)", "I travel by train. (+ because)", "He visits his aunt in Hue. (P: we)"],
            feedback: drillFeedback,
            teacherNote: "This lesson has no grammar slide, so the drill takes the unit's structure in advance: the present habit and the past version of the same sentence (visit / visited, travel / traveled). Grades 6-7 know the basic rule from earlier years, so keep it brisk and put the thinking in the reason (because, although, so). Round 3 is the point: real answers about real trips. If a student needs an irregular verb (went, took), give it and move on.",
            tiers: [
              { level: "Support", task: "Use only ? and X and the time change, with the frames on the board.", frames: ["Do you ___?", "Last summer I ___ed ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, you, we and my cousin." },
              { level: "Stretch", task: "Add a second clause or a contrast: 'We usually travel by train, but last summer we traveled by bus because the train was full.'" },
            ],
          },
        },
        {
          after: "Trip game: where, how, why?",
          slide: {
            kind: "fluency",
            title: "Trip talk: say it in one breath (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "I visit my aunt in Hue every summer because I love the food there.",
              "We usually go by train because it is cheaper than a plane.",
              "Although the bus is crowded, it is the fastest way to my school.",
              "My city is busy in the morning, so I leave home early.",
              "I want to visit Da Nang next year because my friends say the beach is great.",
            ],
            recycle: [
              "I come to school by bike.",
              "It is a liquid, although the fruit in it is solid.",
              "Next, they run behind a rock, so the fox loses them.",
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
              text: "I visit my aunt in Hue every summer because I love the food there. We usually go by train because it is cheaper than a plane. Although the bus is crowded, it is the fastest way to my school. My city is busy in the morning, so I leave home early.",
            },
            prompts: ["(card: your city)", "(card: transport to school)", "(card: a place you want to visit)", "(card: a crowded place)", "(card: a plan for the holidays)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Point to the frame on the board and say it with a partner.", frames: ["I go by ___ because it is ___.", "I want to visit ___ because ___."] },
              { level: "Core", task: "Say the sentence alone, without looking at the board, with a reason." },
              { level: "Stretch", task: "Add a contrast: 'Although the bus is crowded, I take it because it is cheap.'", frames: ["Although ___, I ___ because ___."] },
            ],
          },
        },
        {
          after: "First, next, last: story strips",
          slide: {
            kind: "writing",
            title: "My trip: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the linking words and the closing sentence.",
              "Plan: write a few words in each box. Say one sentence for each box to your partner.",
              "Write: six to eight sentences about a trip you really took. Use linking words (first, also, however, for example, in conclusion) and at least one 'because'.",
              "Check: tick the checklist. Your partner underlines every verb about the past and every linking word.",
              "Teacher: look first at the topic sentence and the -ed verbs. Put a dot next to a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: my trip to Hue",
              text: "Last summer I visited my aunt in Hue, and it was the best trip of the year. First, we traveled by train because it was cheaper than a plane. Also, the view from the window was beautiful, so I took many photos. However, the train was crowded, and we stood for an hour. When we arrived, my aunt cooked bun bo Hue for the whole family. For example, she added fresh herbs from her own garden. In conclusion, the journey was tiring, but I enjoyed every minute because I spent time with people I love.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "Where did you go, when, and what do you want the reader to know about it?" },
              { label: "How and why", prompt: "How did you travel? Why did you choose it? Add one reason." },
              { label: "Detail with an example", prompt: "What did you see or do? Give one example." },
              { label: "A problem or a surprise", prompt: "What was difficult or unexpected? (However ...)" },
              { label: "Closing", prompt: "How do you feel about the trip now? (In conclusion ...)" },
            ],
            frames: ["Last summer I ___ed ___, and it was ___.", "First, we ___ed by ___ because ___.", "However, ___.", "For example, ___.", "In conclusion, ___."],
            checklist: [
              "Six to eight sentences, each with a capital letter and a full stop",
              "Finished actions have -ed (visited, traveled, arrived), and the verb is plain after did or didn't",
              "At least three linking words, for example first, also, however, because, for example",
              "A topic sentence at the start and a closing sentence at the end",
            ],
            sayIt: "Read your paragraph to your partner. Then tell the trip again from your boxes, without looking at the text.",
            teacherNote: "A first full paragraph for grades 6-7: topic sentence, supporting details with a reason or an example, and a closing sentence. The unit's grammar is the past simple, so two of the four checks are on it. Mark only the topic sentence, the verbs and the linking words; let the student find the mistake from your dot. Irregular verbs (took, stood, went) are fine: accept them and praise them. Listen for 'I go to train' (by, not to) and the missing 'was' in 'the train crowded'.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill them in, then add one 'because' sentence.", frames: ["Last summer I ___ed ___.", "First, we ___ed by ___ because ___."] },
              { level: "Core", task: "Write six sentences: topic, how and why, detail, problem, closing." },
              { level: "Stretch", task: "Write eight sentences and add a contrast with 'although' and a second example." },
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
              { word: "airplane", from: "Unit 5" },
              { word: "worm", from: "Unit 2" },
              { word: "sugar", from: "Unit 4" },
              { word: "liquid", from: "Unit 3" },
              { word: "fur", from: "Unit 1" },
              { word: "news", from: "Unit 5" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l2-u06-l2": {
      objectives: ["I can retell the story of Carlo and Grandpa in the past tense with reasons, and compare travel long ago with travel now."],
      drop: ["Word chant and mime: Where am I?"],
      trim: { "Draw and order: the human timeline": 5, "Then and now: Carlo and Henry chart": 7, "Ask Grandpa a question": 6, "Why? Think about it together": 5 },
      add: [
        {
          after: "Show me where it says: read in roles",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change a sentence about the story fast and right: ask it, say no, join it with a reason, change the person or the time. Then talk about real journeys.",
            chunks: [
              "Carlo traveled by ship, and the ship was crowded.",
              "Did Carlo travel by ship? Yes, he did.",
              "Long ago, people didn't send e-mails, so they wrote letters.",
              "Although the trip was long, Carlo asked Grandpa a question when the ship arrived.",
              "Why did Carlo ask Grandpa a question? He asked because he wanted to know about the old days.",
              "My grandfather didn't travel by plane when he was young, but he often traveled by bus.",
            ],
            recycle: ["Yesterday I played in the park.", "Where did you go last weekend?"],
            rounds: [
              { seconds: 60, say: drillSigns },
              { seconds: 90, say: "Pairs: A says a sentence about the story and shows a sign card, B changes it. Swap at the clap. Change the person too: Carlo, I, we, my grandfather." },
              { seconds: 90, say: "Real talk: ask your partner about a story an older person in their family told them. Answer in full, give a reason and ask a follow-up question." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Did, X = didn't, + = join with because, although, so or when, T = now or long ago, P = a new person.",
              "Say the WHOLE new sentence, with the -ed of finished actions and the plain verb after did or didn't.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (no names), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about someone older in your partner's family, and remember one answer to tell the class.",
            ],
            prompts: ["Carlo traveled by ship. (?)", "People wrote letters long ago. (X)", "The ship arrived. (+ although)", "Grandpa told a story. (P: my grandmother)", "Carlo asked a question. (T: now)"],
            feedback: drillFeedback,
            teacherNote: "The story is the source of the sentences, but the thinking is in the joining: although, so, because and when. Students in grades 6-7 can hold two clauses easily if the first is a chunk they know. Round 3 is the point: a real story from a real grandparent or neighbor. Keep the whole drill brisk; it ends before it gets boring.",
            tiers: [
              { level: "Support", task: "Use only ? and X, with the frames on the board.", frames: ["Did ___ ___?", "___ didn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs and a new person each time." },
              { level: "Stretch", task: "Add a contrast and a follow-up question: 'Grandpa didn't have a phone, but he wrote long letters. Did your grandfather write letters too?'" },
            ],
          },
        },
        {
          after: "Then and now: Carlo and Henry chart",
          slide: {
            kind: "fluency",
            title: "Grandpa's story: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Tell the same story twice: first in full, then shorter, smoother and faster, with a reason for what happened.",
            chunks: [
              "Long ago, Carlo traveled by ship because there were no cheap flights.",
              "The ship was crowded, but the passengers talked and played cards to pass the time.",
              "Carlo asked Grandpa a question because he wanted to understand life in the old days.",
              "At the end of the trip, the ship arrived, and everyone felt tired but happy.",
            ],
            recycle: [
              "Long ago, people listened to the radio.",
              "It is a liquid, although the fruit in it is solid.",
              "A penguin never flies, but it is an excellent swimmer.",
            ],
            rounds: [
              { seconds: 90, say: "Round 1: Partner A tells the story from the key-word cards, then Partner B. Include one reason with because or so. Then change partners." },
              { seconds: 75, say: "Round 2: new partner. Partner A tells it again in less time, then Partner B. Keep the reasons and the contrast but cut the extra words." },
            ],
            steps: [
              "Look at the four key-word cards: ship, crowded, question, arrive.",
              "Round 1: Partner A tells the story, then Partner B tells it. When the bell rings, change partners.",
              "The listener has a job: count the reasons (because, so) on your fingers and tell the speaker how many you heard.",
              "Teacher: after round 1, stop for one minute. Write two sentences you heard with a mistake on the board; the class fixes them. Then go on with round 2 (both partners talk again, each in less time).",
            ],
            model: {
              title: "Example talk",
              text: "Long ago, Carlo traveled by ship because there were no cheap flights. The ship was crowded, but the passengers talked and played cards to pass the time. Carlo asked Grandpa a question because he wanted to understand life in the old days. At the end of the trip, the ship arrived, and everyone felt tired but happy.",
            },
            prompts: ["(key words: ship, long, crowded)", "(key words: passengers, talk, play)", "(key words: Grandpa, question, old days)", "(key words: arrive, tired, happy)"],
            feedback: correct,
            teacherNote: "Same story twice on purpose: the second telling frees students to speak faster because they are not searching for words. The one-minute fix between rounds is what lifts accuracy as well as speed, so do not skip it. Keep the key-word cards on the board for Support students and listen for the -ed on 'traveled' and 'asked'. The sentences are longer than the book's; if someone loses the thread, they can say two short sentences instead.",
            tiers: [
              { level: "Support", task: "Point to each key word and say one sentence for it.", frames: ["Long ago, ___ traveled by ___.", "The ship was ___.", "At the end, ___."] },
              { level: "Core", task: "Tell all four parts with a reason in at least two of them." },
              { level: "Stretch", task: "Add your own opinion and a contrast: 'Although the trip was slow, I think it was exciting because ...'" },
            ],
          },
        },
        {
          after: "Postcard from the ship",
          slide: {
            kind: "writing",
            title: "Then and now: plan, write, check",
            routine: "paragraph",
            genre: "compare and contrast",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, 'Long ago', 'Now', 'however' and the closing sentence.",
              "Plan: write a few words in each box. Say one sentence for each box to your partner.",
              "Write: six to eight sentences comparing travel long ago and now. Use linking words (first, also, however, for example, in conclusion) and at least one 'because'.",
              "Check: tick the checklist. Your partner underlines every verb about long ago and every verb about now.",
              "Teacher: look first at the -ed verbs and the linking words. Put a dot next to a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: long ago and now",
              text: "Long ago, people traveled by ship when they wanted to cross the ocean. The trip was slow, and the ship was often crowded. Today planes are fast, so we arrive almost anywhere in one day. For example, a journey that took weeks then takes only a few hours by plane now. However, the long trip had good points: passengers talked, played games and made new friends. I think the plane is better because it saves time, but I also think old trips were more exciting. In conclusion, travel has changed a lot, and each way has something good about it.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is your main idea about travel long ago and now?" },
              { label: "Long ago", prompt: "How did people travel? What was it like? Give a reason or an example." },
              { label: "Now", prompt: "How do people travel today? What is different? Give an example." },
              { label: "A contrast", prompt: "What was better long ago? What is better now? (However ...)" },
              { label: "Closing", prompt: "Which do you prefer, and why? (In conclusion ...)" },
            ],
            frames: ["Long ago, people traveled by ___ when ___.", "For example, ___.", "Now, ___, so ___.", "However, ___.", "I think ___ is better because ___."],
            checklist: [
              "Six to eight sentences, each with a capital letter and a full stop",
              "Long ago uses -ed (traveled); now uses the present (travel), and the verb is plain after didn't",
              "At least three linking words, for example first, also, however, because, for example",
              "A topic sentence, a contrast and a closing sentence with your opinion",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again from your boxes, without looking at the text.",
            teacherNote: "A compare-and-contrast paragraph for grades 6-7. It is also the script for the recorded talk, 'Long ago and now: my travel talk': tell the students to practice it twice and then record it alone. Mark only the topic sentence, the verbs and the linking words. Vietnamese speakers often leave off the -ed, so say it clearly and hold up a finger when it is missing.",
            tiers: [
              { level: "Support", task: "Copy the model and change the transport and the reasons.", frames: ["Long ago, people traveled by ___.", "Now, people travel by ___."] },
              { level: "Core", task: "Write six sentences: topic, long ago, now, contrast, closing." },
              { level: "Stretch", task: "Write eight sentences with a second example and an 'although' sentence." },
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
              { word: "news", from: "Unit 5" },
              { word: "radio", from: "Unit 5" },
              { word: "berries", from: "Unit 2" },
              { word: "crowded", from: "This unit" },
              { word: "freezer", from: "Unit 4" },
              { word: "ice pop", from: "Unit 3" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Long ago and now: my travel talk",
        prompt: "Explain how travel has changed. Compare a trip long ago with a trip today, say which you prefer, and give at least two reasons or examples.",
        length: "90-120 seconds",
        steps: [
          "Look at your paragraph from class. Write three key words for each part (long ago, now, my opinion), not full sentences.",
          "Practice twice with a timer. Aim for 90 to 120 seconds, and do not read your paragraph word for word.",
          "Record it once. Look at the camera and speak clearly.",
          "Before you send it, check: did you give a reason and an example for your opinion?",
        ],
        maxSeconds: 180,
        kidSummary: "Compare travel long ago and now, say which you prefer, and support your opinion with reasons and examples.",
        words: ["ship", "crowded", "arrive", "visit", "travel", "although"],
        grammar: ["Long ago, people traveled by ___.", "Now, we travel by ___.", "I think ___ is better because ___.", "For example, ___."],
        rubric: [
          { label: "Then and now", description: "Says what was true long ago and what is true now, and compares them.", weight: 3 },
          { label: "Reasons and examples", description: "Gives at least two reasons or examples for an opinion, with because, so or for example.", weight: 3 },
          { label: "Unit words", description: "Uses words from the unit: ship, crowded, arrive, visit.", weight: 1 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops, in whole sentences.", weight: 2 },
          { label: "Clear endings", description: "The -ed of 'traveled' and the -s of plural words like 'ships' and 'planes' can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["Long ago, people traveled by ___. It was ___.", "Now, we travel by ___. It is ___.", "I prefer ___ because ___."], tips: ["Keep your key words in front of you and look at them, not at a script."] },
          { level: "Core", who: "Most students", frames: ["Long ago, people traveled by ___ because ___.", "Now, we travel by ___, so ___.", "For example, ___."], tips: ["Give one reason and one example for each time."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["Although travel is faster now, ___.", "I think ___ because ___. For example, ___."], tips: ["Give a contrast, an opinion, and a reason with an example."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l2-u06-l3": {
      objectives: ["I can ask and answer 'Did you ...?' questions and tell a partner what I did, with reasons and details."],
      drop: ["Yesterday chant", "Mime and ask: Did you ...?"],
      trim: { "Listen and sing: the song (SB 61 D)": 5, "What do you think? (SB 60 Think)": 8, "Class survey: how did we travel?": 5 },
      add: [
        {
          after: "Where did they go? Practice (SB 61 E)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change a sentence about the past fast and right: ask it, say no, join it with a reason, change the person or the time. Then talk about your own weekend.",
            chunks: [
              "Last weekend I visited my cousin, and we played football in the park.",
              "Did you visit your cousin last weekend? Yes, I did. / No, I didn't.",
              "Where did you go? How did you get there? Why did you go by bus?",
              "I didn't walk because it was raining, so we traveled by bus.",
              "We arrived late because the bus was crowded, although we left early.",
              "Did your family travel anywhere last summer? What did you like about it?",
            ],
            recycle: ["Long ago, people traveled by ship.", "Now, we send e-mails."],
            rounds: [
              { seconds: 60, say: drillSigns },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they, he." },
              { seconds: 90, say: "Real talk: ask your partner about last weekend and last summer. Answer in full, give a reason, then ask a follow-up question (Why? How? Who with?)." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Did, X = didn't, + = join with because, although or so, T = last year or now, P = a new person.",
              "Say the WHOLE new sentence. After did or didn't the verb is plain; in a statement about the past it takes -ed.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Did you visited' or 'She didn't walked'), fix them together, then go on.",
              "In round 3 the drill becomes real: find out what your partner really did, and remember one answer to tell the class.",
            ],
            prompts: ["I walked to school. (?)", "We played football. (X)", "They traveled by bus. (+ because)", "She visited a museum. (T: last year)", "I arrived late. (P: they)"],
            feedback: drillFeedback,
            teacherNote: "This drill follows the lesson's grammar slide. A drill only helps when the last step is real, so round 3 has students ask about what they really did. Grades 6-7 can take the full set: questions with a question word, short answers, negatives, joined clauses and a change of person and time. Keep it brisk; a drill that drags loses its point.",
            tiers: [
              { level: "Support", task: "Use only ? and X, with I and you, with the frames on the board.", frames: ["Did you ___?", "No, I didn't. I ___ed ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, you, we and they." },
              { level: "Stretch", task: "Add a second clause and a follow-up question: 'I didn't walk because it was raining, so we traveled by bus. How did you get there?'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: Long-ago talk 3-2-1: three partners",
            repeatOf: { unit: 5, title: "Long-ago talk 3-2-1: three partners" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "You gave this talk in Unit 5. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "Long ago, people traveled by horse and by boat because there were no cars.",
              "They didn't travel by airplane, so a trip was slow and hard.",
              "Now, we travel by bus, car and train, for example from Hanoi to Hue.",
              "I think modern travel is better, although it is not always good for the environment.",
            ],
            recycle: ["I listened to a podcast last night.", "I didn't watch TV because I was tired."],
            rounds: [
              {
                seconds: 60,
                say: "Round 1: Line A tells the long-ago talk, then Line B tells theirs. The listener counts the reasons and examples on their fingers. Then change partners.",
              },
              {
                seconds: 50,
                say: "Round 2: new partner. Line A tells the same talk in less time, then Line B. Then change partners.",
              },
              {
                seconds: 40,
                say: "Round 3: new partner. Fast and smooth! Line A talks, then Line B. The listener says 'Got it. Thanks!' and asks one follow-up question.",
              },
            ],
            steps: [
              "Remember: this is the talk from Unit 5. Look at the phrases for 30 seconds, then put them away if you can.",
              "Stand in two lines facing each other. In each round, Line A talks first, then Line B.",
              "When the bell rings, Line B moves one step to the left: a new partner.",
              "The listener may say 'Would you repeat that, please?' once, and the speaker says it again.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "Long ago, people traveled by horse and by boat because there were no cars. They didn't travel by airplane, so a trip was slow and hard. Now, we travel by bus, car and train, for example from Hanoi to Hue. I think modern travel is better, although it is not always good for the environment.",
            },
            feedback: "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between rounds 1 and 2, stop for one minute, write them on the board and let the class fix them; students who then say it again use the fixed form. For grammar, prompt the student to fix it rather than saying it for them: start the phrase and pause ('Yesterday I play... ?' with a rising voice), point to the frame, or tap the board where the -ed is missing. For 'didn't + verb', point to the board word 'didn't' and say 'one past word only'. For a sound ('talk-ed' in two beats), just say it right ('talked', one beat) and let the student echo it. Say every final -ed, -s and /t/ clearly yourself: students copy what they hear.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Say three sentences with the frames.",
                frames: ["Long ago, people ___ed.", "They didn't ___, so ___."],
              },
              { level: "Core", task: "Say four or five sentences without the board, with one reason." },
              {
                level: "Stretch",
                task: "Add an example and an opinion: 'Now we travel by airplane because it is fast. For example, ... I think ..., although ...'",
                frames: ["Now we ___ because ___.", "I think ___, although ___."],
              },
            ],
          },
        },
        {
          after: "How did you travel to school? (SB 61 F)",
          slide: {
            kind: "writing",
            title: "What I did last weekend: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the topic sentence, didn't + plain verb, and the linking words.",
              "Plan: write a few words in each box. Say one sentence for each box to your partner.",
              "Write: six to eight sentences about last weekend. Use linking words (first, then, also, however, for example, in conclusion) and at least one 'because'.",
              "Check: tick the checklist. Your partner underlines every -ed verb and every didn't.",
              "Teacher: look first at the -ed verbs and at the verb after didn't. Put a dot next to a line with a mistake; the student finds it and fixes it.",
            ],
            text: {
              title: "Model: my weekend",
              text: "Last weekend I didn't stay at home because the weather was perfect. First, my cousin and I walked to the lake, and we played badminton for an hour. Then we visited a small museum, and I learned about the history of our city. Also, we didn't take the bus home because we wanted to talk, so we walked together. For example, we shared our plans for the summer holiday. However, I arrived home late, and my mom was a little worried. In conclusion, it was a simple day, but I enjoyed it because I spent it with my favorite cousin.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What kind of weekend was it? Say it in one sentence." },
              { label: "First and then", prompt: "What did you do first and then? Add a reason (because ...)." },
              { label: "Something you didn't do", prompt: "What didn't you do, and why? Use didn't + a plain verb." },
              { label: "An example or a problem", prompt: "Give an example, or say what went wrong. (For example / However ...)" },
              { label: "Closing", prompt: "How do you feel about the weekend now? (In conclusion ...)" },
            ],
            frames: ["Last weekend I ___ed ___ because ___.", "First, I ___ed ___. Then we ___ed ___.", "We didn't ___ because ___.", "For example, ___. However, ___.", "In conclusion, ___."],
            checklist: [
              "Six to eight sentences, each with a capital letter and a full stop",
              "Finished actions have -ed (walked, visited, arrived)",
              "After didn't (or did) the verb is plain, and at least one sentence has didn't",
              "A topic sentence, at least three linking words and a closing sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell your weekend again from your boxes, without looking.",
            teacherNote: "A personal recount for grades 6-7: topic sentence, details with a reason and an example, a negative sentence and a closing sentence. It puts the lesson's two forms (-ed and didn't + plain verb) into one text. Mark only the topic sentence, the verbs and the linking words. If a student writes 'went' or 'took', praise it and move on. If a student writes 'didn't visited', point to the plain verb after 'didn't'.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill them in, then add one 'because' sentence.", frames: ["Last weekend I ___ed ___.", "We didn't ___ because ___."] },
              { level: "Core", task: "Write six sentences: topic, first and then, a didn't sentence, an example or a problem, closing." },
              { level: "Stretch", task: "Write eight sentences and add a contrast with 'although' and a question for the reader." },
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
              { word: "motorcycle", from: "Unit 5" },
              { word: "cable car", from: "Unit 5" },
              { word: "worm", from: "Unit 2" },
              { word: "crowded", from: "This unit" },
              { word: "salad", from: "Unit 4" },
              { word: "popcorn", from: "Unit 3" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l2-u06-l4": {
      objectives: ["I can tell a partner about a trip with -ed verbs and reasons, then tell it again smoothly."],
      drop: ["Furniture freeze", "Is it? Is it not? Home sort"],
      trim: { "My room, long ago and now": 5, "Shared writing: one sentence together": 5 },
      add: [
        {
          after: "Complete with -ed (SB 63 F)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change a sentence with -ed verbs fast and right: ask it, say no, join it with a reason, change the person or the time. Then talk about your own trips.",
            chunks: [
              "Last month my family visited my grandparents, and we traveled by train.",
              "We arrived at noon, entered the old house and asked about its history.",
              "Did you visit a museum last year? Yes, I did. We learned a lot, although it was crowded.",
              "My brother played football all afternoon, but he didn't feel well afterwards.",
              "The bus arrived late because the road was crowded, so we missed the first show.",
              "Did the trip start early? No, it didn't. It started at noon.",
            ],
            recycle: ["Long ago, people traveled by ship.", "Did you walk to school? Yes, I did."],
            rounds: [
              { seconds: 60, say: drillSigns },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, my brother, they." },
              { seconds: 90, say: "Real talk: ask your partner about a trip or an outing they remember well. Answer in full, give a reason and ask a follow-up question." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Did, X = didn't, + = join with because, although or so, T = last month or now, P = a new person.",
              "Say the WHOLE new sentence. Say the -ed clearly: -t (asked), -d (traveled) or -id (visited).",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (no names), fix them together, then go on.",
              "In round 3 the drill becomes real: find out about your partner's trip, and remember one answer to tell another pair.",
            ],
            prompts: ["We visited a museum. (?)", "My brother arrived early. (X)", "The bus arrived late. (+ because)", "They traveled by train. (T: now)", "I asked a question. (P: we)"],
            feedback: drillFeedback,
            teacherNote: "This drill follows the lesson's -ed grammar slide, so the forms are in the chunks as sentences, not as lists. Have students say the three sounds of -ed on purpose (-t, -d, -id) in the first round. Round 3 is the point: real talk about a real trip, with a reason. Keep the whole drill brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X, with the frames on the board.", frames: ["Did you ___?", "We ___ed ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, you, we and my brother." },
              { level: "Stretch", task: "Add a second clause and a follow-up question: 'We arrived at noon because the road was empty. When did you arrive?'" },
            ],
          },
        },
        {
          after: "Where did you travel? Practice (SB 63 E)",
          slide: {
            kind: "fluency",
            title: "Trip talk again: new partner",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Tell the same trip to new partners, smoother and with more detail and reasons each time.",
            chunks: [
              "Last month my family visited my grandparents, and we traveled by train.",
              "We arrived at noon, although the train left late.",
              "We entered the old house and asked about its history because I was curious.",
              "The bus arrived late, so we missed the first show.",
              "I enjoyed the trip because I learned something new about my family.",
            ],
            recycle: [
              "Did you walk to school? Yes, I did.",
              "It is a liquid, although the fruit in it is solid.",
              "A penguin never flies, but it is an excellent swimmer.",
            ],
            rounds: [
              { seconds: 60, say: "Plan for a minute with your partner: choose a trip and plan three or four sentences with one reason." },
              { seconds: 60, say: "Tell the trip to a NEW partner. Say it smoothly, with no stops." },
              { seconds: 60, say: "Tell it to a third partner. Add one new detail: a reason, a contrast or an opinion." },
            ],
            steps: [
              "Round 1: plan with a partner. Use the sentences on the board.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
              "Round 2: new partner. Same trip, smoother.",
              "The listener has a job: show a thumb up for each -ed word you hear.",
              "Round 3: new partner. Add one new detail with because, although or so.",
            ],
            model: {
              title: "Example talk",
              text: "Last month my family visited my grandparents, and we traveled by train. We arrived at noon, although the train left late. We entered the old house and asked about its history because I was curious. The bus arrived late, so we missed the first show.",
            },
            prompts: ["(card: visit)", "(card: travel)", "(card: arrive)", "(card: enter)", "(card: ask)"],
            feedback: correct,
            teacherNote: "Task repetition: the same task again with a new partner lets students spend less effort finding words and more on saying the -ed clearly and adding detail. Listen for the -ed on 'visited', 'traveled', 'arrived', 'entered' and 'asked', and for a plain 'visit' after 'last month'. The -ed is said three ways: -t (asked), -d (traveled) or -id (visited).",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames and the key words.", frames: ["Last month I ___ed ___.", "We ___ed by ___ because ___."] },
              { level: "Core", task: "Say four or five sentences without the board, with a reason." },
              { level: "Stretch", task: "Add a contrast and an opinion: 'Although the bus arrived late, I enjoyed the trip because ...'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no",
          slide: {
            kind: "writing",
            title: "Join my trip sentences",
            routine: "sentence combining",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Read the short sentences.",
              "Make ONE sentence with the joining word or words. Say it first, then write it.",
              "Read your sentence to your partner. Is every -ed there? Is the verb plain after didn't?",
            ],
            items: [
              { q: "We traveled by bus. It was cheaper than the train. (because)", answer: "We traveled by bus because it was cheaper than the train." },
              { q: "The bus arrived late. We didn't miss the show. (although)", answer: "Although the bus arrived late, we didn't miss the show." },
              { q: "We arrived at noon. We entered the museum. We asked about the old ship. (and)", answer: "We arrived at noon, entered the museum and asked about the old ship." },
              { q: "My brother visited a museum. He didn't enjoy it. It was boring. (but, because)", answer: "My brother visited a museum, but he didn't enjoy it because it was boring." },
              { q: "We wanted to arrive before the rain started. We left early. (so)", answer: "We wanted to arrive before the rain started, so we left early." },
            ],
            checklist: ["Every finished action has -ed, and the verb after didn't is plain", "The joining word is there: and, because, although, but or so", "The comma is in the right place and there is a full stop at the end"],
            sayIt: "Say your joined sentence to your partner without looking.",
            teacherNote: "Sentence combining is one of the best-evidenced ways to grow students' writing: they learn joining words through use, not rules. Model the first item aloud, crossing out the repeated words. Check the -ed on every verb, especially when a second or third verb follows 'and' (students often drop it there), and the comma after an opening 'although' clause.",
            tiers: [
              { level: "Support", task: "Do items 1 and 2 with the teacher." },
              { level: "Core", task: "Do all five." },
              { level: "Stretch", task: "Write one sentence of your own with three clauses about a trip, for your partner to check." },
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
              { word: "boat", from: "Unit 5" },
              { word: "horse", from: "Unit 5" },
              { word: "worm", from: "Unit 2" },
              { word: "airplane", from: "Unit 5" },
              { word: "berries", from: "Unit 2" },
              { word: "crowded", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "A trip I remember",
        prompt: "Describe a trip or an outing you remember well: where you went, how you traveled, what happened, and why you did or didn't enjoy it. Give at least two reasons or examples.",
        length: "90-120 seconds",
        steps: [
          "Choose a trip: a day out, a visit to family, a school trip. Write four or five key words, not full sentences.",
          "Practice twice with a timer. Aim for 90 to 120 seconds, and do not read it word for word.",
          "Record it once. Use 'because', 'although' and 'so' to join your ideas.",
          "Before you send it, check: did you give at least two reasons or examples, and did you use -ed for finished actions?",
        ],
        maxSeconds: 180,
        kidSummary: "Tell a trip story with -ed verbs, and support what you say with reasons and examples.",
        words: ["visit", "arrive", "enter", "ask", "crowded", "travel"],
        grammar: ["Last month I ___ed ___.", "We traveled by ___ because ___.", "I didn't ___ because ___.", "For example, ___."],
        rubric: [
          { label: "What happened", description: "Tells where they went, how they traveled and what they did.", weight: 3 },
          { label: "Past verbs", description: "Uses -ed for finished actions (visited, traveled, arrived) and a plain verb after didn't.", weight: 3 },
          { label: "Reasons and examples", description: "Gives at least two reasons or examples, with because, so, although or for example.", weight: 3 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops, in whole sentences.", weight: 2 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["Last month I visited ___.", "We traveled by ___ because ___."], tips: ["Keep your key words in front of you and look at them, not at a script."] },
          { level: "Core", who: "Most students", frames: ["Last month I visited ___ and ___ed ___.", "We traveled by ___ and arrived at ___ because ___."], tips: ["Join actions with 'and' and give a reason for each choice."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["Although ___, I enjoyed it because ___.", "I didn't ___, so ___."], tips: ["Give a contrast, one thing that did not happen, and an opinion with a reason."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l2-u06-l5": {
      objectives: ["I can report an interview about the past with reasons and tell it to new partners, smoother each time."],
      drop: ["Ships, letters and planes: chant"],
      trim: { "Put it on the wall, then gallery walk (SB 65 C and D)": 8 },
      add: [
        {
          after: "Plan your interview questions (SB 65 B)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change an interview sentence fast and right: ask it, say no, join it with a reason, change the person or the time. Then interview your partner for real.",
            chunks: [
              "Did you walk to school when you were young? Yes, I did, and I walked with my friends.",
              "How did you travel? I traveled by bus because we didn't have a car.",
              "What did you do after school? I played outside and listened to the radio.",
              "My grandma told me that she didn't have a phone, so she wrote letters.",
              "Although life was harder long ago, she enjoyed her school days.",
              "Did people travel by plane then? No, they didn't, so most trips took a long time.",
            ],
            recycle: ["Last weekend I visited my cousin.", "Long ago, people traveled by ship."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = make it a question, X = make it negative, + = join with because, although, so or when, T = change the time, P = change the person). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence from an interview and shows a sign card, B changes it. Swap at the clap. Change the person too: I, my grandma, they, you.",
              },
              {
                seconds: 65,
                say: "Real talk: interview your partner about their childhood or last weekend. Ask three questions with Did, listen to the answers and ask one follow-up question.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Did, X = didn't, + = join with because, although or so, T = long ago or now, P = a new person.",
              "Say the WHOLE new sentence, with -ed for finished actions and a plain verb after did or didn't.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (no names), fix them together, then go on.",
              "In round 3 the drill becomes real: interview your partner and remember one answer to report to another pair.",
            ],
            prompts: ["My grandma walked to school. (?)", "She had a phone. (X)", "She wrote letters. (+ because)", "Children travel by bus now. (T: long ago)", "I played outside. (P: they)"],
            feedback: drillFeedback,
            teacherNote: "This lesson has no grammar slide, so the drill takes the unit's past forms through interview language, which is what students need for the interview report and the 4-3-2 that follows. Round 3 is a mini interview: it should sound like the real thing. Keep the drill brisk. Irregular verbs (had, took, went) are fine: accept them.",
            tiers: [
              { level: "Support", task: "Use only ? and X, with the frames on the board.", frames: ["Did you ___?", "She didn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, my grandma, they and you." },
              { level: "Stretch", task: "Add a second clause and a follow-up question: 'She didn't have a phone, so she wrote letters. Did your grandparents write letters too?'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no",
          slide: {
            kind: "writing",
            title: "Listen and rebuild: Grandma's school days",
            routine: "dictogloss",
            mode: "groups",
            minutes: 5,
            steps: [
              "Listen to the short text. Do not write yet.",
              "Listen again. Write key words only: verbs with -ed, linking words, people, places.",
              "With your group, build the text again. Check every -ed, every -s and every linking word.",
              "Compare with the real text on the screen.",
            ],
            text: { title: "Grandma's school days", text: "Long ago, my grandma walked three kilometers to school because her village didn't have a bus. She didn't carry a phone, so she learned to read maps and tell the time by the sun. Although the walk was long, she enjoyed it because she talked and laughed with her friends. Now, children travel by bus, but they often look at their phones instead of talking." },
            frames: ["Long ago, ___ walked to ___ because ___.", "She / He didn't ___, so ___.", "Although ___, she / he ___ because ___."],
            checklist: ["Every finished action has -ed", "After didn't, the verb is plain", "The linking words (because, so, although, but) and the commas are in the right place"],
            sayIt: "Read your group's text aloud, then say it again without looking.",
            teacherNote: "Read the text twice at natural speed, the second time with short pauses. A dictogloss works best after a short rule reminder: say it in a few words before you read ('long ago: -ed; didn't: plain verb'). The group talk while rebuilding is itself useful speaking practice, so let it be noisy. Say the final -ed and -s clearly. The text has four sentences with linking words: students rebuild the structure, not the exact words.",
            tiers: [
              { level: "Support", task: "Write the verbs you hear and build two sentences with the frames." },
              { level: "Core", task: "Rebuild all of the text with your group." },
              { level: "Stretch", task: "Rebuild it, then change it to talk about your own grandfather or grandmother, with a reason." },
            ],
          },
        },
        {
          after: "Mock interview: ask an adult",
          slide: {
            kind: "fluency",
            title: "Interview report: tell it to new partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Tell the same interview report to two new partners. The second telling is shorter and smoother, and keeps the reasons.",
            chunks: [
              "I asked my grandma three questions about her school days.",
              "She walked to school because her village didn't have a bus.",
              "She didn't have a phone, so she wrote letters to her cousins.",
              "Although life was harder, she enjoyed it, and I think that is interesting.",
            ],
            recycle: [
              "People listened to the radio long ago.",
              "It is a liquid, although the fruit in it is solid.",
              "Next, they run behind a rock, so the fox loses them.",
            ],
            rounds: [
              { seconds: 90, say: "Round 1: Partner A tells the interview report, then Partner B. The listener counts the reasons on their fingers. Then change partners." },
              { seconds: 75, say: "Round 2: new partner. Partner A tells the same report in less time, then Partner B. Keep the reasons, cut the extra words. The listener asks one question at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. In every round, Partner A (line A) talks first, then Partner B (line B).",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
              "After each round, line B moves one step to the left: a new partner for the next round.",
            ],
            model: {
              title: "Example talk",
              text: "I asked my grandma three questions about her school days. She walked to school because her village didn't have a bus. She didn't have a phone, so she wrote letters to her cousins. Although life was harder, she enjoyed it, and I think that is interesting.",
            },
            feedback: correct,
            teacherNote: "Same report, less time, new listener: the 4/3/2 activity in a shorter form. The new partner keeps the repetition real. Accuracy rises because of the one-minute fix between rounds 1 and 2: fix the same two mistakes on the board and tell the students to listen for them. Do not add new language between rounds.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["I asked ___ ___ questions.", "She / He ___ed ___ because ___."] },
              { level: "Core", task: "Say four or five sentences without the board, with two reasons." },
              { level: "Stretch", task: "Add a then-and-now contrast and an opinion: 'Long ago, she didn't have a phone. Now she has one, but I think letters were more personal.'" },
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
              { word: "cable car", from: "Unit 5" },
              { word: "airplane", from: "Unit 5" },
              { word: "letter", from: "Unit 5" },
              { word: "worm", from: "Unit 2" },
              { word: "crowded", from: "This unit" },
              { word: "plastic bags", from: "Unit 4" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l2-u06-l6": {
      objectives: ["I can say 'Long ago, people ___ed ___' and 'Did you ___?' fast and give reasons, without looking."],
      drop: ["Three sounds, one spelling: freeze dance"],
      trim: { "Remember it!": 3, "Pip's secret day: ask and win": 4 },
      add: [
        {
          after: "Then and now: Ben and Mia",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change a sentence about the past fast and right: ask it, say no, join it with a reason, change the person or the time. Then compare long ago with your own life.",
            chunks: [
              "Long ago, people traveled by ship because planes were not common.",
              "Did people send e-mails long ago? No, they didn't. They wrote letters.",
              "Yesterday I played football and visited my cousin, although it was raining.",
              "Where did you go last weekend? I traveled to Hue, and we arrived at noon.",
              "Last year my class visited a museum, but we didn't enter the old ship.",
              "I didn't walk because I started late, so I traveled by taxi.",
            ],
            recycle: ["My grandma walked to school because there was no bus.", "Last summer I visited my aunt in Hue."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = make it a question, X = make it negative, + = join with because, although, so or when, T = change the time, P = change the person). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, people.",
              },
              {
                seconds: 65,
                say: "Real talk: compare long ago with your own life. Ask your partner what they did yesterday, give an opinion with a reason and ask a follow-up question.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = a question with Did, X = didn't, + = join with because, although or so, T = long ago or now, P = a new person.",
              "Say the WHOLE new sentence, with -ed for finished actions and a plain verb after did or didn't.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (no names), fix them together, then go on.",
              "In round 3 the drill becomes real: say what is different in your life from long ago, and remember one answer to tell the class.",
            ],
            prompts: ["People traveled by ship. (?)", "We visited the museum. (X)", "I arrived late. (+ because)", "They wrote letters. (T: now)", "She played in the park. (P: we)"],
            feedback: drillFeedback,
            teacherNote: "A last drill of the unit before the grammar check, mixing the unit's two ideas: long ago and last weekend. Round 3 is a short comparison of then and now, which prepares the recorded talk. Keep it brisk. If a student needs an irregular verb (went, took), give it and move on.",
            tiers: [
              { level: "Support", task: "Use only ? and X, with the frames on the board.", frames: ["Did ___ ___?", "___ didn't ___."] },
              { level: "Core", task: "Change every sentence with all five signs, with I, you, we and people." },
              { level: "Stretch", task: "Add a contrast and an opinion: 'Long ago, people traveled by ship because planes were not common. I think that was slower but more exciting.'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no",
          slide: {
            kind: "fluency",
            title: "Grammar talk: -ed and Did (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Long ago, people traveled by ship, but now they travel by plane.",
              "Yesterday I played in the park, although it was cold.",
              "Did you walk to school? Yes, I did, because it was sunny.",
              "She didn't arrive on time because the bus was crowded.",
              "Where did they play? They played in the yard, so they didn't hear the bell.",
            ],
            recycle: [
              "People listened to the radio long ago.",
              "It is a liquid, although the fruit in it is solid.",
              "A penguin never flies, but it is an excellent swimmer.",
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
              text: "Long ago, people traveled by ship, but now they travel by plane. Yesterday I played in the park, although it was cold. She didn't arrive on time because the bus was crowded.",
            },
            prompts: ["(card: long ago + ship)", "(card: yesterday + park)", "(card: Did you ...?)", "(card: didn't + arrive)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with the frame on the board.", frames: ["Long ago, people ___ed ___.", "Did you ___?"] },
              { level: "Core", task: "Say it alone without looking, with a reason." },
              { level: "Stretch", task: "Add a contrast and an opinion: 'Long ago, people traveled by ship, but now they travel by plane. I think the plane is better because ...'" },
            ],
          },
        },
        {
          after: "Write it: then and now",
          slide: {
            kind: "writing",
            title: "Editors: fix the travel blog",
            routine: "fix it",
            mode: "pairs",
            minutes: 5,
            steps: [
              "A student wrote a travel blog, but it has mistakes.",
              "Read each line with your partner. Find the mistake: -ed missing, -ed after did or didn't, or a joining word that does not fit?",
              "Write it the right way and read it to your teacher.",
            ],
            items: [
              { q: "Long ago, my grandpa walk to school because there wasn't a bus.", answer: "Long ago, my grandpa walked to school because there wasn't a bus." },
              { q: "Although the ship was slow, but the passengers didn't complained.", answer: "Although the ship was slow, the passengers didn't complain." },
              { q: "Did your family traveled to Hue last summer, and did you enjoyed it?", answer: "Did your family travel to Hue last summer, and did you enjoy it?" },
              { q: "We arrive late yesterday because the road was crowded so we missed the show.", answer: "We arrived late yesterday because the road was crowded, so we missed the show." },
              { q: "She didn't visited the museum but she stayed at the hotel.", answer: "She didn't visit the museum, but she stayed at the hotel." },
            ],
            checklist: ["A finished action in a statement has -ed", "After did or didn't, the verb is plain", "The joining word fits (although is not used with but), and the commas and full stops are in place"],
            sayIt: "Read all five fixed lines to your partner, fast.",
            teacherNote: "This is proof-reading, not new teaching: the students use a short checklist on sentences they can already say. Fix one together first. Use it after the students' own writing too: 'Check your own sentences in the same three ways.'",
            tiers: [
              { level: "Support", task: "Fix lines 1, 3 and 5 with the checklist." },
              { level: "Core", task: "Fix all five lines." },
              { level: "Stretch", task: "Write a new blog line with two mistakes for your partner to fix." },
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
              { word: "bus", from: "Unit 5" },
              { word: "berries", from: "Unit 2" },
              { word: "lamp", from: "This unit" },
              { word: "tea", from: "Unit 4" },
              { word: "popcorn", from: "Unit 3" },
              { word: "swim", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: How are things different now from long ago?",
            prompt: "Talk for one minute about the Big Question: How are things different now from long ago? Say what you learned in Units 5 and 6, give an example, and say what you think.",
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
                  "In Unit 5, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Units 5 and 6.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: [
              "travel",
              "communication",
              "airplane",
              "news",
              "letter",
              "text message",
              "e-mail",
              "radio",
            ],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Long ago, yesterday and my opinion",
        prompt: "Say what people did long ago and what you did yesterday or last weekend. Explain whether life is easier now and why. Give at least two reasons or examples, and end with a Did question for the viewer.",
        length: "90-120 seconds",
        steps: [
          "Write three key words for each part: long ago, yesterday, my opinion. Do not write full sentences.",
          "Practice twice with a timer. Aim for 90 to 120 seconds, a little smoother the second time.",
          "Record it once. End with a question: 'Did you ...?'",
          "Before you send it, check: did you use -ed for finished actions, and did you give two reasons or examples?",
        ],
        maxSeconds: 180,
        kidSummary: "Say what people did long ago and what you did yesterday, give your opinion with reasons and examples, and ask a Did question.",
        words: ["travel", "visit", "arrive", "ask", "enter", "crowded"],
        grammar: ["Long ago, people ___ed ___.", "Yesterday I ___ed ___.", "I think life is ___ now because ___.", "Did you ___? / I didn't ___."],
        rubric: [
          { label: "Then and now", description: "Says what people did long ago and what they did yesterday.", weight: 2 },
          { label: "Past verbs", description: "Uses -ed for finished actions and a plain verb after did or didn't.", weight: 3 },
          { label: "Reasons and examples", description: "Gives at least two reasons or examples for an opinion, with because, so, although or for example.", weight: 3 },
          { label: "Keeps going", description: "Talks for 90-120 seconds without long stops, in whole sentences.", weight: 2 },
          { label: "Question", description: "Asks a Did question the right way.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Students who need the frames", frames: ["Long ago, people ___ed ___.", "Yesterday I ___ed ___.", "I think ___ because ___."], tips: ["Keep your key words in front of you and look at them, not at a script."] },
          { level: "Core", who: "Most students", frames: ["Long ago, people ___ed ___, but yesterday I ___ed ___.", "Did you ___ yesterday?"], tips: ["Give a reason for your opinion and one example."] },
          { level: "Stretch", who: "Students who are ready for more", frames: ["I didn't ___ yesterday, so ___.", "Although things are different now, ___ because ___."], tips: ["Give a contrast, one thing you didn't do, and an opinion with a reason and an example."] },
        ],
      },
    },
  },
};
