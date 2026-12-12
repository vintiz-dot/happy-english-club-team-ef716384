import type { UnitLab } from "@/lib/lessonDecks/lab";
import type { Slide } from "@/lib/lessonDecks/types";

// Speaking & Writing Lab for Reach Higher Level 3, Unit 5 "Mysteries of Matter"
// (src/lib/lessonDecks/lab.ts puts it into the decks). Children are 9-10 (Jupiter,
// preparing for the grade-6 entrance exam). Every lesson gets one fluency routine (the
// lesson's exam grammar said again and again as whole sentences under gentle time
// pressure, with Unit 4's phrases mixed back in) and one writing routine in the papers'
// formats (sentence combining, fix it) or a model / dictogloss, always ending in a
// spoken step. Four lessons end with a recorded talk for home. Time comes from games,
// repeats and the longer writing slots, never from the book pages, grammar or exam
// practice. All text is original.

const fix =
  "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and let the class fix them, then go on with the next round.";

const how =
  "During a round, listen and do not stop the talk. Between rounds, fix two mistakes on the board in one minute: children who then say the same thing again use the fixed form. For grammar errors, prompt the child to correct it (start the phrase and pause, point to the frame on the board, hold up a finger for the missing word, or repeat the error with a rising voice) rather than saying it for them. For a sound, a quick recast is fine: say it right and let the child echo it. Say every final -s and -ed clearly yourself: Vietnamese speakers drop them often, and children copy what they hear. ";

const drillFeedbackBase =
  "Prompt, do not tell: start the phrase and pause, point to the frame on the board, hold up a finger for the missing word, or repeat the error with a rising voice and let the child fix it. For a sound, a quick recast is fine: say it right and the child echoes. Say every final -s, -ed and n't clearly yourself: Vietnamese has no verb endings, so children drop them and copy what they hear. In round 3 do not correct every slip: note the two that matter and use them in the one-minute fix next lesson. ";

// One grammar drill: a sentence changed fast by a sign, in chorus, then pairs, then real talk.
function drill(o: {
  title: string;
  goal: string;
  chunks: string[];
  recycle: string[];
  prompts: string[];
  real: string;
  slips: string;
  feedback: string;
  support: string[];
  stretch: string;
  stretchFrames: string[];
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
      { seconds: 60, say: "Chorus: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / although / so / when / unless, T = change the time or tense, or rewrite it with the same meaning, P = change the person). The class says the new sentence together." },
      { seconds: 90, say: "Pairs: A holds up a sign card and says a sentence, B changes it. Swap at the clap. Use two signs together when you can: X + or T P. The listener checks: is the new sentence right, and does it keep the meaning?" },
      { seconds: 90, say: o.real },
    ],
    steps: [
      "Listen to the sentence. Look at the sign. Change the sentence and say the WHOLE new sentence, with every ending (-s, -ed, n't) where it belongs.",
      `Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names, often ${o.slips}), fix them together, then go on.`,
      "In round 2 swap roles at the clap: the person with the card checks that the new sentence is right and means the same.",
      "In round 3 the drill becomes real talk: give your own opinion, experience or guess, and remember one thing your partner said to tell the class.",
    ],
    prompts: o.prompts,
    feedback: drillFeedbackBase + o.feedback,
    teacherNote:
      "A drill only helps when the last step is real: round 3 has the children use the form for their own meaning (a guess, an opinion, something that happened to them). At nine and ten, working toward B1, the full set of signs is fine: a question, a short answer, a negative, a join with because / although / so / unless, a change of time and a change of person. The T sign is also the entrance papers' rewrite task (say it another way and keep the meaning), so partners check the meaning, not only the grammar. Keep it brisk: a drill that drags loses its point. Mark nothing in writing; this is about speed and accuracy in speech.",
    tiers: [
      { level: "Support", task: "Use only the ? and X signs with the frames on the board, and say each new sentence once.", frames: o.support },
      { level: "Core", task: "Change every sentence, with the + sign and a reason, and change the person too." },
      { level: "Stretch", task: o.stretch, frames: o.stretchFrames },
    ],
  };
}

// The unit's one Level 4 step (not in the book): guessing with must / might / can't be.
const levelStep: Slide = {
  kind: "grammar",
  title: "Level 4 step: must be, might be, can't be",
  hook: "How sure are you? 'must be' means nearly certain, 'might be' means maybe, and 'can't be' means nearly impossible.",
  form: [
    { label: "Nearly sure it is", pattern: "must be: It is cold and hard, so it must be ice." },
    { label: "Maybe", pattern: "might be / could be: It might be salt, or it could be sugar." },
    { label: "Nearly sure it is not", pattern: "can't be: It can't be water, because it is solid." },
    { label: "A guess about the past (stretch)", pattern: "must have / can't have + past participle: Someone must have left the window open." },
  ],
  explanation: [
    "We use these modal verbs when we do not know the answer for certain, but we have clues. 'Must be' is a strong guess that something is true. 'Can't be' is a strong guess that it is not true. 'Might be' and 'could be' mean we are not sure: it is possible.",
    "Scientists work this way all the time. They look at the clues (cold, hard, clear, heavy) and decide what is most likely, and then they test the idea. In this unit the clues are what we see, touch and measure: if a thing is solid, it can't be water; if it flows, it might be a liquid.",
    "The connection with this unit's grammar: the clue is often an adjective ('It is so heavy that it must be metal') or an 'if' sentence ('If it melts in your hand, it must be ice'). After 'must', 'might', 'could' and 'can't' the verb has no 'to' and no -s: 'It must be', never 'It must to be' or 'It musts be'.",
  ],
  examples: [
    { text: "It is cold, hard and clear, so it must be ice.", note: "clues + must be" },
    { text: "It can't be water, because it is solid.", note: "the clue says no" },
    { text: "The white powder might be salt, or it could be sugar.", note: "two possibilities" },
    { text: "If it melts in your hand, it must be butter.", note: "with an if sentence" },
    { text: "The cup is still hot, so the tea can't be old.", note: "can't be + clue" },
    { text: "The box is so heavy that it must be full of stones.", note: "so ... that + must be" },
  ],
  pitfalls: [
    { wrong: "It must to be ice.", right: "It must be ice.", why: "After must, might, could and can't we use the plain verb, with no 'to'." },
    { wrong: "It mustn't be water.", right: "It can't be water.", why: "'Mustn't' means a rule (You mustn't touch it). To say 'I am sure it is not', use 'can't be'." },
    { wrong: "It maybe be salt.", right: "It might be salt. / Maybe it is salt.", why: "'Maybe' is an adverb and sits at the start; 'might' is the modal verb that goes before 'be'." },
  ],
};

const drill1 = drill({
  title: "Grammar drill: amazed or amazing, must be",
  goal: "Change the sentence fast and right: ask it, say no, join it with a reason, rewrite it. Then guess what a mystery thing is, with must be, might be and can't be.",
  chunks: [
    "The experiment was amazing, so we were all amazed.",
    "Was the film boring? No, it wasn't, but I was tired.",
    "She was surprised because the change was so surprising.",
    "We saw a small round white stone on the tray.",
    "Although the show was long, I wasn't bored.",
    "It is cold, hard and clear, so it must be ice.",
    "It can't be water, because it is solid.",
  ],
  recycle: ["Farmers have to harvest the rice.", "How about asking Mum to help?", "If I were a farmer, I would keep ducks."],
  prompts: [
    "The lesson was boring. (P: they were)",
    "The show was exciting. (? then X)",
    "I was interested because the story was strange. (T: rewrite with 'so')",
    "We saw a wooden old box. (fix the order)",
    "It is cold and hard. (+ so ... must be)",
  ],
  real: "Real talk: your partner holds a mystery card (a thing in a bag, or a picture of a change). Give clues with a feeling ('It is exciting to touch') and guess with must be, might be or can't be. Your partner says yes, no or nearly.",
  slips: "'I was amazing', 'a wooden old box' or 'It must to be'",
  feedback:
    "For this grammar: if a child says 'I was amazing', hold up a finger and say 'I was ama...?' with a questioning face; if they say 'a plastic small cup', point along the order line on the board (size, colour, material). For the step: if a child says 'It must to be ice', hold up a finger over 'to' and repeat with a rising voice; if they say 'It mustn't be water', say 'It can't...?' and let them finish.",
  support: ["It was ___, so I was ___.", "It must be ___, because it is ___."],
  stretch: "Use two signs at once and rewrite it: 'The show was so exciting that we were thrilled. -> It was such an exciting show that we were thrilled.' Then guess with a reason: 'It can't be ice, because it isn't cold.'",
  stretchFrames: ["It was such a(n) ___ ___ that ___.", "It might be ___, but it can't be ___, because ___."],
});

