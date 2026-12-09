// Sun Class, Year 1 Term 2, Lesson 5 (programme lesson 17): Gifts and celebrations.
// Listening Part 2 with choose-TWO multiple choice (eliminate options as the speaker
// rules them out), feelings and -ed / -ing adjectives, falling and rising intonation,
// a Part 2 'a gift you gave or received' told as a full two-minute story (setting,
// turning point, feelings), and PREP with rebuttal on experiences versus things.
// All scripts, questions and model answers are HEC's own.
import type { Deck } from "@/lib/lessonDecks/types";

const MAKE = ["a scented candle", "a hand-painted mug", "a photo album", "a leather keyring", "a knitted scarf"];
const FREE = ["gift wrapping", "a cup of tea", "engraving a name", "a handwritten card", "a paper gift bag"];
const BRING = ["your own tools", "printed photos", "clothes that can get dirty", "money for the paint", "a phone with photos on it"];
const ADVICE = ["think about the person's interests", "spend as much as you can afford", "add a memory you share", "buy the gift early", "choose something useful"];

export const l05: Deck = {
  id: "hec-ielts-y1-t2-l5",
  curriculum: "hec-ielts-sl",
  level: 1,
  unit: 2,
  lesson: 5,
  title: "Gifts and celebrations",
  minutes: 120,
  inquiryPhases: ["Engage", "Focus", "Reflect"],
  book: [],
  slides: [
    {
      kind: "title",
      title: "Sun Class: Speaking, Listening, Debate",
      subtitle: "Lesson 17 · Gifts and celebrations",
      bigQuestion: "Is the best gift the most expensive one?",
    },
    {
      kind: "objectives",
      items: [
        "Tell a two-minute Part 2 story about a gift you gave or received: the setting, the moment it was opened, and the feelings.",
        "Describe feelings precisely: thrilled, touched, disappointed, and the difference between -ed and -ing adjectives.",
        "Use falling intonation for statements and rising intonation for yes/no questions.",
        "Listening Part 2: choose TWO answers by crossing out options as the speaker rules them out.",
        "Build a PREP speech and answer the other side with a one-sentence rebuttal.",
      ],
    },
    {
      kind: "fluency",
      title: "Warm-up talk: 'How my family celebrates' (3 partners)",
      routine: "4-3-2",
      mode: "pairs",
      minutes: 14,
      goal: "By the last round you have told it twice: speed up the parts you know and keep the one detail that made your partner smile.",
      chunks: [
        "The celebration I enjoy most is ...",
        "We usually get together at ...",
        "The best part is when ...",
        "Last time, ... gave me ..., and I was really ...",
      ],
      recycle: ["the rush hour", "packed with (tourists)", "good value for money"],
      rounds: [
        { seconds: 160, say: "Round 1: Speaker A talks; B listens and nods, no questions. Swap." },
        { seconds: 120, say: "Round 2: Same celebration, new partner. Swap." },
        { seconds: 80, say: "Round 3: Same celebration, keeping every idea. Swap." },
      ],
      steps: [
        "Topic: 'A celebration in my family that I look forward to (a birthday, a wedding, a graduation, Teachers' Day)'. Not Tet: we talked about Tet last term.",
        "Two lines facing a partner (line A and line B). In every round A talks first, then B. The listener nods and asks nothing until the end.",
        "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
        "At the bell: new partner. Line B moves one step. The same talk, with less time.",
        "Whole class: did anyone give or get a present at that celebration? Keep it: it may be your Part 2 story later.",
      ],
      teacherNote: "Some families celebrate little or have had a loss: students may choose a friend's or a TV family's celebration. Note feeling words you hear (no names) for the grammar slide. Timing (9 Dec 2026): each partner talks for 2:40, 2:00, 1:20 so that both partners speak in every round inside 14 minutes; the old 4, 3, 2 minutes each needed 18 minutes of talk alone. The player times the rounds and shows the \"New partner!\" card. Before round 1, play the example talk once if the class needs it.",
      tiers: [
        {
          level: "Support",
          task: "Write three keywords (when, who, what we do) and look at them only in the first round.",
          frames: [
            "We celebrate ... every year.",
            "My ... comes to our house.",
            "We eat ... and ...",
          ],
        },
        {
          level: "Core",
          task: "No notes. Include one past story from the last time it happened, with one feeling word (excited, surprised, touched).",
        },
        {
          level: "Stretch",
          task: "No notes. Compare how the celebration was when you were small with how it is now, and say which version you prefer and why.",
          frames: [
            "When I was little, it used to be ..., whereas now ...",
            "What hasn't changed is ...",
          ],
        },
      ],
      rotate: "lines",
      model: {
        title: "Example talk",
        text: "The celebration I enjoy most is my grandmother's birthday. We usually get together at her house in the old quarter, about twenty of us, and the cousins cook while the adults talk. The best part is when she tells everyone what she wants for the coming year. Last time, my aunt gave me a small notebook she had painted herself, and I was really touched by it. It wasn't expensive, but it was so thoughtful. It's the thought that counts, as my grandmother always says.",
      },
    },
    {
      kind: "activity",
      title: "Homework check: times, numbers and routines",
      tag: "Review",
      mode: "whole",
      minutes: 5,
      steps: [
        "The teacher names two students from the record sheet. Each talks for 60 seconds about one episode in their log, including one number and what it referred to.",
        "The teacher plays the episode at one of their timestamps, stops, and asks: 'What came next?'",
        "2-minute spoken quiz: routine and time phrases (I tend to, catch up on, the rush hour ...) from the backs of the cards, read with a gap; the class answers aloud.",
        "One voice note is played. The class writes the numbers they hear and checks -teen / -ty stress.",
      ],
      tiers: [
        { level: "Support", task: "Read your timestamp and the exact words from your log, then say one number from the episode." },
        { level: "Core", task: "No log: say what came next after the timestamp and whether the speaker's advice fits your week." },
        { level: "Stretch", task: "No log: argue with your speaker's view on time or sleep, and answer one challenge from the class." },
      ],
      teacherNote: "Keep the record sheet up to date: name, date, item checked. Start each check from the unticked names so that every student is checked at least twice a term.",
    },
    {
      kind: "vocab",
      title: "Words for gifts and feelings",
      words: [
        { word: "be thrilled with something", meaning: "be extremely happy and excited about it", example: "My little sister was thrilled with her new sketchbook; she drew in it all evening." },
        { word: "be touched by something", meaning: "feel warm and emotional because someone was kind", example: "{s1} was touched by the card her classmates made for her." },
        { word: "be disappointed with something", meaning: "feel sad because it was not as good as you hoped", example: "I was a bit disappointed with the phone case: it broke after a week." },
        { word: "thoughtful", meaning: "showing that you think about what other people need or like", example: "It was a really thoughtful present, because he remembered I'd lost my old one." },
        { word: "it's the thought that counts", meaning: "the kindness behind a gift matters more than the gift", example: "The cake fell apart on the way, but it's the thought that counts." },
        { word: "a pleasant surprise", meaning: "something good that you did not expect", example: "Getting a letter from my cousin in Da Nang was a pleasant surprise." },
      ],
    },
    {
      kind: "grammar",
      title: "Bored or boring? -ed and -ing adjectives for feelings",
      hook: "-ed is how YOU feel; -ing is what MADE you feel it. 'I was bored' is fine. 'I was boring' is a confession.",
      form: [
        { label: "-ed: the person's feeling", pattern: "I was / felt + excited, surprised, disappointed, touched, amazed, embarrassed (+ by / with / about + noun)" },
        { label: "-ing: the cause", pattern: "The gift / party / news was + exciting, surprising, disappointing, touching, amazing, embarrassing" },
        { label: "Strength", pattern: "a bit / quite / really + disappointed; absolutely + thrilled / amazed / delighted (extreme words)" },
        { label: "In a story", pattern: "When I opened it, I was ... / At first I felt ..., but then ... / I'll never forget how ... I felt." },
      ],
      explanation: [
        "Feeling adjectives come in pairs. The -ed form describes a person who has the feeling; the -ing form describes the thing, person or event that causes it.",
        "A person can be -ing too, but then it means they cause the feeling in others: 'My uncle is so boring' means he makes people bored.",
        "Strong words like thrilled and amazed already mean 'very', so we use 'absolutely' or 'really' with them, not 'very'.",
        "In a Part 2 story, a feeling word is most useful at the turning point (the moment you opened it, saw it, heard the news), and a change of feeling ('At first I was disappointed, but ...') makes the story worth listening to.",
      ],
      examples: [
        { text: "When I unwrapped it, I was absolutely thrilled: it was the exact book I'd wanted for months.", note: "absolutely + extreme adjective, at the turning point" },
        { text: "The ending of the party was really touching. My grandparents danced together for the first time in years.", note: "-ing: the cause" },
        { text: "{s2} felt a bit embarrassed when everyone sang to her in the restaurant.", note: "-ed: her feeling, softened with 'a bit'" },
        { text: "At first I was disappointed, because it was just a plain notebook, but then I saw my dad had written a message on every page.", note: "a change of feeling makes a story" },
      ],
      pitfalls: [
        { wrong: "I was very boring at the party, so I went home.", right: "I was very bored at the party, so I went home.", why: "Your feeling is -ed; 'boring' would mean you made other people bored." },
        { wrong: "I was very thrilled with it.", right: "I was absolutely thrilled with it. / I was really thrilled with it.", why: "'Thrilled' is already strong; it does not take 'very'." },
        { wrong: "I was touched of her card.", right: "I was touched by her card.", why: "touched by, thrilled with, disappointed with / by, excited about: learn the preposition with the word." },
      ],
    },
    {
      kind: "activity",
      title: "Feelings mime: -ed or -ing?",
      tag: "Grammar",
      mode: "groups",
      minutes: 8,
      steps: [
        "Groups of three or four. One student picks a card with a situation ('You open a present and it's socks', 'A friend remembers your birthday when nobody else does').",
        "They mime their reaction for 10 seconds. The group says the feeling with -ed ('You're disappointed!') and the situation with -ing ('Socks are disappointing!').",
        "The mimer replies with a full sentence and a reason: 'Yes, I was a bit disappointed, because I'd asked for headphones.'",
        "Last round: each student tells a real 30-second moment when their feeling changed ('At first ..., but then ...').",
      ],
      frames: ["You look really ...!", "That's so ...!", "At first I was ..., but then ...", "I was absolutely ... when ..."],
      tiers: [
        { level: "Support", task: "Guess with one -ed sentence ('You're surprised') and choose your mime card from the easy pile.", frames: ["You are ...", "It is ..."] },
        { level: "Core", task: "Guess with both forms and give the mimer's reason as a full past sentence with the right preposition (thrilled with, touched by)." },
        { level: "Stretch", task: "Use less common pairs (relieved, overwhelmed, moving, awkward) and tell your 30-second change-of-feeling story with a reason for each feeling." },
      ],
      teacherNote: "Write the cards before class; keep situations light. Listen for -ed / -ing slips and prompt with a raised eyebrow, not a correction.",
    },
    {
      kind: "activity",
      title: "Pronunciation: statements fall, yes/no questions rise",
      tag: "Pronunciation",
      mode: "pairs",
      minutes: 8,
      steps: [
        "Listen: 'I loved it.' The voice goes DOWN at the end: it's finished, it's a fact. 'Did you like it?' The voice goes UP: I'm waiting for your answer.",
        "Vietnamese uses tones on each word, so English intonation can feel strange: in English the melody is on the whole sentence and the biggest movement is on the last stressed word.",
        "Draw an arrow at the end of each prompt (down or up), then say it with your hand moving down or up.",
        "In pairs: A says a sentence; B points down or up. Then A says 'You made it yourself' twice, once as a statement and once as a question. B must hear the difference.",
      ],
      prompts: ["I loved it. (down)", "Did you like it? (up)", "Was it a surprise? (up)", "It was a pleasant surprise. (down)", "Have you opened it yet? (up)", "It's the thought that counts. (down)", "You made it yourself? (up: surprise)", "You made it yourself. (down: a fact)"],
      tiers: [
        { level: "Support", task: "Work with the first four prompts. Move your hand down or up as you say each one, slowly, then at normal speed." },
        { level: "Core", task: "Ask your partner three yes/no questions about a gift they received, rising at the end, and answer theirs with falling statements." },
        { level: "Stretch", task: "Show surprise with a rising statement ('It was free?'), then explain to your partner why a Part 2 talk that rises at the end of every sentence sounds unsure, and say two sentences with a confident fall." },
      ],
      teacherNote: "Many students end statements with a rise when they are nervous. Ask scorers to listen for confident falls under Pronunciation in the Part 2 talk.",
    },
    {
      kind: "speaking",
      title: "IELTS Part 1 and Part 2: a gift you gave or received",
      mode: "pairs",
      minutes: 25,
      steps: [
        "Part 1 (5 minutes): A is the examiner and asks the four questions; B answers in 2-4 sentences with a reason. Swap.",
        "Plan the story in three parts on your note card: SETTING (when, where, who), TURNING POINT (the moment it was opened or given), FEELINGS (at first, then, now).",
        "Round 1: A reads the cue card. B has 1 minute to make notes, then talks for the full 2 minutes. A scores B on the HEC rubric card (one band per criterion) and writes ONE thing to keep and ONE to fix, with words actually heard. Swap.",
        "Round 2: change partners. Same story to someone new, fixing your one thing. Your new partner scores you on a fresh card.",
        "Compare your two cards: which criterion moved, and what did you change to move it?",
      ],
      frames: ["I'd like to talk about a present I ... about ... ago.", "It was ...'s birthday, and we were at ...", "The moment I/they opened it, ...", "At first I felt ..., but then ...", "Looking back, I think it was special because ..."],
      prompts: ["Do you like giving presents to other people? Why or why not?", "How do people in your family usually celebrate birthdays?", "Is it difficult for you to choose presents for others?", "Would you rather receive money or a present? Why?"],
      ielts: {
        part: 2,
        cueCard: { topic: "Describe a gift you gave to someone or received from someone.", points: ["what the gift was", "who gave it or who you gave it to", "what the occasion was", "and explain how you felt about it."] },
        prepSeconds: 60,
        speakSeconds: 120,
        peerScore: true,
      },
      tiers: [
        { level: "Support", task: "Choose a gift from the warm-up. Write one keyword for setting, turning point and feelings, and if you stop, read the next keyword and carry on.", frames: ["The gift was a ...", "My ... gave it to me for ...", "When I opened it, I was ...", "I liked it because ..."] },
        { level: "Core", task: "Speak for the full 2 minutes with the three-part story, two words from the vocab slide and one change of feeling ('At first ..., but then ...')." },
        { level: "Stretch", task: "Tell the story so the listener can see the moment: one small physical detail (the paper, a face, a sound), a change of feeling, and a closing thought about what the gift showed about the giver.", frames: ["What struck me most was ...", "It made me realise that ..."] },
      ],
      fluencyTip: "If you finish early, go back to the turning point and slow it down: what did you see, hear and say in that moment?",
      teacherNote: "Prompts only during the task ('How did you feel then?'). After round 2, put three anonymous lines on a delayed-feedback board: one good, two to fix (-ed / -ing, 'very thrilled'). Collect the cards for the error logs.",
    },
    {
      kind: "listening",
      title: "Listening Part 2: a talk at a gift workshop",
      section: 2,
      mode: "solo",
      minutes: 24,
      context: "You will hear the manager of a small gift workshop talking to a group of teenagers about its sessions. Questions 1-8 are four 'choose TWO' questions: for each pair of questions, choose TWO letters from the five options, in either order. First you have 30 seconds to read the questions.",
      strategy: {
        name: "Choose TWO: cross out as the speaker rules out",
        steps: [
          "Read the question and underline the key idea (one-hour session, included in the price, bring). Then read all five options: three will be mentioned and rejected.",
          "Expect every option to be mentioned. Listen for the rejecting words: 'we used to ... but', 'I'm afraid that's extra', 'you don't need to'.",
          "Cross out an option as soon as it is ruled out; tick it only when the speaker clearly says yes. Two ticks: move to the next pair.",
          "The answers come in the same order as the questions, but inside one question the options can come in any order.",
          "After the first listening, compare with a partner, listen again for the pairs you disagree on, and note the word that tricked you.",
        ],
      },
      script: [
        { speaker: "Manager", text: "Hi everyone, and thanks for coming to Paper Crane Gift Studio. I'm Hoa, the manager. I'll explain how our sessions work, which is useful if you're planning a present for a birthday or for Teachers' Day." },
        { speaker: "Manager", text: "In our one-hour session, there are two things you can make. A lot of people ask about candles, and we did make those last year, but the wax was far too messy, so we stopped." },
        { speaker: "Manager", text: "So today the choices are a hand-painted mug, or a photo album that you design yourself. Leather keyrings take about two hours, so they're only in our longer weekend class, and the knitted scarf course is for adults." },
        { speaker: "Manager", text: "Now, the price covers the materials, obviously. On top of that, we wrap your gift for free in recycled paper. When we first opened we gave everyone a cup of tea, but there's a café next door now, so we don't do that any more." },
        { speaker: "Manager", text: "Engraving a name on your gift is popular, but I'm afraid that costs an extra fifteen thousand dong. What is free is a handwritten card: one of our staff will write your message in beautiful lettering. Paper gift bags are on sale at the counter." },
        { speaker: "Manager", text: "What do you need to bring? Not tools: we have everything here. And you don't need money for the paint, because that's included too." },
        { speaker: "Manager", text: "But if you're making the album, please bring two or three printed photos. Not on your phone, I'm sorry to say: our printer broke last week." },
        { speaker: "Manager", text: "Oh, and wear something old, or bring clothes that can get dirty. The paint doesn't always wash out, as my favourite shirt can tell you." },
        { speaker: "Manager", text: "Finally, people often ask me how to choose a gift. Don't worry about the price. Spending a lot won't make it special." },
        { speaker: "Manager", text: "Instead, think about what the person actually loves doing, and then add something personal: a memory you share, like a photo from a trip or a joke only the two of you understand." },
        { speaker: "Manager", text: "Someone told me once that a gift should always be useful. That's fine, but I don't think it matters nearly as much as the personal touch. And buying early is sensible, but it won't make a gift any better." },
        { speaker: "Manager", text: "We're open every day except Monday. Saturdays get very busy, so book a few days ahead. Right, let's go in and look at some finished mugs." },
      ],
      questions: {
        type: "Multiple choice (choose TWO answers)",
        instructions: "For each pair of questions, choose TWO answers from the five options. The two answers may be given in either order.",
        items: [
          { q: "1. Which TWO gifts can you make in a one-hour session? (first answer)", options: MAKE, answer: "a hand-painted mug" },
          { q: "2. Which TWO gifts can you make in a one-hour session? (second answer)", options: MAKE, answer: "a photo album" },
          { q: "3. Which TWO things are free? (first answer)", options: FREE, answer: "gift wrapping" },
          { q: "4. Which TWO things are free? (second answer)", options: FREE, answer: "a handwritten card" },
          { q: "5. Which TWO things should album-makers bring or wear? (first answer)", options: BRING, answer: "printed photos" },
          { q: "6. Which TWO things should album-makers bring or wear? (second answer)", options: BRING, answer: "clothes that can get dirty" },
          { q: "7. Which TWO pieces of advice does Hoa give about choosing a gift? (first answer)", options: ADVICE, answer: "think about the person's interests" },
          { q: "8. Which TWO pieces of advice does Hoa give about choosing a gift? (second answer)", options: ADVICE, answer: "add a memory you share" },
        ],
      },
      decoding: [
        { phrase: "we did make those", sounds: "'wee-DID-make-thohz': 'did' is stressed here because she is contrasting the past with now" },
        { phrase: "I'm afraid that costs", sounds: "'aim-ə-frayd-thət-costs': 'that' shrinks to /ðət/; this phrase almost always rules an option out" },
        { phrase: "doesn't always wash out", sounds: "'duzn-tawl-wayz-wo-shout': the t of 'doesn't' joins 'always', and 'wash out' links" },
        { phrase: "don't do that any more", sounds: "'dohn-doo-that-ten-ee-mor': 'that' links to 'any'; 'any more' tells you the option is gone" },
      ],
      tiers: [
        { level: "Support", task: "First listening a little slower. Before it starts, write X and a tick in the margin next to each option; mark every option as you hear it, even before you are sure." },
        { level: "Core", task: "One listening at normal speed, crossing out as you go. Then compare with a partner and listen again only for the pairs you disagree on." },
        { level: "Stretch", task: "One listening. Then, for one pair, explain why each of the three wrong options is wrong, quoting the speaker's rejecting words ('used to', 'I'm afraid', 'it won't make it any better')." },
      ],
    },
    {
      kind: "debate",
      title: "PREP and rebuttal: experiences or things?",
      mode: "groups",
      minutes: 25,
      stage: "2 PREP and simple rebuttal",
      motion: "Is it better to give experiences than things as gifts?",
      speeches: [
        { role: "Yes side, speaker 1", seconds: 60, job: "One PREP speech for experiences (a trip, a class, a concert): Point, Reason, Example, Point again." },
        { role: "No side, speaker 1", seconds: 60, job: "One PREP speech for things you can keep." },
        { role: "Yes side, speaker 2", seconds: 60, job: "Start with ONE sentence that answers the No speaker ('That's true, but ...'), then a new PREP point." },
        { role: "No side, speaker 2", seconds: 60, job: "One-sentence rebuttal of the Yes side, then a new PREP point." },
        { role: "Judge (one student or the teacher)", seconds: 60, job: "Say which side gave the most specific example and the rebuttal that answered what was actually said." },
      ],
      steps: [
        "Two teams of three; one student judges (or the teacher). Sides are drawn by lot: you may argue what you don't believe.",
        "Five minutes of team prep: two PREP points on the planning card, one per speaker, each with a REAL example (a gift you remember, an outing, a present you still use).",
        "Two minutes more: guess the other side's best point and write one 'That's true, but ...' sentence against it. Use a feeling word from today if it fits ('... is touching at the time, but ...').",
        "Run the speeches in order. Everyone not speaking writes down one thing the other side says, ready to rebut.",
        "The judge decides; then the class votes on its real opinion.",
      ],
      frames: ["My point is that ...", "The reason is that ..., which means ...", "For example, last year ...", "So that's why we believe ...", "That's true, but ...", "{s1} said ..., but that doesn't work when ..."],
      tiers: [
        { level: "Support", task: "Speak first on your team, so you don't need to rebut. Fill in the four PREP lines and read them, looking up at the end of each line.", frames: ["My point is that experiences / things are better because ...", "This is because ...", "For example, ...", "So experiences / things are better."] },
        { level: "Core", task: "Keywords only on your card. As speaker 2, name what the other speaker actually said before you answer it, and keep your rebuttal to one sentence." },
        { level: "Stretch", task: "Rebut by changing the question: argue that it depends on the person receiving it (age, hobbies, how far away they live), and finish by saying which side wins MOST of the time.", frames: ["It depends less on the gift than on ...", "For most people, though, ..."] },
      ],
      judging: ["Did each speech have all four parts of PREP, with the point said again at the end?", "Was the example real and specific (who, what, what happened)?", "Did the rebuttal answer what was actually said, in one sentence?"],
    },
    {
      kind: "activity",
      title: "Reflection: the thought that counts",
      tag: "Cool-down",
      mode: "solo",
      minutes: 6,
      steps: [
        "Write three sentences on your card.",
        "Read one aloud to a partner with a confident falling tone at the end.",
      ],
      frames: ["The most thoughtful gift I've ever received was ..., because ...", "Today I learnt the difference between ... and ...", "In a choose-TWO question, I will ..."],
      tiers: [
        { level: "Support", task: "Finish the three sentences. Bạn có thể viết câu cuối bằng tiếng Việt nếu cần (ví dụ: gạch bỏ đáp án khi người nói loại trừ)." },
        { level: "Core", task: "Finish the three sentences and copy one comment from your rubric card that you will act on in the video homework." },
        { level: "Stretch", task: "Write one sentence that answers today's big question in a general way (not about you), using an -ing adjective and 'whereas'." },
      ],
    },
    {
      kind: "reflect",
      prompts: [
        "Is the best gift the most expensive one? Give one reason and one example you heard today.",
        "In the choose-TWO questions, which rejected option nearly fooled you, and what words ruled it out?",
        "Did your Part 2 story have a clear turning point? Which criterion moved in round 2?",
      ],
    },
    {
      kind: "vlog",
      title: "Video homework: a gift, and gifts today",
      prompt: "Record on Wednesday in the app, in one take with no cuts. Start with the date and this week's code word (given out loud at the end of class and nowhere else). Then the Part 2 talk: 'Describe a gift you gave to someone or received from someone.' Take 1 minute to prepare (setting, turning point, feelings) and talk for 2 minutes. Keep going into the Part 3 question 'Do people spend too much money on presents nowadays?', then finish with the surprise question in the class Zalo group on Wednesday morning.",
      length: "3 minutes (plus 1 minute of preparation, not recorded)",
      tiers: [
        { level: "Support", who: "If long answers feel hard", frames: ["The gift was ...", "It was for ...'s birthday.", "When I opened it, I felt ...", "I think people spend ... because ..."], tips: ["Keep three keywords (setting, turning point, feelings) next to the camera.", "Give the Part 3 answer at least three sentences."] },
        { level: "Core", who: "Most students", frames: ["At first I was ..., but then ...", "It was a really thoughtful present, because ...", "It's the thought that counts, so ..."], tips: ["Speak for the full 2 minutes with a change of feeling.", "Give the Part 3 answer a reason and an example."] },
        { level: "Stretch", who: "If you are already fluent", frames: ["What struck me most was ...", "Some people would argue that ..., whereas ...", "It isn't so much the price as ..."], tips: ["Use three different feeling adjectives, none of them 'happy'.", "Listen back: do your statements fall at the end?"] },
      ],
    },
    {
      kind: "homework",
      title: "This week, day by day (about 20 minutes a day)",
      // Anti-AI by design: what counts is said in the student's own voice, at a set
      // moment, and checked live on Sunday. A chatbot can write a log; it cannot
      // tell the teacher what the speaker said at a timestamp or answer a follow-up.
      items: [
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "8 minutes: one VOA Learning English (slow) story about festivals, families or customs, transcript on the second listen. Log: date, title, ONE timestamp with the exact 5-8 words said there, one feeling word you heard. Then a 20-second voice note about the celebration in your own words, no script.", minutes: 40, tier: "Support", check: "Sunday: the teacher plays your story at the timestamp and asks how the speaker felt there; a voice note is opened at random." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "12 minutes: a BBC Learning English '6 Minute English' episode about celebrations, gifts or emotions, once without the transcript, once with. Log: date, title, TWO timestamps and the exact words at each, three phrases. Then a 30-second voice note, one take, no script: the best gift idea in the episode and why.", minutes: 60, tier: "Core", check: "Sunday: the teacher plays a timestamp from your log and asks what came next; one voice note per student is played to the class." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "18 minutes: a TED-Ed video or teen news podcast about happiness, spending or traditions, normal speed, no transcript first. Log: two timestamps with the exact words, the main point, one thing you'd argue against. Then a 45-second voice note arguing it.", minutes: 90, tier: "Stretch", check: "Sunday: 60 seconds live arguing with your speaker about gifts or spending, then one question from the class." },
        { label: "Shadowing", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "5 minutes: 30 seconds of that day's listening with some questions in it. Mark each sentence end with an up or down arrow, then speak WITH the speaker 3 times, copying the melody. Saturday: record your best try as audio and keep it.", minutes: 25, check: "Your Saturday audio is played beside the original; the teacher checks that statements fall and yes/no questions rise, and writes one target on your card." },
        { label: "Recorded speaking (video homework)", days: ["Wed"], detail: "The gift talk and Part 3 answer on the previous slide: one take, no cuts, in the app; date and code word at the start, Wednesday's surprise question at the end.", minutes: 15, check: "Scored on the HEC rubric; a recording without the code word or the surprise question does not count." },
        { label: "Vocabulary retrieval", days: ["Mon", "Tue", "Wed", "Thu", "Sat"], detail: "5 minutes: add today's 6 phrases to your cards and keep two older piles in the deck: last week's time phrases and last term's shopping phrases (good value for money, a bargain, can't afford). Back of each card: a sentence about a real present or party in YOUR family. Say the phrase in a sentence before you turn over; missed cards come back tomorrow.", minutes: 25, check: "Sunday's quiz: the teacher reads your back-of-card sentence with the phrase taken out, and you say it aloud." },
        { label: "Debate prep", days: ["Wed", "Fri"], detail: "Next week: 'Is it better to grow up in a big or small family?' Wednesday, 10 minutes: five keyword cards, at most 6 words each, no full sentences: one PREP point per side, a real example (your family, a friend's, a TV family) and a 'That's true, but ...' reply. Friday, 10 minutes: speak 45 seconds for each side from the cards with a timer. AI rule: you may get ONE argument from an AI for the side you disagree with; log your question on the back of a card with one reason the answer is weak. Nothing else from an AI.", minutes: 20, check: "In the debate you use your cards only and answer one follow-up; an AI argument, if used, is explained to the class as weak." },
      ],
    },
  ],
};
