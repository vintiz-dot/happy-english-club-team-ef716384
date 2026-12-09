import type { UnitLab } from "@/lib/lessonDecks/lab";
import type { Slide } from "@/lib/lessonDecks/types";

// Speaking & Writing Lab for Reach Higher Level 3, Unit 3 "Life in the Soil"
// (src/lib/lessonDecks/lab.ts puts it into the decks). Children are 9-10 and preparing
// for the Hanoi grade-6 entrance exam. Every lesson gets one fluency routine (the unit's
// grammar said again and again as whole sentences, with Unit 2's phrases mixed back in)
// and one writing routine (a plan-write-check habit that also practises the exam
// grammar point). Every other lesson ends with a recorded talk for home that repeats the
// class routine. Time comes from the one deck that had room to spare and from small cuts
// in Lesson 7; never from the grammar, the exam practice or the book pages. All text is
// original.

const base =
  "During a round, listen and do not stop the talk. Note two or three grammar mistakes you hear (no names). Between the first and second rounds stop for one minute, write two of them on the board and let the class fix them; children then say the same thing again with the fixed form. For grammar, make the child fix it themselves rather than saying it for them: start the phrase and pause, point to the frame, hold up a finger for the missing word, or repeat the error with a rising voice. For a sound, a quick recast is fine: say it right and the child echoes it. Say every final -s, -ed and -t clearly yourself: children copy what they hear. ";

const grownUp =
  "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự nói, đừng nhắc từng chữ.";

// One grammar drill (ages 9-10, working at B1): the lesson's grammar said as whole sentences,
// changed fast by a sign, in chorus, then pairs, then real talk about their own lives.
function drill(o: {
  after: string;
  title: string;
  goal: string;
  chunks: string[];
  recycle: string[];
  prompts: string[];
  real: string;
  slips: string;
  feedback: string;
  note: string;
  support: string[];
  stretch: string;
  stretchFrames: string[];
}): { after: string; slide: Slide } {
  return {
    after: o.after,
    slide: {
      kind: "fluency",
      title: o.title,
      routine: "grammar drill",
      mode: "pairs",
      minutes: 7,
      goal: o.goal,
      chunks: o.chunks,
      recycle: o.recycle,
      rounds: [
        { seconds: 60, say: "Chorus: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = join with because / although / so / when / unless, T = change the time or tense, or say it another way with the same meaning, P = change the person). The class says the new sentence together." },
        { seconds: 90, say: "Pairs: A holds up a sign card and says a sentence, B changes it. Swap at the clap. Use two signs together when you can: X + or T P." },
        { seconds: 90, say: o.real },
      ],
      steps: [
        "Listen to the sentence. Look at the sign. Change the sentence and say the WHOLE new sentence, with every ending (-s, -ed, -est) said clearly.",
        `Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names, often ${o.slips}), fix them together, then go on.`,
        "In round 2 swap roles at the clap: the person with the card checks that the new sentence is right.",
        "In round 3 the drill becomes real talk: give your own opinion or experience, and remember one thing your partner said to tell the class.",
      ],
      prompts: o.prompts,
      feedback: o.feedback,
      teacherNote:
        o.note +
        " A drill only helps when the last step is real: round 3 has the children talk about their own lives and opinions, so the form is used for meaning. Keep it brisk; a drill that drags loses its point. Mark nothing in writing: this is about speed and accuracy in speech. The T sign is also the exam's 'rewrite the sentence so that it means the same' task, so the children practise that format by ear.",
      tiers: [
        { level: "Support", task: "Use only the ? and X signs with the frames on the board, and say the new sentence once.", frames: o.support },
        { level: "Core", task: "Change every sentence, with the + sign and a reason, and change the person too." },
        { level: "Stretch", task: o.stretch, frames: o.stretchFrames },
      ],
    },
  };
}

const d1 = drill({
  after: "Prepositions of place",
  title: "Grammar drill: where is it? Ask it, say no",
  goal: "Change a sentence about where things are, fast and correct, with the right small word.",
  chunks: [
    "The seeds are in the soil, and the sprouts are above it.",
    "The pot is on the windowsill, next to the fish tank.",
    "The lotus grows in the pond, among the reeds.",
    "The school is opposite the flower market.",
    "The path runs between the pond and the vegetable beds.",
    "My bike is behind the gate, in front of the shop.",
  ],
  recycle: ["If it doesn't rain, the plants will die.", "A frog lives in the pond."],
  prompts: ["(picture: a garden)", "(picture: a street)", "(picture: a classroom)", "(picture: a pond)", "(picture: a kitchen)"],
  real: "Real talk: tell your partner where three things are in your own room or on your street. Say one thing you like because of where it is. Your partner draws it quickly and checks.",
  slips: "'on my pocket', 'at Hanoi', 'between the oak' with one thing, and a missing -s on seeds",
  feedback:
    "Prompt, do not tell: for 'The keys are on my pocket' hold up one finger and say 'The keys are ... my pocket?' and let the child choose in or on. For 'between the pond' say 'between the pond and ...?' and wait. For 'I live at Hanoi' repeat it with a rising voice. A missing -s on seeds or reeds gets a tap on the wrist. For a sound, a quick recast: say it right and the child echoes it. In round 3 do not correct every slip: note the two that matter and use them in the one-minute fix next lesson.",
  note:
    "Vietnamese uses one word ('ở', 'trong', 'trên') for several English place words, so in / on / at is the commonest slip. The ? and X signs give 'Where is the pot?' and 'The pot isn't on the table'; T makes it a past sentence ('The pot was on the windowsill'); P changes who owns it.",
  support: ["The ___ is in / on / next to the ___.", "Where is the ___? It's ___ the ___."],
  stretch: "Say it another way with the same meaning: 'The school is opposite the market' becomes 'The market is opposite the school'. Then add a reason with because.",
  stretchFrames: ["The ___ is opposite the ___, so ___.", "___, because it is next to ___."],
});

const d2 = drill({
  after: "Articles: a, an, the, or nothing",
  title: "Grammar drill: a, an, the, ask it, say no",
  goal: "Choose a, an, the or nothing without thinking, in whole sentences, fast.",
  chunks: [
    "A farmer planted a seed, and the seed grew into an enormous sunflower.",
    "It took an hour to plant a hundred trees.",
    "The Mekong is the longest river in Southeast Asia.",
    "Seeds need water, light and warm soil.",
    "She has a cactus and an orchid, and the cactus is easy to look after.",
    "He goes to a university in the city.",
  ],
  recycle: ["The seeds are in the soil, and the sprouts are above it.", "The pot is on the windowsill, next to the fish tank."],
  prompts: ["(picture: a farm)", "(picture: a market)", "(picture: a river)", "(picture: a school)", "(picture: a kitchen)"],
  real: "Real talk: tell your partner about a pet, a plant or a place you know. First say 'I have a ...', then talk about 'the ...' you just mentioned, and say why you like it.",
  slips: "'a hour', 'an university', 'The plants need the water', and no article at all",
  feedback:
    "Prompt, do not tell: for 'a hour' say 'a ... or an ... hour?' and let the child listen for the sound. For 'an university' say it back with a rising voice and hold up the sound card (you-). For 'The plants need the water' repeat with the article missing and a pause: 'Plants need ... water?' Say every article clearly and short yourself: children copy what they hear. For a sound, a quick recast is fine. In round 3 note two slips and keep them for the one-minute fix next lesson.",
  note:
    "Vietnamese has no articles, so the whole choice is new: a for a first mention, the for the one we know, nothing for plurals and uncountable nouns in general. The sound rule (an hour, a university) is about the first SOUND, not the letter. The ? sign gives 'Is there a seed?'; X gives 'There isn't a seed'; + joins two sentences so that the second one needs 'the'.",
  support: ["I have a ___. The ___ is ___.", "It's an ___ / a ___."],
  stretch: "Join two sentences and choose the article: 'There is a bird in the tree. The bird is singing' becomes 'There is a bird in the tree which is singing'. Say it another way with the same meaning.",
  stretchFrames: ["There is a ___ which ___.", "___ is the ___ in ___."],
});