const drill2 = drill({
  title: "Grammar drill: so cold that, such a day that",
  goal: "Change the sentence fast and right: ask it, say no, join it, rewrite it with so or such. Then say what the weather must be, might be or can't be.",
  chunks: [
    "It was so cold that the lake froze.",
    "It was such a cold night that nobody went out.",
    "Was the snow so deep that you couldn't open the door? Yes, it was.",
    "Ice melts more slowly in the shade than in the sun.",
    "Our group worked harder than the others, so we finished first.",
    "The wind was so strong that the umbrella broke, although we held it tightly.",
    "It can't be summer, because the water is so cold that it has frozen.",
  ],
  recycle: ["The experiment was amazing, so we were all amazed.", "It must be ice, because it is cold and hard.", "We should use less water."],
  prompts: [
    "It was a hot day. The road felt soft. (+ so ... that)",
    "The tea was so hot that I couldn't drink it. (T: rewrite with such)",
    "She ran fast. (T: faster than her brother)",
    "It was so cold that the water froze. (? then X)",
    "We worked slowly. (T: more slowly than before)",
  ],
  real: "Real talk: tell your partner about the hottest, coldest or windiest day you remember, with one 'so ... that' and one 'such a ... that'. Then your partner guesses the place or the month: 'It must be January' or 'It can't be Hà Nội'.",
  slips: "'so a hot day', 'such cold that' or 'more fast'",
  feedback:
    "For this grammar: if a child says 'so a hot day', point to the board where 'such a' sits before the noun and pause: 'It was such a...?'. If they say 'more fast', hold up a finger: 'It melted...?' and let them say 'faster'. Rewrite check (T): the new sentence must keep the same meaning, so ask 'Does it say the same thing?'.",
  support: ["It was so ___ that ___.", "It was such a ___ day that ___."],
  stretch: "Rewrite with such and with so: 'The tea was so hot that I couldn't drink it. -> It was such hot tea that I couldn't drink it.' Then add a guess: 'It must be ___ because ___.'",
  stretchFrames: ["It was such ___ that ___.", "It must be ___, because it was so ___ that ___."],
});

const drill3 = drill({
  title: "Grammar drill: was doing, when, while",
  goal: "Change the sentence fast and right: ask it, say no, join it with when or while, change the person. Then tell what you were doing, and guess what happened.",
  chunks: [
    "I was reading when the phone rang.",
    "While Dad was cooking, we were setting the table.",
    "What were you doing when the lights went out?",
    "They weren't playing outside, because it was raining.",
    "When the water boiled, Mum added the noodles.",
    "She was so tired that she fell asleep while she was reading.",
    "The house is dark, so it must be a power cut.",
  ],
  recycle: ["It was such a hot day that the road felt soft.", "The film was boring, so I was bored.", "It can't be summer, because the lake has frozen."],
  prompts: [
    "I was watching TV. The phone rang. (+ when)",
    "My brother was washing up. Mum was cooking. (+ while)",
    "They were playing football. (? then X)",
    "I was walking home. It started to rain. (T: join with when)",
    "She was singing. (P: we)",
  ],
  real: "Real talk: tell your partner what you were doing at a special time (yesterday at seven o'clock, or when something surprising happened). Your partner asks 'What were you doing when ...?' and guesses: 'You must have been tired!' or 'It might be a good story!'",
  slips: "'I was watch', 'They was playing' or 'while I cooked'",
  feedback:
    "For this grammar: if a child says 'I was watch TV', point to the frame 'was + ___ing' and pause: 'I was watch...?'. If they say 'They was playing', hold up two fingers and say 'They...?' so the child says 'were'. For the join (T): short action in the past simple, long action in -ing: 'I was walking home when it...?'.",
  support: ["I was ___ing when ___.", "While I was ___ing, ___ was ___ing."],
  stretch: "Rewrite with the same meaning: 'I was walking home. It started to rain. -> I was walking home when it started to rain.' Then add a guess: 'It must have been ___.'",
  stretchFrames: ["I was ___ing when ___, so ___.", "It must be ___, because ___."],
});

const drill4 = drill({
  title: "Grammar drill: was found, were kept",
  goal: "Change the sentence fast and right: ask it, say no, join it, rewrite it from active to passive. Then guess how old and how special a museum object is.",
  chunks: [
    "The old map was found in a box in the attic.",
    "The bones were studied by scientists for many years.",
    "Was the ring made of gold? No, it wasn't; it was made of copper.",
    "Where was it kept? It was kept in a cold room.",
    "Although the vase was broken, it was repaired by a young teacher.",
    "It must be very old, because it was found under three metres of ice.",
    "It can't be from last year; it was made hundreds of years ago.",
  ],
  recycle: ["While I was cooking, he was washing up.", "It was so cold that the lake froze.", "If I were a farmer, I would keep ducks."],
  prompts: [
    "Scientists studied the bones. (T: rewrite in the passive)",
    "The box was found in the attic. (? then X)",
    "The cup was made of clay. (P: the cups)",
    "A girl found the coin. (T: rewrite with by)",
    "The picture was painted a long time ago. (+ so ... must be old)",
  ],
  real: "Real talk: choose an object from home or from a story (a coin, a ring, an old photo). Say how it was found or made, and where it was kept. Your partner guesses: 'It must be very old', 'It might be from a shop' or 'It can't be new'.",
  slips: "'was find', 'The bones was' or 'discovered from'",
  feedback:
    "For this grammar: if a child says 'It was find', hold up a finger and pause: 'It was fou...?'. If they say 'The bones was studied', hold up two fingers: 'The bones...?' and let them say 'were'. If they say 'from a scientist', point to 'by' on the board. For the rewrite (T), the object goes first: 'Scientists studied the bones' becomes 'The bones were ...?'.",
  support: ["It was ___ by ___.", "They were kept in ___."],
  stretch: "Rewrite active to passive with the same meaning, and add a guess: 'A scientist found the bone. -> The bone was found by a scientist. It must be very old.'",
  stretchFrames: ["___ was / were ___ by ___.", "It must be ___, because it was ___."],
});

const drill5 = drill({
  title: "Grammar drill: it takes, spend, impossible",
  goal: "Change the sentence fast and right: ask it, say no, join it, rewrite it with it takes or spend. Then talk about how long things take and guess about unusual places.",
  chunks: [
    "It takes me ten minutes to walk to school.",
    "Does it take long to cross the wetland? Yes, it takes about an hour.",
    "We spent the whole morning watching the birds.",
    "It is impossible to cross the mud, so we stayed on the path.",
    "The path is unsafe when it rains, so it isn't a good idea to walk there.",
    "I didn't spend long doing it, because it was so easy.",
    "That can't be a safe place, because the ground looks so soft; it might be quicksand.",
  ],
  recycle: ["The old map was found in a box.", "While I was walking, it started to rain.", "It was so wet that we couldn't go."],
  prompts: [
    "I walk to school in ten minutes. (T: rewrite with It takes)",
    "Reading took her two hours. (T: rewrite with spent)",
    "It is possible to cross the mud. (T: say the opposite with im-)",
    "It takes an hour to get there. (? then X)",
    "We spent an hour at the lake. (P: he)",
  ],
  real: "Real talk: ask your partner how long it takes to get somewhere, and how they spend a weekend morning. Then describe a place from a picture card and guess: 'It must be a wetland', 'It might be unsafe' or 'It can't be a city'.",
  slips: "'spent two hours to do', 'It takes me ten minutes walk' or 'unpossible'",
  feedback:
    "For this grammar: if a child says 'I spent two hours to do it', hold up a finger and pause: 'I spent two hours do...?' and let them say 'doing'. If they say 'It takes me ten minutes walk', point to 'to' on the board. If they say 'unpossible', say 'im...?' and let them hear that a word starting with p takes im-. Rewrite check (T): it takes + to + verb, but spend + -ing.",
  support: ["It takes ___ to ___.", "We spent ___ ___ing ___."],
  stretch: "Rewrite with the same meaning: 'Reading took her two hours. -> She spent two hours reading.' Then give a reason and a guess: 'It must be unsafe, because it is impossible to ___.'",
  stretchFrames: ["It took ___ to ___. / ___ spent ___ ___ing.", "It must be ___, because it is impossible to ___."],
});

