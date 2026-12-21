/**
 * Curated conceptual thinking challenge bank for the 10 next-gen language activity games.
 *
 * Each game targets ONE distinct Bloom's higher-order thinking pillar in ELA / ESL:
 *   1. cause_chain       — Cause & Effect Chains (Analyze)
 *   2. perspective_shift — Perspective & Point of View (Evaluate)
 *   3. concept_forge     — Categorization & Concept Sorting (Analyze)
 *   4. argument_court    — Claim, Evidence & Reasoning (Evaluate)
 *   5. metaphor_bridge   — Analogies, Metaphors & Deep Connections (Synthesize)
 *   6. time_architect    — Temporal Logic & Sequence (Analyze)
 *   7. word_alchemy      — Morphology, Roots & Nuance Intensity (Synthesize)
 *   8. dilemma_council   — Consequences, Connectives & Reasoning (Evaluate)
 *   9. story_director    — Narrative Inference & Character Motive (Synthesize)
 *  10. logic_vault       — Deductive Reasoning & Spotting Logical Flaws (Evaluate)
 *
 * Every game has 6 curated prompts (3 concrete prompts for ages 4-9 / bands 0-1, plus
 * 3 deeper conceptual prompts for ages 9-14 / bands 2-3). Zero emoji; zero graphic violence.
 */
import type { Band } from "./levels";

export type ConceptGameId =
  | "cause_chain"
  | "perspective_shift"
  | "concept_forge"
  | "argument_court"
  | "metaphor_bridge"
  | "time_architect"
  | "word_alchemy"
  | "dilemma_council"
  | "story_director"
  | "logic_vault";

export interface ConceptPrompt {
  id: string;
  /** "young" fits bands 0-1; "older" fits bands 2-3; engine falls back smoothly across bands */
  tier: "young" | "older";
  /** Short vivid setup shown above the choices */
  situation: string;
  /** Higher-order conceptual prompt */
  prompt: string;
  /** Three clear choices */
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  /** Concise conceptual explanation read aloud after the move */
  explanation: string;
  /** Spoken sentence starter to prompt oral explanation in class */
  speakFrame: string;
}