const d3 = drill({
  after: "Prepositions of time",
  title: "Grammar drill: when? Ask it, say no",
  goal: "Choose at, on, in, for, during, until or by in a whole sentence, fast and correct.",
  chunks: [
    "The seeds sprouted on Tuesday, at about seven in the morning.",
    "We waited for three weeks until the first blossom opened.",
    "The flowers open in May, and they last until the end of June.",
    "Farmers plant rice in spring and harvest it in autumn.",
    "Hand in your diary by Friday.",
    "We water the plants every day during the holiday.",
  ],
  recycle: ["A farmer planted a seed, and the seed grew into an enormous sunflower.", "The school is opposite the flower market."],
  prompts: ["(card: Monday)", "(card: May)", "(card: 6:30)", "(card: three weeks)", "(card: the holiday)"],
  real: "Real talk: tell your partner when you do three things in your week: a day, a time and a month. Say one thing you do for a long time, and one thing you have to finish by a day.",
  slips: "'in Monday', 'on next week', 'during three weeks', and 'until' for 'by'",
  feedback:
    "Prompt, do not tell: for 'in Monday' hold up a finger and say '... Monday: in or on?' and let the child pick. For 'during three weeks' say 'for three weeks? or during ...?' with a pause. For 'by' and 'until' draw the line on the board: a line with a dot means by, a long line means until. For 'on next week' repeat with a rising voice. For a sound, a quick recast is fine. Say every small word clearly yourself.",
  note:
    "In Vietnamese a single word ('vào') covers every time word, so at / on / in is learned by size: at is the smallest (a clock time), on is a day, in is a long period. The T sign here includes the exam's 'say it another way': 'Don't hand it in after Friday' becomes 'Hand it in by Friday'. The ? and X signs give 'When did the seeds sprout?' and 'The seeds didn't sprout on Tuesday'.",
  support: ["I ___ at / on / in ___.", "It lasts for ___ until ___."],
  stretch: "Say it another way with the same meaning: 'Don't hand it in after Friday' becomes 'Hand it in by Friday'. Then give one reason with because.",
  stretchFrames: ["Hand it in by ___.", "It lasts for ___, until ___."],
});

const d4 = drill({
  after: "Plural nouns",
  title: "Grammar drill: plurals, ask it, say no",
  goal: "Say regular and special plurals correctly inside whole sentences, with every ending clear.",
  chunks: [
    "The leaves on the bushes turned red in autumn.",
    "The children planted tomatoes and sweet peppers in boxes.",
    "Many cities now have rooftop gardens.",
    "Two sheep and three geese are eating the grass.",
    "My little brother has lost two teeth this month.",
    "These berries grow on bushes, and those mice live under them.",
    "There are two boxes of tomatoes and three bags of rice.",
  ],
  recycle: ["We waited for three weeks until the first blossom opened.", "The seeds sprouted on Tuesday, at about seven in the morning."],
  prompts: ["(card: one leaf)", "(card: a child)", "(card: a tomato)", "(card: a sheep)", "(card: a city)"],
  real: "Real talk: tell your partner what you saw or bought at a market or in a garden. Say how many of each, and which one you liked the most because of its colour or taste.",
  slips: "'leafs', 'childrens', 'two informations', and a missing -es on boxes or tomatoes",
  feedback:
    "Prompt, do not tell: for 'leafs' say 'one leaf, two ...?' and wait; for 'childrens' hold up a finger and say 'child, ... ?'. For a missing -es on boxes, tap your wrist and say 'boxes' slowly, with the extra sound. For 'two informations' say 'two pieces of ...?'. For a sound, a quick recast is fine: say 'leaves' right and the child echoes it. Say every -s and -es clearly yourself.",
  note:
    "Vietnamese has no plural ending, so the -s is the first thing to drop in fast speech. The -ies and -ves forms and the special plurals (children, teeth, feet, mice) are the ones the exam's sound-spot and spelling items check. The T sign changes one into many: 'A child picked a berry' becomes 'The children picked berries'. The P sign changes 'my' into 'our' or 'their'.",
  support: ["One ___, two ___.", "The ___ are in the ___."],
  stretch: "Change a whole sentence from one to many, and say it another way with the same meaning: 'A child picked a berry from the bush' becomes 'Some children picked berries from the bushes.'",
  stretchFrames: ["Some ___ picked ___ from the ___.", "There are ___, so ___."],
});

const d5 = drill({
  after: "Defining relative clauses",
  title: "Grammar drill: who, which, where, join it",
  goal: "Join two sentences into one with who, which or where, in a smooth whole sentence.",
  chunks: [
    "A botanist is a scientist who studies plants.",
    "My neighbour has a plant which closes its leaves when you touch it.",
    "Cà Mau has mangrove forests where crabs and birds live.",
    "The okapi is an animal whose stripes help it hide.",
    "I like a teacher who explains things slowly.",
    "This is the park that we visit every Sunday.",
  ],
  recycle: ["The leaves on the bushes turned red in autumn.", "Farmers plant rice in spring and harvest it in autumn."],
  prompts: ["(picture: a scientist)", "(picture: a plant)", "(picture: a forest)", "(picture: a teacher)", "(picture: a park)"],
  real: "Real talk: describe a person you like, a thing you use every day and a place you love, each in ONE sentence with who, which or where. Your partner guesses what or who it is.",
  slips: "'a man which grows rice', 'a plant which it climbs', 'a park where has many trees'",
  feedback:
    "Prompt, do not tell: for 'a man which grows rice' say 'a man ... grows rice? a person: who or which?' and let the child fix it. For 'a plant which it climbs' repeat it with a rising voice and cross out the extra 'it' with a finger. For 'a park where has many trees' say 'a park ... has many trees?' and wait. For a sound, a quick recast is fine. In round 3 do not correct every slip: note two for the one-minute fix next lesson.",
  note:
    "The + sign here is the whole point: two short sentences become one with who / which / where, the exam's combine-the-sentences task. The T sign says it another way with the same meaning ('The park is where we play' becomes 'We play in the park'). Vietnamese puts 'mà / nơi' between the clauses and often keeps the pronoun, which gives 'a plant which it climbs'.",
  support: ["It's a person who ___.", "It's a thing which ___.", "It's a place where ___."],
  stretch: "Join three sentences into one, with who and where: 'This is my aunt. She grows herbs. She lives in a village. Herbs grow there well' becomes 'My aunt, who grows herbs, lives in a village where herbs grow well.'",
  stretchFrames: ["My ___, who ___, lives in ___ where ___.", "It's a ___ which ___, so ___."],
});

const d6 = drill({
  after: "The present passive",
  title: "Grammar drill: the passive, ask it, say no",
  goal: "Say what is done with is / are and a past participle, in whole sentences, fast and correct.",
  chunks: [
    "The forest is protected by law.",
    "Many medicines are made from rainforest plants.",
    "Our school garden is watered every morning.",
    "Hunting is not allowed in the reserve.",
    "Is coffee grown in Đắk Lắk? Yes, it is.",
    "Rice is planted by hand in many villages, and it is harvested in summer.",
  ],
  recycle: ["A botanist is a scientist who studies plants.", "Cà Mau has mangrove forests where crabs and birds live."],
  prompts: ["(picture: a forest)", "(picture: a garden)", "(picture: a factory)", "(picture: a market)", "(picture: a rice field)"],
  real: "Real talk: tell your partner how three things at your home or school are looked after: what is done, when, and by whom. Say one rule that is not allowed there, and why.",
  slips: "'The forest is protect', 'Coffee grown in Đắk Lắk', 'Trees is cut down'",
  feedback:
    "Prompt, do not tell: for 'The forest is protect' say 'The forest is protect ... ?' and tap your wrist for the -ed. For 'Coffee grown in Đắk Lắk' say 'Coffee ... grown?' and hold up a finger for is. For 'Trees is cut down' repeat it with a rising voice and hold up two fingers for are. For a sound, a quick recast is fine. In round 3 note the two slips that matter for the one-minute fix next lesson.",
  note:
    "Vietnamese marks the passive with 'được / bị', not with a form of be, so is / are is the word that goes missing. The T sign is the exam's active-to-passive task: 'People protect the forest' becomes 'The forest is protected by people', and back again. The ? and X signs give 'Is the forest protected?' and 'The forest isn't protected'.",
  support: ["The ___ is / are ___ (by ___).", "Is / Are the ___ ___?"],
  stretch: "Say it another way with the same meaning, both ways: 'People cut down the trees' and 'The trees are cut down'. Then join two with who or which: 'It is a forest which is protected by law.'",
  stretchFrames: ["It's a ___ which is ___ by ___.", "___ is not allowed because ___."],
});

