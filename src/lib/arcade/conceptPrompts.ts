/**
 * Curated conceptual thinking challenge bank for HEC's 10 Conceptual Language Games.
 *
 * Each game targets ONE distinct higher-order thinking pillar in ELA / ESL:
 *   1. cause_chain       - Cause & Effect Chains (Analyze)
 *   2. perspective_shift - Perspective & Point of View (Evaluate)
 *   3. concept_forge     - Categorization & Concept Sorting (Analyze)
 *   4. argument_court    - Claim, Evidence & Reasoning (Evaluate)
 *   5. metaphor_bridge   - Analogies, Metaphors & Deep Connections (Synthesize)
 *   6. time_architect    - Temporal Logic & Sequence (Analyze)
 *   7. word_alchemy      - Morphology, Roots & Nuance Intensity (Synthesize)
 *   8. dilemma_council   - Consequences, Connectives & Reasoning (Evaluate)
 *   9. story_director    - Narrative Inference & Character Motive (Synthesize)
 *  10. logic_vault       - Deductive Reasoning & Spotting Logical Flaws (Evaluate)
 *
 * Every game has 6 handcrafted classroom prompts (3 concrete prompts for ages 4-9 / bands 0-1,
 * plus 3 deeper conceptual prompts for ages 9-14 / bands 2-3). Zero emoji; zero violence.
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
  /** Three clear, plausible choices */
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
      situation: "A warm morning rain soaked the school courtyard right before break.",
      prompt: "What happens next because of that rain?",
      options: [
        "Puddles collect on the tiles and the wooden bench feels damp.",
        "The chalk hopscotch lines turn dry and dusty right away.",
        "The stone path heats up faster than it does at sunny noon.",
      ],
      correctIndex: 0,
      explanation: "Morning rain leaves puddles on courtyard tiles and dampens benches until the sun dries them.",
      speakFrame: "Because morning rain fell, ___.",
    },
    {
      id: "cc-y2",
      tier: "young",
      situation: "Linh went away for the holiday and nobody watered her classroom bean sprout.",
      prompt: "Which result fits that cause?",
      options: [
        "The green stem grows twice as thick in the dry cup.",
        "The leaves droop low and curl dry at the edges.",
        "Fresh white blossoms open along the dry soil.",
      ],
      correctIndex: 1,
      explanation: "Bean sprouts need water inside their stems to stand upright; dry soil makes the leaves droop.",
      speakFrame: "Without water for days, the bean plant ___.",
    },
    {
      id: "cc-y3",
      tier: "young",
      situation: "Uncle Nam switched off the bakery oven twenty minutes too early.",
      prompt: "What will he find when he slices the sponge cake?",
      options: [
        "The top crust turns dark brown after the oven cools.",
        "The batter rises over the tin once the heat stops.",
        "The middle of the cake stays soft and unbaked.",
      ],
      correctIndex: 2,
      explanation: "Steady heat bakes batter all the way through, so stopping early leaves the centre uncooked.",
      speakFrame: "The middle stayed unbaked because ___.",
    },
    {
      id: "cc-o1",
      tier: "older",
      situation: "Builders cleared all the deep-rooted bamboo and bushes along a steep riverside bank.",
      prompt: "Which chain reaction is most likely when monsoon storms arrive?",
      options: [
        "Heavy rain washes loose soil down the slope and clouds the river with mud.",
        "The bare earth packs itself harder than stone during the first downpour.",
        "The river runs clearer because extra daylight reaches the empty slope.",
      ],
      correctIndex: 0,
      explanation: "Plant roots grip hillside soil like a net; without them, storm water carries mud straight into the river.",
      speakFrame: "Clearing the roots along the bank leads to ___ when ___.",
    },
    {
      id: "cc-o2",
      tier: "older",
      situation: "The ward painted protected bicycle lanes and hung shade cloth along the three streets leading to school.",
      prompt: "Which everyday effect most logically follows?",
      options: [
        "More parents drive cars to the gate because the pavements look shadier.",
        "More families cycle or walk, easing the morning traffic queue at the school gate.",
        "Morning classes have to start an hour later because bicycle bells are quieter.",
      ],
      correctIndex: 1,
      explanation: "When local streets feel safe and shaded on foot or by bike, fewer families need to queue by car.",
      speakFrame: "Safer shaded lanes mean that ___.",
    },
    {
      id: "cc-o3",
      tier: "older",
      situation: "Thick sea fog rolled across the bay while the harbour lighthouse lamp was switched off for repairs.",
      prompt: "How must ferry captains respond right away?",
      options: [
        "Steer faster toward the pier before the evening tide turns.",
        "Switch off their boat horns so passengers can listen for waves.",
        "Slow their engines and navigate by compass, radar, and foghorn.",
      ],
      correctIndex: 2,
      explanation: "Without a visible lighthouse beam in dense fog, captains slow down and rely on sound and instruments.",
      speakFrame: "With the lamp dark in thick fog, captains must ___.",
    },
  ],

  perspective_shift: [
    {
      id: "ps-y1",
      tier: "young",
      situation: "Big raindrops begin drumming on the roof five minutes before outdoor football.",
      prompt: "How does the little green tree frog in the school garden view this rain?",
      options: [
        "As welcome news, because cool wet leaves and puddles suit frogs well.",
        "As bad luck, because garden frogs prefer hot dusty stones all day.",
        "As a mystery, because frogs cannot feel water on their skin.",
      ],
      correctIndex: 0,
      explanation: "Football players might sigh at the rain, yet a garden frog loves damp leaves and fresh puddles.",
      speakFrame: "To the garden frog, the afternoon rain feels ___.",
    },
    {
      id: "ps-y2",
      tier: "young",
      situation: "A crumb of sweet sticky rice cake drops onto the veranda beside a scouting ant.",
      prompt: "How does that single crumb look through the ant's eyes?",
      options: [
        "Too tiny to bother carrying back toward the nest.",
        "Like a giant boulder of feast food big enough to share.",
        "Flat and empty like a dry autumn leaf.",
      ],
      correctIndex: 1,
      explanation: "Compared with a tiny ant, one dropped crumb towers overhead like a whole sack of food.",
      speakFrame: "From an ant's tiny viewpoint, one crumb looks ___.",
    },
    {
      id: "ps-y3",
      tier: "young",
      situation: "Your group needs to borrow a spare speaker from the head teacher's office.",
      prompt: "Which way of asking fits that listener best?",
      options: [
        "Quick, pass us that speaker sitting on your desk!",
        "Hey friend, we are taking your speaker to our room now.",
        "Excuse me, may our class borrow the spare speaker for ten minutes, please?",
      ],
      correctIndex: 2,
      explanation: "Speaking with the head teacher calls for polite words and saying clearly how long you need the item.",
      speakFrame: "When asking the head teacher, it fits best to say ___.",
    },
    {
      id: "ps-o1",
      tier: "older",
      situation: "A lively Friday night noodle and tea market opens beneath a quiet apartment block.",
      prompt: "Which pair captures two fair, believable viewpoints on the same street?",
      options: [
        "Stall cooks welcome steady Friday earnings, while upstairs neighbours worry about midnight clatter.",
        "Everyone on the street agrees Friday nights have become far too silent.",
        "Upstairs residents ask for louder music while stall cooks hope customers stay home.",
      ],
      correctIndex: 0,
      explanation: "One shared street change can bring welcome business to cooks and genuine sleep concerns to families upstairs.",
      speakFrame: "Stallholders welcome ___, whereas neighbours upstairs worry about ___.",
    },
    {
      id: "ps-o2",
      tier: "older",
      situation: "Paper A prints: 'Daring Kayaker Crosses Choppy Bay.' Paper B prints: 'Reckless Paddler Ignores Gale Flag.'",
      prompt: "How do those two headlines steer readers differently?",
      options: [
        "They report on two separate boat trips in different months.",
        "Choosing 'daring' versus 'reckless' nudges readers to judge the same crossing as brave or foolish.",
        "Paper B proves the bay water was actually flat and calm all morning.",
      ],
      correctIndex: 1,
      explanation: "The facts of the crossing stay the same, yet loaded adjectives tilt our judgment before line one.",
      speakFrame: "Choosing the word ___ frames the very same action as ___.",
    },
    {
      id: "ps-o3",
      tier: "older",
      situation: "A story is told in first person by a student transferring into Class 6B at mid-term, not by the class captain.",
      prompt: "Which detail would stand out sharpest through that narrator's eyes?",
      options: [
        "Which cupboard stored last year's spare whiteboard markers.",
        "Every classmate's primary-school nickname from three years back.",
        "Group jokes she does not catch yet and which table has a spare chair at lunch.",
      ],
      correctIndex: 2,
      explanation: "A newcomer naturally notices unfamiliar group habits and where to sit, things old friends barely think about.",
      speakFrame: "Through a new student's eyes, the reader notices ___.",
    },
  ],

  concept_forge: [
    {
      id: "cf-y1",
      tier: "young",
      situation: "Four cards rest on the wooden sorting bench: mango, papaya, pomelo, kettle.",
      prompt: "Which card breaks the group, and why?",
      options: [
        "Kettle, because it boils water in a kitchen instead of growing as a fruit.",
        "Pomelo, because you peel off its thick green rind before eating.",
        "Mango, because it has one wide flat stone inside.",
      ],
      correctIndex: 0,
      explanation: "Mango, papaya, and pomelo are all tropical fruits, while a kettle is a metal kitchen pot.",
      speakFrame: "___ breaks the group because the other three are ___.",
    },
    {
      id: "cf-y2",
      tier: "young",
      situation: "Listen to four words on the tray: whisper, hum, cheer, lantern.",
      prompt: "Which word is the odd concept out?",
      options: [
        "Whisper, because people do it very softly.",
        "Lantern, because it is a lamp you hang rather than a sound your voice makes.",
        "Cheer, because a whole team can do it together.",
      ],
      correctIndex: 1,
      explanation: "Whispering, humming, and cheering are all vocal sounds; a lantern is an object that gives light.",
      speakFrame: "___ is the odd one out because the others are ___.",
    },
    {
      id: "cf-y3",
      tier: "young",
      situation: "Tray A already holds drizzle, breeze, and mist. You place thunderstorm beside them.",
      prompt: "Which stamp names the whole tray best?",
      options: [
        "Orchestra instruments",
        "Carpenter's hand tools",
        "Kinds of weather",
      ],
      correctIndex: 2,
      explanation: "Drizzle, breeze, mist, and thunderstorms all describe conditions of the sky and air outdoors.",
      speakFrame: "All four words belong together under ___.",
    },
    {
      id: "cf-o1",
      tier: "older",
      situation: "Four power sources sit on the bench: rooftop solar tiles, coastal windmill, river turbine, diesel generator.",
      prompt: "Which item breaks the underlying rule?",
      options: [
        "Diesel generator, because it burns stored fuel instead of drawing on sun, wind, or moving water.",
        "Coastal windmill, because sea breezes blow stronger in autumn than in June.",
        "River turbine, because its blades spin underwater rather than in open air.",
      ],
      correctIndex: 0,
      explanation: "Sunlight, wind, and flowing water renew naturally, whereas diesel fuel is burned once and used up.",
      speakFrame: "___ is the exception because the other three draw on ___.",
    },
    {
      id: "cf-o2",
      tier: "older",
      situation: "Compare four nouns on the artisan table: barometer, sundial, compass, fable.",
      prompt: "Which one belongs in a completely different conceptual drawer?",
      options: [
        "Sundial, because it tells time with a shadow instead of a spinning needle.",
        "Fable, because it is a moral story rather than an instrument for measuring the physical world.",
        "Barometer, because sailors check it before heading out to sea.",
      ],
      correctIndex: 1,
      explanation: "A barometer, sundial, and compass measure air pressure, time, and direction; a fable teaches wisdom through story.",
      speakFrame: "Unlike the three measuring instruments, a ___ is ___.",
    },
    {
      id: "cf-o3",
      tier: "older",
      situation: "Examine four adjectives: patient, thoughtful, stubborn, octagonal.",
      prompt: "Why does one adjective belong on a separate shelf?",
      options: [
        "Stubborn, because it can sound critical in a school report.",
        "Patient, because it contains only two syllables.",
        "Octagonal, because it counts a shape's eight sides rather than describing someone's character.",
      ],
      correctIndex: 2,
      explanation: "Patient, thoughtful, and stubborn describe human temperament; octagonal strictly names an eight-sided shape.",
      speakFrame: "Three words describe ___, whereas ___ describes ___.",
    },
  ],

  argument_court: [
    {
      id: "ac-y1",
      tier: "young",
      situation: "Claim on the bench: 'Our cat Miu jumped onto the baking table this morning.'",
      prompt: "Which clue puts real proof onto the brass pan?",
      options: [
        "White flour paw prints lead straight from the mixing bowl across the tabletop.",
        "Miu loves curling up on the sunny windowsill every afternoon.",
        "The flour bag has a red windmill printed on the front.",
      ],
      correctIndex: 0,
      explanation: "Floury paw prints leading away from the bowl directly show Miu walked across that table.",
      speakFrame: "The strongest proof is ___ because ___.",
    },
    {
      id: "ac-y2",
      tier: "young",
      situation: "Claim on the bench: 'A brisk wind is blowing across the schoolyard right now.'",
      prompt: "Which observation backs up that claim directly?",
      options: [
        "The courtyard benches were painted dark green last summer.",
        "The school flag is snapping sideways and dry leaves race past the gate.",
        "Three sparrows are perched side by side on the low brick wall.",
      ],
      correctIndex: 1,
      explanation: "A snapping flag and skittering leaves give clear, visible proof that the air is moving fast.",
      speakFrame: "You can prove it is windy by pointing to ___.",
    },
    {
      id: "ac-y3",
      tier: "young",
      situation: "Claim on the bench: 'Reading a storybook every evening helps pupils learn new English words.'",
      prompt: "Which reason truly supports that claim?",
      options: [
        "Hardcover picture books stand neatly in a row on a shelf.",
        "Flipping pages fast lets you reach the back cover first.",
        "Stories introduce fresh words inside clear pictures and sentences you remember.",
      ],
      correctIndex: 2,
      explanation: "Meeting unfamiliar words inside a lively story sentence makes their meaning stick.",
      speakFrame: "Storybooks build vocabulary because ___.",
    },
    {
      id: "ac-o1",
      tier: "older",
      situation: "Claim: 'Opening the school library twenty minutes before first bell would help students read more.'",
      prompt: "Which statement offers checkable evidence rather than pure opinion?",
      options: [
        "During last month's two-week trial, an average of sixty-four early arrivals read or borrowed books daily.",
        "Libraries are without question the pleasantest rooms in any school building.",
        "Anyone arriving early obviously prefers quiet novels over talking in the yard.",
      ],
      correctIndex: 0,
      explanation: "Counting sixty-four readers each morning during a real trial offers concrete facts rather than guesswork.",
      speakFrame: "That trial record tips the scales because ___.",
    },
    {
      id: "ac-o2",
      tier: "older",
      situation: "Claim: 'Fitting filtered water taps in the corridor cuts throwaway plastic at school.'",
      prompt: "Which piece of evidence directly tests and supports that claim?",
      options: [
        "Reusable metal bottles come in five bright colours at the stationer's shop.",
        "Weekly bin counts found sixty-five percent fewer single-use plastic bottles after the taps opened.",
        "Chilled water tastes welcome right after an afternoon badminton match.",
      ],
      correctIndex: 1,
      explanation: "Comparing bin counts before and after fitting the taps directly shows whether plastic waste fell.",
      speakFrame: "The bin audit proves the claim because ___.",
    },
    {
      id: "ac-o3",
      tier: "older",
      situation: "Claim: 'Practising a talk aloud builds speaking fluency faster than reading notes silently.'",
      prompt: "Which comparison gives fair evidence for that exact claim?",
      options: [
        "Pupils who copied their word lists twice had tidier margins in their exercise books.",
        "Silent study groups finished scanning the reading passage three minutes before the bell.",
        "Pairs who rehearsed aloud five minutes daily spoke with fewer hesitations in Friday talks.",
      ],
      correctIndex: 2,
      explanation: "Checking how smoothly pupils actually spoke on Friday directly tests a claim about speaking fluency.",
      speakFrame: "This evidence fits the claim because it tests ___.",
    },
  ],

  metaphor_bridge: [
    {
      id: "mb-y1",
      tier: "young",
      situation: "Analogy span: Bird is to wing as fish is to ___.",
      prompt: "Which word locks cleanly into the keystone?",
      options: [
        "fin",
        "feather",
        "pebble",
      ],
      correctIndex: 0,
      explanation: "A bird steers through the air with its wings, just as a fish steers through water with its fins.",
      speakFrame: "A bird moves with a wing just as a fish moves with a ___.",
    },
    {
      id: "mb-y2",
      tier: "young",
      situation: "Grandma smiled and said, 'That little corner bookshop is a treasure chest.'",
      prompt: "What does Grandma's metaphor mean?",
      options: [
        "The shopkeeper locks every bookcase with a heavy iron chain.",
        "The small shop is packed with wonderful stories waiting to be found.",
        "Gold coins are buried beneath the wooden floorboards.",
      ],
      correctIndex: 1,
      explanation: "Calling a bookshop a treasure chest compares good books to precious finds worth exploring.",
      speakFrame: "Grandma compares the bookshop to a treasure chest because ___.",
    },
    {
      id: "mb-y3",
      tier: "young",
      situation: "Opposite span: Boiling is to freezing as whisper is to ___.",
      prompt: "Which word completes the pair of opposites?",
      options: [
        "murmur",
        "listen",
        "shout",
      ],
      correctIndex: 2,
      explanation: "Boiling and freezing sit at opposite ends of heat, just as whisper and shout sit at opposite ends of loudness.",
      speakFrame: "Whisper is the opposite of ___ just as boiling is the opposite of freezing.",
    },
    {
      id: "mb-o1",
      tier: "older",
      situation: "Tool-to-craft analogy: Compass is to navigator as dictionary is to ___.",
      prompt: "Which word matches that exact relationship?",
      options: [
        "writer",
        "harbour",
        "chapter",
      ],
      correctIndex: 0,
      explanation: "A navigator consults a compass to choose the true heading; a writer consults a dictionary to choose the exact word.",
      speakFrame: "A dictionary guides a ___ the way a compass guides a navigator.",
    },
    {
      id: "mb-o2",
      tier: "older",
      situation: "Metaphor: 'An unchecked rumour is dry sparks in a straw barn.'",
      prompt: "What deeper warning does that comparison carry?",
      options: [
        "Rumours only travel outdoors during dry harvest weeks.",
        "A careless story catches fast and does real damage before anyone can contain it.",
        "People whisper more softly whenever they walk past farm buildings.",
      ],
      correctIndex: 1,
      explanation: "Sparks in dry straw flare up in seconds; the metaphor warns how fast an untrue story runs out of hand.",
      speakFrame: "Comparing a rumour to sparks in straw warns that ___.",
    },
    {
      id: "mb-o3",
      tier: "older",
      situation: "Growth analogy: Acorn is to oak tree as one honest question is to ___.",
      prompt: "Which concept completes the bridge from small beginning to lasting result?",
      options: [
        "eraser",
        "silence",
        "discovery",
      ],
      correctIndex: 2,
      explanation: "One small acorn can grow into an oak, just as one curious question can open up a major discovery.",
      speakFrame: "One curious question can grow into ___ just like an acorn grows into an oak.",
    },
  ],

  time_architect: [
    {
      id: "ta-y1",
      tier: "young",
      situation: "Growing a sunflower: 1) Water the pot. 2) Press a seed into soil. 3) Watch yellow petals open.",
      prompt: "Which switch setting puts the timeline in true order?",
      options: [
        "2 -> 1 -> 3 (Plant the seed, water the pot, then see petals open)",
        "3 -> 2 -> 1 (See petals open, plant the seed, then water the pot)",
        "1 -> 3 -> 2 (Water an empty pot, see petals open, then plant)",
      ],
      correctIndex: 0,
      explanation: "The seed goes into soil first, water helps it sprout next, and the yellow blossom opens last.",
      speakFrame: "First you ___, next you ___, and finally ___.",
    },
    {
      id: "ta-y2",
      tier: "young",
      situation: "Read carefully: 'Before Minh sat down for pho, he washed his hands at the tap.'",
      prompt: "Which action happened FIRST?",
      options: [
        "Minh ate his warm bowl of pho.",
        "Minh washed his hands at the tap.",
        "Minh carried his empty bowl to the kitchen.",
      ],
      correctIndex: 1,
      explanation: "The time word 'before' tells us hand-washing came earlier than sitting down to eat.",
      speakFrame: "Because the sentence uses 'before', ___ happened first.",
    },
    {
      id: "ta-y3",
      tier: "young",
      situation: "Wet-morning steps: 1) Pull on rain boots. 2) Put on cotton socks. 3) Step out the gate.",
      prompt: "Which sequence works on a real morning?",
      options: [
        "1 -> 2 -> 3 (Boots first, socks over boots, then out the gate)",
        "3 -> 1 -> 2 (Out the gate first, then boots, then socks)",
        "2 -> 1 -> 3 (Socks first, then rain boots, then out the gate)",
      ],
      correctIndex: 2,
      explanation: "Socks go onto bare feet first, boots slip over socks next, and only then do you walk outside.",
      speakFrame: "You need to ___ before you can ___.",
    },
    {
      id: "ta-o1",
      tier: "older",
      situation: "Sentence: 'By the time Hoa wheeled her bicycle onto the platform, the 7:15 tram had already departed.'",
      prompt: "Which event happened EARLIER on the clock?",
      options: [
        "The 7:15 tram pulled away from the station platform.",
        "Hoa wheeled her bicycle onto the platform.",
        "Hoa lifted her bicycle aboard the 7:15 tram.",
      ],
      correctIndex: 0,
      explanation: "Past perfect ('had already departed') marks the earlier action that finished before Hoa arrived.",
      speakFrame: "The verb 'had already departed' signals that ___ came first.",
    },
    {
      id: "ta-o2",
      tier: "older",
      situation: "Sentence: 'While the crew was stringing paper lanterns across the yard, a gust rattled the wooden shutters.'",
      prompt: "How do those two past events fit together in time?",
      options: [
        "The gust died down long before anyone touched a paper lantern.",
        "Stringing lanterns was already underway when the sudden gust struck.",
        "Both actions are scheduled for next Saturday evening.",
      ],
      correctIndex: 1,
      explanation: "Past continuous ('was stringing') paints the ongoing background task that the sudden gust interrupted.",
      speakFrame: "___ was already happening when ___.",
    },
    {
      id: "ta-o3",
      tier: "older",
      situation: "Timeline: 1) Divers mapped the bay coral. 2) They shared charts with boat skippers. 3) Ferries shifted their anchor zone.",
      prompt: "Which sentence links all three steps accurately?",
      options: [
        "Before divers mapped the bay coral, ferries had already shifted their anchor zone using the charts.",
        "While ferries were shifting their anchor zone, divers began sketching their very first coral map.",
        "After divers had mapped the coral and shared their charts, ferries shifted their anchor zone.",
      ],
      correctIndex: 2,
      explanation: "Pairing 'after' with 'had mapped and shared' places the survey and charts cleanly ahead of the ferries' change.",
      speakFrame: "After the divers had ___, the ferries ___.",
    },
  ],

  word_alchemy: [
    {
      id: "wa-y1",
      tier: "young",
      situation: "Start with the base word 'fair' and blend in the prefix 'un-' to make 'unfair'.",
      prompt: "How does 'un-' shift the word's meaning?",
      options: [
        "It flips the word to mean 'not fair'.",
        "It makes the word mean 'fair twice in one game'.",
        "It changes the word into the name of a place.",
      ],
      correctIndex: 0,
      explanation: "The prefix 'un-' means 'not', turning fair into its opposite, not fair.",
      speakFrame: "Adding 'un-' flips the meaning to ___.",
    },
    {
      id: "wa-y2",
      tier: "young",
      situation: "Take the action word 'build' and add the prefix 're-' to form 'rebuild'.",
      prompt: "What does 'rebuild' mean?",
      options: [
        "Knock blocks down and pack them away.",
        "Build something again after it fell or wore out.",
        "Sketch a bridge without ever building it.",
      ],
      correctIndex: 1,
      explanation: "The prefix 're-' means 'again', so rebuild means to build a second time.",
      speakFrame: "Because 're-' means again, rebuild means ___.",
    },
    {
      id: "wa-y3",
      tier: "young",
      situation: "Three glass flasks line up from mild heat to fierce heat: warm, hot, scorching.",
      prompt: "Which word marks the highest heat on the gauge?",
      options: [
        "warm",
        "lukewarm",
        "scorching",
      ],
      correctIndex: 2,
      explanation: "Lukewarm and warm are gentle, hot is strong, and scorching sits at the fierce top of the scale.",
      speakFrame: "___ carries the strongest heat meaning because ___.",
    },
    {
      id: "wa-o1",
      tier: "older",
      situation: "Greek root flask one holds 'tele-' (far off) and flask two holds 'scope' (watch or see).",
      prompt: "Combine both roots: what does a 'telescope' literally do?",
      options: [
        "Lets an observer view far-off objects such as moons, stars, and distant ships.",
        "Weighs tiny grains of pollen on a glass slide.",
        "Carries a quiet voice along a copper wire next door.",
      ],
      correctIndex: 0,
      explanation: "Putting 'tele' (far) beside 'scope' (see) builds an optical instrument made for seeing across great distance.",
      speakFrame: "Joining 'tele' meaning ___ with 'scope' meaning ___ builds ___.",
    },
    {
      id: "wa-o2",
      tier: "older",
      situation: "Three verbs all describe moving on foot: stroll, trudge, sprint.",
      prompt: "Which sentence picks the verb whose shade of meaning fits an easy sunset walk beside the lake?",
      options: [
        "After supper, Grandad and I sprinted at top speed to enjoy the quiet lotus pond.",
        "After supper, Grandad and I strolled along the breezy lakeside path.",
        "After supper, Grandad and I trudged wearily to admire the pleasant evening breeze.",
      ],
      correctIndex: 1,
      explanation: "Stroll carries relaxed, unhurried pleasure, while sprint means flat-out racing and trudge suggests heavy fatigue.",
      speakFrame: "___ suits the lakeside scene best because it suggests ___.",
    },
    {
      id: "wa-o3",
      tier: "older",
      situation: "Compare two suffixes attached to the same base noun 'thought': thoughtful and thoughtless.",
      prompt: "How do '-ful' and '-less' pull that root in opposite directions?",
      options: [
        "Both suffixes turn the noun into past-tense action verbs.",
        "'-less' means thinking twice as long, while '-ful' means deciding quickly.",
        "'-ful' adds care for other people, while '-less' means acting without care.",
      ],
      correctIndex: 2,
      explanation: "On 'thought', '-ful' means full of care for others, whereas '-less' means speaking or acting without stopping to think.",
      speakFrame: "Swapping '-ful' for '-less' turns the meaning from ___ into ___.",
    },
  ],

  dilemma_council: [
    {
      id: "dc-y1",
      tier: "young",
      situation: "While tidying up, you spot Chi's coloured pencil tin under a chair after the class heads out to play.",
      prompt: "Which route builds the strongest trust in your room?",
      options: [
        "Carry the tin straight to Chi or place it safely on the teacher's desk.",
        "Tuck it behind the storybook basket so nobody spots it until Friday.",
        "Keep the two brightest pens and leave the tin on the floor.",
      ],
      correctIndex: 0,
      explanation: "Returning lost belongings right away helps your classmate and makes the whole classroom feel safe.",
      speakFrame: "Handing back the tin right away is best because ___.",
    },
    {
      id: "dc-y2",
      tier: "young",
      situation: "Binh and An reach for the only illustrated dinosaur book on the reading rug at the exact same time.",
      prompt: "Which choice treats both readers fairly?",
      options: [
        "Put the book back in the locked cupboard so neither friend reads it.",
        "Sit side by side to read together, or swap fairly every ten minutes.",
        "Let whoever shouts loudest keep the book for the whole break.",
      ],
      correctIndex: 1,
      explanation: "Reading shoulder to shoulder or splitting break time lets both friends enjoy the book without a row.",
      speakFrame: "If they ___, then both friends ___.",
    },
    {
      id: "dc-y3",
      tier: "young",
      situation: "A younger child stumbles near the lunch tables, spilling fruit slices across the floor, and goes bright red.",
      prompt: "What is the kindest route to take next?",
      options: [
        "Clap loudly so every table turns around to look.",
        "Step wide around the tray and pretend nobody dropped anything.",
        "Help gather the tray quietly and ask a staff helper for a clean plate.",
      ],
      correctIndex: 2,
      explanation: "Pitching in calmly takes away the sting of embarrassment and helps a younger pupil eat lunch happily.",
      speakFrame: "Helping quietly matters here because ___.",
    },
    {
      id: "dc-o1",
      tier: "older",
      situation: "Your four-person geography display goes up tomorrow morning, and one teammate is stuck on his river-delta chart.",
      prompt: "Which team decision leads to the best outcome for everyone?",
      options: [
        "Spend twenty minutes coaching him through the chart key so he finishes his own section clearly.",
        "Leave a blank square under his name so the teacher sees he struggled.",
        "Copy a dense article off a website that nobody on the team can explain.",
      ],
      correctIndex: 0,
      explanation: "Coaching a stuck teammate lifts the whole display and makes sure every member can explain their work tomorrow.",
      speakFrame: "Even with time short, coaching our teammate works best because ___.",
    },
    {
      id: "dc-o2",
      tier: "older",
      situation: "A ward grant can pay either for decorative lights over the market gate or for repairing leaky clinic roofs.",
      prompt: "Which connective sentence argues the wiser civic priority?",
      options: [
        "Because decorative gate lights look cheerful at dusk, leaky clinic ceilings will dry themselves.",
        "Although festive gate lights look welcoming, sealing the clinic roof keeps patients dry every rainy week.",
        "Unless the ward hangs market lights first, nurses will not notice when monsoon rain arrives.",
      ],
      correctIndex: 1,
      explanation: "Using 'although' respects the appeal of festive lights while putting year-round health and dry rooms first.",
      speakFrame: "Although ___, the ward should prioritize ___ because ___.",
    },
    {
      id: "dc-o3",
      tier: "older",
      situation: "An unchecked screenshot blaming a pupil from another class starts circulating around your year-group chat.",
      prompt: "Which response shows steady judgment?",
      options: [
        "Forward it to three close friends just to see whether they find it believable.",
        "Add a dramatic caption so classmates reply faster with more gossip.",
        "Refuse to forward it, point out there is no proof, and tell a trusted adult if someone is being targeted.",
      ],
      correctIndex: 2,
      explanation: "Rumours stall as soon as people refuse to pass on unverified screenshots and protect classmates from unfair harm.",
      speakFrame: "Instead of passing the screenshot along, it is wiser to ___ because ___.",
    },
  ],

  story_director: [
    {
      id: "sd-y1",
      tier: "young",
      situation: "Scene take: Nam stands beside an empty glass fishbowl holding a small net, staring at a fresh splash on the mat.",
      prompt: "What can the audience infer just happened?",
      options: [
        "His goldfish just hopped out of the bowl and needs rescuing quickly.",
        "He is sprinkling morning fish food into a full bowl of water.",
        "He has never kept a fish and is sweeping dry dust off the mat.",
      ],
      correctIndex: 0,
      explanation: "An empty bowl, a small net, and a wet splash on the mat together tell us the goldfish jumped out.",
      speakFrame: "From the splash and the net, we can tell ___.",
    },
    {
      id: "sd-y2",
      tier: "young",
      situation: "Scene take: Mai ties her walking shoes tight, checks her hand-drawn map twice, and beams by the gate at dawn.",
      prompt: "How is Mai feeling before she speaks a single word?",
      options: [
        "Sleepy and hoping the walk gets put off until next month.",
        "Eager and well prepared for her morning outing.",
        "Cross because she cannot remember where her own gate is.",
      ],
      correctIndex: 1,
      explanation: "Lacing shoes early, checking the map twice, and smiling at sunrise show excitement and readiness.",
      speakFrame: "We can see Mai feels ___ because she ___.",
    },
    {
      id: "sd-y3",
      tier: "young",
      situation: "Scene take: Backstage before the concert, Leo wipes his palms, lifts his violin to his shoulder, and breathes out slowly.",
      prompt: "Why does the director show Leo taking that slow breath?",
      options: [
        "He has already taken his bow and packed his violin case shut.",
        "He is sitting in the back row watching his cousin act in a play.",
        "He feels normal stage nerves and is calming himself before walking out.",
      ],
      correctIndex: 2,
      explanation: "Wiping damp palms and breathing out slowly are quiet physical clues that a performer is steadying stage nerves.",
      speakFrame: "Leo takes a slow breath backstage because ___.",
    },
    {
      id: "sd-o1",
      tier: "older",
      situation: "Scene take: Right after losing a close chess final, Tariq shakes the winner's hand warmly and copies move twenty-four into his notebook.",
      prompt: "What does that small action reveal about Tariq's character?",
      options: [
        "He respects his rival and treats a narrow defeat as his next lesson.",
        "He did not realize the match had ended until everybody stood up.",
        "He has made up his mind never to enter another chess match.",
      ],
      correctIndex: 0,
      explanation: "A warm handshake followed by studying the winning move shows good grace and genuine curiosity to improve.",
      speakFrame: "Writing down the winning move shows that Tariq ___.",
    },
    {
      id: "sd-o2",
      tier: "older",
      situation: "Scene take: Inside the lighthouse room, a mug of tea is still warm, the log entry stops mid-word, and wet boot tracks point down to the pier.",
      prompt: "Which plot inference fits all three clues best?",
      options: [
        "The keeper packed up calmly last month and retired to the hills.",
        "An urgent sight on the water called the keeper down to the pier minutes ago.",
        "A visitor walked up from the pier, dried his boots, and finished the logbook.",
      ],
      correctIndex: 1,
      explanation: "Warm tea pins the timing to minutes ago, while a broken word and outgoing boot prints signal a sudden rush outside.",
      speakFrame: "Combining the warm mug with the unfinished word implies ___.",
    },
    {
      id: "sd-o3",
      tier: "older",
      situation: "Dialogue take: 'Oh lovely, a flat bicycle tyre in pouring rain,' muttered Ben, pulling his hood low over his brow.",
      prompt: "What tone is Ben using, and what does he really mean?",
      options: [
        "Pure delight: fixing wet inner tubes is his favourite Saturday hobby.",
        "Genuine confusion: he thinks sunshine is drying the pavement.",
        "Dry irony: a puncture in a downpour is the very last thing he wanted.",
      ],
      correctIndex: 2,
      explanation: "Muttering under a pulled-down hood clashes with 'lovely', letting us hear dry irony rather than happiness.",
      speakFrame: "Ben says 'lovely', yet his actions reveal ___.",
    },
  ],

  logic_vault: [
    {
      id: "lv-y1",
      tier: "young",
      situation: "Statement on the brass lock: 'Every bird flies high in the sky. An ostrich is a bird. So an ostrich flies high in the sky!'",
      prompt: "Where does that chain of thinking slip?",
      options: [
        "The starting rule is false: ostriches and penguins are birds that run or swim instead of flying.",
        "Ostriches are really four-legged lizards rather than birds with feathers.",
        "Only heavy birds taller than an ostrich are strong enough to fly.",
      ],
      correctIndex: 0,
      explanation: "When the first rule claims every bird flies, even one flightless bird like an ostrich breaks the conclusion.",
      speakFrame: "That starting rule breaks down because ___.",
    },
    {
      id: "lv-y2",
      tier: "young",
      situation: "Statement on the brass lock: 'I kept a shiny chestnut in my pocket today and scored two goals. That chestnut scored my goals!'",
      prompt: "What is wrong with that conclusion?",
      options: [
        "Only smooth river pebbles have the power to steer a football.",
        "Two things happening on the same afternoon does not mean the chestnut caused the goals.",
        "Carrying two chestnuts next Saturday will guarantee four goals.",
      ],
      correctIndex: 1,
      explanation: "Practice and sharp kicking scored those goals; the chestnut in your pocket was merely a coincidence.",
      speakFrame: "The chestnut was a coincidence, not the cause, because ___.",
    },
    {
      id: "lv-y3",
      tier: "young",
      situation: "Statement on the brass lock: 'Nobody stepped into the art room after noon, and at two o'clock someone painted a yellow boat on the easel.'",
      prompt: "Why cannot both halves of that statement be true together?",
      options: [
        "Yellow paint dries faster before lunch than in the afternoon.",
        "Two o'clock in the afternoon comes earlier than twelve noon.",
        "Painting on the easel at two o'clock meant someone was inside the room after noon.",
      ],
      correctIndex: 2,
      explanation: "Claiming nobody entered after noon directly contradicts someone standing at the easel painting two hours later.",
      speakFrame: "Those two parts clash because ___.",
    },
    {
      id: "lv-o1",
      tier: "older",
      situation: "Argument on the ring: 'Two cyclists from Green Wheel Club forgot their lights, so nobody in Green Wheel Club cares about evening safety.'",
      prompt: "Which logical flaw makes that claim unfair?",
      options: [
        "Hasty generalization: judging an entire club from two forgetful riders leaps far past the evidence.",
        "Backward cause: forgetting bike lights proves the sun stayed up all night.",
        "Circular wording: the speaker repeats the club's name twice in one sentence.",
      ],
      correctIndex: 0,
      explanation: "Stretching two examples into a verdict on thirty riders is a classic hasty generalization.",
      speakFrame: "Two riders cannot prove the whole club is careless because ___.",
    },
    {
      id: "lv-o2",
      tier: "older",
      situation: "Argument on the ring: 'Iced sugarcane juice sales climb in June, and sunhat sales climb in June too. Drinking sugarcane juice must make people buy sunhats!'",
      prompt: "What hidden third cause actually explains both climbs?",
      options: [
        "Hat stalls hand out free sugarcane juice only during cool December weeks.",
        "Hot, bright June weather makes shoppers want both cold drinks and shade hats.",
        "Putting on a sunhat indoors makes people forget to drink water.",
      ],
      correctIndex: 1,
      explanation: "Two trends rising together often share an outside cause: fierce June sunshine drives demand for cool drinks and hats alike.",
      speakFrame: "Juice does not cause hat sales; instead, ___ causes both.",
    },
    {
      id: "lv-o3",
      tier: "older",
      situation: "Argument on the ring: 'My study lamp went dark at 8:30 PM, so the whole town's electricity grid must have cut out at 8:30 PM.'",
      prompt: "Why does that deduction fail?",
      options: [
        "Town power stations always shut down whenever one bedroom bulb wears out.",
        "Desk lamps only burn out during town-wide evening blackouts.",
        "One worn bulb or loose plug explains a dark desk lamp without proving the town lost power.",
      ],
      correctIndex: 2,
      explanation: "A single dark lamp has simple local explanations like a blown bulb; you must check wider lights before claiming a blackout.",
      speakFrame: "One dark lamp only proves ___, not ___.",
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
