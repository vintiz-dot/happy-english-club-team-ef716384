-- Defend My Level: a starter question bank, as DRAFTS for a teacher to check (10 Dec 2026)
-- ====================================================================================
-- The adaptive test (20261205150000) has been live since 5 Dec, but its bank
-- was empty, so every child still got the old staged test. Filling it ten
-- drafts at a time from the "Draft" button would take weeks. This loads a
-- starter set written in one sitting to one specification:
--   240 multiple-choice questions: 6 levels (Pre-A1 to C1) x 4 skills
--   (grammar, vocabulary, reading, listening) x 10, and 18 writing tasks
--   (3 per level).
--
-- EVERY ROW IS A DRAFT (status 'draft', source 'ai_draft', no reviewer). None
-- is asked of a child, and no level becomes "ready", until a teacher approves
-- it in Admin > Level Defence > Question bank; the table's own rule
-- (defense_items_reviewed) refuses a live question nobody checked. A teacher
-- may edit or retire any of them there.
--
-- Listening scripts are read by the device's voice, which does NOT say the
-- speaker labels ("Tom: ..."), and the voices are not matched to a boy or a
-- girl. So every dialogue names the person it asks about inside the spoken
-- words, and no question depends on telling the voices apart.
--
-- The right answer's place (correct_index) is spread evenly over the four
-- places. difficulty and difficulty_prior are the level's starting value, the
-- same numbers cat-engine.ts priorDifficulty gives (defend-starter-bank.test.mjs
-- holds that, and that each question passes the same checks as one a teacher types).
--
-- Safe to run twice: a question already in the bank (same skill, level,
-- words, passage and script) is not added again.

INSERT INTO public.defense_items
  (kind, skill, cefr_level, descriptor, passage, audio_script, prompt, options, correct_index,
   explanation, expected_words, difficulty, difficulty_prior, status, source)
SELECT x.kind, x.skill, x.cefr_level, x.descriptor, x.passage, x.audio_script, x.prompt, x.options, x.correct_index,
       x.explanation, x.expected_words, p.b, p.b, 'draft', 'ai_draft'