const d7 = drill({
  after: "Count and noncount nouns",
  title: "Grammar drill: how much, how many, ask it",
  goal: "Choose much, many, a few, a little and a lot of, in whole sentences, fast and correct.",
  chunks: [
    "There isn't much sunlight under the tall trees, so only a few small plants grow there.",
    "We need some soil, two pots and a few seeds.",
    "How much water does a cactus need? Not much.",
    "How many seeds are in the packet? About twenty.",
    "There is a lot of rice in the shop, and there are a lot of mangoes too.",
    "We bought three bags of rice and two bottles of water.",
  ],
  recycle: ["Coffee is grown in Đắk Lắk.", "The children planted tomatoes and sweet peppers in boxes."],
  prompts: ["(card: water)", "(card: seeds)", "(card: rice)", "(card: pots)", "(card: sunlight)"],
  real: "Real talk: tell your partner what is in your fridge, your bag and your garden or balcony. Say what there is a lot of, what there is not much of, and what you need to buy.",
  slips: "'three rices', 'many sunlight', 'two foots', 'much seeds'",
  feedback:
    "Prompt, do not tell: for 'three rices' say 'three ... of rice?' and let the child add bags or bowls. For 'many sunlight' hold up a finger and say 'can you count sunlight? much or many?'. For 'much seeds' say 'seeds: one, two ... much or many?'. For a sound, a quick recast is fine. In round 3 note two slips for the one-minute fix next lesson.",
  note:
    "Vietnamese counts uncountable things with classifiers (một bát cơm), and English count versus noncount is the new split. Keep two lists on the board (seeds, pots, leaves / water, soil, sunlight, rice) for Support children. The T sign is the exam's 'say it another way': 'There aren't many seeds' becomes 'There are only a few seeds'. The ? sign gives 'How much?' or 'How many?'.",
  support: ["How much ___? A little. / Not much.", "How many ___? A few. / A lot."],
  stretch: "Say it another way with the same meaning: 'There aren't many seeds' becomes 'There are only a few seeds'. Then add a reason with so.",
  stretchFrames: ["There isn't much ___, so ___.", "There are only a few ___, so ___."],
});

const d8 = drill({
  after: "Level 4 step: the most ... I have ever seen",
  title: "Grammar drill: the most, the future, I have ever",
  goal: "Say a superlative, a will or going to sentence, and an 'I have ever' sentence, fast and correct.",
  chunks: [
    "The rafflesia has the biggest flower in the world.",
    "I think bamboo is the most useful plant of all.",
    "We're going to plant sunflowers on the balcony next week.",
    "If we protect the forests, our grandchildren will see okapis.",
    "Look at those clouds: it's going to rain.",
    "The rafflesia is the biggest flower I have ever seen.",
    "This is the most delicious fruit I have ever eaten.",
  ],
  recycle: ["Coffee is grown in Đắk Lắk.", "A botanist is a scientist who studies plants.", "There isn't much sunlight under the tall trees."],
  prompts: ["(picture: a tall tree)", "(picture: a big flower)", "(picture: a storm cloud)", "(picture: a fruit)", "(picture: a forest)"],
  real: "Real talk (the Level 4 step): ask your partner 'What is the most amazing plant, animal or place you have ever seen?' Answer with 'It's the most amazing ... I have ever seen' (or a -est word: 'the tallest ... I have ever seen'), and add where and why.",
  slips: "'the most tall', 'the goodest', 'We going to plant', and 'I have ever see'",
  feedback:
    "Prompt, do not tell: for 'the most tall' say 'tall: short word, so the tall...?' and let the child say tallest. For 'the goodest' say 'good, better, ...?'. For 'We going to plant' hold up a finger for the missing are. For 'I have ever see' tap your wrist and say 'have ever ... seen?' for the participle. For a sound, a quick recast is fine. In round 3 do not correct every slip: note the two that matter and keep them for the unit review.",
  note:
    "Rounds 1 and 2 drill this lesson's grammar (superlatives, will, going to); round 3 and the Stretch tier use the Level 4 step, 'the most amazing ... I have ever seen'. The step is present perfect with ever: it talks about all of life up to now, so no finished-time word (not 'yesterday', not 'last year'). The T sign swaps going to and will, and also sets the exam's 'say it another way': 'No other flower is bigger' becomes 'It is the biggest flower'.",
  support: ["It's the most ___ ___ I have ever seen.", "It's the tallest ___ I have ever seen."],
  stretch: "Say it another way with the same meaning, then add the step: 'No other flower is bigger than this one' becomes 'This is the biggest flower', and then 'This is the biggest flower I have ever seen'. Ask your partner a question with 'Have you ever ...?' and answer in a whole sentence.",
  stretchFrames: ["Have you ever ___?", "It's the most ___ ___ I have ever ___."],
});

const levelStep: { after: string; slide: Slide } = {
  after: "The most amazing: superlatives; will and going to",
  slide: {
    kind: "grammar",
    title: "Level 4 step: the most ... I have ever seen",
    hook: "One sentence can say: out of everything in my whole life up to now, this is the best, the biggest or the strangest.",
    form: [
      { label: "Pattern", pattern: "the + superlative + noun + I have ever + past participle" },
      { label: "Short adjective", pattern: "the tallest tree I have ever seen · the biggest flower I have ever seen" },
      { label: "Long adjective", pattern: "the most amazing insect I have ever seen · the most delicious fruit I have ever eaten" },
      { label: "Question and answer", pattern: "Have you ever ___? Yes, I have. / No, I haven't. / Never." },
      { label: "Past participles to know", pattern: "see → seen · eat → eaten · meet → met · read → read · hear → heard · be → been · go → gone" },
    ],
    explanation: [
      "Have / has + past participle (the present perfect) talks about your life up to now without saying when. 'Ever' means 'at any time in your life so far'. So 'the most amazing insect I have ever seen' compares this insect with every insect you have met in your whole life, and it is still true today.",
      "We use this pattern to give a strong opinion about our own experience: a tree, a meal, a film, a place. It builds on this unit's superlative ('the biggest flower in the world'): the part 'I have ever seen' says whose experience it is, and it takes the place of 'in the world' when we speak about ourselves.",
      "Do not add a finished time (not 'yesterday', not 'last year', not 'in 2022'): for a finished time we use the past simple, 'I saw the tallest tree last summer'. After 'ever', the second verb is always the past participle, and 'ever' goes between have and the participle.",
    ],
    examples: [
      { text: "The rafflesia is the biggest flower I have ever seen." },
      { text: "This is the most delicious fruit I have ever eaten.", note: "Participle of eat: eaten." },
      { text: "Is this the most amazing insect you have ever seen?", note: "A question: the same pattern, you have ever." },
      { text: "That was the worst storm we have ever had in our village.", note: "Irregular superlative: bad, worse, the worst." },
      { text: "She is the best gardener I have ever met.", note: "Irregular superlative: good, better, the best." },
      { text: "A bamboo forest is the quietest place I have ever visited." },
    ],
    pitfalls: [
      { wrong: "It is the most tall plant I have ever seen.", right: "It is the tallest plant I have ever seen.", why: "A short adjective takes -est, not 'the most'." },
      { wrong: "It is the biggest flower I have ever see.", right: "It is the biggest flower I have ever seen.", why: "After have + ever the verb is the past participle: seen, not see or saw." },
      { wrong: "It is the most amazing plant I ever have seen.", right: "It is the most amazing plant I have ever seen.", why: "Ever goes after have, before the participle." },
    ],
  },
};