export const CONCEPT_PROMPTS: Record<ConceptGameId, readonly ConceptPrompt[]> = {
  cause_chain: [
    {
      id: "cc-y1",
      tier: "young",
      situation: "Heavy rain fell all morning on the playground.",
      prompt: "What happens next because of the rain?",
      options: [
        "The swings and grass get wet and muddy.",
        "The playground sand turns dry and dusty right away.",
        "The slide gets warmer than it is at noon.",
      ],
      correctIndex: 0,
      explanation: "Rain makes outdoor surfaces wet and muddy, which is the direct effect.",
      speakFrame: "Because heavy rain fell, ___.",
    },
    {
      id: "cc-y2",
      tier: "young",
      situation: "Linh forgot to water her classroom bean plant for two weeks.",
      prompt: "Which effect fits this cause?",
      options: [
        "The plant grows twice as fast in dry soil.",
        "Its leaves droop and turn dry.",
        "New flowers open without any water.",
      ],
      correctIndex: 1,
      explanation: "Plants need water to stay firm and green; without water, leaves droop.",
      speakFrame: "Without water, the plant ___.",
    },
    {
      id: "cc-y3",
      tier: "young",
      situation: "The baker turned off the oven too early.",
      prompt: "What is the most likely result?",
      options: [
        "The cake stays soft and uncooked inside.",
        "The crust burns black after the heat is off.",
        "The batter rises twice as high without heat.",
      ],
      correctIndex: 0,
      explanation: "Heat bakes batter into cake; stopping early leaves the middle uncooked.",
      speakFrame: "So the cake ___ because the oven stopped.",
    },
    {
      id: "cc-o1",
      tier: "older",
      situation: "A town cut down every tall shade tree along its main river bank.",
      prompt: "Which long-term chain reaction is most likely?",
      options: [
        "Rain washes soil into the river, making the water muddy.",
        "Tree roots grow back overnight and block the river.",
        "The river water turns clearer because more sunlight hits the bank.",
      ],
      correctIndex: 0,
      explanation: "Tree roots hold soil in place; removing them causes erosion during storms.",
      speakFrame: "Removing tree roots leads to ___ because ___.",
    },
    {
      id: "cc-o2",
      tier: "older",
      situation: "The city opened free bike lanes and shaded walkways near every school.",
      prompt: "Which logical effect follows this change?",
      options: [
        "Morning traffic slows down as more families walk or cycle.",
        "More parents drive cars because the sidewalks have shade.",
        "Fewer students arrive on time because bike lanes are wider.",
      ],
      correctIndex: 0,
      explanation: "Safe bike lanes encourage walking and cycling, reducing car congestion near schools.",
      speakFrame: "As a result of safer lanes, ___.",
    },
    {
      id: "cc-o3",
      tier: "older",
      situation: "A coastal lighthouse ran out of backup battery power during thick fog.",
      prompt: "What immediate consequence must harbour captains face?",
      options: [
        "Ships must slow down and rely on radar and foghorns.",
        "Captains can steer faster because the harbour is dark.",
        "The fog lifts more quickly when the beacon is off.",
      ],
      correctIndex: 0,
      explanation: "Without a visual beacon in fog, captains reduce speed and use sound and radar.",
      speakFrame: "Therefore, captains have to ___.",
    },
  ],

  perspective_shift: [
    {
      id: "ps-y1",
      tier: "young",
      situation: "A sudden rainstorm starts right before afternoon recess.",
      prompt: "How might a thirsty garden frog feel about this rain?",
      options: [
        "Happy, because frogs love cool wet puddles.",
        "Angry, because frogs hate water.",
        "Sleepy, because it is winter snow.",
      ],
      correctIndex: 0,
      explanation: "While kids may miss outdoor play, a frog welcomes cool rain and puddles.",
      speakFrame: "From the frog's point of view, the rain is ___.",
    },
    {
      id: "ps-y2",
      tier: "young",
      situation: "A tiny ant looks up at a dropped apple core on the sidewalk.",
      prompt: "How does the apple look from the ant's viewpoint?",
      options: [
        "Like a giant mountain of sweet food.",
        "Too tiny to see at all.",
        "Smaller than a grain of sand.",
      ],
      correctIndex: 0,
      explanation: "Because an ant is tiny, an apple core looks enormous from its perspective.",
      speakFrame: "To a tiny ant, the apple looks ___.",
    },
    {
      id: "ps-y3",
      tier: "young",
      situation: "You need to ask your school principal to borrow a microphone.",
      prompt: "Which way of speaking fits that listener best?",
      options: [
        "Excuse me, may our class borrow the microphone, please?",
        "Hey! Toss me that mic right now!",
        "Give it over fast, buddy!",
      ],
      correctIndex: 0,
      explanation: "Polite formal language shows respect when speaking with a school leader.",
      speakFrame: "When talking to the principal, we say ___.",
    },
    {
      id: "ps-o1",
      tier: "older",
      situation: "A new late-night street food market opens beside a quiet apartment block.",
      prompt: "Which pair shows two realistic, contrasting viewpoints?",
      options: [
        "Shop owners welcome new customers; residents worry about midnight noise.",
        "Everyone agrees the street is completely silent at midnight.",
        "Nobody cares about either food or sleep.",
      ],
      correctIndex: 0,
      explanation: "The same event can create business benefits for sellers and noise concerns for neighbors.",
      speakFrame: "On one hand ___, whereas on the other hand ___.",
    },
    {
      id: "ps-o2",
      tier: "older",
      situation: "Headline A: 'Bold Explorer Crosses Stormy Strait.' Headline B: 'Reckless Sailor Ignores Storm Warning.'",
      prompt: "How do the two headlines shift the reader's perspective?",
      options: [
        "Word choice ('bold' vs. 'reckless') frames the same action as brave or careless.",
        "They describe two completely different oceans.",
        "Headline B proves there was no storm at all.",
      ],
      correctIndex: 0,
      explanation: "Loaded adjectives like bold and reckless steer how readers judge the exact same event.",
      speakFrame: "The writer changes our view by choosing the word ___.",
    },
    {
      id: "ps-o3",
      tier: "older",
      situation: "A story is told by a shy new student on her first day, rather than by the class captain.",
      prompt: "What detail would the new student notice most strongly?",
      options: [
        "Unfamiliar hallways and wondering where to sit at lunch.",
        "Every classmate's birthday from three years ago.",
        "Exactly how every teacher graded last year's tests.",
      ],
      correctIndex: 0,
      explanation: "First-person perspective filters the world through what that character knows and feels.",
      speakFrame: "Through her eyes, the reader notices ___.",
    },
  ],

  concept_forge: [
    {
      id: "cf-y1",
      tier: "young",
      situation: "Four words sit on the forge table: apple, banana, mango, bicycle.",
      prompt: "Which one does NOT belong in the fruit group, and why?",
      options: [
        "Bicycle, because it is a vehicle, not a fruit you eat.",
        "Mango, because it is yellow.",
        "Apple, because it is round.",
      ],
      correctIndex: 0,
      explanation: "Apple, banana, and mango are fruits; a bicycle belongs to transport.",
      speakFrame: "___ does not belong because the others are ___.",
    },
    {
      id: "cf-y2",
      tier: "young",
      situation: "Four words: whisper, shout, giggle, pillow.",
      prompt: "Which word is the odd concept out?",
      options: [
        "Pillow, because it is an object, not a sound people make.",
        "Whisper, because it is quiet.",
        "Giggle, because it is happy.",
      ],
      correctIndex: 0,
      explanation: "Whisper, shout, and giggle are vocal actions; pillow is a bedroom object.",
      speakFrame: "The odd one out is ___ because ___.",
    },
    {
      id: "cf-y3",
      tier: "young",
      situation: "Group A: rain, snow, wind. Where should 'thunderstorm' go?",
      prompt: "What is the best category label for all four words?",
      options: [
        "Weather",
        "Kitchen tools",
        "Classroom furniture",
      ],
      correctIndex: 0,
      explanation: "Rain, snow, wind, and thunderstorms are all forms of weather.",
      speakFrame: "All four words belong to the ___ category.",
    },
    {
      id: "cf-o1",
      tier: "older",
      situation: "Four concepts: solar panel, wind turbine, hydro dam, coal furnace.",
      prompt: "Which one breaks the conceptual pattern?",
      options: [
        "Coal furnace, because it burns fossil fuel instead of renewable energy.",
        "Wind turbine, because it stands outdoors.",
        "Hydro dam, because it uses water.",
      ],
      correctIndex: 0,
      explanation: "Solar, wind, and hydro are renewable energy sources; coal is a finite fossil fuel.",
      speakFrame: "___ is the exception because the other three ___.",
    },
    {
      id: "cf-o2",
      tier: "older",
      situation: "Four words: thermometer, compass, telescope, novel.",
      prompt: "Which item does not fit the scientific instruments concept?",
      options: [
        "Novel, because it is a work of fiction rather than a measuring or viewing tool.",
        "Compass, because it has no glass lens.",
        "Telescope, because people use it at night.",
      ],
      correctIndex: 0,
      explanation: "Thermometers, compasses, and telescopes gather physical data; a novel tells a story.",
      speakFrame: "A ___ differs conceptually because it ___.",
    },
    {
      id: "cf-o3",
      tier: "older",
      situation: "Four words: generous, stubborn, curious, tallest.",
      prompt: "Which word belongs to a different category of adjectives?",
      options: [
        "Tallest, because it describes physical height, not personality traits.",
        "Curious, because it is positive.",
        "Stubborn, because it has two syllables.",
      ],
      correctIndex: 0,
      explanation: "Generous, stubborn, and curious describe inner character; tallest measures physical height.",
      speakFrame: "The first three describe ___, while ___ describes ___.",
    },
  ],

  argument_court: [
    {
      id: "ac-y1",
      tier: "young",
      situation: "Claim: 'Our dog Lucky walked through the garden.'",
      prompt: "Which clue is the strongest proof?",
      options: [
        "Four muddy paw prints lead right from the gate to the porch.",
        "Lucky likes to chase yellow tennis balls.",
        "The garden has pretty red roses.",
      ],
      correctIndex: 0,
      explanation: "Muddy paw prints directly prove Lucky walked through the garden.",
      speakFrame: "We know this is true because ___.",
    },
    {
      id: "ac-y2",
      tier: "young",
      situation: "Claim: 'It is a windy afternoon outside.'",
      prompt: "Which observation best backs up this claim?",
      options: [
        "The flags are flapping straight out and leaves blow across the yard.",
        "The playground pavement feels warm in the sun.",
        "There are white clouds high up in the sky.",
      ],
      correctIndex: 0,
      explanation: "Flapping flags and blowing leaves are direct visible evidence of wind.",
      speakFrame: "The best proof is ___ because you can see it.",
    },
    {
      id: "ac-y3",
      tier: "young",
      situation: "Claim: 'Reading every day helps students learn new words.'",
      prompt: "Which reason supports the claim best?",
      options: [
        "Storybooks introduce new vocabulary inside clear sentences.",
        "Thicker books look neat on a classroom shelf.",
        "Reading fast lets you finish before anyone else.",
      ],
      correctIndex: 0,
      explanation: "Seeing new words used in story sentences directly builds vocabulary.",
      speakFrame: "This evidence supports the claim because ___.",
    },
    {
      id: "ac-o1",
      tier: "older",
      situation: "Claim: 'Our school should add a quiet reading garden beside the library.'",
      prompt: "Which statement is verifiable evidence rather than an opinion?",
      options: [
        "In a survey of 120 students, 84% said they read longer in quiet spaces.",
        "Gardens are obviously the coolest places on Earth.",
        "Everyone who dislikes gardens is wrong.",
      ],
      correctIndex: 0,
      explanation: "Survey statistics give measurable evidence; 'coolest' is only an unsupported opinion.",
      speakFrame: "The strongest evidence is ___ because it gives measurable proof.",
    },
    {
      id: "ac-o2",
      tier: "older",
      situation: "Claim: 'Reusable water bottles cut plastic waste at school.'",
      prompt: "Which piece of evidence proves the claim most convincingly?",
      options: [
        "After adding refill stations, weekly plastic bottle trash dropped by 65%.",
        "Metal bottles come in shiny blue and green.",
        "Water tastes refreshing after soccer practice.",
      ],
      correctIndex: 0,
      explanation: "A measured 65% drop in bottle trash directly proves the waste-reduction claim.",
      speakFrame: "That proof tips the scale because ___.",
    },
    {
      id: "ac-o3",
      tier: "older",
      situation: "Claim: 'Practicing aloud improves speaking confidence faster than silent study.'",
      prompt: "Which evidence directly tests that claim?",
      options: [
        "Students who spoke aloud for five minutes daily gave smoother talks after four weeks.",
        "Students who copied word lists three times had neater handwriting.",
        "Classes with quiet study halls finished their reading pages earlier.",
      ],
      correctIndex: 0,
      explanation: "Comparing real speaking outcomes over four weeks directly tests the claim.",
      speakFrame: "This evidence matches the claim because ___.",
    },
  ],

  metaphor_bridge: [
    {
      id: "mb-y1",
      tier: "young",
      situation: "Analogy: Bird is to wing as fish is to ___.",
      prompt: "Which word completes the relationship?",
      options: [
        "fin",
        "feather",
        "nest",
      ],
      correctIndex: 0,
      explanation: "A bird moves through air with a wing; a fish moves through water with a fin.",
      speakFrame: "A bird uses a wing just as a fish uses a ___.",
    },
    {
      id: "mb-y2",
      tier: "young",
      situation: "Metaphor: 'The library is a treasure chest of stories.'",
      prompt: "What does this metaphor really mean?",
      options: [
        "The library holds many valuable and exciting books to discover.",
        "Pirates buried gold coins under the carpet.",
        "The library is locked inside a wooden box.",
      ],
      correctIndex: 0,
      explanation: "Calling the library a treasure chest compares books to valuable treasures.",
      speakFrame: "This metaphor compares ___ to ___ because both ___.",
    },
    {
      id: "mb-y3",
      tier: "young",
      situation: "Analogy: Hot is to cold as whisper is to ___.",
      prompt: "Which word completes this opposite pair?",
      options: [
        "shout",
        "quiet",
        "listen",
      ],
      correctIndex: 0,
      explanation: "Hot and cold are opposites, just as whisper and shout are opposites.",
      speakFrame: "Whisper is the opposite of ___.",
    },
    {
      id: "mb-o1",
      tier: "older",
      situation: "Analogy: Compass is to navigator as dictionary is to ___.",
      prompt: "Which word matches the exact tool-to-user relationship?",
      options: [
        "writer",
        "mountain",
        "alphabet",
      ],
      correctIndex: 0,
      explanation: "A navigator uses a compass to find direction; a writer uses a dictionary to find exact words.",
      speakFrame: "A ___ guides a ___ just like a compass guides a navigator.",
    },
    {
      id: "mb-o2",
      tier: "older",
      situation: "Metaphor: 'A false rumor is wildfire in dry grass.'",
      prompt: "What deeper idea does this metaphor communicate?",
      options: [
        "Untrue stories spread rapidly and are hard to stop once they begin.",
        "Rumors can only be told outdoors in summer.",
        "Dry grass makes loud whispering noises.",
      ],
      correctIndex: 0,
      explanation: "Like wildfire in dry grass, rumors spread quickly and cause damage before people can contain them.",
      speakFrame: "The metaphor connects rumors to wildfire because both ___.",
    },
    {
      id: "mb-o3",
      tier: "older",
      situation: "Analogy: Seed is to forest as single question is to ___.",
      prompt: "Which concept completes this part-to-growth analogy?",
      options: [
        "discovery",
        "silence",
        "pencil",
      ],
      correctIndex: 0,
      explanation: "A small seed grows into a forest just as one curious question grows into big discovery.",
      speakFrame: "One question can grow into ___ just as a seed grows into a forest.",
    },
  ],

  time_architect: [
    {
      id: "ta-y1",
      tier: "young",
      situation: "Steps to grow a sunflower: A) Water the soil. B) Plant a seed. C) Watch the yellow flower open.",
      prompt: "Which order makes the timeline true?",
      options: [
        "B -> A -> C (Plant, water, then bloom)",
        "C -> B -> A (Bloom, plant, then water)",
        "A -> C -> B (Water, bloom, then plant)",
      ],
      correctIndex: 0,
      explanation: "First you plant the seed, next you water it, and finally the flower blooms.",
      speakFrame: "First ___, next ___, and finally ___.",
    },
    {
      id: "ta-y2",
      tier: "young",
      situation: "Sentence: 'Before we ate dinner, we washed our hands.'",
      prompt: "Which action happened FIRST?",
      options: [
        "We washed our hands.",
        "We ate dinner.",
        "Both happened after bedtime.",
      ],
      correctIndex: 0,
      explanation: "The word 'before' tells us washing hands happened earlier than eating dinner.",
      speakFrame: "First we ___, and then we ___.",
    },
    {
      id: "ta-y3",
      tier: "young",
      situation: "Morning routine: A) Put on shoes. B) Put on socks. C) Walk to school.",
      prompt: "Which sequence keeps the morning track clear?",
      options: [
        "B -> A -> C (Socks, shoes, then walk)",
        "A -> B -> C (Shoes, socks, then walk)",
        "C -> A -> B (Walk, shoes, then socks)",
      ],
      correctIndex: 0,
      explanation: "Socks always go on before shoes, and shoes go on before walking outside.",
      speakFrame: "You have to ___ before you can ___.",
    },
    {
      id: "ta-o1",
      tier: "older",
      situation: "Sentence: 'When Maya reached the station, the express train had already left.'",
      prompt: "Which event happened FIRST in time?",
      options: [
        "The express train left the station.",
        "Maya reached the station.",
        "Maya boarded the train on time.",
      ],
      correctIndex: 0,
      explanation: "Past perfect ('had already left') signals the earlier past action before Maya arrived.",
      speakFrame: "'Had already left' tells us ___ happened first.",
    },
    {
      id: "ta-o2",
      tier: "older",
      situation: "Sentence: 'While the crew was testing the lanterns, the coastal storm rolled in.'",
      prompt: "How do these two past actions relate in time?",
      options: [
        "Testing lanterns was already in progress when the storm interrupted it.",
        "The storm finished hours before anyone touched a lantern.",
        "Neither event has happened yet.",
      ],
      correctIndex: 0,
      explanation: "Past continuous ('was testing') sets the ongoing background action; past simple interrupts it.",
      speakFrame: "___ was happening in the background when ___.",
    },
    {
      id: "ta-o3",
      tier: "older",
      situation: "Events: 1) Scientists analyzed ice cores. 2) They published a climate chart. 3) The town built flood gates.",
      prompt: "Which sentence expresses this sequence accurately?",
      options: [
        "After scientists had analyzed the ice cores and published the chart, the town built flood gates.",
        "Before scientists analyzed the ice cores, they had already published the climate chart.",
        "While the town was building flood gates, scientists started collecting their first ice cores.",
      ],
      correctIndex: 0,
      explanation: "Using 'after' with past perfect clearly links research -> publication -> town action.",
      speakFrame: "After ___, the town ___.",
    },
  ],

  word_alchemy: [
    {
      id: "wa-y1",
      tier: "young",
      situation: "Root word: 'happy'. Add the prefix 'un-' to make 'unhappy'.",
      prompt: "How does the prefix 'un-' change the meaning?",
      options: [
        "It reverses the meaning to 'not happy'.",
        "It means 'very loud'.",
        "It turns the word into a place.",
      ],
      correctIndex: 0,
      explanation: "The prefix 'un-' means 'not', flipping happy into not happy.",
      speakFrame: "Adding 'un-' changes the meaning to ___.",
    },
    {
      id: "wa-y2",
      tier: "young",
      situation: "Root word: 'play'. Add the prefix 're-' to make 'replay'.",
      prompt: "What does 'replay' mean?",
      options: [
        "To play something again.",
        "To stop playing forever.",
        "To play without rules.",
      ],
      correctIndex: 0,
      explanation: "The prefix 're-' means 'again', so replay means play again.",
      speakFrame: "The prefix 're-' tells us to ___ again.",
    },
    {
      id: "wa-y3",
      tier: "young",
      situation: "Three temperature words: warm, hot, boiling.",
      prompt: "Which word carries the STRONGEST intensity?",
      options: [
        "boiling",
        "warm",
        "cool",
      ],
      correctIndex: 0,
      explanation: "Warm is mild, hot is strong, and boiling is the highest heat intensity.",
      speakFrame: "___ is the strongest word because ___.",
    },
    {
      id: "wa-o1",
      tier: "older",
      situation: "Greek root 'tele-' means 'far' and 'scope' means 'see'.",
      prompt: "Using those roots, what does a 'telescope' do?",
      options: [
        "Helps you see distant objects far away, like stars.",
        "Measures the weight of tiny pebbles.",
        "Records music inside a studio.",
      ],
      correctIndex: 0,
      explanation: "Combining 'tele' (far) + 'scope' (see) literally builds 'far-seer'.",
      speakFrame: "Because 'tele' means ___ and 'scope' means ___, the word means ___.",
    },
    {
      id: "wa-o2",
      tier: "older",
      situation: "Three words for walking: stroll, march, sprint.",
      prompt: "Which sentence chooses the word with the right nuance for a relaxed sunset beach walk?",
      options: [
        "We decided to stroll along the quiet shoreline at sunset.",
        "We decided to sprint aggressively while relaxing.",
        "We decided to march like soldiers during our peaceful nap.",
      ],
      correctIndex: 0,
      explanation: "Stroll conveys a calm, unhurried pace; march sounds strict and sprint means top speed.",
      speakFrame: "___ fits best because its nuance suggests ___.",
    },
    {
      id: "wa-o3",
      tier: "older",
      situation: "Suffix '-less' vs. '-ful' on the root 'care'.",
      prompt: "How do 'careful' and 'careless' contrast conceptually?",
      options: [
        "'-ful' means full of care, while '-less' means without care.",
        "Both suffixes mean 'in the past'.",
        "'-less' makes the word mean 'more careful'.",
      ],
      correctIndex: 0,
      explanation: "The suffix -ful adds 'full of', whereas -less removes it ('without').",
      speakFrame: "The suffix changes the root from ___ to ___.",
    },
  ],

  dilemma_council: [
    {
      id: "dc-y1",
      tier: "young",
      situation: "You find a classmate's lost pencil case on the floor after class.",
      prompt: "Which choice builds the most trust in your classroom?",
      options: [
        "Hand it to the teacher or return it to your classmate right away.",
        "Hide it under a bookshelf so nobody sees it.",
        "Keep the erasers and leave the empty box.",
      ],
      correctIndex: 0,
      explanation: "Returning lost belongings helps your classmate and builds a trustworthy class.",
      speakFrame: "The best choice is ___ because ___.",
    },
    {
      id: "dc-y2",
      tier: "young",
      situation: "Two friends both want to read the only comic book during break time.",
      prompt: "Which solution is fair to both friends?",
      options: [
        "Read the comic together side by side, or take turns each page.",
        "Throw the book into a cupboard so neither reads it.",
        "Run away with the book and lock the door.",
      ],
      correctIndex: 0,
      explanation: "Sharing or taking turns lets both friends enjoy the story peacefully.",
      speakFrame: "They should ___ so that both friends ___.",
    },
    {
      id: "dc-y3",
      tier: "young",
      situation: "A younger student drops their lunch tray and looks embarrassed.",
      prompt: "What is the kindest action to take next?",
      options: [
        "Help pick up the tray and ask a teacher for a clean plate.",
        "Laugh loudly and point at the spilled rice.",
        "Walk right past and pretend not to see.",
      ],
      correctIndex: 0,
      explanation: "Stepping in to help turns an embarrassing moment into support and kindness.",
      speakFrame: "Helping them is better because ___.",
    },
    {
      id: "dc-o1",
      tier: "older",
      situation: "Your group's science poster is due tomorrow, and one teammate is stuck on their section.",
      prompt: "Which team decision leads to the strongest outcome?",
      options: [
        "Coach your teammate through the tricky part together so everyone learns and finishes on time.",
        "Leave their section completely blank to prove a point.",
        "Copy an unrelated article off the internet without reading it.",
      ],
      correctIndex: 0,
      explanation: "Supporting a teammate keeps quality high and helps the whole crew understand the topic.",
      speakFrame: "Although it takes extra patience, ___ because ___.",
    },
    {
      id: "dc-o2",
      tier: "older",
      situation: "A town can spend its grant on either a flashy neon billboard or repairing leaky school roofs.",
      prompt: "Which connective sentence explains the wiser priority?",
      options: [
        "Although a neon billboard looks exciting, repairing leaky roofs protects students every rainy day.",
        "Because a bright billboard is visible from afar, leaky classroom roofs will dry on their own.",
        "Unless the town buys a billboard first, nobody will notice when rain leaks into classrooms.",
      ],
      correctIndex: 0,
      explanation: "Weighing short-term flash against essential daily safety shows strong civic reasoning.",
      speakFrame: "Although ___, we should prioritize ___ because ___.",
    },
    {
      id: "dc-o3",
      tier: "older",
      situation: "You notice a viral rumor about a classmate spreading in a group chat without proof.",
      prompt: "What is the most responsible response?",
      options: [
        "Do not forward it, ask for verified facts, and speak up calmly against rumors.",
        "Share it with five more groups to see if it sounds funny.",
        "Add made-up details to make the story longer.",
      ],
      correctIndex: 0,
      explanation: "Stopping unverified rumors protects people from unfair harm and models digital responsibility.",
      speakFrame: "Instead of sharing it, we should ___ because ___.",
    },
  ],

  story_director: [
    {
      id: "sd-y1",
      tier: "young",
      situation: "Scene: Nam stares at his empty goldfish bowl, holding a small net, with wide surprised eyes.",
      prompt: "What can we infer just happened?",
      options: [
        "His goldfish is missing or jumped into another tank.",
        "He is feeding his goldfish its usual morning flakes.",
        "He just bought a brand-new bowl that has never held water.",
      ],
      correctIndex: 0,
      explanation: "An empty bowl, a net, and wide eyes are visual clues that the fish is missing.",
      speakFrame: "From the clues, we can infer that ___.",
    },
    {
      id: "sd-y2",
      tier: "young",
      situation: "Scene: Mai packs extra pencils, checks her map twice, and smiles brightly by the front door.",
      prompt: "How is Mai feeling right now?",
      options: [
        "Excited and well prepared for a trip or adventure.",
        "Bored and ready to go back to sleep.",
        "Angry at her backpack.",
      ],
      correctIndex: 0,
      explanation: "Packing carefully, checking a map, and smiling show excitement and readiness.",
      speakFrame: "We know Mai feels ___ because she ___.",
    },
    {
      id: "sd-y3",
      tier: "young",
      situation: "Scene: The stage curtains open. Leo grips his violin tightly and takes a slow deep breath.",
      prompt: "Why does Leo take a deep breath?",
      options: [
        "He feels a little nervous before performing and wants to stay calm.",
        "He has already finished his song and is packing up.",
        "He is waiting in the audience to watch someone else play.",
      ],
      correctIndex: 0,
      explanation: "Gripping tightly and breathing slowly show stage nerves and self-calming.",
      speakFrame: "Leo takes a deep breath because ___.",
    },
    {
      id: "sd-o1",
      tier: "older",
      situation: "Scene: After losing the chess final, Tariq shakes his rival's hand and writes down the winning move in his notebook.",
      prompt: "What does this action reveal about Tariq's character?",
      options: [
        "He shows sportsmanship and treats defeat as a chance to learn.",
        "He plans to quit playing chess forever.",
        "He did not notice that the match ended.",
      ],
      correctIndex: 0,
      explanation: "Congratulating an opponent and studying the move shows humility and a growth mindset.",
      speakFrame: "Tariq's actions imply that he is ___ because ___.",
    },
    {
      id: "sd-o2",
      tier: "older",
      situation: "Scene: Every lighthouse log entry stops on November 12, except one muddy boot print pointing toward the boat dock.",
      prompt: "Which plot prediction best fits the story clues?",
      options: [
        "The keeper hurried down to the dock in an emergency before finishing the log.",
        "The keeper decided to retire peacefully after writing a full month of December notes.",
        "A visitor walked up from the dock and stayed inside the dry tower all week.",
      ],
      correctIndex: 0,
      explanation: "An abrupt stop in the log plus tracks toward the dock point to a sudden departure by boat.",
      speakFrame: "Combining both clues suggests that ___.",
    },
    {
      id: "sd-o3",
      tier: "older",
      situation: "Scene: 'Sure, I love waking up at five in the rain,' muttered Ben, pulling his hood over his eyes.",
      prompt: "What tone is Ben using, and what does he actually mean?",
      options: [
        "Sarcasm: he actually dislikes waking up early in the rain.",
        "Pure joy: 5 AM rainstorms are his favorite hobby.",
        "Confusion: he thinks it is five in the afternoon.",
      ],
      correctIndex: 0,
      explanation: "Muttering and hiding under a hood contrast with 'love', revealing sarcastic humor.",
      speakFrame: "Ben's words contrast with his actions, showing ___.",
    },
  ],

  logic_vault: [
    {
      id: "lv-y1",
      tier: "young",
      situation: "Statement: 'Every bird can fly. A penguin is a bird. So a penguin can fly high in the sky!'",
      prompt: "Where is the mistake in this thinking?",
      options: [
        "Not every bird can fly — penguins swim instead of flying!",
        "Penguins are mammals rather than birds.",
        "Only small birds with short wings are able to fly.",
      ],
      correctIndex: 0,
      explanation: "The starting rule 'every bird can fly' is false because penguins and ostriches do not fly.",
      speakFrame: "That rule breaks down because ___.",
    },
    {
      id: "lv-y2",
      tier: "young",
      situation: "Statement: 'I wore my red socks today and our team won. Red socks must have magic powers!'",
      prompt: "What is wrong with that conclusion?",
      options: [
        "Two things happening on the same day does not mean socks caused the win.",
        "Only blue socks can actually help a team run faster.",
        "Wearing the same socks next week guarantees another win.",
      ],
      correctIndex: 0,
      explanation: "Practice and teamwork won the match; wearing red socks was just a coincidence.",
      speakFrame: "That is a coincidence, not a cause, because ___.",
    },
    {
      id: "lv-y3",
      tier: "young",
      situation: "Statement: 'Nobody entered the kitchen after lunch, yet someone ate all the cookies at 3 PM.'",
      prompt: "Why cannot both halves be true?",
      options: [
        "If nobody entered after lunch, nobody could be there at 3 PM to eat them.",
        "Someone might have baked fresh cookies at 3 PM without entering the room.",
        "3 PM is usually earlier than lunchtime at school.",
      ],
      correctIndex: 0,
      explanation: "Saying 'nobody entered' directly contradicts someone eating cookies inside at 3 PM.",
      speakFrame: "These two lines clash because ___.",
    },
    {
      id: "lv-o1",
      tier: "older",
      situation: "Statement: 'Two students from Class 5A forgot their homework, so nobody in Class 5A ever studies.'",
      prompt: "Which logical flaw makes this argument unfair?",
      options: [
        "Hasty overgeneralization: two students do not represent the entire class.",
        "Circular reasoning: the speaker repeats the exact same words twice.",
        "False timeline: forgetting homework proves they studied too much.",
      ],
      correctIndex: 0,
      explanation: "Judging an entire group from just two examples is a hasty generalization.",
      speakFrame: "This reasoning is flawed because ___.",
    },
    {
      id: "lv-o2",
      tier: "older",
      situation: "Statement: 'Ice cream sales rise in July, and sunglasses sales also rise in July. Therefore, buying ice cream makes people need sunglasses.'",
      prompt: "What hidden third cause explains both trends?",
      options: [
        "Hot sunny summer weather causes people to buy both ice cream and sunglasses.",
        "Wearing sunglasses indoors makes people crave cold desserts.",
        "Ice cream shops usually give away free sunglasses in winter.",
      ],
      correctIndex: 0,
      explanation: "Correlation does not equal causation: sunny summer weather drives both purchases.",
      speakFrame: "Ice cream does not cause sunglasses; instead, ___ causes both.",
    },
    {
      id: "lv-o3",
      tier: "older",
      situation: "Statement: 'My watch stopped at 8:00 AM, so the whole city's clocks must have stopped at 8:00 AM too.'",
      prompt: "Why does this deduction fail?",
      options: [
        "One broken watch battery does not affect every other clock in the city.",
        "City clocks always copy the nearest wristwatch automatically.",
        "Watches only stop at 8:00 AM when there is a power cut across town.",
      ],
      correctIndex: 0,
      explanation: "A single personal device failing cannot prove a city-wide event without wider evidence.",
      speakFrame: "One broken watch only proves ___, not ___.",
    },
  ],
};

/** Picks a curated conceptual prompt tailored to the class's age band without immediate repeats. */
export function pickConceptPrompt(
  gameId: ConceptGameId,
  band: Band,
  usedIds: string[],
  rand: () => number,
): ConceptPrompt {
  const bank = CONCEPT_PROMPTS[gameId];
  const wantTier = band <= 1 ? "young" : "older";
  const preferred = bank.filter((p) => p.tier === wantTier && !usedIds.includes(p.id));
  if (preferred.length > 0) return preferred[Math.floor(rand() * preferred.length)];
  const anyUnused = bank.filter((p) => !usedIds.includes(p.id));
  if (anyUnused.length > 0) return anyUnused[Math.floor(rand() * anyUnused.length)];
  const tierPool = bank.filter((p) => p.tier === wantTier);
  const fallback = tierPool.length ? tierPool : bank;
  return fallback[Math.floor(rand() * fallback.length)];
}