const drill6 = drill({
  title: "Grammar drill: if, as soon as, unless",
  goal: "Change the sentence fast and right: ask it, say no, join it with if, as soon as or unless, rewrite it. Then say what always happens, what will happen, and what must be true.",
  chunks: [
    "If you heat ice, it melts.",
    "If it rains tomorrow, we will stay at home.",
    "What will you do if the path floods?",
    "As soon as the water boils, I will add the rice.",
    "Unless you stir it, the mixture won't be smooth.",
    "If it looks like quicksand, it might be dangerous, so don't step on it.",
    "If it flows, it can't be solid, so it must be a liquid.",
  ],
  recycle: ["It takes about an hour to walk there.", "The bones were studied by scientists.", "It was so hot that the road felt soft."],
  prompts: [
    "You heat ice. It melts. (+ if)",
    "If you don't hurry, you will miss the bus. (T: rewrite with unless)",
    "It will rain. We will stay at home. (+ if, then ? what will you do)",
    "The water boils. I add the noodles. (+ as soon as, with will)",
    "If you add salt, the ice melts faster. (P: if we)",
  ],
  real: "Real talk: tell your partner what you will do at the weekend if the weather is good, and what will happen unless you finish your homework. Then your partner shows a picture of a substance and you guess: 'If it flows, it must be a liquid.'",
  slips: "'If it will rain', 'When the water will boil' or 'Unless you don't'",
  feedback:
    "For this grammar: if a child says 'If it will rain', point to the board and pause: 'If it ra...?'. If they say 'Unless you don't stir', raise your voice on 'don't' and let them hear 'Unless you ...?'. Missing -s on 'melts' and 'boils' is the most common slip: tap your wrist. Rewrite check (T): 'Unless you hurry' already means 'if you don't hurry', so no 'not' is left in the unless part.",
  support: ["If you ___, it ___.", "If it ___, it will ___."],
  stretch: "Rewrite with the same meaning: 'If you don't hurry, you will miss the bus. -> Unless you hurry, you will miss the bus.' Then add a deduction: 'If it flows, it can't be ___.'",
  stretchFrames: ["Unless ___, ___ will ___.", "If it ___, it must be ___, because ___."],
});

const drill7 = drill({
  title: "Grammar drill: mine, its, she asked",
  goal: "Change the sentence fast and right: ask it, say no, join it, change a direct question into a reported one. Then talk about whose things are whose, and guess.",
  chunks: [
    "This book is mine, and that one is hers.",
    "The children's experiment was better than ours.",
    "My parents' room is next to my brother's.",
    "The dog wagged its tail when it saw us.",
    "She asked me where I lived.",
    "He asked if I wanted to read it.",
    "That bag must be hers, because her scarf is inside it.",
  ],
  recycle: ["If you heat ice, it melts.", "It takes about ten minutes to read a chapter.", "The bones were studied by scientists."],
  prompts: [
    "This is my pen. (T: rewrite with mine)",
    "'Where do you live?' she asked me. (T: rewrite as a reported question)",
    "The dog wagged its tail. (P: the dogs)",
    "'Do you like science?' he asked me. (T: rewrite with if)",
    "That scarf is hers. (? then X)",
  ],
  real: "Real talk: your partner puts three things from their bag on the desk and you guess whose they are, with must be, might be and can't be ('That pencil case must be yours, because it has your sticker'). Then report one question you asked: 'I asked you if ...'.",
  slips: "'it's tail', 'my brother's bikes' for two brothers, or 'she asked me where did I live'",
  feedback:
    "For this grammar: if a child says 'This book is her', point to the board and pause: 'This book is her...?' and let them say 'hers'. If they say 'it's tail', say 'its' without an apostrophe and write both on the board. If they say 'She asked me where did I live', repeat it with a rising voice and then ask 'She asked me where I...?'. For the step: 'It must be hers', not 'It must be her'.",
  support: ["This ___ is mine / hers.", "She asked me where / if I ___."],
  stretch: "Rewrite as reported speech with the same meaning, and add a guess: '\"Do you like this book?\" she asked me. -> She asked me if I liked that book. It must be hers.'",
  stretchFrames: ["She asked me where / if ___.", "It must be ___'s / hers / theirs, because ___."],
});

const drill8 = drill({
  title: "Grammar drill: have you ever, already, yet",
  goal: "Change the sentence fast and right: ask it, say no, join it, rewrite it with ever, never, already, yet or just. Then talk about real experiences, and guess what must have happened.",
  chunks: [
    "Have you ever touched dry ice?",
    "No, I haven't, but I have seen it on television.",
    "The ice has already melted, so we can't measure it.",
    "Has the water boiled yet? No, it hasn't boiled yet.",
    "I have just finished the mock test, and I feel tired.",
    "I have never seen snow, but I saw hail last spring.",
    "Someone must have opened the window, because the ice has melted.",
  ],
  recycle: ["If you add salt, the ice melts faster.", "The old map was found in a box.", "While I was cooking, he was washing up."],
  prompts: [
    "The ice melted a moment ago. (T: rewrite with just)",
    "You saw snow. (? with ever)",
    "I have finished my homework. (X with yet)",
    "She has already eaten. (P: they)",
    "I saw snow last winter. (T: keep the time, then ask ever)",
  ],
  real: "Real talk: ask your partner three 'Have you ever ...?' questions about food, places or science. Answer with a detail in the past simple ('Yes, I have. I saw it last summer'). Then guess: 'You must have been excited' or 'It can't have been easy'.",
  slips: "'I have ever seen', 'I have seen it last year' or 'Have you finished already your work?'",
  feedback:
    "For this grammar: if a child says 'I have ever seen it', point to 'never' on the board and pause: 'I have n...?'. If they say 'I have seen snow last year', hold up a finger for the finished time and say 'Last year, I...?' so they say 'saw'. Check the participle: 'has boil' needs '...ed'. For the stretch step 'must have', the participle is the same as in the present perfect.",
  support: ["Have you ever ___? Yes, I have. / No, I haven't.", "I have just / already ___."],
  stretch: "Rewrite with the same meaning: 'The ice melted a moment ago. -> The ice has just melted.' Then guess about the past: 'Someone must have ___ because ___.'",
  stretchFrames: ["___ has just / already ___.", "Someone must have ___, because ___."],
});