export const rhL3U3Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "rh-l3-u3-l1": {
      trim: { "Living or not? A mystery bag": 6, "What makes a plant a plant? (concept formation)": 8 },
      objectives: ["I can say where things are, fast and without stopping: in, on, next to, among."],
      add: [
        d1,
        {
          after: "Exam practice: prepositions",
          slide: {
            kind: "fluency",
            title: "Where is it? Place sprint",
            routine: "chunk sprint",
            mode: "pairs",
            minutes: 6,
            goal: "Say the whole sentence about where things are, fast and smooth, with no stops.",
            chunks: [
              "The seeds are in the soil.",
              "The sprout is above the soil.",
              "The pot is on the windowsill, next to the fish tank.",
              "The lotus grows in the pond, among the reeds.",
              "Where is the plant? It's behind the door.",
            ],
            recycle: [
              "A frog lives in the pond.",
              "If it doesn't rain, the plants will die.",
              "First, my neighbor needed help with her heavy bags.",
            ],
            rounds: [
              { seconds: 60, say: "Together: the teacher shows a picture of a garden. Say a whole sentence about each thing the teacher points to." },
              { seconds: 60, say: "Pairs: one points to a thing in the picture, the other says where it is. Swap at the clap." },
              { seconds: 60, say: "New partner, faster! How many place sentences can you say before the bell?" },
            ],
            steps: [
              "Look at the garden picture. Say a WHOLE sentence: 'The seeds are in the soil.'",
              "Listen for the clap: swap jobs.",
              "In round 3, count your sentences on your fingers.",
              "Teacher: after round 1, stop for one minute. Write two mistakes you heard on the board (no names), fix them together, then play round 2.",
            ],
            prompts: ["(picture: seeds)", "(picture: a sprout)", "(picture: a pot)", "(picture: a lotus)", "(picture: a cat)"],
            feedback:
              base +
              "Here: children often say 'on the soil' for seeds that are under it, 'at Hanoi' or 'on my pocket'. Point to the picture and say 'The seeds are ... ?' and pause, or hold up a finger and ask 'in or on?' Example: child says 'The pot is in the windowsill'; you say 'The pot is ... the windowsill?' and wait.",
            teacherNote:
              "Whole sentences, not single words: 'The seeds are in the soil' should come out as one smooth piece. Saying the same few frames about many different pictures is what makes the place words automatic. Listen for the in / on / at slips and for the final -s on 'seeds' and 'reeds'. Mix in the Unit 2 phrases every few turns so they stay quick.",
            tiers: [
              { level: "Support", task: "Point to the frame on the board and say it with a friend.", frames: ["The ___ is in / on / next to the ___."] },
              { level: "Core", task: "Say the sentence alone, without looking at the board." },
              { level: "Stretch", task: "Use two places in one sentence: 'The lotus grows in the pond, among the reeds, opposite the gate.'" },
            ],
          },
        },
        {
          after: "4/3/2: my amazing plant",
          slide: {
            kind: "writing",
            title: "A place with plants: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the details with place words and the closing sentence.",
              "Plan: pick a garden, a balcony or a pond you know. Fill the four boxes with a few words each, not sentences.",
              "Write: turn your notes into one paragraph. Use at least four place words: in, on, next to, behind, among, between.",
              "Check: tick the checklist. Swap with a partner: they draw a quick map of your place and tell you if a thing is in the wrong place.",
              "Teacher: while they write, look only at the place words (in, on, at) and the -s on plural nouns. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: My grandmother's garden",
              text: "My grandmother's garden is a peaceful place in the countryside. The lotus pond is in the middle, and a small wooden bridge is above the water. Green leaves float on the pond, among the pink flowers. Next to the pond, there is a bench under a big mango tree. Behind the tree, my grandmother grows vegetables in neat boxes. I love this garden because it is quiet, and I can read there all afternoon.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is the place and where is it? How does it feel?" },
              { label: "Detail 1: in the middle, ...", prompt: "What is the biggest thing there? Where exactly is it?" },
              { label: "Detail 2: next to, behind, among, ...", prompt: "What else is there? Where is it? Use two different place words." },
              { label: "Closing: I love it because ...", prompt: "Say why you like this place." },
            ],
            frames: ["___ is a ___ place in ___.", "The ___ is in / on / next to the ___.", "___ grows among / behind / between ___.", "I love it because ___."],
            checklist: [
              "My first sentence says what the place is and where it is",
              "Every place word fits my picture: in, on, next to, behind, among, between",
              "Not 'at Hanoi' or 'on the pond': in Hanoi, in the pond",
              "The -s on plural nouns is there: seeds, reeds, boxes",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Why plan-write-check: Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. The exam asks for a short paragraph of about 80-100 words on a familiar topic, so name the three parts aloud: topic sentence, details, closing. It grows the earlier expand-a-sentence idea (add a place phrase) into a whole paragraph. Mark only two targets (the in / on / at slip and the plural -s) with a dot on the line; the child finds and fixes the mistake. The paragraph is a good first draft for the plant passport.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["___ is a ___ place in ___.", "The ___ is next to the ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence that compares two places: 'The pond is bigger than the garden, but the garden is more peaceful.'" },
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
              { word: "river", from: "Unit 2" },
              { word: "competition", from: "Unit 2" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "rh-l3-u3-l2": {
      trim: { "Tell the life cycle, story-style": 7, "Life cycle in four objects (thinking map)": 8 },
      objectives: ["I can tell the life of a seed in order, using a, an and the, three times, faster each time."],
      add: [
        d2,
        {
          after: "Exam practice: open cloze (articles)",
          slide: {
            kind: "writing",
            title: "Dictogloss: the sunflower seed",
            routine: "dictogloss",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Rule reminder (one minute): a before a consonant sound, an before a vowel sound, the for the one we know.",
              "Listen to the text twice. The first time, only listen. The second time, write key words.",
              "With your partner, rebuild the text. Use a, an and the.",
              "Compare with the original on the screen. Circle each article you changed.",
            ],
            text: {
              title: "The sunflower seed",
              text: "A farmer planted a seed in the soil. After an hour of rain, the soil was soft, so the seed began to grow. Soon a small sprout came up, and by summer it was an enormous sunflower. Sunflowers need water and light.",
            },
            frames: ["A ___ planted a ___.", "After an ___, the ___ was ___."],
            checklist: [
              "a before a consonant sound, an before a vowel sound (an hour, an enormous flower)",
              "the for the seed or the soil we already know",
              "No article for plants in general: Sunflowers need water.",
            ],
            sayIt: "Read your text to your partner, then tell the story again from the key words, without looking.",
            teacherNote:
              "Dictogloss works because children must listen to whole sentences and rebuild the grammar themselves, after a short rule reminder. Read at natural speed, with the final sounds clear. Vietnamese has no articles, so a/an/the are the commonest slips; accept any rebuild that is correct English, it need not match word for word.",
            tiers: [
              { level: "Support", task: "Use the first two frames and rebuild the first two sentences." },
              { level: "Core", task: "Rebuild the whole text with your partner." },
              { level: "Stretch", task: "Rebuild it, then add one sentence about what happens next, with a / an / the." },
            ],
          },
        },
        {
          after: "Tell the life cycle, story-style",
          slide: {
            kind: "fluency",
            title: "Life cycle retell: faster each time",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Tell the life of a seed three times, to three partners. In each round Partner A tells it, then Partner B. Each round is shorter, smoother and faster.",
            chunks: [
              "A farmer put a seed in the soil.",
              "The rain fell, so the seed drank the water.",
              "A small sprout came up, and the sprout became an enormous sunflower.",
              "In the end, the flower made new seeds, and the cycle began again.",
            ],
            recycle: [
              "There used to be many wolves, but now there are fewer.",
              "If there are no bees, many flowers won't make seeds.",
              "Then she smiled and said thank you.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A tells the whole life cycle, then Partner B. Use the four picture cards. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A tells the same story, then Partner B, in less time. Then change partners." },
              { seconds: 45, say: "Round 3: new partner. Partner A, then Partner B. Fast and smooth! Thumbs up if you did not stop." },
            ],
            steps: [
              "Put the four cards in order: seed, sprout, plant, new seeds.",
              "The listener's job: count how many times you say a, an or the.",
              "Teacher: after round 1, stop for one minute. Write two mistakes you heard on the board (no names), fix them together, then go on with round 2.",
              "Each round has two turns: Partner A tells the story for 75, 60 or 45 seconds, then Partner B tells it. When both have told it, find a new partner.",
            ],
            model: {
              title: "Example talk",
              text: "A farmer put a seed in the soil. The rain fell, so the seed drank the water. A small sprout came up, and the sprout became an enormous sunflower. In the end, the flower made new seeds, and the cycle began again.",
            },
            prompts: ["(card: a seed in the soil)", "(card: a sprout)", "(card: a sunflower)", "(card: new seeds)"],
            feedback:
              base +
              "Here: listen for a missing article ('Farmer put seed in soil'), 'a hour' and 'an university'. Hold up a finger at the gap and say 'A farmer put ... seed?' and pause; point to the frame for the, 'the sprout we already know'. Example: child says 'The seed drink the water'; you say 'The seed ... the water?' with a finger up for the -ed, then the child repeats.",
            teacherNote:
              "The same story three times on purpose: the second and third tellings free the children from searching for words, so they can speak faster. The one-minute fix between round 1 and 2 is what makes the repeat improve accuracy too, not only speed. Listen for articles and for the final -ed ('planted', 'began' not 'begin').",
            tiers: [
              { level: "Support", task: "Point to each card and say one sentence for it.", frames: ["A ___ put a ___ in the ___.", "The ___ came up."] },
              { level: "Core", task: "Tell all four parts without the frames." },
              { level: "Stretch", task: "Add why: 'The seed began to grow because the soil was warm and wet.'" },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My seed tells its story",
        prompt: "Take a seed from the kitchen (a bean, a pip or a rice grain). Tell its life story in order: what happened to it, and what it became.",
        length: "60-120 seconds",
        steps: [
          "Look at your four life-cycle cards from class, or draw four small pictures.",
          "Say the seed's story three times to a grown-up or a toy. Each time a little faster, like in class.",
          "Fix any a / an / the that did not sound right.",
          "Record it once. Watch it back; if you stopped for a long time, record one more time and send the better one.",
          grownUp,
        ],
        maxSeconds: 180,
        kidSummary: "Tell the seed's life in order, use a, an and the, and keep going without long stops.",
        words: ["seed", "soil", "sprout", "sunlight", "grow", "cycle"],
        grammar: ["a / an / the", "Plants need water and light."],
        rubric: [
          { label: "Life cycle in order", description: "Tells what happens to the seed in the right order, with joining words (first, then, in the end).", weight: 3 },
          { label: "A, an, the", description: "Uses a, an and the in most places they are needed.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Unit words", description: "Uses words from the unit: seed, soil, sprout, grow, cycle.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["A ___ put a ___ in the ___.", "Then the ___ came up.", "In the end, ___."], tips: ["Point to your cards as you speak."] },
          { level: "Core", who: "Most children", frames: ["Once there was a tiny ___ under the soil.", "The ___ drank the water, so ___.", "In the end, the plant made new ___."], tips: ["Say who or what in every sentence."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["After an hour / a week / a month, ___.", "If the seed had no ___, it would not ___."], tips: ["Add how long it took and what the seed needs."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "rh-l3-u3-l3": {
      trim: { "When does it happen? Seasons in Vietnam": 7, "Think and respond": 7, "Write: my growing diary": 12 },
      objectives: ["I can ask and answer 'When ...?' questions quickly, with at, on, in, for and by."],
      add: [
        d3,
        {
          after: "Exam practice: choose and correct",
          slide: {
            kind: "writing",
            title: "A day in my garden: plan, write, check",
            routine: "paragraph",
            genre: "personal recount",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the time words and the closing sentence.",
              "Plan: pick a day you grew, watered or picked something. Fill the four boxes with a few words each, not sentences.",
              "Write: turn your notes into one paragraph. Use at, on, in, for and by at least once each, with the past tense.",
              "Check: tick the checklist. Swap with a partner: they underline each time phrase and tell you if the small word is right.",
              "Teacher: while they write, look only at the time words (at, on, in, for, by) and the past tense endings. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: Planting day on our balcony",
              text: "In April, my family planted a small vegetable garden on our balcony. On Saturday morning, at about eight o'clock, we bought seeds and pots at the market. In the afternoon, my brother and I filled the pots with soil. We watered them every day during the holiday. For three weeks, I waited, and then the first green sprouts came up on Monday. I wrote the date on every pot by the end of the week. It was a busy, happy time for all of us.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What did you do and when? Use in or on." },
              { label: "Detail 1: at / on, ...", prompt: "What happened first? Give a day and a clock time." },
              { label: "Detail 2: for / during / by, ...", prompt: "What happened next? How long did it take? What was the last day?" },
              { label: "Closing", prompt: "How did you feel? What happened in the end?" },
            ],
            frames: ["In ___, my family ___.", "On ___, at about ___, we ___.", "For ___ weeks, I ___.", "It was a ___ time."],
            checklist: [
              "at for clock times, on for days, in for months and parts of the day",
              "for + how long (for three weeks), during + the holiday, by + the last day",
              "Past tense: planted, watered, waited, came up",
              "A capital letter and a full stop in every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Why plan-write-check: Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. The exam asks for a short paragraph of about 80-100 words on a familiar topic, so name the three parts aloud: topic sentence, details, closing. A recount is the easiest paragraph to plan because time gives the order. It uses the diary-fixing idea (a wrong in / on / at) in the child's own writing. Mark only two targets (the time words and the -ed endings) with a dot on the line; the child finds and fixes the mistake. The paragraph can also be the script for a home talk.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["In ___, my family ___.", "For ___ weeks, I ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence with until: 'We waited until the first leaf opened.'" },
            ],
          },
        },
        {
          after: "When does it happen? Seasons in Vietnam",
          slide: {
            kind: "fluency",
            title: "When? Ask and tell (3 partners)",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "When do you water the plants? I water them in the morning.",
              "What do you do on Sunday? I work in the garden at ten.",
              "How long did you wait? I waited for two weeks.",
              "When is the harvest? It's in autumn.",
              "We must finish by Friday.",
            ],
            recycle: [
              "I have studied English for three years.",
              "Since last year, my plant has grown a lot.",
              "The volunteers are cleaning the beach, and each child has a job.",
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
            prompts: ["(card: 6:30)", "(card: Sunday)", "(card: May)", "(card: three weeks)", "(card: Friday, the last day)"],
            feedback:
              base +
              "Here: in / on / at and for / during. When a child says 'in Monday', point to the card and ask 'in ... Monday?' and pause, or hold up a finger and say 'on?' with rising voice. Example: 'I waited during two weeks'; you say 'I waited ... two weeks?' and wait for 'for'.",
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a question chain; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Ask and answer with the frame on the board.", frames: ["When do you ___? I ___ at / on / in ___."] },
              { level: "Core", task: "Ask and answer without looking at the board." },
              { level: "Stretch", task: "Answer with two time phrases: 'I plant rice in June and harvest it in October, for about four months.'" },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "rh-l3-u3-l4": {
      trim: { "Read the haiku: \"Gifts from the Earth\"": 13, "Write: a haiku sequence": 13, "Generalize: what is so amazing about plants?": 12 },
      objectives: ["I can say plural nouns correctly and quickly: leaves, tomatoes, children, berries."],
      add: [
        d4,
        {
          after: "Sound spot: plural endings",
          slide: {
            kind: "writing",
            title: "Write a garden-shop sign",
            routine: "model, then write",
            mode: "solo",
            minutes: 6,
            steps: [
              "Read the model sign with the teacher. Underline every plural noun.",
              "Plan: which three plants or foods does your shop sell? How many of each?",
              "Write your own sign with at least five plural nouns.",
              "Check the plural endings with the checklist.",
            ],
            text: {
              title: "Fresh from the garden today!",
              text: "Fresh from the garden today! We have ten boxes of tomatoes, six bunches of herbs and many sweet berries. The leaves of our lettuce are green and crisp. Children can pick two flowers for free. Come before the sun goes down and take home a little bit of the garden.",
            },
            frames: ["We have ___ boxes of ___.", "The ___ of our ___ are ___.", "Children can ___."],
            checklist: [
              "Plural endings: -s, -es (boxes, tomatoes), -ies (berries), -ves (leaves)",
              "Irregular plurals: children, feet, teeth, mice",
              "A capital letter at the start and a full stop at the end of every sentence",
            ],
            sayIt: "Read your sign to your partner like a shop owner, then say it again without looking.",
            teacherNote:
              "Modelled writing: the children see a good short text, notice its features, then write their own. Vietnamese nouns do not change for number, so the plural ending is a hearing and a spelling habit; three error types only: -s / -es, -ies / -ves, irregular. Read the model aloud with the final sounds clear.",
            tiers: [
              { level: "Support", task: "Copy the model and change the foods and numbers." },
              { level: "Core", task: "Write your own sign with five plural nouns." },
              { level: "Stretch", task: "Add a sentence with an irregular plural: 'Two children and one mouse visited our shop.'" },
            ],
          },
        },
        {
          after: "Generalize: what is so amazing about plants?",
          slide: {
            kind: "fluency",
            title: "Busy garden: tell it again",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 6,
            goal: "Describe the same garden picture two times, to two partners. In each round Partner A describes it, then Partner B. The second time is smoother and has every plural ending.",
            chunks: [
              "We picked ten tomatoes and five berries.",
              "The leaves fell, and the branches were bare.",
              "The children put the seeds in two boxes.",
              "Two mice and three geese ran across the yard.",
              "Many cities have gardens on their roofs.",
            ],
            recycle: [
              "Seeds need water, light and warm soil.",
              "We plant the seeds on Monday and water them in the morning.",
              "Next, she asked me, and I carried them upstairs.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A looks at the busy garden picture and tells everything they can see, then Partner B. The listener counts the plural words. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. The same picture and task: Partner A, then Partner B. Fast, smooth and every plural ending clear." },
            ],
            steps: [
              "Look at the picture for ten seconds. Plan three things to say.",
              "Say full sentences with numbers: 'There are four boxes of tomatoes.'",
              "Teacher: after round 1, stop for one minute. Write two plural mistakes on the board (no names), fix them together, then go on.",
              "Each round has two turns: Partner A talks for 75 or 60 seconds, then Partner B. When both have talked, find a new partner. Same picture, same task.",
            ],
            model: {
              title: "Example talk",
              text: "We picked ten tomatoes and five berries. The leaves fell, and the branches were bare. The children put the seeds in two boxes. Two mice and three geese ran across the yard.",
            },
            prompts: ["(picture: a busy school garden with boxes, leaves, children, berries, tomatoes)"],
            feedback:
              base +
              "Here: 'leafs', 'childrens', 'two tomato', 'three berry'. Hold up fingers for the count and say 'Three ... ?' with a finger on your lips for the missing ending. Example: child says 'The leafs are red'; you say 'The ... are red?' and wait. For the sound: a quick recast of /z/, /s/ and /ɪz/ (boxes) is fine; children echo it.",
            teacherNote:
              "Task repetition: the same task a second and third time lets children use their attention for accuracy, because planning and word-finding are already done. Keep the picture the same on purpose. Listen for the final -s on every count noun and write your two board examples between round 1 and 2.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames and the numbers on the board.", frames: ["There are ___ ___ in the garden.", "The ___ are ___."] },
              { level: "Core", task: "Say five sentences without the board." },
              { level: "Stretch", task: "Add where each plural thing is: 'The boxes of tomatoes are next to the fence.'" },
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
              { word: "competition", from: "Unit 2" },
              { word: "ecosystem", from: "Unit 2" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My market stall of plants",
        prompt: "Pretend you have a market stall. Show or draw what you sell and say how many of each. Describe the leaves, the colors and the smells.",
        length: "60-120 seconds",
        steps: [
          "Draw or collect five things from home or the garden to sell.",
          "Say your stall talk three times to a grown-up or a toy. Each time a little faster, like the busy-garden task.",
          "Check every plural ending: tomatoes, berries, leaves, children.",
          "Record it once. Watch it back; if you stopped for a long time, record one more time and send the better one.",
          grownUp,
        ],
        maxSeconds: 180,
        kidSummary: "Say what you sell and how many, with the right plural endings, and keep going without long stops.",
        words: ["leaves", "tomatoes", "berries", "boxes", "children", "fresh"],
        grammar: ["Plural nouns: -s, -es, -ies, -ves, irregular", "We have ___ boxes of ___."],
        rubric: [
          { label: "What and how many", description: "Names at least four things with numbers.", weight: 2 },
          { label: "Plural endings", description: "Says the plural ending on most nouns: -s, -es, -ies, leaves, children.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Describing words", description: "Adds colors, tastes or smells to the things for sale.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["I sell ___ and ___.", "I have ___ boxes of ___."], tips: ["Hold up each thing as you say it."] },
          { level: "Core", who: "Most children", frames: ["We have ___ boxes of ___ and ___ bunches of ___.", "The leaves are ___.", "Children can ___."], tips: ["Say a number before every plural noun."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Come to my stall, because ___.", "Our ___ are the freshest in the market."], tips: ["Add a reason to buy, and use an irregular plural."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "rh-l3-u3-l5": {
      trim: { "Desert or rainforest? Odd one out": 6, "Thinking map and sound spot": 9, "Write: a book of riddles": 12 },
      objectives: ["I can define a person, a thing and a place in one smooth sentence with who, which and where."],
      add: [
        d5,
        {
          after: "Exam practice: combine with who, which, where",
          slide: {
            kind: "writing",
            title: "Join them: who, which, where",
            routine: "sentence combining",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Read the two short sentences.",
              "Decide: person (who), thing (which) or place (where).",
              "Join them in ONE sentence. Say it first, then write it.",
              "Check: no extra 'it', 'she' or 'they' after the joining word.",
            ],
            items: [
              { q: "I have a cactus. It never needs water.", answer: "I have a cactus which never needs water." },
              { q: "A botanist is a scientist. She studies plants.", answer: "A botanist is a scientist who studies plants." },
              { q: "Cà Mau has mangrove forests. Crabs and birds live in them.", answer: "Cà Mau has mangrove forests where crabs and birds live." },
              { q: "My aunt is a farmer. She grows dragon fruit.", answer: "My aunt is a farmer who grows dragon fruit." },
            ],
            frames: ["A ___ is a person who ___.", "A ___ is a thing which ___.", "A ___ is a place where ___."],
            checklist: [
              "who for a person, which for a thing, where for a place",
              "Only one verb after who / which: no extra 'it' or 'she'",
              "Capital letter and full stop in my joined sentence",
            ],
            sayIt: "Say each joined sentence to your partner without looking at the page.",
            teacherNote:
              "Sentence combining has good research support for improving children's sentences, and it is the exam's 'rewrite the sentence' format. Vietnamese says 'một cái cây mà nó leo' so children keep the extra pronoun; point it out, three error types only: who / which, where, and the extra pronoun. Model item 1 aloud, crossing out 'It'.",
            tiers: [
              { level: "Support", task: "Do items 1 and 2 with the teacher, with the frames on the board." },
              { level: "Core", task: "Do all four items." },
              { level: "Stretch", task: "Write two of your own pairs of short sentences, then join them for a partner to check." },
            ],
          },
        },
        {
          after: "Taboo: define it without the word",
          slide: {
            kind: "fluency",
            title: "Define it 4-3-2",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "Give the same mini-talk to three partners. In each round Partner A talks, then Partner B. Each talk is shorter (75, 60, 45 seconds), smoother and still has every word.",
            chunks: [
              "A gardener is a person who looks after plants.",
              "A cactus is a plant which stores water in its stem.",
              "A pond is a place where frogs and fish live.",
              "A bee is an insect that carries pollen from flower to flower.",
            ],
            recycle: [
              "If people cut the trees, the animals will lose their homes.",
              "We plant the seeds in spring and water them every morning.",
              "Before, she felt tired. Now, she feels glad.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A defines three things: a person, a thing and a place, then Partner B. The listener counts the 'who / which / where'. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A says the same three definitions, then Partner B, in less time. Then change partners." },
              { seconds: 45, say: "Round 3: new partner. Partner A, then Partner B. Fast and smooth! Can you still say all three?" },
            ],
            steps: [
              "Choose three things to define: one person, one thing, one place.",
              "Say each in one sentence: 'A ___ is a person who ___.'",
              "Teacher: after round 1, stop for one minute. Write two mistakes you heard on the board (no names), fix them together, then go on.",
              "In each round Partner A talks, then Partner B. When both have talked, line B moves one step to the left: a new partner.",
            ],
            model: {
              title: "Example talk",
              text: "A gardener is a person who looks after plants. A cactus is a plant which stores water in its stem. A pond is a place where frogs and fish live. A bee is an insect that carries pollen from flower to flower.",
            },
            prompts: ["(a person: farmer, botanist, ranger)", "(a thing: cactus, seed, fern)", "(a place: pond, forest, greenhouse)"],
            feedback:
              base +
              "Here: 'a plant which it climbs', 'a man which grows rice', 'a park where has many trees'. Point to the frame and say 'A plant which ... ?' and pause, with a finger on your lips for the extra 'it'. Example: child says 'a man which grows rice'; you say 'a man ... grows rice?' with rising voice. If who / which / that slips sound strange, a quick recast is fine.",
            teacherNote:
              "Same talk, less time, new listener: Nation's 4/3/2 idea made small for strong ten-year-olds. The new partner keeps the repetition real. Do not add new definitions between rounds; the fluency gain comes from saying the same thing more smoothly. The one-minute fix is what also lifts accuracy. Listen for 'who' with people and for an extra 'it' after 'which'.",
            tiers: [
              { level: "Support", task: "Define two things with the frames on the board.", frames: ["A ___ is a person who ___.", "A ___ is a place where ___."] },
              { level: "Core", task: "Define three things without the board." },
              { level: "Stretch", task: "Add an example: 'A pond is a place where frogs live. For example, the pond in our school.'" },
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
              { word: "river", from: "Unit 2" },
              { word: "competition", from: "Unit 2" },
              { word: "gift", from: "Unit 1" },
              { word: "volunteer", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (2 and 4 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "rh-l3-u3-l6": {
      trim: { "Guided tour: present the reserve": 8, "Read: \"A Protected Place\"": 14, "Think and respond": 6 },
      objectives: ["I can say what is done and who it is done by, fast, with is / are and a past participle."],
      add: [
        d6,
        {
          after: "Exam practice: active to passive",
          slide: {
            kind: "fluency",
            title: "Talk again: Life cycle retell: faster each time",
            repeatOf: { unit: 3, title: "Life cycle retell: faster each time", lesson: 2 },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "You gave this talk in Lesson 2. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this part of the unit.",
            chunks: [
              "A farmer put a seed in the soil.",
              "The rain fell, so the seed drank the water.",
              "A small sprout came up, and the sprout became an enormous sunflower.",
              "In the end, the flower made new seeds, and the cycle began again.",
            ],
            recycle: [
              "Since last year, our garden has grown a lot.",
              "When people change one part of nature, other parts change too.",
            ],
            rounds: [
              {
                seconds: 75,
                say: "Round 1: Partner A tells the whole life cycle, then Partner B. Use the four picture cards. Then change partners.",
              },
              {
                seconds: 60,
                say: "Round 2: new partner. Partner A tells the same story, then Partner B, in less time. Then change partners.",
              },
              {
                seconds: 45,
                say: "Round 3: new partner. Partner A, then Partner B. Fast and smooth! Thumbs up if you did not stop.",
              },
            ],
            steps: [
              "Remember: this is the talk from Lesson 2. Look at the phrases for 30 seconds, then put them away if you can.",
              "Put the four cards in order: seed, sprout, plant, new seeds.",
              "The listener's job: count how many times you say a, an or the.",
              "Each round has two turns: Partner A tells the story for 75, 60 or 45 seconds, then Partner B tells it. When both have told it, find a new partner.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "A farmer put a seed in the soil. The rain fell, so the seed drank the water. A small sprout came up, and the sprout became an enormous sunflower. In the end, the flower made new seeds, and the cycle began again.",
            },
            prompts: [
              "(card: a seed in the soil)",
              "(card: a sprout)",
              "(card: a sunflower)",
              "(card: new seeds)",
            ],
            feedback: "During a round, listen and do not stop the talk. Note two or three grammar mistakes you hear (no names). Between the first and second rounds stop for one minute, write two of them on the board and let the class fix them; children then say the same thing again with the fixed form. For grammar, make the child fix it themselves rather than saying it for them: start the phrase and pause, point to the frame, hold up a finger for the missing word, or repeat the error with a rising voice. For a sound, a quick recast is fine: say it right and the child echoes it. Say every final -s, -ed and -t clearly yourself: children copy what they hear. Here: listen for a missing article ('Farmer put seed in soil'), 'a hour' and 'an university'. Hold up a finger at the gap and say 'A farmer put ... seed?' and pause; point to the frame for the, 'the sprout we already know'. Example: child says 'The seed drink the water'; you say 'The seed ... the water?' with a finger up for the -ed, then the child repeats.",
            teacherNote: "The same talk a few lessons later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). It takes the place of this lesson's sprint; the grammar drill still practises the lesson's grammar. Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp, Jupiter).",
            tiers: [
              {
                level: "Support",
                task: "Point to each card and say one sentence for it.",
                frames: ["A ___ put a ___ in the ___.", "The ___ came up."],
              },
              { level: "Core", task: "Tell all four parts without the frames." },
              { level: "Stretch", task: "Add why: 'The seed began to grow because the soil was warm and wet.'" },
            ],
          },
        },
        {
          after: "Guided tour: present the reserve",
          slide: {
            kind: "writing",
            title: "How a place is looked after: plan, write, check",
            routine: "paragraph",
            genre: "explanation",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the topic sentence, the passive sentences and the closing sentence.",
              "Plan: pick a place you know (a pond, a park, a school yard). Fill the four boxes with a few words each, not sentences.",
              "Write: turn your notes into one paragraph. Use is / are + the past participle in at least four sentences.",
              "Check: tick the checklist. Swap with a partner: they underline each passive and tell you if is or are is right.",
              "Teacher: while they write, look only at is / are before the participle and the -ed endings. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: How our village pond is looked after",
              text: "Our village pond is looked after by everyone who lives near it. The water is cleaned every month, and the banks are cut in summer. Fish are not caught there, and trash is not thrown into the water. New lotus plants are put in the pond each spring by the children. The pond is also used for school science lessons, where students learn about frogs and insects. It is a special place because it is protected by the whole village.",
            },
            organiser: [
              { label: "Topic sentence", prompt: "What is the place? Who looks after it?" },
              { label: "Detail 1: what is done", prompt: "What is done every day, week or month? Use is / are + -ed." },
              { label: "Detail 2: what is NOT done", prompt: "What is not allowed? Use is not / are not + -ed." },
              { label: "Closing: It is special because ...", prompt: "Why does the place matter?" },
            ],
            frames: ["___ is looked after by ___.", "The ___ is / are ___ every ___.", "___ is not / are not ___.", "It is a special place because ___."],
            checklist: [
              "is for one thing, are for more than one",
              "The past participle after is / are: cleaned, cut, caught, thrown",
              "not goes after is / are: Fish are not caught",
              "Not 'The pond cleaned': The pond is cleaned",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Why plan-write-check: Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. The exam asks for a short paragraph of about 80-100 words on a familiar topic, so name the three parts aloud: topic sentence, details, closing. An explanation fits the passive well, because the doer is often not the point. Mark only two targets (the missing is / are and the participle form) with a dot on the line; the child finds and fixes the mistake. The paragraph is a good script for the lesson's home talk, 'How is my place looked after?'.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["___ is looked after by ___.", "The ___ is ___ every ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a sentence with who does it and a reason: 'The ponds are cleaned by volunteers, so the fish stay healthy.'" },
            ],
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "How is my place looked after?",
        prompt: "Choose a place you know: your home garden, a school or a park. Say how it is looked after: what is done, when, and why it matters.",
        length: "60-120 seconds",
        steps: [
          "Choose your place and plan four things that are done there.",
          "Say your talk three times to a grown-up or a toy. Each time a little faster, like the passive sprint.",
          "Check every is / are and the -ed ending: is watered, are protected.",
          "Record it once. Watch it back; if you stopped for a long time, record one more time and send the better one.",
          grownUp,
        ],
        maxSeconds: 180,
        kidSummary: "Say what is done in your place, with is / are and the -ed form, and keep going without long stops.",
        words: ["protected", "watered", "allowed", "reserve", "garden", "care"],
        grammar: ["Present passive: is / are + past participle", "This is a place where ___."],
        rubric: [
          { label: "What is done", description: "Says at least four things that are done in the place.", weight: 2 },
          { label: "Passive form", description: "Uses is / are + the past participle correctly in most sentences.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Why it matters", description: "Gives at least one reason with because or so.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["The ___ is ___ every ___.", "The ___ are ___."], tips: ["Point to each place in your drawing."] },
          { level: "Core", who: "Most children", frames: ["This is a place where ___.", "The ___ is / are ___ because ___.", "___ is not allowed."], tips: ["Say one thing that is NOT allowed."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Many ___ are ___ by ___.", "If we do not ___, the ___ will ___."], tips: ["Say who does it, and what will happen if people stop."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 7
    "rh-l3-u3-l7": {
      objectives: ["I can ask 'How much?' and 'How many?' and answer with a few, a little and a lot of."],
      trim: { "Read: \"Rosie's Reports\" (blog) and compare": 8, "Plan the article (writing project)": 8, "Draft, then edit like an examiner": 20, "Word work: suffixes": 4 },
      add: [
        d7,
        {
          after: "Exam practice: word formation",
          slide: {
            kind: "fluency",
            title: "How much? How many? Ask and tell (3 partners)",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "How many seeds do you have? I have a few.",
              "How much water does a cactus need? Not much.",
              "There is a lot of sunlight on the balcony.",
              "We need two pots and some soil.",
              "There isn't much shade, so only a few plants grow.",
            ],
            recycle: [
              "A cactus is a plant which stores water.",
              "The forest is protected by law.",
              "Then she smiled and said thank you.",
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
              text: "There is a lot of sunlight on the balcony. We need two pots and some soil. There isn't much shade, so only a few plants grow.",
            },
            prompts: ["(card: water)", "(card: seeds)", "(card: sunlight)", "(card: pots)", "(card: rice)"],
            feedback:
              base +
              "Here: 'many sunlight', 'three rices', 'much seeds', 'two informations'. Hold up a finger and ask 'How ... sunlight?' and pause, or point to the board where the two lists are (count / noncount). Example: child says 'How much seeds do you have?'; you say 'How ... seeds?' with rising voice and wait for 'many'.",
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a question chain; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Ask with the frames and the two lists on the board.", frames: ["How many ___ do you have?", "How much ___ do you need?"] },
              { level: "Core", task: "Ask and answer without looking at the board." },
              { level: "Stretch", task: "Answer in a full sentence with a reason: 'Not much, because the shade is too thick.'" },
            ],
          },
        },
        {
          after: "Say it before you write it: 60-second article",
          slide: {
            kind: "writing",
            title: "Fix the plant-shop notes",
            routine: "fix it",
            mode: "pairs",
            minutes: 4,
            steps: [
              "Read each note with your partner. One word is wrong in each.",
              "Find the mistake: much, many, a few, a lot of, or a plural.",
              "Write the note the right way and read it aloud.",
            ],
            items: [
              { q: "We bought three rices at the market.", answer: "We bought three bags of rice." },
              { q: "There are many sunlight in my room.", answer: "There is a lot of sunlight in my room." },
              { q: "She gave me two advices about plants.", answer: "She gave me two pieces of advice about plants." },
              { q: "My little brother lost two tooths.", answer: "My little brother lost two teeth." },
            ],
            checklist: [
              "Noncount nouns (water, rice, sunlight, advice, soil) have no a / an and no -s",
              "many + count, much + noncount, a lot of + both",
              "Irregular plurals: teeth, children, feet",
            ],
            sayIt: "Say all four fixed notes to your partner, fast.",
            teacherNote:
              "Count / noncount mistakes are common in Vietnamese learners' writing: 'informations', 'advices', 'rices'. Keep it to three error types. A short fix before the article draft helps the children check these in their own writing, too.",
            tiers: [
              { level: "Support", task: "Fix items 1 and 2 with the two lists on the board." },
              { level: "Core", task: "Fix all four items." },
              { level: "Stretch", task: "Write a note about your own room with one count and one noncount mistake for a partner to fix." },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 8
    "rh-l3-u3-l8": {
      trim: {
        "Transfer: the Most Amazing Plant award": 11,
        "Mock review: explain the answers": 6,
        "Video case: rainforests around the world": 7,
      },
      objectives: ["I can give a short speech: 'the most ... plant because ...', in three tellings, faster each time."],
      add: [
        levelStep,
        d8,
        {
          after: "Exam practice: superlatives and the future",
          slide: {
            kind: "fluency",
            title: "Award speech 4-3-2",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 9,
            goal: "Give the same award speech to three partners. In each round Partner A speaks, then Partner B. Each speech is shorter (75, 60, 45 seconds), smoother and still has every reason.",
            chunks: [
              "Bamboo is the most useful plant because we build houses and make baskets from it.",
              "A redwood is one of the tallest trees in the world.",
              "If we protect the forests, our grandchildren will see them.",
              "We're going to plant a tree at school next week.",
            ],
            recycle: [
              "A gardener is a person who looks after plants.",
              "Rice is grown in the Mekong Delta.",
              "The volunteers are cleaning the beach, and each child has a job.",
            ],
            rounds: [
              { seconds: 75, say: "Round 1: Partner A gives the award speech: your plant, why it is the most amazing, and one plan. Then Partner B. The listener counts the reasons. Then change partners." },
              { seconds: 60, say: "Round 2: new partner. Partner A gives the same speech, then Partner B, in less time. Then change partners." },
              { seconds: 45, say: "Round 3: new partner. Partner A, then Partner B. Fast and smooth! Keep every reason." },
            ],
            steps: [
              "Choose your plant. Plan three things: why it is the most ___, what will happen if we protect it, what we're going to do.",
              "Say it as a speech, standing up, with your voice up at the end of each idea.",
              "Teacher: after round 1, stop for one minute. Write two mistakes you heard on the board (no names), fix them together, then go on.",
              "In each round Partner A speaks, then Partner B. When both have spoken, line B moves one step to the left: a new partner.",
            ],
            model: {
              title: "Example talk",
              text: "Bamboo is the most useful plant because we build houses and make baskets from it. A redwood is one of the tallest trees in the world. If we protect the forests, our grandchildren will see them. We're going to plant a tree at school next week.",
            },
            prompts: ["(a plant: bamboo, sunflower, lotus, cactus)", "(a reason: useful, tall, fast, beautiful)"],
            feedback:
              base +
              "Here: 'the most tall', 'the goodest', 'We going to plant'. Point to the frame and say 'The ... tallest?' and pause, or hold up a finger at the missing 'am / is / are' in 'going to'. Example: child says 'the most big'; you say 'the ... biggest?' with rising voice and wait. A quick recast is fine for the /t/ at the end of 'protected' and 'tallest'.",
            teacherNote:
              "Same speech, less time, new listener: Nation's 4/3/2 for strong ten-year-olds. This is the end-of-unit transfer: the superlative, will and going to together. The one-minute fix between rounds 1 and 2 is what lifts accuracy. Do not add a new idea between rounds; the gain comes from saying the same speech more smoothly.",
            tiers: [
              { level: "Support", task: "Give two sentences with the frames.", frames: ["___ is the most ___ plant because ___.", "We're going to ___."] },
              { level: "Core", task: "Give three or four sentences without the board." },
              { level: "Stretch", task: "Add a comparison: 'It grows faster than any other plant in my garden.'" },
            ],
          },
        },
        {
          after: "Transfer: the Most Amazing Plant award",
          slide: {
            kind: "writing",
            title: "My most amazing plant: plan, write, check",
            routine: "paragraph",
            genre: "opinion",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the opinion, the reasons, the superlative, will and going to.",
              "Plan: choose your plant. Fill the four boxes with a few words each, not sentences.",
              "Write: turn your notes into one paragraph. Use one superlative, one will and one going to.",
              "Check: tick the checklist. Swap with a partner: they underline each reason and tell you if they agree.",
              "Teacher: while they write, look only at the superlative form (-est or the most) and the be in going to. Put a dot in the margin of a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model paragraph: Why bamboo is the most useful plant",
              text: "I think bamboo is the most useful plant in Vietnam. First, it grows faster than almost every other plant, so farmers can cut it again and again. Second, people build houses, make baskets and even cook rice in it. Bamboo is also one of the strongest plants for its size. If we protect bamboo forests, our grandchildren will still use them. Next month, my class is going to plant ten bamboo shoots at school. That is why bamboo is my favorite.",
            },
            organiser: [
              { label: "Topic sentence: I think ...", prompt: "Which plant is the most amazing? Say your opinion." },
              { label: "Reason 1: First, ...", prompt: "Give one reason. Use the most ___ or ___-est, or faster than." },
              { label: "Reason 2: Second, ...", prompt: "Give a second reason or a use. Use because or so." },
              { label: "Closing: If ..., will ... / going to", prompt: "What will happen if we protect it? What are you going to do?" },
            ],
            frames: ["I think ___ is the most ___ plant.", "First, it ___. Second, ___.", "If we ___, it will ___.", "We're going to ___."],
            checklist: [
              "-est for short adjectives (the tallest), the most + long adjective (the most useful)",
              "will + verb, and am / is / are + going to + verb",
              "At least two reasons: First, ... Second, ... (because or so helps)",
              "A capital letter and a full stop in every sentence",
            ],
            sayIt: "Read your paragraph to your partner. Then tell it again without looking, in one minute.",
            teacherNote: "Why plan-write-check: Plan, write, check: the boxes take words, not sentences, so the time goes into the paragraph itself. The exam asks for a short paragraph of about 80-100 words on a familiar topic, so name the three parts aloud: topic sentence, details, closing. An opinion paragraph is the usual shape of an exam essay. It replaces the shorter award note: the opinion, two reasons and a prediction are the award speech in writing. Mark only two targets (the superlative form and the be in going to) with a dot on the line; the child finds and fixes the mistake. The paragraph can be the script for the lesson's recorded talk.",
            tiers: [
              { level: "Support", task: "Use the four frames: one sentence for each box.", frames: ["I think ___ is the most ___ plant.", "We're going to ___."] },
              { level: "Core", task: "Write the whole paragraph: five or six sentences." },
              { level: "Stretch", task: "Add a counter-argument: 'Some people say ___ is more useful, but I disagree because ___.'" },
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
              { word: "competition", from: "Unit 2" },
              { word: "ecosystem", from: "Unit 2" },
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
            title: "Fluency check: What is so amazing about plants?",
            prompt: "Talk for one minute about the Big Question: What is so amazing about plants? Say what you learned in Unit 3, give an example, and say what you think.",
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
              { label: "Unit words", description: "Uses words from Unit 3.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: ["seed", "sprout", "root", "soil", "blossom", "cycle", "characteristic", "conditions"],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My most amazing plant award",
        prompt: "Choose the most amazing plant you know. Give it an award: say why it is the most amazing, what will happen if we protect it, and what you're going to do.",
        length: "60-120 seconds",
        steps: [
          "Choose your plant and plan three things to say.",
          "Say your award speech three times to a grown-up or a toy. Each time a little faster, like the 4-3-2 in class.",
          "Check your superlative: the tallest, the most useful, the best.",
          "Record it once. Watch it back; if you stopped for a long time, record one more time and send the better one.",
          grownUp,
        ],
        maxSeconds: 180,
        kidSummary: "Say why your plant is the most amazing, use will and going to, and keep going without long stops.",
        words: ["amazing", "useful", "protect", "forests", "grandchildren", "award"],
        grammar: ["the most + adjective / adjective + -est", "will / going to", "the most ... I have ever seen"],
        rubric: [
          { label: "Reasons", description: "Gives at least two reasons why the plant is the most amazing.", weight: 2 },
          { label: "Superlatives and future", description: "Uses a correct superlative and 'will' or 'going to' at least once each.", weight: 3 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Clear endings", description: "The -est, -ed and -s endings can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["___ is the most ___ plant.", "We're going to ___."], tips: ["Hold a picture of your plant."] },
          { level: "Core", who: "Most children", frames: ["___ is the most ___ plant because ___.", "If people ___, it will ___.", "We're going to ___."], tips: ["Say a reason after every because."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["It grows faster than ___.", "In the future, our grandchildren will ___ if we ___."], tips: ["Compare it with another plant, and say what will happen."] },
        ],
      },
    },
  },
};