FROM jsonb_to_recordset($bank$[
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "I ___ a boy.",
  "options": [
   "are",
   "be",
   "is",
   "am"
  ],
  "correct_index": 3,
  "explanation": "I + am.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "She ___ my sister.",
  "options": [
   "be",
   "is",
   "am",
   "are"
  ],
  "correct_index": 1,
  "explanation": "She + is.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "He ___ got a red bike.",
  "options": [
   "has",
   "are",
   "is",
   "have"
  ],
  "correct_index": 0,
  "explanation": "He + has got.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "This is ___ apple.",
  "options": [
   "many",
   "a",
   "two",
   "an"
  ],
  "correct_index": 3,
  "explanation": "An before a vowel sound.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "I have two ___.",
  "options": [
   "cates",
   "cats",
   "cat",
   "a cat"
  ],
  "correct_index": 1,
  "explanation": "Plural with -s.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "___ is your name?",
  "options": [
   "Where",
   "What",
   "How",
   "Who"
  ],
  "correct_index": 1,
  "explanation": "What is your name?",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "I ___ swim.",
  "options": [
   "is",
   "am",
   "can",
   "cans"
  ],
  "correct_index": 2,
  "explanation": "Can + verb.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "The cat is ___ the box.",
  "options": [
   "to",
   "for",
   "of",
   "in"
  ],
  "correct_index": 3,
  "explanation": "Preposition of place.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "I ___ like fish.",
  "options": [
   "don't",
   "not",
   "isn't",
   "no"
  ],
  "correct_index": 0,
  "explanation": "Negative with don't.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "Pre-A1",
  "descriptor": "Uses a few very basic structures (be, have got, can, plurals).",
  "passage": null,
  "audio_script": null,
  "prompt": "___ you like milk?",
  "options": [
   "Are",
   "Is",
   "Do",
   "Does"
  ],
  "correct_index": 2,
  "explanation": "Question with do + you.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "A ___ says \"woof\".",
  "options": [
   "dog",
   "bird",
   "fish",
   "cat"
  ],
  "correct_index": 0,
  "explanation": "Animal sounds.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "A banana is ___.",
  "options": [
   "black",
   "purple",
   "yellow",
   "blue"
  ],
  "correct_index": 2,
  "explanation": "Colours.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "You see with your ___.",
  "options": [
   "feet",
   "eyes",
   "hands",
   "ears"
  ],
  "correct_index": 1,
  "explanation": "Parts of the body.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "My mother's mother is my ___.",
  "options": [
   "aunt",
   "sister",
   "brother",
   "grandmother"
  ],
  "correct_index": 3,
  "explanation": "Family words.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "One, two, three, ___.",
  "options": [
   "six",
   "nine",
   "four",
   "ten"
  ],
  "correct_index": 2,
  "explanation": "Numbers in order.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "You wear ___ on your feet.",
  "options": [
   "a hat",
   "a shirt",
   "shoes",
   "glasses"
  ],
  "correct_index": 2,
  "explanation": "Clothes.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "I drink ___.",
  "options": [
   "cake",
   "bread",
   "rice",
   "milk"
  ],
  "correct_index": 3,
  "explanation": "Food and drink.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "You sit on a ___.",
  "options": [
   "chair",
   "door",
   "book",
   "window"
  ],
  "correct_index": 0,
  "explanation": "Things in a room.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "We sleep in a ___.",
  "options": [
   "desk",
   "bed",
   "bag",
   "cup"
  ],
  "correct_index": 1,
  "explanation": "Things at home.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "Pre-A1",
  "descriptor": "Knows isolated everyday words: family, colours, animals, numbers, things at home.",
  "passage": null,
  "audio_script": null,
  "prompt": "A ___ can fly.",
  "options": [
   "horse",
   "bird",
   "dog",
   "fish"
  ],
  "correct_index": 1,
  "explanation": "Animals.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "This is Tom. He is seven. He has a black dog.",
  "audio_script": null,
  "prompt": "How old is Tom?",
  "options": [
   "Seven",
   "Six",
   "Nine",
   "Eight"
  ],
  "correct_index": 0,
  "explanation": "He is seven.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "Anna has a red ball. The ball is under the table.",
  "audio_script": null,
  "prompt": "Where is the ball?",
  "options": [
   "On the table",
   "On the chair",
   "Under the table",
   "In the bag"
  ],
  "correct_index": 2,
  "explanation": "Under the table.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "I am Sam. I like apples. I don't like bananas.",
  "audio_script": null,
  "prompt": "What does Sam like?",
  "options": [
   "Apples",
   "Bananas",
   "Grapes",
   "Oranges"
  ],
  "correct_index": 0,
  "explanation": "I like apples.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "This is my family. I have one brother and two sisters.",
  "audio_script": null,
  "prompt": "How many sisters are there?",
  "options": [
   "One",
   "Two",
   "Three",
   "Four"
  ],
  "correct_index": 1,
  "explanation": "Two sisters.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "Look at the cat. It is small and white. It is on the bed.",
  "audio_script": null,
  "prompt": "What colour is the cat?",
  "options": [
   "Black",
   "Grey",
   "Brown",
   "White"
  ],
  "correct_index": 3,
  "explanation": "Small and white.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "Ben has a kite. Ben and his dad fly the kite in the park.",
  "audio_script": null,
  "prompt": "Where do they fly the kite?",
  "options": [
   "In the park",
   "At home",
   "At the beach",
   "At school"
  ],
  "correct_index": 0,
  "explanation": "In the park.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "Mum is in the kitchen. She is making a cake.",
  "audio_script": null,
  "prompt": "What is Mum making?",
  "options": [
   "A sandwich",
   "A kite",
   "A pizza",
   "A cake"
  ],
  "correct_index": 3,
  "explanation": "She is making a cake.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "Lucy has a new bag. It is green. Her books are in the bag.",
  "audio_script": null,
  "prompt": "What is in the bag?",
  "options": [
   "Her shoes",
   "Her toys",
   "Her pencils",
   "Her books"
  ],
  "correct_index": 3,
  "explanation": "Her books are in the bag.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "The boys are playing football. The girls are reading books.",
  "audio_script": null,
  "prompt": "What are the girls doing?",
  "options": [
   "Reading",
   "Singing",
   "Playing football",
   "Swimming"
  ],
  "correct_index": 0,
  "explanation": "The girls are reading books.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands very short, simple sentences about familiar things.",
  "passage": "It is Monday. Kim goes to school by bus.",
  "audio_script": null,
  "prompt": "How does Kim go to school?",
  "options": [
   "By bike",
   "By bus",
   "By car",
   "By train"
  ],
  "correct_index": 1,
  "explanation": "By bus.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Hello. My name is Lily. I am six years old.",
  "prompt": "How old is Lily?",
  "options": [
   "Five",
   "Eight",
   "Six",
   "Seven"
  ],
  "correct_index": 2,
  "explanation": "I am six years old.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Look! The dog is under the chair.",
  "prompt": "Where is the dog?",
  "options": [
   "On the chair",
   "Under the chair",
   "On the bed",
   "In the box"
  ],
  "correct_index": 1,
  "explanation": "Under the chair.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "I have a blue pencil and a red book.",
  "prompt": "What colour is the book?",
  "options": [
   "Blue",
   "Yellow",
   "Red",
   "Green"
  ],
  "correct_index": 2,
  "explanation": "A red book; the pencil is blue.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Tom: Do you like fish, Anna? Anna: No, I don't. I like chicken.",
  "prompt": "What does Anna like?",
  "options": [
   "Fish",
   "Chicken",
   "Eggs",
   "Rice"
  ],
  "correct_index": 1,
  "explanation": "She says she likes chicken, not fish.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "This is my brother Ben. He can ride a bike.",
  "prompt": "What can Ben do?",
  "options": [
   "Swim",
   "Ride a bike",
   "Ride a horse",
   "Play the piano"
  ],
  "correct_index": 1,
  "explanation": "He can ride a bike.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "There are three birds in the tree.",
  "prompt": "How many birds are there?",
  "options": [
   "Five",
   "Two",
   "Three",
   "Four"
  ],
  "correct_index": 2,
  "explanation": "Three birds.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Mum: Where is your hat, Sam? Sam: It is in my bag, Mum.",
  "prompt": "Where is Sam's hat?",
  "options": [
   "On his head",
   "Under the bed",
   "On the table",
   "In his bag"
  ],
  "correct_index": 3,
  "explanation": "It is in his bag.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "It is a big animal. It is grey. It has a very long nose.",
  "prompt": "What animal is it?",
  "options": [
   "A mouse",
   "A monkey",
   "An elephant",
   "A tiger"
  ],
  "correct_index": 2,
  "explanation": "Big, grey, long nose.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Today is my birthday. I have a new robot.",
  "prompt": "What does the child have?",
  "options": [
   "A kite",
   "A robot",
   "A ball",
   "A doll"
  ],
  "correct_index": 1,
  "explanation": "A new robot.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "Pre-A1",
  "descriptor": "Understands short, very simple sentences spoken slowly and clearly.",
  "passage": null,
  "audio_script": "Good morning, children. Open your books, please.",
  "prompt": "What does the teacher say?",
  "options": [
   "Close your books",
   "Stand up",
   "Sit down",
   "Open your books"
  ],
  "correct_index": 3,
  "explanation": "Open your books, please.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "Pre-A1",
  "descriptor": "Writes simple isolated words and very short sentences.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write three sentences about your family.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 15
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "Pre-A1",
  "descriptor": "Writes simple isolated words and very short sentences.",
  "passage": null,
  "audio_script": null,
  "prompt": "What is your favourite animal? Write three sentences about it.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 15
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "Pre-A1",
  "descriptor": "Writes simple isolated words and very short sentences.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write three sentences about your classroom. What can you see?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 15
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "My brother ___ football every Saturday.",
  "options": [
   "is play",
   "playing",
   "plays",
   "play"
  ],
  "correct_index": 2,
  "explanation": "Present simple, he + -s.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "There ___ two books on the desk.",
  "options": [
   "be",
   "are",
   "has",
   "is"
  ],
  "correct_index": 1,
  "explanation": "There are + plural.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "She ___ like coffee.",
  "options": [
   "not",
   "isn't",
   "doesn't",
   "don't"
  ],
  "correct_index": 2,
  "explanation": "Negative with doesn't.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ your father work in a bank?",
  "options": [
   "Are",
   "Does",
   "Do",
   "Is"
  ],
  "correct_index": 1,
  "explanation": "Question with does.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "We ___ at home yesterday.",
  "options": [
   "was",
   "is",
   "were",
   "are"
  ],
  "correct_index": 2,
  "explanation": "Past of be with we.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "Look! The baby ___.",
  "options": [
   "is sleeping",
   "sleep",
   "are sleeping",
   "sleeping"
  ],
  "correct_index": 0,
  "explanation": "Present continuous for now.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "This is my sister. ___ name is Hoa.",
  "options": [
   "She",
   "His",
   "Her",
   "Its"
  ],
  "correct_index": 2,
  "explanation": "Possessive adjective.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "There aren't ___ eggs in the fridge.",
  "options": [
   "any",
   "much",
   "a",
   "some"
  ],
  "correct_index": 0,
  "explanation": "Any in negatives.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "I get up ___ seven o'clock.",
  "options": [
   "on",
   "at",
   "to",
   "in"
  ],
  "correct_index": 1,
  "explanation": "At + clock time.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A1",
  "descriptor": "Uses basic sentence patterns: present simple, there is/are, simple past of be.",
  "passage": null,
  "audio_script": null,
  "prompt": "Can you help ___, please?",
  "options": [
   "I",
   "my",
   "mine",
   "me"
  ],
  "correct_index": 3,
  "explanation": "Object pronoun.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "A ___ works in a hospital and helps sick people.",
  "options": [
   "doctor",
   "driver",
   "farmer",
   "teacher"
  ],
  "correct_index": 0,
  "explanation": "Jobs.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "We have breakfast in the ___.",
  "options": [
   "morning",
   "afternoon",
   "evening",
   "night"
  ],
  "correct_index": 0,
  "explanation": "Times of day.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "It's raining. Take your ___.",
  "options": [
   "sunglasses",
   "kite",
   "ball",
   "umbrella"
  ],
  "correct_index": 3,
  "explanation": "Weather things.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "The day after Monday is ___.",
  "options": [
   "Friday",
   "Tuesday",
   "Wednesday",
   "Sunday"
  ],
  "correct_index": 1,
  "explanation": "Days of the week.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "I'm ___. Can I have some water, please?",
  "options": [
   "cold",
   "hungry",
   "thirsty",
   "tired"
  ],
  "correct_index": 2,
  "explanation": "Feelings.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "You can buy food at the ___.",
  "options": [
   "park",
   "supermarket",
   "cinema",
   "library"
  ],
  "correct_index": 1,
  "explanation": "Places in town.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "My father's brother is my ___.",
  "options": [
   "uncle",
   "aunt",
   "grandfather",
   "cousin"
  ],
  "correct_index": 0,
  "explanation": "Family words.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "We wear a coat when the weather is ___.",
  "options": [
   "cold",
   "hot",
   "warm",
   "sunny"
  ],
  "correct_index": 0,
  "explanation": "Weather.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "She ___ a shower every morning.",
  "options": [
   "makes",
   "does",
   "goes",
   "takes"
  ],
  "correct_index": 3,
  "explanation": "Take a shower.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A1",
  "descriptor": "Has a basic stock of words for everyday needs: routines, places, jobs, weather.",
  "passage": null,
  "audio_script": null,
  "prompt": "The opposite of \"big\" is ___.",
  "options": [
   "tall",
   "old",
   "small",
   "long"
  ],
  "correct_index": 2,
  "explanation": "Opposites.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "My name is Minh. I am ten years old. I live in a small house with my parents and my little sister. My school is near my house, so I walk there every day.",
  "audio_script": null,
  "prompt": "How does Minh get to school?",
  "options": [
   "He walks",
   "By bike",
   "By bus",
   "By car"
  ],
  "correct_index": 0,
  "explanation": "He walks there every day.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Sara gets up at six o'clock. She has breakfast at half past six. Then she goes to school at seven.",
  "audio_script": null,
  "prompt": "What time does Sara have breakfast?",
  "options": [
   "At six o'clock",
   "At half past seven",
   "At half past six",
   "At seven o'clock"
  ],
  "correct_index": 2,
  "explanation": "Breakfast at half past six.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Our classroom is big. There are twenty desks and a white board. There aren't any computers.",
  "audio_script": null,
  "prompt": "How many desks are there?",
  "options": [
   "Twelve",
   "Two",
   "Twenty",
   "Ten"
  ],
  "correct_index": 2,
  "explanation": "Twenty desks.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Tom likes sports. He plays football on Mondays and he goes swimming on Fridays. He doesn't like tennis.",
  "audio_script": null,
  "prompt": "When does Tom go swimming?",
  "options": [
   "Every day",
   "On Mondays",
   "On Sundays",
   "On Fridays"
  ],
  "correct_index": 3,
  "explanation": "Swimming on Fridays.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "This is a photo of my family. My dad is tall and has short black hair. My mum has long brown hair. My brother is a baby.",
  "audio_script": null,
  "prompt": "Who has long hair?",
  "options": [
   "Grandma",
   "The baby",
   "Mum",
   "Dad"
  ],
  "correct_index": 2,
  "explanation": "Mum has long brown hair.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "The park is next to the school. There is a small lake in the park. Children can play there, but they can't swim in the lake.",
  "audio_script": null,
  "prompt": "What can't children do in the park?",
  "options": [
   "Swim in the lake",
   "Walk",
   "Play with friends",
   "Sit"
  ],
  "correct_index": 0,
  "explanation": "They can't swim in the lake.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Hi Ben, I am at the beach with my family. It is hot and sunny. We eat ice cream every day. See you soon! Kate",
  "audio_script": null,
  "prompt": "Where is Kate?",
  "options": [
   "At the beach",
   "At school",
   "In the mountains",
   "At home"
  ],
  "correct_index": 0,
  "explanation": "At the beach with her family.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Lan has a pet rabbit. Its name is Snow because it is white. It eats carrots and sleeps in a small box.",
  "audio_script": null,
  "prompt": "Why is the rabbit's name Snow?",
  "options": [
   "Because it is small",
   "Because it is white",
   "Because it likes snow",
   "Because it is cold"
  ],
  "correct_index": 1,
  "explanation": "Snow because it is white.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "The shop opens at nine in the morning and closes at five in the afternoon. It is closed on Sundays.",
  "audio_script": null,
  "prompt": "When is the shop closed all day?",
  "options": [
   "On Sundays",
   "On Mondays",
   "On Fridays",
   "On Saturdays"
  ],
  "correct_index": 0,
  "explanation": "Closed on Sundays.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A1",
  "descriptor": "Understands short simple texts a sentence at a time, picking out familiar names and words.",
  "passage": "Nam wants to buy a new book. The book is five dollars, but he has only three dollars.",
  "audio_script": null,
  "prompt": "How much more money does Nam need?",
  "options": [
   "Eight dollars",
   "Two dollars",
   "Three dollars",
   "Five dollars"
  ],
  "correct_index": 1,
  "explanation": "Five minus three.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Hi, I'm David. I'm from Canada. I'm eleven years old and I have two brothers.",
  "prompt": "Where is David from?",
  "options": [
   "England",
   "Canada",
   "Australia",
   "America"
  ],
  "correct_index": 1,
  "explanation": "I'm from Canada.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Anna: What time is your English lesson, Tom? Tom: It starts at four o'clock.",
  "prompt": "What time does Tom's lesson start?",
  "options": [
   "At ten o'clock",
   "At two o'clock",
   "At four o'clock",
   "At five o'clock"
  ],
  "correct_index": 2,
  "explanation": "It starts at four.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Mum: What do you want for lunch, Ben? Ben: Can I have chicken and rice, please?",
  "prompt": "What does Ben want for lunch?",
  "options": [
   "Chicken and bread",
   "Noodles",
   "Fish and rice",
   "Chicken and rice"
  ],
  "correct_index": 3,
  "explanation": "Chicken and rice.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "My bedroom is small. There is a bed, a desk and a big window. My cat sleeps on the bed.",
  "prompt": "Where does the cat sleep?",
  "options": [
   "Under the bed",
   "On the desk",
   "Next to the window",
   "On the bed"
  ],
  "correct_index": 3,
  "explanation": "On the bed.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "On Saturdays I play basketball with my friends. On Sundays I visit my grandma.",
  "prompt": "What does the speaker do on Sundays?",
  "options": [
   "Visits Grandma",
   "Goes to school",
   "Meets friends",
   "Plays basketball"
  ],
  "correct_index": 0,
  "explanation": "On Sundays I visit my grandma.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Excuse me, where is the library? Oh, the library? It's next to the bank.",
  "prompt": "Where is the library?",
  "options": [
   "Next to the bank",
   "Near the school",
   "Next to the park",
   "Behind the bank"
  ],
  "correct_index": 0,
  "explanation": "Next to the bank.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "This T-shirt is ten dollars and those shoes are thirty dollars.",
  "prompt": "How much is the T-shirt?",
  "options": [
   "Three dollars",
   "Thirty dollars",
   "Ten dollars",
   "Twenty dollars"
  ],
  "correct_index": 2,
  "explanation": "The T-shirt is ten; the shoes are thirty.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Tom: Is your sister a teacher, Mai? Mai: No, she isn't. My sister is a nurse.",
  "prompt": "What is Mai's sister's job?",
  "options": [
   "A teacher",
   "A nurse",
   "A doctor",
   "A student"
  ],
  "correct_index": 1,
  "explanation": "She is a nurse.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "It's cold and windy today, so wear your jacket.",
  "prompt": "What is the weather like?",
  "options": [
   "Warm and windy",
   "Hot and rainy",
   "Hot and sunny",
   "Cold and windy"
  ],
  "correct_index": 3,
  "explanation": "Cold and windy.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A1",
  "descriptor": "Understands slow, clear speech about familiar everyday things.",
  "passage": null,
  "audio_script": "Dad: Where's Anna? Mum: Anna is in the garden. She's playing with the dog.",
  "prompt": "What is Anna doing?",
  "options": [
   "Sleeping",
   "Watering the flowers",
   "Playing with the dog",
   "Reading a book"
  ],
  "correct_index": 2,
  "explanation": "Playing with the dog.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A1",
  "descriptor": "Writes simple phrases and sentences about themselves and familiar people.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write about your day. What do you do in the morning, in the afternoon and in the evening?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 30
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A1",
  "descriptor": "Writes simple phrases and sentences about themselves and familiar people.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write about your best friend. What does he or she look like? What do you do together?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 30
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A1",
  "descriptor": "Writes simple phrases and sentences about themselves and familiar people.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write about your home. How many rooms are there? Which room do you like best?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 30
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "We ___ to the zoo last weekend.",
  "options": [
   "go",
   "gone",
   "going",
   "went"
  ],
  "correct_index": 3,
  "explanation": "Past simple, irregular.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "This book is ___ than that one.",
  "options": [
   "most interesting",
   "interesting",
   "more interesting",
   "interestinger"
  ],
  "correct_index": 2,
  "explanation": "Comparative of a long adjective.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "I ___ my homework when the phone rang.",
  "options": [
   "do",
   "am doing",
   "was doing",
   "have done"
  ],
  "correct_index": 2,
  "explanation": "Past continuous for an action in progress.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "Have you ever ___ sushi?",
  "options": [
   "eaten",
   "eat",
   "ate",
   "eating"
  ],
  "correct_index": 0,
  "explanation": "Present perfect, past participle.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "You ___ wear a helmet when you ride a motorbike. It's the law.",
  "options": [
   "must",
   "might",
   "can",
   "would"
  ],
  "correct_index": 0,
  "explanation": "Obligation.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "How ___ water do you drink every day?",
  "options": [
   "much",
   "many",
   "long",
   "often"
  ],
  "correct_index": 0,
  "explanation": "Much with uncountable nouns.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "Look at those black clouds! It ___ rain.",
  "options": [
   "went to",
   "is going to",
   "is going",
   "goes to"
  ],
  "correct_index": 1,
  "explanation": "Going to for a prediction from what we see.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "She is the ___ student in our class.",
  "options": [
   "most tall",
   "tallest",
   "taller",
   "tall"
  ],
  "correct_index": 1,
  "explanation": "Superlative.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "If it rains tomorrow, we ___ at home.",
  "options": [
   "will stay",
   "staying",
   "are stay",
   "stayed"
  ],
  "correct_index": 0,
  "explanation": "First conditional.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "A2",
  "descriptor": "Uses simple structures correctly: past simple, comparatives, going to, must.",
  "passage": null,
  "audio_script": null,
  "prompt": "He went to the shop ___ some milk.",
  "options": [
   "to buy",
   "for buy",
   "buy",
   "bought"
  ],
  "correct_index": 0,
  "explanation": "Infinitive of purpose.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "I had a terrible ___, so I went to the dentist.",
  "options": [
   "headache",
   "toothache",
   "cold",
   "stomach ache"
  ],
  "correct_index": 1,
  "explanation": "Health problems.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "Please ___ off the lights when you leave the room.",
  "options": [
   "do",
   "make",
   "close",
   "turn"
  ],
  "correct_index": 3,
  "explanation": "Turn off.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "The film was so ___ that I fell asleep.",
  "options": [
   "boring",
   "interesting",
   "exciting",
   "bored"
  ],
  "correct_index": 0,
  "explanation": "-ing adjective for the thing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "Can I ___ your pen for a minute? I left mine at home.",
  "options": [
   "pay",
   "give",
   "borrow",
   "lend"
  ],
  "correct_index": 2,
  "explanation": "Borrow from someone.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "Our flight was ___ because of bad weather, so we waited three hours.",
  "options": [
   "arrived",
   "booked",
   "landed",
   "delayed"
  ],
  "correct_index": 3,
  "explanation": "Travel words.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "She won the race, so she felt very ___.",
  "options": [
   "lonely",
   "proud",
   "sad",
   "afraid"
  ],
  "correct_index": 1,
  "explanation": "Feelings.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "You should ___ your hands before you eat.",
  "options": [
   "brush",
   "wash",
   "sweep",
   "tidy"
  ],
  "correct_index": 1,
  "explanation": "Daily habits.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "How much does this jacket ___?",
  "options": [
   "buy",
   "pay",
   "cost",
   "spend"
  ],
  "correct_index": 2,
  "explanation": "Shopping.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "A person who cooks food in a restaurant is a ___.",
  "options": [
   "waiter",
   "customer",
   "farmer",
   "chef"
  ],
  "correct_index": 3,
  "explanation": "Jobs.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "A2",
  "descriptor": "Has enough vocabulary for routine everyday situations: travel, health, shopping, feelings.",
  "passage": null,
  "audio_script": null,
  "prompt": "It's very ___ in the library. Nobody is talking.",
  "options": [
   "quiet",
   "loud",
   "noisy",
   "crowded"
  ],
  "correct_index": 0,
  "explanation": "Describing places.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Last Saturday, Mai and her family visited her grandparents in the countryside. They went by train because her father doesn't like driving long distances. In the afternoon, Mai helped her grandfather feed the chickens. She wants to go back next month.",
  "audio_script": null,
  "prompt": "Why did they travel by train?",
  "options": [
   "Her father dislikes long drives",
   "Their car was at the garage that day",
   "Mai loves trains",
   "The train is cheaper"
  ],
  "correct_index": 0,
  "explanation": "Her father doesn't like driving long distances.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Notice: The school library will be closed on Thursday and Friday this week because workers are painting the walls. Please return your books on Wednesday or next Monday.",
  "audio_script": null,
  "prompt": "When can students return books?",
  "options": [
   "Any day this week",
   "On Wednesday or next Monday",
   "On Thursday or Friday",
   "Only on Wednesday"
  ],
  "correct_index": 1,
  "explanation": "Return on Wednesday or next Monday.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Peter started learning the guitar two years ago. At first it was difficult and his fingers hurt. Now he practises for thirty minutes every day and can play ten songs. Next month he is going to play in a school concert.",
  "audio_script": null,
  "prompt": "What is Peter going to do next month?",
  "options": [
   "Learn ten songs",
   "Buy a new guitar",
   "Play in a concert",
   "Start guitar lessons"
  ],
  "correct_index": 2,
  "explanation": "He is going to play in a school concert.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Hi Jenny, thanks for inviting me to your party on Saturday. I'm sorry, but I can't come because I have a swimming competition that day. Can we meet on Sunday instead? Love, Kim",
  "audio_script": null,
  "prompt": "Why can't Kim come to the party?",
  "options": [
   "She has a competition",
   "She is sick",
   "She wasn't invited",
   "She is busy on Sunday"
  ],
  "correct_index": 0,
  "explanation": "A swimming competition that day.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Elephants are the largest land animals. They live in family groups and the oldest female is the leader. Elephants can eat for up to sixteen hours a day, and they drink a lot of water.",
  "audio_script": null,
  "prompt": "Who leads an elephant family?",
  "options": [
   "The largest male",
   "The fastest elephant",
   "The oldest female",
   "The youngest elephant"
  ],
  "correct_index": 2,
  "explanation": "The oldest female is the leader.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "The new sports centre has a swimming pool, a gym and two tennis courts. It is open every day from 7 a.m. to 9 p.m. Students pay half price if they show their student card.",
  "audio_script": null,
  "prompt": "How can students pay less?",
  "options": [
   "By coming every day",
   "By coming early in the morning",
   "By showing a student card",
   "By playing tennis"
  ],
  "correct_index": 2,
  "explanation": "Half price with a student card.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Yesterday Tom lost his phone on the bus. He was very worried. Luckily, the bus driver found it under a seat and called Tom's mother. Tom got his phone back the same evening.",
  "audio_script": null,
  "prompt": "Who found the phone?",
  "options": [
   "Tom",
   "The bus driver",
   "Tom's mother",
   "A passenger"
  ],
  "correct_index": 1,
  "explanation": "The bus driver found it.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Many people think bats are birds, but they are not. Bats are mammals, and they are the only mammals that can really fly. Most bats sleep during the day and look for food at night.",
  "audio_script": null,
  "prompt": "When do most bats look for food?",
  "options": [
   "All the time",
   "At night",
   "In the morning",
   "During the day"
  ],
  "correct_index": 1,
  "explanation": "They look for food at night.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "Linh wanted to make a cake for her mum's birthday. She had flour, sugar and butter, but there weren't any eggs. She went to the shop, but it was closed. In the end, her neighbour gave her three eggs.",
  "audio_script": null,
  "prompt": "Where did Linh get the eggs?",
  "options": [
   "From the shop",
   "From her neighbour",
   "From the fridge",
   "From her mum"
  ],
  "correct_index": 1,
  "explanation": "Her neighbour gave her three eggs.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "A2",
  "descriptor": "Understands short simple texts on familiar matters, such as messages, notices and stories.",
  "passage": "This week only: buy two T-shirts and get a third one free. T-shirts are 8 dollars each. Offer ends on Sunday.",
  "audio_script": null,
  "prompt": "How much do you pay for three T-shirts this week?",
  "options": [
   "24 dollars",
   "8 dollars",
   "16 dollars",
   "12 dollars"
  ],
  "correct_index": 2,
  "explanation": "Pay for two at 8 dollars; the third is free.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Anna: Did you go to the cinema yesterday, Ben? Ben: No, I wanted to, but I had too much homework. I stayed at home.",
  "prompt": "What did Ben do yesterday?",
  "options": [
   "He played football",
   "He went to the cinema",
   "He visited a friend",
   "He stayed at home"
  ],
  "correct_index": 3,
  "explanation": "He stayed at home.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Attention, please. The train to the city centre will leave from platform three, not platform five. It is ten minutes late.",
  "prompt": "Which platform does the train leave from?",
  "options": [
   "Platform two",
   "Platform three",
   "Platform ten",
   "Platform five"
  ],
  "correct_index": 1,
  "explanation": "Platform three, not five.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Mum: Would you like the blue jacket or the black one, Sam? Sam: The black one looks nicer, but it's too small. I'll take the blue one.",
  "prompt": "Which jacket does Sam choose?",
  "options": [
   "The small one",
   "The black one",
   "The blue one",
   "Neither jacket"
  ],
  "correct_index": 2,
  "explanation": "I'll take the blue one.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Tomorrow morning will be cloudy, but in the afternoon the sun will come out. Take a sweater for the evening because it will get cold.",
  "prompt": "What will the weather be like tomorrow afternoon?",
  "options": [
   "Cold",
   "Rainy",
   "Cloudy",
   "Sunny"
  ],
  "correct_index": 3,
  "explanation": "In the afternoon the sun will come out.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Tom: How was your holiday, Lucy? Lucy: Great, Tom! We stayed in a small hotel near the beach. I swam every day, but my brother was afraid of the water.",
  "prompt": "Who was afraid of the water?",
  "options": [
   "Lucy's brother",
   "Lucy's father",
   "Lucy",
   "Tom"
  ],
  "correct_index": 0,
  "explanation": "Her brother was afraid of the water.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Ben: Mum, can I go to Nam's house? Mum: Yes, Ben, but first you have to tidy your room. And be home before six.",
  "prompt": "What must Ben do first?",
  "options": [
   "Come home",
   "Do his homework",
   "Call Nam",
   "Tidy his room"
  ],
  "correct_index": 3,
  "explanation": "First you have to tidy your room.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Hi, this is a message for Anna. It's Lucy. I can't meet you at the park at three. Can we meet at four at the library instead? Call me back.",
  "prompt": "Where does Lucy want to meet now?",
  "options": [
   "At school",
   "At Anna's house",
   "At the library",
   "At the park"
  ],
  "correct_index": 2,
  "explanation": "At four at the library instead.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "For your homework, read pages twenty to twenty-five and answer the questions on page twenty-six. Don't write the answers in your book. Use your notebook.",
  "prompt": "Where should students write the answers?",
  "options": [
   "On page twenty-six",
   "In their books",
   "On the board",
   "In their notebooks"
  ],
  "correct_index": 3,
  "explanation": "Use your notebook.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Mai: I'd like to join the art club. How much is it? Teacher: It's free for students, Mai, but you need to bring your own paints.",
  "prompt": "What does Mai need to bring?",
  "options": [
   "A student card",
   "Her own paper",
   "Some money",
   "Her own paints"
  ],
  "correct_index": 3,
  "explanation": "Bring your own paints.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "A2",
  "descriptor": "Catches the main point in short, clear, simple messages and conversations.",
  "passage": null,
  "audio_script": "Last year I couldn't swim at all. Then I had lessons every week. Now I can swim fifty metres without stopping.",
  "prompt": "What is true about the speaker now?",
  "options": [
   "The speaker can swim fifty metres",
   "The speaker has just started lessons",
   "The speaker can't swim at all",
   "The speaker teaches swimming"
  ],
  "correct_index": 0,
  "explanation": "Now I can swim fifty metres.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A2",
  "descriptor": "Writes a series of simple sentences linked with and, but and because.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write an email to a friend about what you did last weekend. Say where you went, who you were with and what you enjoyed.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 50
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A2",
  "descriptor": "Writes a series of simple sentences linked with and, but and because.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write about your favourite holiday or festival. When is it? What do people do? Why do you like it?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 50
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "A2",
  "descriptor": "Writes a series of simple sentences linked with and, but and because.",
  "passage": null,
  "audio_script": null,
  "prompt": "Your friend wants to visit your town. Write a message. Say what he or she can see and do there.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 50
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "I ___ in this town since I was five.",
  "options": [
   "lived",
   "am living",
   "have lived",
   "live"
  ],
  "correct_index": 2,
  "explanation": "Present perfect with since.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "When we arrived at the cinema, the film ___.",
  "options": [
   "would already start",
   "had already started",
   "already starts",
   "has already started"
  ],
  "correct_index": 1,
  "explanation": "Past perfect for the earlier action.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "If I ___ more money, I would buy a new laptop.",
  "options": [
   "will have",
   "had",
   "have",
   "would have"
  ],
  "correct_index": 1,
  "explanation": "Second conditional.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "This bridge ___ in 1990.",
  "options": [
   "was built",
   "is built",
   "has built",
   "built"
  ],
  "correct_index": 0,
  "explanation": "Past passive.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "She asked me where ___.",
  "options": [
   "did I live",
   "I lived",
   "do I live",
   "lived I"
  ],
  "correct_index": 1,
  "explanation": "Word order in a reported question.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "My grandfather ___ smoke, but he stopped ten years ago.",
  "options": [
   "is used to",
   "use to",
   "was used to",
   "used to"
  ],
  "correct_index": 3,
  "explanation": "Used to for a past habit.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "The girl ___ sits next to me is from Japan.",
  "options": [
   "which",
   "where",
   "who",
   "whose"
  ],
  "correct_index": 2,
  "explanation": "Relative pronoun for a person.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "I'm really looking forward ___ you again.",
  "options": [
   "to see",
   "seeing",
   "to seeing",
   "see"
  ],
  "correct_index": 2,
  "explanation": "Look forward to + -ing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "You've met my brother, ___?",
  "options": [
   "don't you",
   "haven't you",
   "didn't you",
   "aren't you"
  ],
  "correct_index": 1,
  "explanation": "Question tag.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B1",
  "descriptor": "Uses common patterns with reasonable accuracy: perfect tenses, conditionals, passives, reported speech.",
  "passage": null,
  "audio_script": null,
  "prompt": "The soup was ___ hot to eat, so we waited a few minutes.",
  "options": [
   "too",
   "such",
   "enough",
   "so"
  ],
  "correct_index": 0,
  "explanation": "Too + adjective + to.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "I need to ___ a decision about which school to choose.",
  "options": [
   "have",
   "make",
   "get",
   "do"
  ],
  "correct_index": 1,
  "explanation": "Make a decision.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "The meeting was ___ off until next week because the manager was ill.",
  "options": [
   "given",
   "put",
   "turned",
   "taken"
  ],
  "correct_index": 1,
  "explanation": "Put off = postpone.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "We should recycle paper and glass to protect the ___.",
  "options": [
   "rubbish",
   "environment",
   "pollution",
   "traffic"
  ],
  "correct_index": 1,
  "explanation": "Environment words.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "He didn't study, so it's not ___ that he failed the exam.",
  "options": [
   "surprisingly",
   "surprise",
   "surprised",
   "surprising"
  ],
  "correct_index": 3,
  "explanation": "Word form.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "Could you ___ me how to get to the station?",
  "options": [
   "speak",
   "talk",
   "say",
   "tell"
  ],
  "correct_index": 3,
  "explanation": "Tell + person.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "She has a lot of ___ working with children; she's been a teacher for ten years.",
  "options": [
   "expert",
   "expression",
   "experiment",
   "experience"
  ],
  "correct_index": 3,
  "explanation": "Words that look alike.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "I can't ___ to buy that phone. It's too expensive.",
  "options": [
   "pay",
   "spend",
   "cost",
   "afford"
  ],
  "correct_index": 3,
  "explanation": "Afford to.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "Don't ___ up! You're nearly at the end of the race.",
  "options": [
   "give",
   "make",
   "put",
   "take"
  ],
  "correct_index": 0,
  "explanation": "Give up.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "The ___ for the job include a degree and good computer skills.",
  "options": [
   "results",
   "experiences",
   "requirements",
   "advantages"
  ],
  "correct_index": 2,
  "explanation": "Work words.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B1",
  "descriptor": "Has enough vocabulary for most everyday topics, with common collocations and phrasal verbs.",
  "passage": null,
  "audio_script": null,
  "prompt": "He ___ after his parents: tall like his father, with his mother's eyes.",
  "options": [
   "goes",
   "takes",
   "looks",
   "gets"
  ],
  "correct_index": 1,
  "explanation": "Take after = resemble.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "When Sophie moved to a new city, she found it hard to make friends. She decided to join a local drama club, even though she had never acted before. At first she only helped with the costumes, but after a few months the director offered her a small part in a play. Today she says the club changed her life, not because she became an actress, but because she finally felt she belonged somewhere.",
  "audio_script": null,
  "prompt": "According to Sophie, why was the club important?",
  "options": [
   "It helped her move to a new city",
   "It made her a professional actress",
   "It gave her a sense of belonging",
   "It taught her to make costumes"
  ],
  "correct_index": 2,
  "explanation": "She finally felt she belonged somewhere.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Many teenagers believe that listening to music helps them study. Research suggests the truth is more complicated. Music without words may help some people concentrate on simple tasks, but songs with lyrics often make reading and writing more difficult, because the brain tries to follow two sets of words at once.",
  "audio_script": null,
  "prompt": "What does the research suggest about songs with lyrics?",
  "options": [
   "They help with all kinds of homework",
   "They can make reading and writing harder",
   "They have no effect on studying",
   "They work better than music without words"
  ],
  "correct_index": 1,
  "explanation": "Lyrics make reading and writing more difficult.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Dear Mr Lee, I am writing about the school trip to the science museum on 12 May. My son Daniel would love to go, but he has a doctor's appointment that morning which cannot be changed. Would it be possible for him to join the group at the museum at lunchtime? I can drive him there myself. Yours sincerely, Mrs Park",
  "audio_script": null,
  "prompt": "What does Mrs Park want?",
  "options": [
   "Permission for Daniel to join the trip late",
   "Someone to help change the doctor's appointment",
   "A new date for the school trip",
   "Her money back for the trip"
  ],
  "correct_index": 0,
  "explanation": "Could he join the group at lunchtime?",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "The town council has decided to close Market Street to cars every Sunday from next month. Shop owners are divided. Some think that more people will come to walk and shop, while others worry that customers who drive will simply go to the shopping centre outside town instead.",
  "audio_script": null,
  "prompt": "What are some shop owners worried about?",
  "options": [
   "Too many people walking in the street",
   "Losing customers who travel by car",
   "The shopping centre closing down",
   "Paying more money to the council"
  ],
  "correct_index": 1,
  "explanation": "Customers who drive may go elsewhere.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Honey never goes bad. Archaeologists have found pots of honey in ancient Egyptian tombs that are over 3,000 years old and still safe to eat. The reason is that honey contains very little water and is slightly acidic, so bacteria cannot grow in it.",
  "audio_script": null,
  "prompt": "Why does honey not go bad?",
  "options": [
   "It is always stored in cold places",
   "Bacteria cannot grow in it",
   "It is kept in special pots",
   "Ancient Egyptians added salt to it"
  ],
  "correct_index": 1,
  "explanation": "Little water and slightly acidic, so no bacteria.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Jake had always been afraid of speaking in public. When his teacher asked him to present his project to the whole school, his first thought was to pretend to be ill. Instead, he practised in front of his family every evening for a week. On the day, his hands were shaking, but he finished his talk and even answered questions.",
  "audio_script": null,
  "prompt": "How did Jake deal with his fear?",
  "options": [
   "He asked a friend to present",
   "He refused to answer any questions at all",
   "He practised many times beforehand",
   "He pretended to be ill"
  ],
  "correct_index": 2,
  "explanation": "He practised every evening for a week.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Our bodies need sleep to repair themselves, and teenagers need more of it than adults, about eight to ten hours a night. However, studies show that most teenagers sleep less than seven hours on school nights. One cause is the use of phones late at night, since the light from screens tells the brain that it is still daytime.",
  "audio_script": null,
  "prompt": "According to the text, how do phones affect sleep?",
  "options": [
   "Their light tells the brain it is day",
   "They repair the body during the night",
   "They make teenagers need less sleep",
   "They help teenagers relax before bed"
  ],
  "correct_index": 0,
  "explanation": "Screen light tells the brain it is still daytime.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "The bicycle-sharing scheme began two years ago with just fifty bikes. It was so popular that the city has now added three hundred more. Users unlock a bike with a phone app and pay a small fee for each half hour. The only complaint is that bikes are sometimes left in the wrong places.",
  "audio_script": null,
  "prompt": "What problem does the scheme have?",
  "options": [
   "Bikes get left in the wrong places",
   "The phone app often does not work",
   "Not enough people want to use the bikes",
   "It costs too much for most people to use"
  ],
  "correct_index": 0,
  "explanation": "The only complaint is where bikes are left.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "I used to think that my grandmother's stories were boring. Then, for a school project, I had to interview an older person about their childhood. I recorded her for two hours as she described growing up without electricity. I realised I had been living with a history book and never opened it.",
  "audio_script": null,
  "prompt": "What does the writer mean by \"a history book\"?",
  "options": [
   "The grandmother owns many old history books",
   "The grandmother knows a lot about the past",
   "The writer enjoys reading history",
   "The school project was about a book"
  ],
  "correct_index": 1,
  "explanation": "The grandmother herself is the source of history.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B1",
  "descriptor": "Understands straightforward factual texts and the main points of opinion on familiar subjects.",
  "passage": "Applications for the summer volunteer programme must be received by 30 April. Volunteers must be at least fifteen years old and available for a minimum of two weeks in July. No experience is necessary, as full training will be given on the first day.",
  "audio_script": null,
  "prompt": "Who can apply for the programme?",
  "options": [
   "A sixteen-year-old who is free for three weeks in July",
   "A fourteen-year-old with volunteering experience",
   "A seventeen-year-old who is free for one week in July",
   "Only people who have already had training"
  ],
  "correct_index": 0,
  "explanation": "At least fifteen, and at least two weeks in July.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Mai: Are you coming to basketball practice tonight, Tom? Tom: I'd love to, but I twisted my ankle on Sunday. The doctor says I shouldn't run for at least a week. Mai: Oh no. Well, come and watch anyway.",
  "prompt": "Why isn't Tom going to play tonight?",
  "options": [
   "He has to see the doctor tonight",
   "He has hurt his ankle",
   "He has too much homework",
   "He no longer likes basketball"
  ],
  "correct_index": 1,
  "explanation": "He twisted his ankle.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Thank you for calling City Museum. We are open from Tuesday to Sunday, ten a.m. to six p.m. Please note that the dinosaur exhibition is closed for repairs until the end of the month. All other galleries are open as usual.",
  "prompt": "What does the message say about the dinosaur exhibition?",
  "options": [
   "It is closed this month",
   "It has moved to another museum",
   "It opens at ten every morning",
   "It is open only on Tuesdays"
  ],
  "correct_index": 0,
  "explanation": "Closed for repairs until the end of the month.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Dad: So, how was the school trip, Lucy? Lucy: Well, the castle itself was a bit disappointing, to be honest. But the boat ride on the way there was amazing. We saw dolphins!",
  "prompt": "What did Lucy enjoy most?",
  "options": [
   "The lunch",
   "The castle",
   "The boat ride",
   "The bus journey"
  ],
  "correct_index": 2,
  "explanation": "The boat ride was amazing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Good morning, everyone. Before we start, a quick reminder. Your science projects are due this Friday, not next Monday as I said before. If you need more time, you must speak to me today.",
  "prompt": "When must the projects be handed in?",
  "options": [
   "Next Friday",
   "This Friday",
   "Next Monday",
   "Today"
  ],
  "correct_index": 1,
  "explanation": "This Friday, not next Monday.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Mum: I thought you were going to buy the red bike, Sam. Sam: I was, but then I found out the blue one was lighter and thirty dollars cheaper. Mum: Good choice.",
  "prompt": "Why did Sam choose the blue bike?",
  "options": [
   "His mother told him to",
   "The red one was sold",
   "It was lighter and cheaper",
   "It was his favourite colour"
  ],
  "correct_index": 2,
  "explanation": "Lighter and thirty dollars cheaper.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "When I started learning English, I was too shy to speak. I only read books and did grammar exercises. Then I joined an online speaking club. Making mistakes in front of strangers was scary at first, but it helped me more than anything else.",
  "prompt": "What helped the speaker most?",
  "options": [
   "Joining a speaking club",
   "Reading books",
   "Doing grammar exercises",
   "Studying alone"
  ],
  "correct_index": 0,
  "explanation": "The speaking club helped more than anything else.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Ben: Shall we get Mum flowers for her birthday, Anna? Anna: We got her flowers last year. What about that cookbook she was looking at? Ben: Great idea. She loved it.",
  "prompt": "What will they probably buy for their mother?",
  "options": [
   "Flowers",
   "A cake",
   "A cookbook",
   "A cooking class"
  ],
  "correct_index": 2,
  "explanation": "The cookbook she was looking at.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "This is an announcement for passengers on flight two one six to Singapore. Because of heavy rain, boarding will now begin at half past four, one hour later than planned. We apologise for the delay.",
  "prompt": "Why is the flight delayed?",
  "options": [
   "Because of heavy rain",
   "Because passengers are late",
   "Because of a technical problem",
   "Because the plane has not arrived"
  ],
  "correct_index": 0,
  "explanation": "Because of heavy rain.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "Anna: Did you finish the book for English class, David? David: Almost. I thought it would be boring, but I couldn't put it down last night. I've only got ten pages left.",
  "prompt": "What does David think of the book?",
  "options": [
   "It is better than he expected",
   "It is too long",
   "It is boring",
   "It is much too difficult to finish"
  ],
  "correct_index": 0,
  "explanation": "He expected it to be boring but couldn't put it down.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B1",
  "descriptor": "Understands the main points of clear speech on familiar matters, with some detail.",
  "passage": null,
  "audio_script": "You played well today, but we lost because we stopped working as a team in the second half. Everyone tried to score alone. Next week, I want to see more passing.",
  "prompt": "According to the coach, why did the team lose?",
  "options": [
   "They stopped playing as a team",
   "They passed the ball too much",
   "They did not train enough",
   "The other team was much stronger"
  ],
  "correct_index": 0,
  "explanation": "They stopped working as a team.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B1",
  "descriptor": "Writes straightforward connected text on familiar topics, giving reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Some people think children should not have a smartphone before the age of twelve. Do you agree? Give your opinion and two reasons.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 80
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B1",
  "descriptor": "Writes straightforward connected text on familiar topics, giving reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write about a time when you learned something new and it was difficult at first. What happened, and how did you feel in the end?",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 80
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B1",
  "descriptor": "Writes straightforward connected text on familiar topics, giving reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Your school wants to start a new club. Write to the head teacher. Suggest a club, explain why students would enjoy it and say what it would need.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 80
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "If I ___ about the traffic, I would have left earlier.",
  "options": [
   "knew",
   "would know",
   "have known",
   "had known"
  ],
  "correct_index": 3,
  "explanation": "Third conditional.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "I wish I ___ more time to finish the project yesterday.",
  "options": [
   "was having",
   "would have",
   "have had",
   "had had"
  ],
  "correct_index": 3,
  "explanation": "Wish + past perfect for a past regret.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "She ___ have forgotten the meeting; she never misses one without calling.",
  "options": [
   "can",
   "ought",
   "should",
   "must"
  ],
  "correct_index": 3,
  "explanation": "Must have for a deduction about the past.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "By this time next year, I ___ from university.",
  "options": [
   "am graduating",
   "have graduated",
   "graduate",
   "will have graduated"
  ],
  "correct_index": 3,
  "explanation": "Future perfect.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ the heavy rain, the match continued.",
  "options": [
   "Even though",
   "However",
   "Although",
   "Despite"
  ],
  "correct_index": 3,
  "explanation": "Despite + noun.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "I'm having my bike ___ tomorrow.",
  "options": [
   "repaired",
   "repair",
   "to repair",
   "repairing"
  ],
  "correct_index": 0,
  "explanation": "Have something done.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "He denied ___ the window.",
  "options": [
   "breaking",
   "to break",
   "break",
   "broke"
  ],
  "correct_index": 0,
  "explanation": "Deny + -ing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "My sister, ___ lives in Da Nang, is a nurse.",
  "options": [
   "whom",
   "which",
   "who",
   "that"
  ],
  "correct_index": 2,
  "explanation": "Non-defining relative clause.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "She suggested ___ a short break before the next lesson.",
  "options": [
   "take",
   "took",
   "to take",
   "taking"
  ],
  "correct_index": 3,
  "explanation": "Suggest + -ing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "B2",
  "descriptor": "Shows good grammatical control: third conditional, modal perfects, causatives, complex linking.",
  "passage": null,
  "audio_script": null,
  "prompt": "Hardly anyone came to the meeting, ___?",
  "options": [
   "didn't they",
   "wasn't it",
   "did he",
   "did they"
  ],
  "correct_index": 3,
  "explanation": "Tag after a negative word.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "The company has ___ a new policy to reduce waste.",
  "options": [
   "invented",
   "performed",
   "introduced",
   "discovered"
  ],
  "correct_index": 2,
  "explanation": "Introduce a policy.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "The instructions were so ___ that nobody knew what to do.",
  "options": [
   "vague",
   "obvious",
   "straightforward",
   "precise"
  ],
  "correct_index": 0,
  "explanation": "Vague = unclear.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "He's very ___; he always thinks about how other people feel.",
  "options": [
   "considerate",
   "considerable",
   "considering",
   "considered"
  ],
  "correct_index": 0,
  "explanation": "Words that look alike.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "After years of hard work, she finally ___ her goal of becoming a doctor.",
  "options": [
   "achieved",
   "managed",
   "succeeded",
   "arrived"
  ],
  "correct_index": 0,
  "explanation": "Achieve a goal.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "The new law will come into ___ next January.",
  "options": [
   "result",
   "affect",
   "effect",
   "rule"
  ],
  "correct_index": 2,
  "explanation": "Come into effect.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "I couldn't ___ out what he was saying because of the noise.",
  "options": [
   "give",
   "take",
   "make",
   "set"
  ],
  "correct_index": 2,
  "explanation": "Make out = manage to hear.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "There has been a sharp ___ in the number of people cycling to work, from 5% to 15%.",
  "options": [
   "grow",
   "lift",
   "raise",
   "rise"
  ],
  "correct_index": 3,
  "explanation": "A rise in.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "She's a ___ speaker of three languages.",
  "options": [
   "fluent",
   "fluid",
   "frequent",
   "flowing"
  ],
  "correct_index": 0,
  "explanation": "A fluent speaker.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "Don't jump to ___ before you've heard both sides.",
  "options": [
   "results",
   "conclusions",
   "decisions",
   "endings"
  ],
  "correct_index": 1,
  "explanation": "Jump to conclusions.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "B2",
  "descriptor": "Has a good range of vocabulary with accurate collocation and word choice.",
  "passage": null,
  "audio_script": null,
  "prompt": "The documentary ___ awareness of the dangers of plastic in the oceans.",
  "options": [
   "grew",
   "rose",
   "lifted",
   "raised"
  ],
  "correct_index": 3,
  "explanation": "Raise awareness.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "For decades, experts assumed that multitasking was a skill that could be improved with practice. More recent studies paint a different picture. What we call multitasking is usually rapid switching between tasks, and every switch carries a cost: we work more slowly and make more errors than if we had done the tasks one after another. Ironically, people who consider themselves excellent multitaskers tend to perform worst in such tests.",
  "audio_script": null,
  "prompt": "What is ironic, according to the text?",
  "options": [
   "Confident multitaskers do worst",
   "Switching tasks makes people faster",
   "Multitasking improves with practice",
   "Experts no longer study multitasking"
  ],
  "correct_index": 0,
  "explanation": "Self-described excellent multitaskers perform worst.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "When the factory closed, many predicted the town would slowly die. Instead, a group of former workers pooled their savings and reopened part of the building as a centre for small businesses. Rents were kept deliberately low. Ten years on, the centre houses forty companies, and the town's population, which had been falling, has stabilised.",
  "audio_script": null,
  "prompt": "What was the result of the workers' project?",
  "options": [
   "Rents across the town rose sharply",
   "The factory reopened as it was before",
   "The town's decline was halted",
   "Forty workers got their old jobs back"
  ],
  "correct_index": 2,
  "explanation": "The falling population has stabilised.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "Critics of zoos argue that no enclosure can replace an animal's natural habitat. Supporters reply that modern zoos fund conservation and breed endangered species. Both sides, however, tend to overlook an awkward fact: most zoo animals are not endangered at all, and the species that most need protection are often the least attractive to visitors.",
  "audio_script": null,
  "prompt": "What point does the writer make?",
  "options": [
   "Most animals kept in zoos are not at risk",
   "Zoos ought to be closed immediately",
   "Visitors prefer to see endangered species",
   "Zoos are the best way to save species"
  ],
  "correct_index": 0,
  "explanation": "Both sides overlook that most zoo animals are not endangered.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "Maya had prepared for the interview for weeks, so when the first question was one she had not expected, she felt her confidence drain away. She paused, admitted that she had not considered the issue before, and then reasoned her way to an answer aloud. Later she learned that this moment, rather than her rehearsed replies, was what had persuaded the panel to offer her the scholarship.",
  "audio_script": null,
  "prompt": "What impressed the panel?",
  "options": [
   "How she reasoned through an unexpected question",
   "How much she already knew about the issue",
   "How carefully she had prepared all of her answers",
   "How confident she seemed at the start"
  ],
  "correct_index": 0,
  "explanation": "The unrehearsed moment persuaded the panel.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "The idea that we use only ten per cent of our brains is a myth, though a remarkably persistent one. Brain scans show activity throughout the brain, even during sleep. The myth probably survives because it is flattering: it suggests that each of us has vast untapped potential waiting to be unlocked.",
  "audio_script": null,
  "prompt": "Why does the writer think the myth continues?",
  "options": [
   "Scientists have been unable to disprove it",
   "People like what it implies about them",
   "It is still taught in many schools",
   "Brain scans appear to support it"
  ],
  "correct_index": 1,
  "explanation": "It survives because it is flattering.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "Remote working was once promoted as a way to give employees more freedom. In practice, the picture is mixed. Many people save hours of commuting each week, yet a significant number report that the boundary between work and home has vanished, leaving them feeling they are never truly off duty.",
  "audio_script": null,
  "prompt": "What disadvantage of remote working is mentioned?",
  "options": [
   "Journeys to work take longer than before",
   "People are paid less for the same work",
   "Employees have less freedom than in an office",
   "Work and private life become hard to separate"
  ],
  "correct_index": 3,
  "explanation": "The boundary between work and home has vanished.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "Although the novel was written over a century ago, its central question feels strikingly modern: how far should a person go to fit in? The main character changes her accent, her clothes and eventually her name. The author never tells us whether she was right to do so, and that refusal to judge is precisely what makes the book worth discussing.",
  "audio_script": null,
  "prompt": "What does the reviewer admire about the book?",
  "options": [
   "The story ends with a clear moral lesson",
   "The author leaves the moral question open",
   "It describes life a century ago in detail",
   "The main character refuses to change"
  ],
  "correct_index": 1,
  "explanation": "The refusal to judge makes it worth discussing.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "City authorities introduced a charge for driving into the centre, expecting traffic to fall by a fifth. In the first year it fell by barely five per cent. Surveys revealed why: for most drivers, the charge was simply too small to outweigh the convenience of using a car.",
  "audio_script": null,
  "prompt": "Why did the scheme have little effect?",
  "options": [
   "Public transport became more expensive",
   "Drivers did not know about the charge",
   "Traffic had already fallen by a fifth",
   "The charge was too low to matter"
  ],
  "correct_index": 3,
  "explanation": "Too small to outweigh the convenience of a car.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "Learning a musical instrument is often said to make children better at mathematics. The evidence is weaker than enthusiasts claim. Children who take music lessons do tend to get higher marks, but they also tend to come from families with more money and more books, which makes it hard to know what is causing what.",
  "audio_script": null,
  "prompt": "What problem with the evidence does the writer identify?",
  "options": [
   "Other factors may explain the higher marks",
   "Music lessons lower marks in other subjects",
   "The studies looked only at mathematics",
   "Too few children learn an instrument"
  ],
  "correct_index": 0,
  "explanation": "Family background could be the real cause.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "B2",
  "descriptor": "Understands articles and reports in which the writer takes a particular stance.",
  "passage": "The first time I failed my driving test, I blamed the examiner. The second time, I blamed the weather. It was only after the third attempt that I asked my instructor what I was actually doing wrong, and listened to the answer. I passed a month later.",
  "audio_script": null,
  "prompt": "What is the writer's main point?",
  "options": [
   "Progress came after accepting responsibility",
   "Driving examiners are often unfair",
   "Most people need three attempts before they pass",
   "Bad weather makes driving tests harder"
  ],
  "correct_index": 0,
  "explanation": "Success followed asking what the writer was doing wrong.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Sarah: So you turned down the job in the end, Mark? Mark: I did. The salary was tempting, I'll admit, but it would have meant two hours on the train every day. I'd never have seen my kids awake.",
  "prompt": "Why did Mark refuse the job?",
  "options": [
   "He disliked the people at the company",
   "He had already been offered a much better job",
   "The travel would have cost him family time",
   "The salary on offer was too low"
  ],
  "correct_index": 2,
  "explanation": "Two hours on the train; he would never see his kids awake.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Many people assume that our survey shows young people reading less. In fact, they are reading more words per day than any generation before them. What has changed is the form: short messages and posts have replaced long texts, and that shift, not the amount, is what concerns teachers.",
  "prompt": "What concerns teachers, according to the speaker?",
  "options": [
   "The way the survey was carried out",
   "The rising cost of books",
   "The fall in how much young people read",
   "The kind of reading young people do"
  ],
  "correct_index": 3,
  "explanation": "The shift in form, not the amount.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Emma: I can't believe Mr Evans gave us another essay, Jack. Jack: Honestly, I don't mind. The last one took ages, but his comments were the first that actually showed me how to improve. Emma: I suppose that's true.",
  "prompt": "How does Jack feel about the new essay?",
  "options": [
   "He thinks it will be quick and easy to write",
   "He has decided not to do it",
   "He accepts it because the feedback helps",
   "He is angry about the extra work"
  ],
  "correct_index": 2,
  "explanation": "He doesn't mind; the comments showed him how to improve.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Welcome aboard. Our journey time today will be slightly longer than usual, as engineering work means we will be taking a different route. We now expect to arrive about twenty minutes behind schedule. Passengers with connecting trains should speak to a member of staff.",
  "prompt": "What is the cause of the delay?",
  "options": [
   "There are too many passengers on board",
   "A connecting train is running late",
   "There are not enough staff today",
   "Engineering work has changed the route"
  ],
  "correct_index": 3,
  "explanation": "Engineering work means a different route.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "David: Did the new timetable help, Helen? Helen: Up to a point. Students are less tired in the mornings, which is what we wanted. But the after-school clubs have lost nearly half their members, because everything finishes so late now.",
  "prompt": "What unexpected effect did the new timetable have?",
  "options": [
   "Lessons have become much shorter",
   "More students arrive late for school",
   "Students are more tired in the mornings",
   "Fewer students go to after-school clubs"
  ],
  "correct_index": 3,
  "explanation": "Clubs have lost nearly half their members.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "I used to think talent was everything in sport. Then I coached two brothers. The older one was far more gifted, but he skipped training whenever he could. The younger one never missed a session. Guess which one plays professionally today.",
  "prompt": "What is the speaker suggesting?",
  "options": [
   "Commitment matters more than natural ability",
   "Brothers should not train together",
   "Coaching makes very little difference",
   "Talented players always succeed in the end"
  ],
  "correct_index": 0,
  "explanation": "The less gifted brother who never missed training turned professional.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Laura: Shall we book the hotel by the station, Peter? Peter: It's convenient, but the reviews mention noise all night. The one by the park is a ten minute walk further and costs about the same. Laura: Let's go for the quiet one, then.",
  "prompt": "Which hotel do they choose, and why?",
  "options": [
   "The one by the station, because it is closer",
   "The one by the park, because it is quieter",
   "The one by the park, because it is cheaper",
   "The one by the station, because of its reviews"
  ],
  "correct_index": 1,
  "explanation": "The quiet one by the park; the price is about the same.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Before you all rush off, a word about the exam results. Yes, the average was lower than last year. But this paper was considerably harder, and when we take that into account, this class has actually done better than any I've taught.",
  "prompt": "What is the teacher's message?",
  "options": [
   "The exam was easier than before",
   "The results need to be checked again",
   "The class did worse than last year's",
   "The class did well on a difficult exam"
  ],
  "correct_index": 3,
  "explanation": "Allowing for a harder paper, the class did better than any before.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "Tom: Are you still thinking of studying medicine, Nina? Nina: I was, until I spent a week at my aunt's clinic. I loved talking to the patients, but I realised I can't cope with the sight of blood. I'm looking at psychology instead.",
  "prompt": "Why has Nina changed her plans?",
  "options": [
   "She did not enjoy talking to the patients",
   "She found she cannot stand the sight of blood",
   "She thinks psychology will be much easier to study",
   "Her aunt advised her against medicine"
  ],
  "correct_index": 1,
  "explanation": "She can't cope with the sight of blood.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "B2",
  "descriptor": "Follows extended speech and the speaker's viewpoint on reasonably familiar topics.",
  "passage": null,
  "audio_script": "The city planted ten thousand trees last spring, and the mayor called it a triumph. What nobody mentioned is that nearly a third of them have since died, because no money was set aside to water them through the summer.",
  "prompt": "What criticism does the speaker make?",
  "options": [
   "The trees were planted in the wrong season",
   "Nothing was planned to keep the trees alive",
   "Far too few trees were planted",
   "The mayor was against the project"
  ],
  "correct_index": 1,
  "explanation": "No money was set aside to water them.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B2",
  "descriptor": "Writes clear, detailed text and argues a point of view with supporting reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Some people believe that homework should be banned in secondary schools. Write an essay giving your opinion. Consider at least one argument against your view.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 120
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B2",
  "descriptor": "Writes clear, detailed text and argues a point of view with supporting reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write a review of a book, film or series you have seen recently. Describe it briefly, say what worked and what did not, and say who you would recommend it to.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 120
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "B2",
  "descriptor": "Writes clear, detailed text and argues a point of view with supporting reasons.",
  "passage": null,
  "audio_script": null,
  "prompt": "Your town plans to close the public library to save money. Write a letter to the local newspaper explaining why you agree or disagree, and suggest an alternative.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 120
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "Not only ___ the exam, but she also got the highest mark in the school.",
  "options": [
   "she did pass",
   "did she pass",
   "she passed",
   "passed she"
  ],
  "correct_index": 1,
  "explanation": "Inversion after Not only.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ you need any further information, please do not hesitate to contact us.",
  "options": [
   "Would",
   "Were",
   "Had",
   "Should"
  ],
  "correct_index": 3,
  "explanation": "Should + subject for a formal condition.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "It is essential that every student ___ informed of the changes.",
  "options": [
   "be",
   "been",
   "being",
   "to be"
  ],
  "correct_index": 0,
  "explanation": "Subjunctive after It is essential that.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "He is not so much lazy ___ unmotivated.",
  "options": [
   "as",
   "like",
   "than",
   "but"
  ],
  "correct_index": 0,
  "explanation": "Not so much A as B.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "The suspect is believed ___ the country last week.",
  "options": [
   "having left",
   "that he left",
   "to leave",
   "to have left"
  ],
  "correct_index": 3,
  "explanation": "Passive reporting with a perfect infinitive.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ it not been for your help, I would never have finished.",
  "options": [
   "If",
   "Had",
   "Were",
   "Should"
  ],
  "correct_index": 1,
  "explanation": "Inverted third conditional.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "What surprised me most ___ the speed with which they replied.",
  "options": [
   "were",
   "being",
   "was",
   "it was"
  ],
  "correct_index": 2,
  "explanation": "Cleft sentence with What.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ as it may seem, the cheapest option turned out to be the best.",
  "options": [
   "Strangely",
   "However strange",
   "Strange",
   "Being strange"
  ],
  "correct_index": 2,
  "explanation": "Adjective + as + clause for concession.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "___ in 1889, the tower remains the city's best-known landmark.",
  "options": [
   "To build",
   "Building",
   "Having built",
   "Built"
  ],
  "correct_index": 3,
  "explanation": "Past participle clause with passive meaning.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "grammar",
  "cefr_level": "C1",
  "descriptor": "Maintains a high degree of accuracy with complex forms: inversion, subjunctive, cleft and participle clauses.",
  "passage": null,
  "audio_script": null,
  "prompt": "No sooner had the meeting begun ___ the fire alarm went off.",
  "options": [
   "that",
   "then",
   "than",
   "when"
  ],
  "correct_index": 2,
  "explanation": "No sooner ... than.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The minister's speech was deliberately ___; it could be interpreted in several ways.",
  "options": [
   "arbitrary",
   "anonymous",
   "ambitious",
   "ambiguous"
  ],
  "correct_index": 3,
  "explanation": "Ambiguous = open to more than one meaning.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The discovery ___ light on how early humans lived.",
  "options": [
   "made",
   "gave",
   "shed",
   "put"
  ],
  "correct_index": 2,
  "explanation": "Shed light on.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "Her argument was ___ by a lack of reliable evidence.",
  "options": [
   "understated",
   "underlined",
   "undertaken",
   "undermined"
  ],
  "correct_index": 3,
  "explanation": "Undermine = weaken.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "She has a ___ for languages; she picked up Spanish in a few months.",
  "options": [
   "flaw",
   "flair",
   "fling",
   "fluke"
  ],
  "correct_index": 1,
  "explanation": "A flair for = a natural ability.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The committee decided to ___ the decision until more data was available.",
  "options": [
   "deflect",
   "deter",
   "differ",
   "defer"
  ],
  "correct_index": 3,
  "explanation": "Defer = postpone.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "His apology sounded ___; nobody believed he was really sorry.",
  "options": [
   "inevitable",
   "incidental",
   "invaluable",
   "insincere"
  ],
  "correct_index": 3,
  "explanation": "Insincere = not meant.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The new evidence is ___ with the theory, so the scientists see no reason to revise it.",
  "options": [
   "considerable",
   "constant",
   "conscious",
   "consistent"
  ],
  "correct_index": 3,
  "explanation": "Consistent with.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The charity relies ___ on donations from the public.",
  "options": [
   "widely",
   "deeply",
   "heavily",
   "highly"
  ],
  "correct_index": 2,
  "explanation": "Rely heavily on.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "After hours of negotiation, the two sides finally reached a ___.",
  "options": [
   "compliment",
   "composition",
   "compromise",
   "compound"
  ],
  "correct_index": 2,
  "explanation": "Reach a compromise.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "vocabulary",
  "cefr_level": "C1",
  "descriptor": "Has a broad vocabulary with precise collocation, idiom and register.",
  "passage": null,
  "audio_script": null,
  "prompt": "The mayor tried to ___ down the importance of the scandal, calling it a minor misunderstanding.",
  "options": [
   "put",
   "turn",
   "cut",
   "play"
  ],
  "correct_index": 3,
  "explanation": "Play down = make something seem less important.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "It has become fashionable to claim that failure is the best teacher. Entrepreneurs boast of their bankruptcies, and schools are urged to let pupils \"fail forward\". Yet the research on which this enthusiasm rests is more cautious than its popularisers admit. People learn from failure only when they can identify what went wrong and have the means to try again; where neither condition holds, failure teaches little except to avoid the activity altogether.",
  "audio_script": null,
  "prompt": "What is the writer's attitude to the idea that failure is the best teacher?",
  "options": [
   "It applies to business but not to schools",
   "It is mistaken in every respect",
   "It is firmly supported by research",
   "It holds only under particular conditions"
  ],
  "correct_index": 3,
  "explanation": "People learn from failure only when two conditions hold.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "The historian's task is often described as letting the facts speak for themselves. But facts do not speak; they are selected, arranged and given voice by someone with a question in mind. Two scholars working from the same archive may produce accounts that scarcely overlap, not because one is dishonest, but because each has asked something different of the evidence.",
  "audio_script": null,
  "prompt": "According to the writer, why may two historians' accounts differ?",
  "options": [
   "The facts in archives are unreliable",
   "At least one of them is likely to be dishonest",
   "They ask different questions of the evidence",
   "They rarely work from the same archive"
  ],
  "correct_index": 2,
  "explanation": "Each has asked something different of the evidence.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "Supporters of the new ring road pointed to forecasts of shorter journey times. What the forecasts ignored was a phenomenon transport economists have documented for half a century: additional road capacity generates additional traffic. Within five years, congestion had returned to its previous level, and the city had acquired a larger road with the same queues.",
  "audio_script": null,
  "prompt": "What does the writer imply about the forecasts?",
  "options": [
   "They underestimated what the road would cost",
   "They overlooked well-established evidence",
   "They were intended to mislead the public",
   "They proved accurate in the long term"
  ],
  "correct_index": 1,
  "explanation": "They ignored a phenomenon documented for half a century.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "Praise, it turns out, is a blunt instrument. Children repeatedly told that they are clever tend to avoid tasks at which they might fail, since failure would threaten the label. Those praised instead for effort are more willing to attempt difficult problems. The lesson is not that praise should be withheld, but that what we praise shapes what children are prepared to risk.",
  "audio_script": null,
  "prompt": "What conclusion does the writer draw?",
  "options": [
   "Clever children enjoy difficult tasks more",
   "What we praise shapes what children risk",
   "Children should not be praised at all",
   "Effort matters far less than ability"
  ],
  "correct_index": 1,
  "explanation": "What we praise shapes what children are prepared to risk.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "The novelist once remarked that she wrote in order to find out what she thought. The comment is usually quoted as a charming confession of disorder. It is better read as a serious claim about thinking itself: that ideas do not sit fully formed in the mind awaiting transcription, but take shape only in the struggle to express them.",
  "audio_script": null,
  "prompt": "How does the writer interpret the novelist's remark?",
  "options": [
   "As a claim that writing is how ideas form",
   "As a joke not meant to be taken seriously",
   "As proof that she wrote without planning",
   "As an admission that she was disorganised"
  ],
  "correct_index": 0,
  "explanation": "Ideas take shape only in the struggle to express them.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "Open-plan offices were introduced on the promise that removing walls would encourage collaboration. When researchers finally measured the effect, they found the opposite: face-to-face conversation fell by around seventy per cent, while electronic messaging rose. Deprived of privacy, employees had withdrawn behind headphones and screens.",
  "audio_script": null,
  "prompt": "What does the passage suggest about open-plan offices?",
  "options": [
   "They made employees noticeably more productive",
   "They cut the contact they were meant to boost",
   "They led to more face-to-face conversation",
   "They were introduced mainly to cut costs"
  ],
  "correct_index": 1,
  "explanation": "Face-to-face conversation fell by around seventy per cent.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "That the language is changing is beyond dispute; whether it is declining is another matter. Every generation has produced commentators convinced that the young are ruining English, and the complaints of the eighteenth century are, word for word, almost indistinguishable from those of today. The persistence of the complaint, set against the survival of the language, should itself give the pessimists pause.",
  "audio_script": null,
  "prompt": "What is the writer's main argument?",
  "options": [
   "English is declining faster than ever",
   "Eighteenth-century English was superior",
   "Old fears of decline have never come true",
   "The young no longer respect the language"
  ],
  "correct_index": 2,
  "explanation": "The same complaint has persisted while the language survived.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "The study was widely reported as proving that chocolate improves memory. In fact, the participants consumed a concentrated extract in quantities equivalent to several kilograms of chocolate a day, and the improvement, though statistically detectable, was too small for any of them to notice.",
  "audio_script": null,
  "prompt": "What is the writer's criticism of the reports?",
  "options": [
   "They described a study that never happened",
   "They misreported who had taken part",
   "They ignored the health risks of chocolate",
   "They exaggerated a negligible effect"
  ],
  "correct_index": 3,
  "explanation": "The effect was real but too small to notice.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "Museums have long justified keeping objects taken during the colonial period on the grounds that they are preserved for all humanity. The argument has some force, but it sits uneasily with the fact that most of these objects are not on display at all. An artefact in a locked storeroom is preserved for no one in particular.",
  "audio_script": null,
  "prompt": "What weakness in the museums' argument does the writer point out?",
  "options": [
   "The public cannot see most of the objects",
   "The objects are being damaged in storage",
   "Visitors show little interest in them",
   "The objects were acquired quite legally"
  ],
  "correct_index": 0,
  "explanation": "Most of the objects are not on display.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "reading",
  "cefr_level": "C1",
  "descriptor": "Understands complex texts in detail, including implied attitude and opinion.",
  "passage": "We tend to imagine that experts solve problems by reasoning more carefully than novices. Studies of chess players, firefighters and doctors suggest otherwise. Experts typically recognise a situation as an instance of something they have met before and act at once; deliberate reasoning is what they fall back on when recognition fails.",
  "audio_script": null,
  "prompt": "According to the text, what do experts mainly rely on?",
  "options": [
   "Advice from other experts",
   "Recognising familiar patterns",
   "Slow and careful reasoning",
   "Repeated trial and error"
  ],
  "correct_index": 1,
  "explanation": "They recognise the situation and act at once.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "People often ask whether I regret leaving the orchestra. The honest answer is that I miss the music and not much else. What I could no longer bear was the sense that every decision, down to the way I held my bow, had been made by someone else.",
  "prompt": "Why did the speaker leave the orchestra?",
  "options": [
   "A physical problem with playing",
   "A long-running conflict with other musicians",
   "A lack of personal freedom in the work",
   "A loss of interest in the music"
  ],
  "correct_index": 2,
  "explanation": "Every decision had been made by someone else.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "Helen: The figures look impressive, don't they, James? James: On the surface. But they've changed how they count a successful case since last year. Compare like with like and I doubt there's been any improvement at all.",
  "prompt": "What is James's view of the figures?",
  "options": [
   "They show a clear improvement",
   "They were collected dishonestly",
   "They are misleading",
   "They are too complicated to follow"
  ],
  "correct_index": 2,
  "explanation": "The way a success is counted has changed.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "I wouldn't say the lecture was bad, exactly. He clearly knew his subject. It's just that he seemed to be talking to the three professors in the front row, and the rest of us might as well not have been there.",
  "prompt": "What is the speaker's criticism of the lecture?",
  "options": [
   "The lecturer did not know his subject",
   "It was not aimed at most of the audience",
   "It was much shorter than expected",
   "The room was far too crowded"
  ],
  "correct_index": 1,
  "explanation": "He seemed to be talking only to the professors.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "Robert: You must be delighted the plan was approved, Diana. Diana: I'd be more delighted if I thought anyone had read beyond the first page. They approved the summary. Whether they will stand by the details when the costs become clear is another matter.",
  "prompt": "What does Diana imply?",
  "options": [
   "The summary contained mistakes",
   "The plan was in fact rejected",
   "The costs have already been agreed",
   "Support for the plan may not last"
  ],
  "correct_index": 3,
  "explanation": "She doubts they will stand by the details.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "There is a tendency to treat boredom as a problem to be solved, usually with a screen. But some of the most original work I have seen from students came out of long, empty afternoons with nothing to do. I am not sure we do children a favour by filling every gap.",
  "prompt": "What is the speaker's main point?",
  "options": [
   "Schools give students too little homework",
   "Students should spend more time on screens",
   "Boredom does serious harm to learning",
   "Unoccupied time can encourage creativity"
  ],
  "correct_index": 3,
  "explanation": "Original work came out of empty afternoons.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "Karen: Did the interview go well, Simon? Simon: Hard to say. They were perfectly pleasant, but they kept returning to the gap in my employment record, however I answered. I came away feeling they had made up their minds before I walked in.",
  "prompt": "How does Simon feel about the interview?",
  "options": [
   "He regrets the answers that he gave",
   "He thinks the interviewers were rude to him",
   "He is confident that he got the job",
   "He suspects the decision was already made"
  ],
  "correct_index": 3,
  "explanation": "He felt they had made up their minds beforehand.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "The report is right to say that the scheme saved money. What it leaves out is that the savings came almost entirely from the first year. Since then costs have crept back up, and by my calculation we shall be spending more than before by the end of next year.",
  "prompt": "What does the speaker say about the scheme?",
  "options": [
   "The report exaggerates its costs",
   "Its savings were only temporary",
   "It never saved any money at all",
   "It will save more each year"
  ],
  "correct_index": 1,
  "explanation": "The savings came from the first year; costs are rising again.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "Lisa: Are you going to apply for the exchange programme, Daniel? Daniel: I keep changing my mind. It isn't the distance that bothers me. It's that by the time I'm back, everyone here will have moved on without me.",
  "prompt": "What worries Daniel most?",
  "options": [
   "Living a long way from home",
   "Speaking a foreign language",
   "Losing his place among his friends",
   "Paying for the programme"
  ],
  "correct_index": 2,
  "explanation": "Everyone will have moved on without him.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "It is tempting to conclude from this experiment that the drug works. I would urge caution. The group was small, the trial lasted only six weeks, and, crucially, the researchers knew which patients were receiving the treatment.",
  "prompt": "Which weakness does the speaker stress most?",
  "options": [
   "The researchers knew who was being treated",
   "The drug was very expensive",
   "The trial lasted only six weeks",
   "The group of patients taking part was too small"
  ],
  "correct_index": 0,
  "explanation": "\"Crucially\" marks the last point as the most serious.",
  "expected_words": null
 },
 {
  "kind": "mcq",
  "skill": "listening",
  "cefr_level": "C1",
  "descriptor": "Follows speech where relationships and attitudes are implied rather than stated.",
  "passage": null,
  "audio_script": "Martin: I thought you'd be against the new building, Alice. Alice: In principle I am. But the alternative on the table is to leave the site empty for another ten years, and I'd rather have something imperfect than nothing at all.",
  "prompt": "What is Alice's position?",
  "options": [
   "She wants the site to be left empty",
   "She has no opinion on the matter",
   "She reluctantly supports the building",
   "She strongly opposes the building"
  ],
  "correct_index": 2,
  "explanation": "She would rather have something imperfect than nothing.",
  "expected_words": null
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "C1",
  "descriptor": "Writes clear, well-structured text on complex subjects, weighing different views.",
  "passage": null,
  "audio_script": null,
  "prompt": "\"Schools should teach students how to think, not what to think.\" Discuss this statement. Consider what it would mean in practice and whether the distinction holds.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 150
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "C1",
  "descriptor": "Writes clear, well-structured text on complex subjects, weighing different views.",
  "passage": null,
  "audio_script": null,
  "prompt": "Some argue that social media has given ordinary people a voice; others say it has made public debate worse. Evaluate both claims and give your own view.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 150
 },
 {
  "kind": "writing",
  "skill": "writing",
  "cefr_level": "C1",
  "descriptor": "Writes clear, well-structured text on complex subjects, weighing different views.",
  "passage": null,
  "audio_script": null,
  "prompt": "Write a proposal to your head teacher recommending the one change that would most improve students' learning. Justify your choice and answer the strongest objection to it.",
  "options": null,
  "correct_index": null,
  "explanation": null,
  "expected_words": 150
 }
]$bank$::jsonb)
  AS x(kind text, skill text, cefr_level text, descriptor text, passage text, audio_script text, prompt text,
       options jsonb, correct_index int, explanation text, expected_words int)
JOIN (VALUES ('Pre-A1', -3.405), ('A1', -2.405), ('A2', -1.405), ('B1', -0.405), ('B2', 0.595), ('C1', 1.595))
  AS p(level, b) ON p.level = x.cefr_level
WHERE NOT EXISTS (
  SELECT 1 FROM public.defense_items d
  WHERE d.skill = x.skill AND d.cefr_level = x.cefr_level AND d.prompt = x.prompt
    AND coalesce(d.passage, '') = coalesce(x.passage, '')
    AND coalesce(d.audio_script, '') = coalesce(x.audio_script, '')
);