export const rhL3U5Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "rh-l3-u5-l1": {
      trim: {
        "Describe it, guess it": 9,
        "Mystery tray: before and after": 6,
        "Is it a change of matter? (concept formation)": 12,
        "Write: a 'What am I?' riddle": 12,
      },
      objectives: ["I can say sentences with -ed and -ing adjectives, like 'It was amazing, so I was amazed', fast and smoothly."],
      add: [
        { after: "-ed / -ing adjectives and adjective order", slide: levelStep },
        { after: "Level 4 step: must be, might be, can't be", slide: drill1 },
        {
          after: "Describe it, guess it",
          slide: {
            kind: "fluency",
            title: "Amazed or amazing: sentence talk (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "The experiment was amazing, so I was amazed.",
              "Melting ice is interesting, so we are interested.",
              "I felt bored because the film was boring.",
              "We saw a strange tiny white crystal.",
              "She keeps rice in a big old wooden box.",
            ],
            recycle: [
              "Why don't we set up a stall?",
              "Everyone in our class wants to help.",
              "The seeds are in the soil.",
              "Next, she asked me, and I carried them upstairs.",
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
              text: "The experiment was amazing, so I was amazed. Melting ice is interesting, so we are interested. I felt bored because the film was boring. We saw a strange tiny white crystal.",
            },
            prompts: ["(card: a science show)", "(card: a long queue)", "(card: a strange crystal)", "(card: a quiet museum)", "(card: an old wooden box)"],
            feedback:
              how +
              "For this unit's grammar: if a child says 'I was amazing', hold up a finger and say 'I was ama...?' with a questioning face; if they say 'a plastic small cup', point along the order line on the board (size, then colour, then material). Example: child says 'The film was bored.' Teacher says 'The film was...?' and the child answers 'boring'.",
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say each sentence with the frames and the word list on the board.", frames: ["It was ___, so I was ___.", "I was ___ because it was ___."] },
              { level: "Core", task: "Say the sentences without looking at the board." },
              { level: "Stretch", task: "Add a describing group in the right order: 'We saw a strange tiny white crystal, and we were amazed.'" },
            ],
          },
        },
        {
          after: "Exam practice: adjectives",
          slide: {
            kind: "writing",
            title: "A mystery on the tray: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details and the closing sentence. Find the describing words in order: a tiny white crystal.",
              "Plan: fill the four boxes with a few words each, not whole sentences. Put the describing words in order: opinion, size, age, shape, colour, material, then the noun.",
              "Write: turn your notes into one paragraph of six or seven sentences. Start with your topic sentence.",
              "Check: tick the checklist. Swap with a partner: they underline one -ed word and one -ing word and tell you one thing they liked.",
              "Teacher: while they write, look only at -ed / -ing and adjective order. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: The strange crystal",
              text: "On our mystery tray, the strangest thing was a tiny white crystal. It was shiny and rough, like a small piece of ice. At first, I was confused because it did not melt in my warm hand. Then our teacher put it into hot water, and it slowly disappeared! The change was so surprising that everyone was amazed. Next to it, there was a big old wooden spoon, but it was much less exciting. I really want to find out what the crystal is.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is the thing, and what does it look like? Use two or three describing words in order." },
              { label: "Detail 1", prompt: "What does it feel like, or what can it do?" },
              { label: "Detail 2", prompt: "How did you feel? Why? (an -ed word for you, an -ing word for the thing)" },
              { label: "Closing", prompt: "What do you want to find out about it?" },
            ],
            frames: ["On our tray, the strangest thing was a ___ ___ ___.", "It was ___ and ___.", "I was ___ because it was ___.", "I want to find out ___."],
            checklist: [
              "My first sentence says what the thing is and what it looks like",
              "-ed for how I felt, -ing for the thing",
              "Describing words in order: opinion, size, colour, material",
              "A capital letter and a full stop in every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph. The entrance papers ask for a short paragraph of about 80 to 100 words on a familiar topic, so this is the first of several. Mark only two targets (-ed / -ing and adjective order) with a dot on the line; the child finds and fixes the mistake. Correcting a few things with a reason works better than marking everything. Before writing, ask children to say the long describing group aloud, as in the sentence-expanding practice they did earlier.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["On our tray, the strangest thing was a ___ ___ ___.", "I was ___ because it was ___."] },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences, about 80 words." },
              { level: "Stretch", task: "Write about 100 words and add a sentence with a long describing group and an -ed / -ing pair: 'It was such a surprising change that I was amazed.'" },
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
              { word: "harvest", from: "Unit 4" },
              { word: "agriculture / farmer", from: "Unit 4" },
              { word: "vine / weed", from: "Unit 3" },
              { word: "blossom", from: "Unit 3" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "rh-l3-u5-l2": {
      objectives: ["I can give a weather report with 'so ... that' and 'such a ... that' to two partners, faster the second time."],
      trim: { "Write: which melts fastest?": 4, "Weather reporters: so cold that ...": 6 },
      add: [
        { after: "so / such ... that and comparative adverbs", slide: drill2 },
        {
          after: "Weather reporters: so cold that ...",
          slide: {
            kind: "fluency",
            title: "Weather report: say it twice",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 6,
            goal: "Give the same weather report to two partners. In each round, partner A reports, then partner B. The second round is smoother and faster.",
            chunks: [
              "It was so cold that the water froze.",
              "It was such a hot day that the road felt soft.",
              "The snow was so deep that we couldn't open the door.",
              "Ice cream melts more quickly in Hà Nội than in Sa Pa.",
              "The ice melted faster in the sun.",
            ],
            recycle: [
              "You mustn't touch the hot pot.",
              "We should use less water.",
              "The pot is on the windowsill, next to the fish tank.",
              "Before, she felt tired. Now, she feels glad.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A gives the weather report (four sentences), then Partner B gives theirs. The listener counts the 'that' sentences. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A gives the same report in less time, then Partner B. Fast and smooth! The listener says one thing they liked. Then change partners." },
            ],
            steps: [
              "Choose a weather card. Make a report with four sentences: a so sentence, a such a sentence, a faster / more slowly sentence, and one more.",
              fix,
              "When the bell rings, change partners. Partner A gives the same report, then Partner B. Less time!",
              "The listener's job: count the 'that' sentences and give a thumbs up for each.",
            ],
            model: {
              title: "Example talk",
              text: "It was so cold that the water froze. It was such a hot day that the road felt soft. The snow was so deep that we couldn't open the door. Ice cream melts more quickly in Hà Nội than in Sa Pa.",
            },
            prompts: ["(card: a freezing morning in Sa Pa)", "(card: a very hot afternoon)", "(card: a heavy storm)"],
            feedback:
              how +
              "For this unit's grammar: if a child says 'so a hot day', point to the board where 'such a' sits before the noun and pause: 'It was such a...?'. If they say 'more fast', hold up a finger and say 'It melted...?' and let them say 'faster'. Example: child says 'It was such cold that the water froze.' Teacher says 'It was so...?' and points to the adjective, and the child says 'so cold that'.",
            teacherNote:
              "The same report to three listeners is task repetition: the second and third tellings are faster because the children are no longer searching for the words. The one-minute fix between round 1 and round 2 is what adds accuracy; without it the children only get quicker at their mistakes. Listen for 'so' with an adjective and 'such' with a noun, and for the final -d of 'froze' and 'melted'.",
            tiers: [
              { level: "Support", task: "Make a report of three sentences with the frames.", frames: ["It was so ___ that ___.", "It was such a ___ day that ___."] },
              { level: "Core", task: "Make a four-sentence report without the frames." },
              { level: "Stretch", task: "Add a comparison with 'than': 'Water freezes more slowly in Hà Nội than in Sa Pa.'" },
            ],
          },
        },
        {
          after: "Exam practice: join and rewrite",
          slide: {
            kind: "writing",
            title: "The hottest day: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details and the closing sentence. Underline the so ... that and such ... that sentences.",
              "Plan: fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph of six or seven sentences. Use one 'so ... that', one 'such a ... that' and one comparison.",
              "Check: tick the checklist. Swap with a partner: they put a star by your best 'that' sentence.",
              "Teacher: while they write, look only at so / such and the comparison forms. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: The hottest day",
              text: "Last April, it was such a hot day in Hà Nội that the road felt soft under my shoes. I was so thirsty that I drank a whole bottle of water in one minute. My cousin and I played outside, but the sun was so strong that we went home early. At home, the ice cream melted faster than we could eat it! Mum laughed and gave us cold towels, and we cooled down more quickly than before. It was a tiring day, but I will never forget it.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "When and where was it? How hot or cold? (such a ... that)" },
              { label: "Detail 1", prompt: "How did you feel, and what did you do? (so ... that)" },
              { label: "Detail 2", prompt: "What happened to something because of the weather? (a comparison: faster, more slowly)" },
              { label: "Closing", prompt: "How did the day end? Will you remember it?" },
            ],
            frames: ["Last ___, it was such a ___ day that ___.", "I was so ___ that ___.", "The ___ melted faster than ___.", "It was a ___ day, but ___."],
            checklist: [
              "so + adjective; such a + adjective + noun",
              "'that' joins the two parts of the sentence",
              "A comparison: faster, harder or more slowly than",
              "Past verbs and a full stop in every sentence",
            ],
            sayIt: "Read your paragraph to your partner like a weather reporter. Then tell it again without looking.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. Mark only two targets (so / such and the comparison) with a dot on the line; the child finds and fixes the mistake. The joining practice stays in the lesson's exam slide, so the paragraph is where children use the joins freely. The paragraph is also a script for this lesson's recorded weather report: tell the children they can read it three times at home, a little faster each time.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["It was such a ___ day that ___.", "I was so ___ that ___."] },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences, about 80 words." },
              { level: "Stretch", task: "Write about 100 words with a second 'so ... that' sentence and a comparison with 'more slowly' or 'more quickly'." },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My extreme weather report",
        prompt: "Be a weather reporter. Tell us about the hottest or the coldest day you remember, and what happened because of it.",
        length: "60-90 seconds",
        steps: [
          "Plan your report: where, when, how hot or cold, and what happened.",
          "Say your report three times to a family member or a toy, a little faster each time, like in class.",
          "Record it once in a reporter's voice.",
          "Watch it back and tick one thing you did well.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell about an extreme day with 'so ... that' and 'such a ... that', and keep talking without long stops.",
        words: ["freeze", "melt", "boiling", "freezing", "deep", "quickly", "slowly"],
        grammar: ["so ... that", "such a ... that", "faster / more slowly than"],
        rubric: [
          { label: "so / such ... that", description: "Uses at least two 'so ... that' or 'such a ... that' sentences correctly.", weight: 3 },
          { label: "Comparing", description: "Says one comparison with faster, more slowly or more quickly than.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences.", weight: 3 },
          { label: "Clear endings", description: "The final sounds -ed and -s can be heard (froze, melted, days).", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["It was so ___ that ___.", "It was such a ___ day that ___."], tips: ["Say two sentences, then add a third."] },
          { level: "Core", who: "Most children", frames: ["It was so ___ that ___. It was such a ___ day that ___.", "The ___ melted faster than the ___."], tips: ["Say what happened to the water, the ice or the road."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["It was so ___ that ___, so we ___.", "In ___, it ___ more slowly than in ___."], tips: ["Compare two places, and say what people did."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "rh-l3-u5-l3": {
      objectives: ["I can say what I was doing when something happened, with 'while' and 'when', in a 4-3-2 talk."],
      trim: { "Alibi game: what were you doing?": 6, "Write: the day everything melted": 12 },
      add: [
        { after: "Past continuous with when and while", slide: drill3 },
        {
          after: "Alibi game: what were you doing?",
          slide: {
            kind: "fluency",
            title: "Alibi 4-3-2: what were you doing?",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Tell the same story about your afternoon to three partners, in less time each time. In each round, partner A talks, then partner B.",
            chunks: [
              "I was reading when the phone rang.",
              "While I was stirring the soup, my brother was setting the table.",
              "We were playing outside when it started to rain.",
              "What were you doing when the lights went out?",
              "They weren't watching TV; they were doing homework.",
            ],
            recycle: [
              "How about asking Mum to help?",
              "Each of the sisters has a different job.",
              "A farmer put a seed in the soil.",
              "First, my neighbor needed help with her heavy bags.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells the alibi: what you and your friends were doing at four o'clock. Then Partner B tells theirs. The listener asks one follow-up question. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A tells the same alibi in less time, then Partner B. Then change partners." },
              { seconds: 45, say: "Round 3: new partner. Fast and smooth! Partner A, then Partner B. The listener says 'Wow!' at the end." },
            ],
            steps: [
              "Plan your alibi: where you were, what you were doing, what happened.",
              fix,
              "When the bell rings, change partners. Partner A tells the alibi again, then Partner B.",
              "The listener's job: ask ONE question: 'What were you doing when ___?'",
            ],
            model: {
              title: "Example talk",
              text: "I was reading when the phone rang. While I was stirring the soup, my brother was setting the table. We were playing outside when it started to rain. They weren't watching TV; they were doing homework.",
            },
            feedback:
              how +
              "For this unit's grammar: if a child says 'I was watch TV', point to the frame 'was + ___ing' and pause: 'I was watch...?'. If they say 'They was playing', hold up two fingers and say 'They...?' so the child says 'were'. Example: child says 'While I cooked, he was washing.' Teacher says 'While I was...?' and the child finishes 'cooking'.",
            teacherNote:
              "4-3-2 gives the children the same content three times with less time, so they stop searching for words and start saying chunks. Fluency grows but accuracy does not on its own, so do the one-minute fix after round 1 every time. Listen for 'was' and 'were' with the right person, and the -ing ending.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["I was ___ing when ___.", "While I was ___ing, my friend was ___ing."] },
              { level: "Core", task: "Say five sentences without the board." },
              { level: "Stretch", task: "Add what happened next with 'so' or 'because'." },
            ],
          },
        },
        {
          after: "Exam practice: give the correct form",
          slide: {
            kind: "writing",
            title: "Listen and rebuild: the power cut",
            routine: "dictogloss",
            mode: "groups",
            minutes: 7,
            steps: [
              "Listen to the text once. Do not write.",
              "Listen again. Write down key words: ___ing words, was / were, when, while.",
              "In your group, rebuild the text as close as you can. Use was or were and -ing correctly.",
              "Compare it with the original.",
              "Plan, write, check: on your own, write two sentences about a real or imagined power cut, one with 'when' and one with 'while'. Check was / were and -ing.",
            ],
            text: {
              title: "The power cut",
              text: "Last Saturday, I was making ice cream with my brother when the lights went out. While we were waiting for the power to come back, our grandmother was telling us a story by candlelight. The ice cream was melting, so we ate it quickly. It was the best power cut ever!",
            },
            frames: ["I was ___ing when ___.", "While we were ___ing, ___ was ___ing."],
            checklist: ["was / were matches the person", "-ing after was or were", "when with the short action, while with the long one"],
            sayIt: "Read your group's text aloud together, then retell it in your own words without looking.",
            teacherNote: "Remind the class of the rule in one minute before reading: long action in -ing, short action in the past simple. Read the text twice at normal speed. In the check, look for was / were and the -ing endings, not for spelling.",
            tiers: [
              { level: "Support", task: "Write key words and the first two sentences with the frames." },
              { level: "Core", task: "Rebuild the whole text, then write your two sentences." },
              { level: "Stretch", task: "Rebuild it, then write a four-sentence paragraph about your own power cut." },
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
              { word: "crop / field", from: "Unit 4" },
              { word: "advertisement", from: "Unit 4" },
              { word: "root", from: "Unit 3" },
              { word: "seed", from: "Unit 3" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "rh-l3-u5-l4": {
      objectives: ["I can retell how an object was found and kept, using the past passive, three times, faster each time."],
      trim: { "Write: a museum label": 8, "Generalize: what causes matter to change?": 9 },
      add: [
        { after: "The past passive", slide: drill4 },
        {
          after: "Generalize: what causes matter to change?",
          slide: {
            kind: "fluency",
            title: "Museum story: retell it three times",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Retell how a museum object was found, kept and studied. In each round, partner A tells it, then partner B. Each telling is shorter and smoother.",
            chunks: [
              "The bone was found by a young girl.",
              "It was kept in ice for many years.",
              "The bones were studied by scientists.",
              "Was it found in the mud? Yes, it was.",
              "It was taken to a museum in the city.",
            ],
            recycle: [
              "If I were a farmer, I would keep ducks.",
              "Both of them are on the team.",
              "A small sprout came up, and the sprout became an enormous sunflower.",
              "Then she smiled and said thank you.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells the story of the object from the three picture cards (found, kept, studied), then Partner B tells it. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A tells it again in less time, then Partner B. Then change partners." },
              { seconds: 45, say: "Round 3: new partner. Fast and smooth! Partner A, then Partner B. Thumbs up if you didn't stop." },
            ],
            steps: [
              "Hold up one finger for found, two for kept, three for studied or shown.",
              fix,
              "When the bell rings, change partners. Partner A tells the story again, then Partner B.",
              "The listener's job: count the passive sentences ('was found', 'were studied') and ask one question: 'Where was it ...?'",
            ],
            model: {
              title: "Example talk",
              text: "The bone was found by a young girl. It was kept in ice for many years. The bones were studied by scientists. It was taken to a museum in the city.",
            },
            prompts: ["(card: a young girl digging)", "(card: a block of ice)", "(card: scientists with a microscope)"],
            feedback:
              how +
              "For this unit's grammar: if a child says 'It was find', hold up a finger and pause: 'It was fou...?'. If they say 'The bones was studied', hold up two fingers: 'The bones...?' and let them say 'were'. If they say 'discovered from a scientist', point to 'by' on the board. Example: child says 'The mammoth was keep in ice.' Teacher says 'It was ke...?' and the child says 'kept'.",
            teacherNote:
              "Retelling the same story to new partners is the retell routine: the second and third tellings are faster because the plot is fixed and the children can put all their attention on the passive form. The one-minute fix matters most here: irregular participles (found, kept, taken, made) are learned by saying them in the whole sentence. Say the final -ed of 'studied' and 'discovered' clearly yourself.",
            tiers: [
              { level: "Support", task: "Point to each picture and say one sentence with the frame.", frames: ["It was ___ by ___.", "It was kept in ___."] },
              { level: "Core", task: "Tell all three parts without the frames." },
              { level: "Stretch", task: "Add a question and answer: 'Was it found in the sea? No, it wasn't.'" },
            ],
          },
        },
        {
          after: "Exam practice: find the mistake",
          slide: {
            kind: "writing",
            title: "Fix it: the museum labels",
            routine: "fix it",
            mode: "pairs",
            minutes: 7,
            steps: [
              "Each museum label has one mistake in the passive.",
              "Find the mistake and say what is wrong: was or were? the verb form? by?",
              "Write the label the right way. Read it aloud together.",
              "Plan, write, check: write a four-sentence label for an object of your own: what it is, where it was found, how it was kept, who studied it. Check the three things on the checklist.",
            ],
            items: [
              { q: "The bones was studied by scientists.", answer: "The bones were studied by scientists." },
              { q: "The box was find in the attic.", answer: "The box was found in the attic." },
              { q: "The picture was painted from my grandfather.", answer: "The picture was painted by my grandfather." },
              { q: "The cups was made of clay.", answer: "The cups were made of clay." },
            ],
            frames: ["It was ___ by ___.", "They were ___ in ___."],
            checklist: ["was with one thing, were with more than one", "A past participle after was or were (found, made, kept)", "by before the person who did it"],
            sayIt: "Read your four fixed labels to your partner, then say two of them without looking.",
            teacherNote: "The mistakes are the typical ones listed on the unit's grammar page. Do item 1 together and say why. Do not teach new rules today: only the three on the checklist.",
            tiers: [
              { level: "Support", task: "Fix items 1 and 3 with the frames, then write two label sentences." },
              { level: "Core", task: "Fix all four labels, then write your four-sentence label." },
              { level: "Stretch", task: "Write your label, then add one wrong sentence for your partner to find and fix." },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "A museum guide talk",
        prompt: "Be a museum guide. Tell us about an old thing from home or from a story: where it was found, how it was kept and who studied it.",
        length: "60-90 seconds",
        steps: [
          "Choose your object and draw it or find a picture.",
          "Plan: found, kept, studied. Say your talk three times, a little faster each time.",
          "Record it once in a guide's voice.",
          "Watch it back and tick one thing you did well.",
        ],
        maxSeconds: 180,
        kidSummary: "Tell about an object with the past passive (was found, was kept, were studied) and keep talking without long stops.",
        words: ["museum", "ice", "bone", "scientist", "discover", "preserve"],
        grammar: ["was / were + past participle", "by + the person who did it", "must be / can't be (guessing)"],
        rubric: [
          { label: "Passive sentences", description: "Uses at least three correct passives with was or were and a past participle.", weight: 3 },
          { label: "Story order", description: "Tells where it was found, how it was kept and who studied it.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences.", weight: 3 },
          { label: "Clear endings", description: "The final -ed in studied and discovered and the -s in bones can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["It was found ___.", "It was kept ___."], tips: ["Point to your picture as you speak."] },
          { level: "Core", who: "Most children", frames: ["It was found by ___ in ___.", "It was kept in ___.", "It was studied by ___."], tips: ["Say who and where in each sentence."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Was it found in ___? Yes, it was.", "It must be very old, because it was ___.", "It can't be ___, because ___."], tips: ["Ask your viewer a question and answer it, then guess how old the object is."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "rh-l3-u5-l5": {
      objectives: ["I can ask and answer how long things take and how people spend time, fast, in a question chain."],
      trim: { "Write: a page for a travel guide": 7, "Wetland guide: describe, time, evaluate": 9 },
      add: [
        { after: "Prefixes for opposites; It takes ... to / spend ... -ing", slide: drill5 },
        {
          after: "Wetland guide: describe, time, evaluate",
          slide: {
            kind: "fluency",
            title: "Talk again: Weather report: say it twice",
            repeatOf: { unit: 5, title: "Weather report: say it twice", lesson: 2 },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 6,
            goal: "You gave this talk in Lesson 2. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this part of the unit.",
            chunks: [
              "It was so cold that the water froze.",
              "It was such a hot day that the road felt soft.",
              "The snow was so deep that we couldn't open the door.",
              "Ice cream melts more quickly in Hà Nội than in Sa Pa.",
              "The ice melted faster in the sun.",
            ],
            recycle: ["The bridge was built by farmers.", "While I was walking, it started to rain.", "It was so wet that we couldn't go."],
            rounds: [
              {
                seconds: 50,
                say: "Round 1: Partner A talks about the cues with whole sentences from the box, then Partner B. The listener asks one question.",
              },
              {
                seconds: 40,
                say: "Round 2: New partner. The same talk again in less time. Add one more idea with 'and' or 'because'.",
              },
              {
                seconds: 25,
                say: "Round 3: New partner. The same talk, fast and smooth. The listener tells you one thing they heard.",
              },
            ],
            steps: [
              "Remember: this is the talk from Lesson 2. Look at the phrases for 30 seconds, then put them away if you can.",
              "Choose a weather card. Make a report with four sentences: a so sentence, a such a sentence, a faster / more slowly sentence, and one more.",
              "When the bell rings, change partners. Partner A gives the same report, then Partner B. Less time!",
              "The listener's job: count the 'that' sentences and give a thumbs up for each.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "It was so cold that the water froze. It was such a hot day that the road felt soft. The snow was so deep that we couldn't open the door. Ice cream melts more quickly in Hà Nội than in Sa Pa.",
            },
            prompts: [
              "(card: a freezing morning in Sa Pa)",
              "(card: a very hot afternoon)",
              "(card: a heavy storm)",
            ],
            feedback: "During a round, listen and do not stop the talk. Between rounds, fix two mistakes on the board in one minute: children who then say the same thing again use the fixed form. For grammar errors, prompt the child to correct it (start the phrase and pause, point to the frame on the board, hold up a finger for the missing word, or repeat the error with a rising voice) rather than saying it for them. For a sound, a quick recast is fine: say it right and let the child echo it. Say every final -s and -ed clearly yourself: Vietnamese speakers drop them often, and children copy what they hear. For this unit's grammar: if a child says 'so a hot day', point to the board where 'such a' sits before the noun and pause: 'It was such a...?'. If they say 'more fast', hold up a finger and say 'It melted...?' and let them say 'faster'. Example: child says 'It was such cold that the water froze.' Teacher says 'It was so...?' and points to the adjective, and the child says 'so cold that'.",
            teacherNote: "The same talk a few lessons later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). It takes the place of this lesson's sprint; the grammar drill still practises the lesson's grammar. Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp, Jupiter).",
            tiers: [
              {
                level: "Support",
                task: "Make a report of three sentences with the frames.",
                frames: ["It was so ___ that ___.", "It was such a ___ day that ___."],
              },
              { level: "Core", task: "Make a four-sentence report without the frames." },
              { level: "Stretch", task: "Add a comparison with 'than': 'Water freezes more slowly in Hà Nội than in Sa Pa.'" },
            ],
          },
        },
        {
          after: "Exam practice: it takes and spend",
          slide: {
            kind: "writing",
            title: "Plan, write, check: a wetland page",
            routine: "model, then write",
            mode: "solo",
            minutes: 7,
            steps: [
              "Read the model with the teacher. Find where the time is, and what visitors spend time doing.",
              "Plan in three boxes: place, time, warning.",
              "Write your own short guide page with the frames.",
              "Check with the checklist.",
            ],
            text: {
              title: "Welcome to Green Lake Wetland",
              text: "Welcome to Green Lake Wetland! It is an unusual place, where the ground is soft and the water is shallow. It takes about twenty minutes to walk along the wooden path. Visitors usually spend an hour watching the birds. It is unsafe to step off the path, so please stay on it.",
            },
            frames: ["Welcome to ___, an unusual place where ___.", "It takes about ___ to ___.", "Visitors spend ___ -ing ___.", "It is unsafe to ___, so please ___."],
            checklist: ["It takes ... to + verb; spend ... + verb-ing", "A word with un-, in- or im- (unsafe, impossible)", "A capital letter and a full stop"],
            sayIt: "Read your page to your partner like a guide, then say it again without looking.",
            teacherNote: "Model, then write is the plan-write-check strategy in small steps: the three-box plan stops children from starting to write with no idea. The model uses both unit structures once; the checklist makes the children look for them in their own writing.",
            tiers: [
              { level: "Support", task: "Write three sentences using the first three frames." },
              { level: "Core", task: "Write a short page of four or five sentences." },
              { level: "Stretch", task: "Add a second warning and a sentence with 'so ... that'." },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "rh-l3-u5-l6": {
      trim: { "Science show hosts": 5, "Write: should we build on wet ground?": 11 },
      objectives: ["I can say what always happens and what will happen with 'if', 'as soon as' and 'unless', fast and smoothly."],
      add: [
        { after: "Zero and first conditional; when and as soon as", slide: drill6 },
        {
          after: "Science show hosts",
          slide: {
            kind: "fluency",
            title: "If you ..., it ...: sentence talk (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "If you heat ice, it melts.",
              "If you add salt, the ice melts faster.",
              "If it rains, the path will flood.",
              "As soon as the water boils, I will add the noodles.",
              "Unless you stir it, it won't be smooth.",
            ],
            recycle: [
              "If I were a farmer, I would keep ducks.",
              "You should wear boots.",
              "The children put the seeds in two boxes.",
              "Next, she asked me, and I carried them upstairs.",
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
              text: "If you heat ice, it melts. If you add salt, the ice melts faster. If it rains, the path will flood. As soon as the water boils, I will add the noodles.",
            },
            prompts: ["(card: ice in the sun)", "(card: butter in a pan)", "(card: a storm)", "(card: boiling water)", "(card: stirring sand)"],
            feedback:
              how +
              "For this unit's grammar: if a child says 'If it will rain', point to the board and pause: 'If it ra...?'. If they say 'When the water will boil', hold up a finger for the present tense: 'When the water boi...?'. If they say 'Unless you don't stir', raise your voice on 'don't' and let them hear 'Unless you ...?'. Example: child says 'If you heat ice, it melt.' Teacher says 'it mel...?' and the child says 'melts'.",
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say each sentence with the frames on the board.", frames: ["If you ___, it ___.", "If it ___, it will ___."] },
              { level: "Core", task: "Say the sentences without looking at the board." },
              { level: "Stretch", task: "Add 'unless' or 'as soon as': 'Unless you stir it, it won't mix.'" },
            ],
          },
        },
        {
          after: "Exam practice: make sentences from cues",
          slide: {
            kind: "writing",
            title: "How water changes: plan, write, check",
            routine: "paragraph",
            genre: "explanation",
            mode: "solo",
            minutes: 10,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the steps and the closing sentence. Circle every 'if', 'as soon as' and 'unless'.",
              "Plan: fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph of six or seven sentences. Use one 'if', one 'as soon as' and one 'unless'. Check: no 'will' after them.",
              "Check: tick the checklist. Swap with a partner: they say the change in their own words.",
              "Teacher: while they write, look only at the verb after if / as soon as / unless and the commas. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: How water changes",
              text: "Ice is a solid, but it does not stay solid for long. If you heat ice, it melts and becomes water. If you keep heating the water, it boils and turns into steam. As soon as the steam touches a cold window, it will turn back into tiny drops of water. That is why windows get wet in a steamy kitchen! Unless we put the water in the freezer, it will never become ice again.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What change will you explain? (ice, butter, rice, water)" },
              { label: "Step 1: If ...", prompt: "What always happens first? (if + present, present)" },
              { label: "Step 2: As soon as ...", prompt: "What will happen next? (as soon as + present, will + verb)" },
              { label: "Closing: Unless ...", prompt: "How can we stop the change, or why is it interesting? (unless)" },
            ],
            frames: ["___ is a ___, but it does not stay ___ for long.", "If you ___, it ___.", "As soon as ___, ___ will ___.", "Unless we ___, it will ___."],
            checklist: [
              "Present tense after if, as soon as and unless",
              "will only in the result part",
              "A comma after the first part",
              "The steps are in the right order",
            ],
            sayIt: "Read your paragraph to your partner like a science show host. Then tell it again without looking.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. Mark only two targets (the verb after if / as soon as / unless, and the comma) with a dot on the line. The explanation shape (what it is, what happens step by step, what stops it) is one the exam writing prompts ask for. The sentence-combining practice has already covered the joins, so the paragraph is their free use. The paragraph is also the script for this lesson's kitchen science show.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["If you ___, it ___.", "As soon as ___, it will ___."] },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences, about 80 words." },
              { level: "Stretch", task: "Write about 100 words with a second 'unless' sentence and a sentence that starts 'What happens if ...?' and answers it." },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My kitchen science show",
        prompt: "Be a science show host. Show or draw a simple change at home (ice, butter, rice, water) and tell us what always happens and what will happen next.",
        length: "60-90 seconds",
        steps: [
          "Choose a change to talk about. Ask a grown-up if you need help to find it.",
          "Plan: what always happens, what will happen next, what to do.",
          "Say your show three times, a little faster each time. Record it once.",
          "Watch it back and tick one thing you did well.",
        ],
        maxSeconds: 180,
        kidSummary: "Say what always happens (If you heat ..., it ...) and what will happen (If ..., it will ...), and keep talking without long stops.",
        words: ["melt", "boil", "freeze", "heat", "stir", "mixture"],
        grammar: ["If + present, present", "If / as soon as + present, will + verb", "unless"],
        rubric: [
          { label: "If sentences", description: "Uses at least three correct 'if', 'as soon as' or 'unless' sentences, with no 'will' after if.", weight: 3 },
          { label: "What happens", description: "Says what always happens and what will happen next.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences.", weight: 3 },
          { label: "Clear endings", description: "The -s at the end of melts, boils and freezes can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["If you ___, it ___.", "If it ___, it will ___."], tips: ["Show the thing as you talk."] },
          { level: "Core", who: "Most children", frames: ["If you ___, it ___. As soon as ___, it will ___.", "Unless you ___, it won't ___."], tips: ["Say one thing that always happens and one that will happen."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["What happens if ___? ___", "If we ___, we will see ___."], tips: ["Ask your viewer a question and answer it."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 7
    "rh-l3-u5-l7": {
      objectives: ["I can talk about a book I like with 'mine', 'hers' and 'the children's', three times, faster each time."],
      trim: { "Draft and edit the literary response": 18, "Book talk: convince me to read it": 3 },
      add: [
        { after: "Reported questions (stretch)", slide: drill7 },
        {
          after: "Plan the literary response (writing project)",
          slide: {
            kind: "fluency",
            title: "Book talk 4-3-2: convince three friends",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same book talk to three partners, in less time each time. In each round, partner A talks, then partner B.",
            chunks: [
              "This book is mine, and that one is hers.",
              "The story's hero is a girl who loves science.",
              "The children's idea was better than ours.",
              "My friend asked me why I liked the book.",
              "The best part is the end, because it is surprising.",
            ],
            recycle: [
              "If you heat ice, it melts.",
              "It takes about ten minutes to read a chapter.",
              "Many cities have gardens on their roofs.",
              "Before, she felt tired. Now, she feels glad.",
            ],
            rounds: [
              { seconds: 60, say: "Round 1: Partner A convinces Partner B to read their book, then Partner B does the same. The listener asks one question: 'Why do you like it?' Then change partners." },
              { seconds: 45, say: "Round 2: new partner. Partner A gives the same book talk in less time, then Partner B. Then change partners." },
              { seconds: 30, say: "Round 3: new partner. Fast and smooth! Partner A, then Partner B. The listener says whether they want to read it." },
            ],
            steps: [
              "Plan: the book, the best part, and one reason.",
              fix,
              "When the bell rings, change partners. Partner A gives the book talk again, then Partner B.",
              "The listener's job: ask ONE question with 'why' and report it later: 'My partner asked me why ___.'",
            ],
            model: {
              title: "Example talk",
              text: "This book is mine, and that one is hers. The story's hero is a girl who loves science. The children's idea was better than ours. My friend asked me why I liked the book.",
            },
            feedback:
              how +
              "For this unit's grammar: if a child says 'The book is her', point to the board and pause: 'The book is her...?' and let them say 'hers'. If they say 'it's tail', say 'its' without an apostrophe and write both on the board. If they say 'my two brother's bikes', hold up two fingers for two brothers and point to where the apostrophe goes. If they say 'She asked me where did I live', repeat it with a rising voice and then ask 'She asked me where I...?'. Example: child says 'This pen is mine, and that is her.' Teacher says 'that one is...?' and the child says 'hers'.",
            teacherNote: "The same talk three times, shorter each time, is 4-3-2 scaled for ten-year-olds. The new partner keeps the repetition real. The book talk uses the possessives the papers test and the reported question of the stretch lesson, so the grammar is spoken before it is written. The possessive 's and the plural -s sound the same, so ask 'whose?' to check what the child meant.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["This book is ___.", "The best part is ___ because ___."] },
              { level: "Core", task: "Say four or five sentences without the board." },
              { level: "Stretch", task: "Add a reported question: 'My partner asked me if I wanted to read it.'" },
            ],
          },
        },
        {
          after: "Exam practice: possessives",
          slide: {
            kind: "writing",
            title: "Fix it: whose is it?",
            routine: "fix it",
            mode: "pairs",
            minutes: 4,
            steps: [
              "Each sentence has one mistake: an apostrophe, its / it's, mine / hers or a reported question.",
              "Find it, say what is wrong, and write the sentence the right way.",
              "Read it aloud together.",
              "Plan, write, check: write a three-sentence book review with one possessive ('s or s') and one reported question ('My partner asked me why ...'). Check it with the checklist.",
            ],
            items: [
              { q: "The dog wagged it's tail.", answer: "The dog wagged its tail." },
              { q: "This pen is her.", answer: "This pen is hers." },
              { q: "My two brother's bikes are new.", answer: "My two brothers' bikes are new." },
              { q: "The childrens experiment was fun.", answer: "The children's experiment was fun." },
              { q: "She asked me where did I live.", answer: "She asked me where I lived." },
            ],
            frames: ["The ___'s ___.", "The ___s' ___.", "She asked me where I ___."],
            checklist: ["One owner: 's. Many owners: s'", "its has no apostrophe for 'belonging'", "A reported question has statement order, no 'did'"],
            sayIt: "Read your five fixed sentences to your partner, then say two without looking.",
            teacherNote: "Keep the correction focused: the three points on the checklist cover all five items, so do not add more. Do item 1 together and say why.",
            tiers: [
              { level: "Support", task: "Fix items 1, 2 and 3 with the frames, then write one book sentence." },
              { level: "Core", task: "Fix all five, then write the three-sentence review." },
              { level: "Stretch", task: "Write the review, then add two wrong sentences for your partner to fix." },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 8
    "rh-l3-u5-l8": {
      objectives: ["I can ask and answer 'Have you ever ...?' and say what I have already, just or never done, fast."],
      trim: {
        "Transfer: test our big idea": 10,
        "Video case: matter is everywhere": 4,
        "Mock review: explain the answers": 4,
      },
      add: [
        { after: "Present perfect with ever, never, already, yet, just", slide: drill8 },
        {
          after: "Mock review: explain the answers",
          slide: {
            kind: "fluency",
            title: "Have you ever ...? Ask and tell (3 partners)",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Have you ever seen snow?",
              "No, I haven't. I have never seen snow.",
              "I have already finished my homework.",
              "The ice hasn't melted yet.",
              "I have just washed my hands.",
            ],
            recycle: [
              "If you heat ice, it melts.",
              "The bones were studied by scientists.",
              "A cactus is a plant which stores water in its stem.",
              "First, my neighbor needed help with her heavy bags.",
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
              text: "No, I haven't. I have never seen snow. I have already finished my homework. The ice hasn't melted yet. I have just washed my hands.",
            },
            prompts: ["Have you ever ___?", "Has it ___ yet?"],
            feedback:
              how +
              "For this unit's grammar: if a child says 'I have ever seen it', point to 'never' on the board and pause: 'I have n...?'. If they say 'I have seen snow last year', hold up a finger for the finished time and say 'Last year, I...?' so they say 'saw'. If they say 'Have you finished already?', point to where 'already' goes. Example: child says 'The rice hasn't cook yet.' Teacher says 'hasn't cook...?' and the child says 'cooked'.",
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a question chain; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Answer with the frames and pass the question on.", frames: ["Yes, I have. / No, I haven't.", "I have never ___."] },
              { level: "Core", task: "Ask and answer without looking at the board." },
              { level: "Stretch", task: "Add a past simple detail: 'Yes, I have. I saw snow in Sa Pa last winter.'" },
            ],
          },
        },
        {
          after: "Exam practice: ever, already, yet",
          slide: {
            kind: "writing",
            title: "Things I have and haven't done: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details and the closing question. Circle never, already, just and yet.",
              "Plan: fill the four boxes with a few words each, not whole sentences.",
              "Write: turn your notes into one paragraph of six or seven sentences. Use never, already, just and yet once each.",
              "Check: tick the checklist. Swap with a partner: they answer your closing question aloud.",
              "Teacher: while they write, look only at have / has and the past participle. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: Things I have and haven't done",
              text: "I am quite an adventurous child, but there are still things I have never done. I have never seen snow, and I have never flown in a plane. However, I have already done some exciting things this year. For example, I have climbed a mountain with my uncle, and I have just finished my first science project. I haven't visited Sa Pa yet, but my cousin has promised to take me there. Have you ever dreamed of a trip like that?",
            },
            organiser: [
              { label: "Topic sentence", prompt: "Say who you are and that there are things you have never done." },
              { label: "Detail 1: never", prompt: "What have you never done? Give two things." },
              { label: "Detail 2: already, just", prompt: "What have you already done? What have you just done?" },
              { label: "Closing: yet", prompt: "What haven't you done yet? End with a 'Have you ever ...?' question." },
            ],
            frames: ["I am ___, but there are things I have never ___.", "I have never ___, and I have never ___.", "I have already ___. I have just ___.", "I haven't ___ yet. Have you ever ___?"],
            checklist: [
              "have / has matches the person",
              "A past participle after have or has (seen, flown, climbed)",
              "never, already and just sit before the main verb; yet goes at the end",
              "A finished time uses the past simple, not have",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, and answer your partner's question.",
            teacherNote: "Plan, write, check: the boxes take words, not sentences. Mark only two targets (have / has and the past participle) with a dot on the line; the child finds and fixes the mistake. Read the model aloud twice so children still hear the grammar in a text before they write. The paragraph is also a script for the recorded interview. The mock test leaves little time, so keep it to eight minutes.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["I have never ___.", "I have already ___."] },
              { level: "Core", task: "Write the whole paragraph: six or seven sentences, about 80 words." },
              { level: "Stretch", task: "Write about 100 words and add one past simple detail with a finished time: 'I saw the sea last summer.'" },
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
              { word: "harvest", from: "Unit 4" },
              { word: "agriculture / farmer", from: "Unit 4" },
              { word: "seed", from: "Unit 3" },
              { word: "blossom", from: "Unit 3" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: What causes matter to change?",
            prompt: "Talk for one minute about the Big Question: What causes matter to change? Say what you learned in Unit 5, give an example, and say what you think.",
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
                  "In this unit, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Unit 5.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: [
              "solid / liquid",
              "melt / freeze",
              "temperature",
              "thermometer",
              "form",
              "alter",
              "occur",
              "state",
            ],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Have you ever ...? My interview",
        prompt: "Interview a grown-up or a toy about things they have or haven't done, then tell us one thing you have never done and one thing you have already done today.",
        length: "60-90 seconds",
        steps: [
          "Plan three 'Have you ever ...?' questions and one thing you have never done.",
          "Say your interview three times, a little faster each time.",
          "Record it once. Say 'I have never ...' and 'I have already ...' clearly.",
          "Watch it back and tick one thing you did well.",
        ],
        maxSeconds: 180,
        kidSummary: "Ask 'Have you ever ...?', answer with 'I have never ...' and 'I have already ...', and keep talking without long stops.",
        words: ["ever", "never", "already", "yet", "just", "experience"],
        grammar: ["Have you ever + past participle?", "I have never / already / just + past participle", "hasn't ... yet"],
        rubric: [
          { label: "Present perfect", description: "Uses ever, never, already, yet or just with have / has and a past participle in at least three sentences.", weight: 3 },
          { label: "Questions and answers", description: "Asks 'Have you ever ...?' and gives a short answer: 'Yes, I have.' / 'No, I haven't.'", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops, in whole sentences.", weight: 3 },
          { label: "Clear endings", description: "The final -ed and the has / have sounds can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["Have you ever ___?", "I have never ___."], tips: ["Ask two questions and answer both."] },
          { level: "Core", who: "Most children", frames: ["Have you ever ___? Yes, I have. / No, I haven't.", "I have already ___. I haven't ___ yet."], tips: ["Say one thing you have already done today."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["I have never ___, but I saw ___ last ___.", "Has ___ ___ yet?"], tips: ["Add one past simple detail with a finished time."] },
        ],
      },
    },
  },
};
