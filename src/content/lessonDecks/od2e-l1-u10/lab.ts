import type { UnitLab } from "@/lib/lessonDecks/lab";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 1, Unit 10 "Soup, Fruit
// and Adding Up" (src/lib/lessonDecks/lab.ts puts it into the decks). Venus is in grades 2-4
// (ages 7-10). Every lesson gets a grammar drill (the unit's grammar changed fast: asked,
// said in the negative, joined with and/but/because, said about other people, and then used
// for real talk about the children), one more fluency routine with longer phrases, and a
// writing routine that joins ideas. Every other lesson ends with a recorded talk for home.
// Time comes from games and repeats pitched at younger children, never from the book pages
// or the grammar. All text is original.

const correct =
  "During a round, listen and do not stop the talk. Note two or three grammar mistakes you hear (no names). Between rounds 1 and 2, write them on the board and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it (point to the frame, start the phrase and pause: 'Do you ...?', or hold up a finger for the missing -s) rather than saying it for them; for a sound, just say it right and let them echo it. Say every final -s clearly yourself: children copy what they hear.";

export const odL1U10Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l1-u10-l1": {
      objectives: ["I can say 'I like ___.' and 'I don't like ___.' in longer sentences with and, but and because, without stopping."],
      trim: { "Mystery bag: eat it or not?": 6 },
      drop: ["Kitchen Simon Says", "Run and touch", "Whisper chant"],
      add: [
        {
          after: "We eat this, we don't (SB 96 B)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: like it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change the sentence fast and right: ask it with Do, say it with don't, add a reason. Then talk about food you really like.",
            chunks: [
              "I like carrots.",
              "Do you like carrots?",
              "Yes, I do. / No, I don't.",
              "I don't like onions, but I like potatoes.",
              "I like soup because it is hot and yummy.",
              "We like fruit, and they like salad.",
            ],
            recycle: ["I have a pot, but I don't have a stone.", "Do you have a spoon? Yes, I do."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = add 'but', 'and' or 'because ...'). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they." },
              { seconds: 90, say: "Real talk: ask your partner about the foods they really like and don't like. Answer with the short answer and one more sentence with 'because' or 'but'." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but ...', 'and ...' or 'because ...'.",
              "Say the WHOLE new sentence, with -s on foods when there is more than one (carrots, onions).",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Do you likes' or 'Yes, I like'), fix them together, then go on.",
              "In round 3 the drill becomes real: find out what your partner likes, and remember one thing to tell the class.",
            ],
            prompts: ["I like soup. (?)", "You like carrots. (X)", "We like potatoes. (+ because they are yummy)", "They like onions. (X +)", "I like apples. (+ and bananas)"],
            feedback: "Prompt, do not tell: for 'Do you likes soup?' hold up one finger and say 'Do you l...?'; for 'Yes, I like.' repeat it with a rising voice and let the child fix it; for 'I no like' point to the frame 'I don't like'; for a missing -s on carrots, tap your wrist. Say the -s and the n't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about foods they really like, so the form is used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk; a drill that drags loses its point.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you like ___?", "Yes, I do. / No, I don't.", "I don't like ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Use he and she, and say why: 'She likes soup because it is hot. Does she like onions? No, she doesn't.'" },
            ],
          },
        },
        {
          after: "My food, your food",
          slide: {
            kind: "fluency",
            title: "Soup talk: like it or not? (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "I like carrots and potatoes in my soup.",
              "I don't like onions because they are strong.",
              "Do you like sausages? Yes, I do, but I don't like onions.",
              "What do you like? I like soup because it is hot and yummy!",
            ],
            recycle: [
              "I have a pot, but I don't have a stone.",
              "I build a snowman and I make a swing.",
              "First, Anak is a baby, and Dian takes care of her.",
              "Yes, I do, because they are funny.",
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
              text: "I like carrots and potatoes in my soup. I don't like onions because they are strong.",
            },
            prompts: ["(cards: carrots + potatoes)", "(cards: onions + salad)", "(cards: sausages + soup)", "(cards: soup + bread)", "(cards: apples + bananas)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say one whole sentence alone and ask 'Do you like ___?'.", frames: ["I like ___ and ___.", "I don't like ___.", "Do you like ___?"] },
              { level: "Core", task: "Join two ideas with 'but' or 'because' and ask a question back, without looking at the board.", frames: ["I like ___, but I don't like ___.", "I like ___ because ___."] },
              { level: "Stretch", task: "Say it about two people and give a reason: 'I like soup, but my friend likes salad because it is cold.'" },
            ],
          },
        },
        {
          after: "What goes in the soup? (SB 97 E)",
          slide: {
            kind: "writing",
            title: "My soup likes: plan, write, check",
            routine: "paragraph",
            genre: "likes and dislikes",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the joining words: because, and, but, then.",
              "Plan: draw if you like, then write two key words in each box (not whole sentences). Say your sentences to your partner.",
              "Write: four to six sentences. Start with I like, My favorite soup has, I don't like, Then.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters, the plural -s and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: My soup",
              text: "I like hot soup because it is yummy. My favorite soup has carrots, potatoes and a little salt. I don't like onions in my soup, but I like apples in my salad. Then I eat my soup with a big spoon. Hot soup is the best!",
            },
            organiser: [
              { label: "I like", prompt: "Key words: a soup you like, and why (hot? yummy?). Draw it if you like." },
              { label: "My soup has", prompt: "Key words: two or three foods in your favorite soup." },
              { label: "I don't like", prompt: "Key words: one food you don't like, and one you do like instead." },
              { label: "Then / the end", prompt: "Key words: what you do next (eat? share?) and a happy ending." },
            ],
            frames: ["I like ___ soup because ___.", "My favorite soup has ___, ___ and ___.", "I don't like ___, but I like ___.", "Then I ___.", "___ soup is ___!"],
            checklist: ["Four to six sentences: what I like, what is in my soup, what I don't like, and an ending", "At least two joining words: and, but, because or then", "A capital letter at the start and a full stop or ! at the end", "More than one: add -s (carrots, onions)"],
            sayIt: "Read your soup paragraph to your partner. Then tell it again without looking, with the joining words.",
            teacherNote: "A paragraph about the child's own taste, planned with key words (and a drawing if the child likes), so no full sentences are written before the real writing. The frames are the sentences; children may copy and complete them, and the joining words carry the second clause. Mark only three things (capital letters, plural -s, joining words) and let the child find the mistake from your dot.",
            tiers: [
              { level: "Support", task: "Copy three frames and fill in the blanks; use 'because' once.", frames: ["I like ___ soup because ___.", "I don't like ___, but I like ___."] },
              { level: "Core", task: "Write four or five sentences with 'because' and 'but', and a happy ending." },
              { level: "Stretch", task: "Write six sentences, add 'Then', and end with a question to the reader: 'Do you like soup?'" },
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
              { word: "number line", from: "Unit 9" },
              { word: "pet", from: "Unit 9" },
              { word: "take care of", from: "Unit 6" },
              { word: "night", from: "Unit 6" },
              { word: "play", from: "Unit 2" },
              { word: "friend", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l1-u10-l2": {
      objectives: ["I can tell Stone Soup in three parts, with longer sentences, faster each time.", "I can write the story in four or five sentences with joining words."],
      trim: { "Act it out: our stone soup": 5 },
      drop: ["Soup lullaby"],
      add: [
        {
          after: "Echo reading with voices",
          slide: {
            kind: "fluency",
            title: "Grammar drill: have it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the story sentences fast and right: ask it, say no, add a reason. Then ask about the things you really have.",
            chunks: [
              "I have a pot and a stone.",
              "Do you have a carrot?",
              "Yes, I do. / No, I don't.",
              "I don't have an onion, but I have a potato.",
              "We all have food, and we make soup together.",
              "They put food in the pot because they want hot soup.",
            ],
            recycle: ["I like soup, but I don't like onions.", "Do you like potatoes? Yes, I do."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a story sentence and shows a sign (? = ask it, X = say no, + = add 'and', 'but' or 'because ...'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they.",
              },
              {
                seconds: 65,
                say: "Real talk: what do you really have at home for a soup? Ask your partner, answer with the short answer and one more sentence with 'but' or 'because'.",
              },
            ],
            steps: [
              "Listen to the sentence from the story. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence, with -s on things when there are more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'You have a carrot?' or 'No, I no have'), fix them together, then go on.",
              "In round 3 ask about real things: what is in your kitchen? Remember one answer to tell the class.",
            ],
            prompts: ["I have a pot. (?)", "You have a stone. (X)", "We have carrots. (+ because we want soup)", "They have an onion. (X +)", "I have three potatoes. (?)"],
            feedback: "Prompt, do not tell: for 'You have a pot?' hold up one finger and say 'D...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it; for 'I no have' point to the frame 'I don't have'; for a missing -s, tap your wrist. Say the -s and the n't clearly yourself.",
            teacherNote: "The story's own sentences are the drill, so the children hear the new form in words they already know. Round 3 makes it real: they ask about what they really have at home. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you have a ___?", "Yes, I do. / No, I don't.", "I don't have a ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Use he and she with -s, and say why: 'The man has a pot, but he doesn't have food. Does he have a carrot? No, he doesn't, so he is hungry.'" },
            ],
          },
        },
        {
          after: "Tell the story with three fingers",
          slide: {
            kind: "fluency",
            title: "Stone Soup: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Tell the same story three times. Each time is shorter, smoother and faster, and it has joining words.",
            chunks: [
              "In the beginning, the man has a pot and a stone, but he doesn't have any food.",
              "In the middle, everyone puts food in the pot because they want to eat soup.",
              "At the end, they all have soup, and the soup is hot and yummy!",
              "Do you have a carrot? Yes, I do. I have two carrots and an onion.",
            ],
            recycle: [
              "I have ___, but I don't have ___.",
              "You bring a book, and I bring a pencil.",
              "Then Anak grows up, and Dian teaches her to climb.",
              "First, the elephant is lonely and sad because he has no friends.",
            ],
            rounds: [
              { seconds: 70, say: "Tell your partner the story. Use the three picture cards and say your joining words." },
              { seconds: 60, say: "New partner. Tell it again in less time." },
              { seconds: 45, say: "New partner. Tell it fast! Thumbs up if you didn't stop." },
            ],
            steps: [
              "Hold up one finger for the beginning, two for the middle, three for the end.",
              "When the bell rings, find a new partner.",
              "The listener asks one question at the end ('Do you have a carrot?') and gives a thumbs up.",
              "Teacher: after round 3, write two sentences you heard with a mistake on the board; the class fixes them.",
            ],
            model: {
              title: "Example talk",
              text: "In the beginning, the man has a pot and a stone, but he doesn't have any food. In the middle, everyone puts food in the pot because they want to eat soup. At the end, they all have soup, and the soup is hot and yummy!",
            },
            prompts: ["(picture: the man and the pot)", "(picture: people with food)", "(picture: everyone eating)"],
            feedback: correct,
            teacherNote: "This is the same story three times on purpose: the second and third tellings free the children to speak faster because they are not searching for words. The sentences are longer now, with 'but', 'because' and 'and' inside them. Keep the three picture cards on the board for Support children.",
            tiers: [
              { level: "Support", task: "Tell all three parts with the frames, adding one thing in each part.", frames: ["In the beginning, the man has ___.", "In the middle, everyone puts ___ in the pot.", "At the end, they all have ___!"] },
              { level: "Core", task: "Tell all three parts with 'but', 'because' and 'and', and answer the listener's question." },
              { level: "Stretch", task: "Tell it as the man, with what he says, and end with your opinion: 'My favorite part is ___ because ___.'" },
            ],
          },
        },
        {
          after: "Draw and label: three boxes",
          slide: {
            kind: "writing",
            title: "My Stone Soup story: plan, write, check",
            routine: "paragraph",
            genre: "story retell",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Point to the beginning, the middle and the end, and find the joining words: but, and, then, because.",
              "Plan: look at your drawings and write two key words in each box. Say one sentence for each box to your partner.",
              "Write: four to six sentences. Start with In the beginning, In the middle, Then, At the end.",
              "Check: tick the checklist. Your partner points to every capital letter and every joining word.",
              "Teacher: look only at capital letters, the plural -s and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: Stone Soup",
              text: "In the beginning, a man has a pot and a stone, but he doesn't have any food. In the middle, everyone puts food in the pot: carrots, onions and potatoes. Then the soup is hot and it smells good. At the end, they all have soup because they work together!",
            },
            organiser: [
              { label: "Beginning", prompt: "Key words: who is there, and what he has and doesn't have." },
              { label: "Middle", prompt: "Key words: the food people put in the pot." },
              { label: "Then", prompt: "Key words: what the soup is like (hot? yummy?)." },
              { label: "End", prompt: "Key words: what happens at the end, and why (because ...)." },
            ],
            frames: ["In the beginning, a man has ___, but he doesn't have ___.", "In the middle, everyone puts ___ in the pot.", "Then the soup is ___.", "At the end, they all have ___ because ___!"],
            checklist: ["Four to six sentences: beginning, middle, then, end", "At least two joining words: and, but, then or because", "A capital letter at the start and a full stop or ! at the end", "More than one: add -s (carrots, onions)"],
            sayIt: "Read your story to your partner. Then tell it again without looking, like a storyteller.",
            teacherNote: "A story paragraph of four to six sentences, planned with key words and a drawing. The joining words ('but', 'then', 'because') make sentences with two clauses, which is the step grades 2-4 are ready for. Mark only three things (capital letters, plural -s, joining words) and let the child find the mistake from your dot. This story is also the script for the recorded talk at home.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each; write four sentences.", frames: ["In the beginning, a man has ___.", "At the end, they all have ___!"] },
              { level: "Core", task: "Write four or five sentences, with 'but' or 'because' in at least one." },
              { level: "Stretch", task: "Write six sentences: add what someone says ('Do you have a carrot?' 'Yes, I do!') and your favorite part with 'because'." },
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
              { word: "group", from: "Unit 9" },
              { word: "friend", from: "Unit 9" },
              { word: "put out", from: "Unit 6" },
              { word: "afternoon", from: "Unit 6" },
              { word: "lion", from: "Unit 2" },
              { word: "bird", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My Stone Soup story",
        prompt: "Tell the Stone Soup story at home in three parts: the beginning, the middle and the end. Use 'but', 'and' or 'because' to join your ideas, and end with a question for the viewer. Show a pot or a stone if you have one!",
        length: "60-90 seconds",
        steps: [
          "Look at your story paragraph from class.",
          "Say the story three times to a grown-up or a toy. Each time a little faster, with your joining words.",
          "Record it once. Smile and look at the camera. End with a question: 'Do you have a carrot?'",
          "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự kể, đừng nhắc từng chữ.",
        ],
        maxSeconds: 150,
        kidSummary: "Tell the beginning, the middle and the end, join your ideas with 'and', 'but' or 'because', and ask a question at the end.",
        words: ["pot", "stone", "soup", "carrots", "onions", "potatoes"],
        grammar: ["In the beginning / In the middle / At the end", "Do you have ___? Yes, I do.", "and / but / because"],
        rubric: [
          { label: "Three parts", description: "Tells the beginning, the middle and the end of the story.", weight: 3 },
          { label: "Joining ideas", description: "Joins two ideas in a sentence with 'and', 'but' or 'because', at least twice.", weight: 3 },
          { label: "Story words", description: "Uses words from the unit: pot, stone, soup, carrots, onions, potatoes.", weight: 2 },
          { label: "Keeps going", description: "Talks for the whole time without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Clear endings", description: "The -s at the end of carrots, onions and potatoes can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["In the beginning, the man has ___ and ___.", "In the middle, everyone puts ___ in the pot.", "At the end, they all have ___!"], tips: ["Point to your drawing as you speak.", "Use 'and' at least once."] },
          { level: "Core", who: "Most children", frames: ["In the beginning, the man has ___, but he doesn't have ___.", "In the middle, ___ puts ___ in the pot because ___.", "At the end, ___ and ___."], tips: ["Say who and what in every part.", "Use 'but' and 'because' once each."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["'Do you have a carrot?' 'Yes, I do!'", "My favorite part is ___ because ___. Do you like soup?"], tips: ["Add what the people say, your favorite part with 'because', and a question for the viewer."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l1-u10-l3": {
      objectives: ["I can ask 'Do you have ___?' and answer with longer sentences, fast, round the circle."],
      trim: { "Find someone who has": 6 },
      drop: ["Pass the bag: Do you have ___?", "Quiet circle"],
      add: [
        {
          after: "Say the pattern (SB 101 E)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change the sentence fast and right: ask it with Do, answer it, say it with don't. Then ask about real things.",
            chunks: [
              "I have a red pencil.",
              "Do you have a red pencil?",
              "Yes, I do. / No, I don't.",
              "I don't have a red pencil, but I have a blue one.",
              "We have three carrots and two onions.",
              "Do they have a big pot? No, they don't.",
            ],
            recycle: ["I like soup, but I don't like onions.", "Two plus three equals five."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = add a thing). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they." },
              { seconds: 90, say: "Real talk: ask your partner about their pencil case and bag. Answer with the full short answer and one more sentence." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but I have ___'.",
              "Say the WHOLE new sentence, with -s on things when there are more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Do you has' or 'Yes, I have'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about what your partner really has, and remember one answer to tell the class.",
            ],
            prompts: ["I have a pot. (?)", "You have a stone. (X)", "We have carrots. (?)", "They have a bag. (X +)", "I have two pencils. (+ an eraser)"],
            feedback: "Prompt, do not tell: for 'You have a pot?' hold up one finger and say 'D...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it; for a missing -s, tap your wrist. Say the -s and the n't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about things they really have, so the form is used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, 'but' and a change of person. Keep it brisk; a drill that drags loses its point.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you have a ___?", "No, I don't have a ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they." },
              { level: "Stretch", task: "Use he and she too: 'She has a pot. Does she have a pot? No, she doesn't.'" },
            ],
          },
        },
        {
          after: "Ask and answer (SB 101 F)",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: Ask and tell: How old are you?",
            repeatOf: { unit: 9, title: "Ask and tell: How old are you? (3 partners)" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "You gave this talk in Unit 9. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "How old are you? How about you?",
              "I'm seven years old, and I have three pencils.",
              "I'm seven, too! But I don't have a ruler.",
              "How many erasers do you have? I have two erasers.",
              "I'm eight years old, but my sister is ten.",
            ],
            recycle: ["I like ___ because ___.", "I don't have ___, but I have ___."],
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
              "Remember: this is the talk from Unit 9. Look at the phrases for 30 seconds, then put them away if you can.",
              "Warm up: say the phrases in the box together once, fast.",
              "Stand in two lines facing a partner (line A and line B). In every round A talks first, then B. Keep going; do not stop to fix small things.",
              "At the bell: new partner. Line B moves one step. The same talk, with a little less time.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "I'm seven years old, and I have three pencils. I'm seven, too! But I don't have a ruler. I'm eight years old, but my sister is ten.",
            },
            prompts: ["How old are you?", "How about you?", "How many erasers do you have?"],
            feedback: "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between rounds 1 and 2, write them on the board and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it rather than saying it for them: point to the frame, start the phrase and pause ('I don't ...?'), or hold up a finger for the missing -s. For a sound, just say it right and let them echo it. Say every final -s clearly yourself ('pencils', 'erasers', 'socks'): children copy what they hear. Here: 'I'm seven year old' misses the -s: hold up seven fingers and tap the -s. 'I'm seven' without 'years old' is fine for now. If a child stops after 'and' or 'but', point to the school-thing card and let them finish.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Ask and answer with the frames on the board, then say 'How about you?'",
                frames: ["How old are you?", "I'm ___ years old.", "How about you?"],
              },
              {
                level: "Core",
                task: "Add a sentence about your things with 'and' or 'but': 'I'm seven, and I have two pencils.'",
                frames: [
                  "I'm ___, and I have ___ ___.",
                  "I'm ___, but I don't have a ___.",
                ],
              },
              {
                level: "Stretch",
                task: "Add a follow-up question and a reason: 'I'm eight, but my sister is ten. How many pencils do you have? I have four because I like drawing.'",
              },
            ],
          },
        },
        {
          after: "Find someone who has",
          slide: {
            kind: "writing",
            title: "My backpack: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Point to what the child has and what the child does not have, and find the joining words: and, but, because, then.",
              "Plan: draw your backpack if you like, then write two key words in each box. Say your sentences to your partner.",
              "Write: four to six sentences. Start with This is my backpack, I have, I don't have, Do you have.",
              "Check: tick the checklist. Your partner points to every capital letter, the question mark and every joining word.",
              "Teacher: look only at capital letters, 'I don't have' and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: My backpack",
              text: "This is my backpack, and it is blue. I have a red pen, two books and a pencil case in it. I don't have a ruler, but I need one because my lines are not straight. Do you have a ruler? Then please lend it to me!",
            },
            organiser: [
              { label: "My backpack", prompt: "Key words: the color and the size. Draw it if you like." },
              { label: "I have", prompt: "Key words: three things you have in it." },
              { label: "I don't have", prompt: "Key words: one thing you don't have, and why you need it." },
              { label: "Do you have?", prompt: "Key words: a question for your partner, and what you can do then." },
            ],
            frames: ["This is my backpack, and it is ___.", "I have a ___, a ___ and a ___ in it.", "I don't have a ___, but I need one because ___.", "Do you have a ___?", "Then ___!"],
            checklist: ["Four to six sentences: my backpack, what I have, what I don't have, and a question", "At least two joining words: and, but, because or then", "A capital letter at the start, a full stop or a question mark at the end", "'I don't have' and 'Do you have' are right"],
            sayIt: "Read your backpack paragraph to your partner. Your partner answers your question. Then tell it again without looking.",
            teacherNote: "The paragraph uses the unit's grammar twice: a statement with have and the question Do you have ___? near the end, so the partner's spoken answer closes the task. The joining words give two-clause sentences ('I don't have a ruler, but I need one because ...'). The pairs still ask and answer in the Ask and answer and Question chain slides. Mark only capital letters, the do-support in 'I don't have', and the joining words.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each; write four sentences.", frames: ["This is my backpack.", "I have a ___ and ___.", "I don't have a ___."] },
              { level: "Core", task: "Write five sentences: my backpack, what I have, what I don't have with 'but', and a question for your partner." },
              { level: "Stretch", task: "Write six sentences: add 'because' to say why you need it, and a number sentence: 'I have three pencils and two pens, so I have five things.'" },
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
              { word: "hat", from: "Unit 9" },
              { word: "numbers", from: "Unit 9" },
              { word: "morning", from: "Unit 6" },
              { word: "rainforest", from: "Unit 6" },
              { word: "hamster", from: "Unit 2" },
              { word: "kitten", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l1-u10-l4": {
      objectives: ["I can talk about my favorite soup three times, with longer sentences, faster each time."],
      trim: { "Fruit bingo": 3, "Listen, point, say (SB 102 A)": 6 },
      drop: ["Fruit market Simon Says", "Soup lullaby"],
      add: [
        {
          after: "Count your things (SB 103 E)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: count it, ask it, add it",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it, say it with don't, join it with 'and' or 'because'. Then count real things.",
            chunks: [
              "I have two apples.",
              "Do you have two apples?",
              "Yes, I do. / No, I don't.",
              "I have two apples and three bananas.",
              "I don't have a melon, but I have five pieces of fruit.",
              "We have five pears because two plus three equals five!",
            ],
            recycle: ["I like soup because it is hot.", "Do you have a pot? Yes, I do."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a counting sentence and shows a sign (? = ask it, X = say no, + = add another fruit with 'and' or a reason with 'because'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they.",
              },
              {
                seconds: 65,
                say: "Real talk: count real things in your bags and on your desk. Ask your partner, answer with the short answer and a number sentence.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'and ...' or 'because ...'.",
              "Say the WHOLE new sentence, with -s on fruits and things when there are more than one (two apples, three bananas).",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'two apple' or 'Do you has'), fix them together, then go on.",
              "In round 3 count real things and say a number sentence: 'We have five pencils because two plus three equals five!'",
            ],
            prompts: ["I have two apples. (?)", "You have three pears. (X)", "We have two plums. (+ and three grapes)", "They have four oranges. (X +)", "I have three bananas. (+ because ...)"],
            feedback: "Prompt, do not tell: for 'two apple' tap your wrist and hold up two fingers; for 'Do you has' hold up one finger and say 'Do you h...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it; for 'plus' said as 'and', point to the number frame. Say every -s and the n't clearly yourself.",
            teacherNote: "The counting pages give the numbers and the plural -s; this drill puts the question and the negative around them and adds 'and' and 'because'. Round 3 is real: children count what is actually in the room. Grades 2-4 can take the full set; keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you and numbers up to five, with the frames on the board.", frames: ["I have ___ ___.", "Do you have ___ ___?", "___ plus ___ equals ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, with numbers up to ten, and join two fruits with 'and'." },
              { level: "Stretch", task: "Use he and she with -s, and say why: 'She has two apples and he has three. Together they have five because two plus three equals five.'" },
            ],
          },
        },
        {
          after: "My favorite soup: tell your partner",
          slide: {
            kind: "fluency",
            title: "Soup talk 3-2-1: three partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "Give the same soup talk to three friends. Each talk is shorter and smoother, and you answer a question at the end.",
            chunks: [
              "My favorite soup has carrots, onions and potatoes, and it is hot and yummy!",
              "I have three potatoes and two carrots, so I have five things in my soup.",
              "I like it because it is warm on a cold day, but I don't like it with onions.",
              "Do you like soup? Yes, I do, and I like fruit too!",
            ],
            recycle: [
              "Three plus two equals five.",
              "Yes, I do. I build a big snowman.",
              "It eats fruit, but it doesn't eat meat.",
              "These are zebras, but those are lions.",
            ],
            rounds: [
              { seconds: 70, say: "Partner 1: tell your soup talk. The listener counts the foods on their fingers and asks one question at the end." },
              { seconds: 60, say: "Partner 2: the same talk in less time." },
              { seconds: 45, say: "Partner 3: fast and smooth! The listener says 'Yum!' at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. Line A talks first.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board and fix them together; then go on.",
              "When the bell rings, line B moves one step to the left: a new partner.",
              "Line B talks next with the same three rounds.",
            ],
            model: {
              title: "Example talk",
              text: "My favorite soup has carrots, onions and potatoes, and it is hot and yummy! I have three potatoes and two carrots, so I have five things in my soup. I like it because it is warm on a cold day, but I don't like it with onions.",
            },
            feedback: correct,
            teacherNote: "Same talk, less time, new listener: the 4/3/2 activity. The new partner keeps the repetition real, and the listener's question at the end gives the speaker a short exchange to answer. Do not add new language between rounds; the gain comes from saying the same thing more fluently.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames, with 'and' once.", frames: ["My favorite soup has ___ and ___.", "I like it because ___.", "It's ___!"] },
              { level: "Core", task: "Say four sentences with 'and', 'but' or 'because', without the board, and answer the listener's question." },
              { level: "Stretch", task: "Add a number sentence and a question: 'I have two carrots and three onions, so I have five things! Do you have soup at home?'" },
            ],
          },
        },
        {
          after: "Say it with feeling! (SB 103 F)",
          slide: {
            kind: "writing",
            title: "Join them: and, but, because, then",
            routine: "sentence combining",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Read the two short sentences and the joining word in the brackets.",
              "Make ONE sentence with that joining word. Say it first, then write it.",
              "Read your sentence to your partner with feeling!",
            ],
            items: [
              { q: "I have two apples. I have three bananas. (and)", answer: "I have two apples and three bananas." },
              { q: "I like soup. I don't like onions. (but)", answer: "I like soup, but I don't like onions." },
              { q: "I like the soup. It is hot and yummy. (because)", answer: "I like the soup because it is hot and yummy." },
              { q: "I cut the carrots. I put them in the pot. (then)", answer: "I cut the carrots, then I put them in the pot." },
              { q: "We have five fruits. Two plus three equals five. (because)", answer: "We have five fruits because two plus three equals five." },
            ],
            checklist: ["Only one 'I have' or 'I like' in my sentence", "The joining word is the one in the brackets", "A comma before 'but' and 'then', and a full stop or an exclamation point at the end"],
            sayIt: "Say your joined sentences to your partner without looking.",
            teacherNote: "Sentence combining is one of the best-evidenced ways to grow children's writing: it teaches joining words through use, not rules. Model the first one aloud, crossing out the second 'I have'. The last three items have a second clause that needs its own verb, which grades 2-4 can do.",
            tiers: [
              { level: "Support", task: "Do items 1 to 3 with the teacher." },
              { level: "Core", task: "Do all five." },
              { level: "Stretch", task: "Do all five, then write two new sentences of your own with 'because' and 'but' for your partner to join." },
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
              { word: "bicycle", from: "Unit 9" },
              { word: "problem", from: "Unit 9" },
              { word: "evening", from: "Unit 6" },
              { word: "take care of", from: "Unit 6" },
              { word: "rabbit", from: "Unit 2" },
              { word: "lonely", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My favorite soup talk",
        prompt: "Show your favorite soup or draw it. Tell us what is in it, how many, and how it tastes. Use 'and', 'but' or 'because' to join your ideas, and ask the viewer a question at the end.",
        length: "60-90 seconds",
        steps: [
          "Draw your soup or find a bowl at home.",
          "Say your soup talk three times: each time a little faster, like in class.",
          "Record it once. Use 'and', 'but' or 'because' to join your ideas, and end with a question: 'Do you like soup?'",
          "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự nói, đừng nhắc từng chữ.",
        ],
        maxSeconds: 150,
        kidSummary: "Say what is in your soup, say how many, join your ideas with 'and', 'but' or 'because', and ask a question at the end.",
        words: ["soup", "carrots", "onions", "potatoes", "sausages", "hot", "yummy"],
        grammar: ["My favorite soup has ___ and ___.", "I have + number + things", "It's ___!", "and / but / because"],
        rubric: [
          { label: "What is in it", description: "Names two or more foods, joined with 'and'.", weight: 2 },
          { label: "Joining ideas", description: "Joins two ideas in one sentence with 'but' or 'because', at least twice, and asks the viewer a question.", weight: 3 },
          { label: "Numbers", description: "Says how many of a food, with the -s for more than one.", weight: 2 },
          { label: "Keeps going", description: "Talks for the whole time without long stops in whole sentences.", weight: 3 },
          { label: "With feeling", description: "Says how it tastes with a strong voice: It's yummy!", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["My favorite soup has ___ and ___.", "I like it because ___.", "It's ___!"], tips: ["Point to each food as you say it.", "Use 'because' once."] },
          { level: "Core", who: "Most children", frames: ["My favorite soup has ___ and ___, but I don't like ___.", "I have ___ ___ in my soup because ___.", "Do you like soup?"], tips: ["Say a number for one food.", "End with a question."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["I have two ___ and three ___, so I have five things! Two plus three equals five.", "She likes ___ but he likes ___."], tips: ["Add a number sentence, a sentence about another person, and a question for the viewer."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l1-u10-l5": {
      objectives: ["I can say number sentences fast: 'Two plus three equals five, so we have five!'"],
      trim: { "Act it out in fours": 4, "Count and cook song": 4, "Practice my vlog": 5 },
      drop: ["Quiet count"],
      add: [
        {
          after: "Act it out in fours",
          slide: {
            kind: "fluency",
            title: "Grammar drill: have it, ask it, add it",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it, say no, join it, add the numbers. Then count real things with a partner.",
            chunks: [
              "I have three pencils.",
              "Do you have three pencils?",
              "Yes, I do. / No, I don't.",
              "I don't have a ruler, but I have two erasers.",
              "We have six pencils because three plus three equals six.",
              "Do they have ten crayons? No, they don't, but they have nine.",
            ],
            recycle: ["I like apples, but I don't like onions.", "Six children like apples."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = add 'but', 'and' or 'because ...'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they.",
              },
              {
                seconds: 65,
                say: "Real talk: count real things in your bags with your partner. Ask, answer and say how many together.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but ...', 'and ...' or 'because ...'.",
              "Say the WHOLE new sentence, with -s on things when there are more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'two pencil' or 'equal'), fix them together, then go on.",
              "In round 3 count real things: ask your partner, and say how many you have together.",
            ],
            prompts: ["I have two erasers. (?)", "You have a ruler. (X)", "We have four pens. (+ because two plus two equals four)", "They have five books. (X +)", "I have three crayons. (+ and two pencils)"],
            feedback: "Prompt, do not tell: for 'two pencil' tap your wrist and hold up two fingers; for 'Do you has' hold up one finger and say 'Do you h...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it; for 'equal' without -s, say 'equals' with a strong s and let the child echo it. Say every -s and the n't clearly yourself.",
            teacherNote: "This turns the Units 9 and 10 grammar (I have / you have / we have, plus the question and the negative) into one set the children can change fast. Round 3 uses real counters or things from the children's bags, so the number sentence is true. Grades 2-4 can take the full set; keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you and numbers up to five, with the frames on the board.", frames: ["Do you have ___ ___?", "I have ___ ___.", "___ plus ___ equals ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, with numbers up to ten, and join two ideas with 'but' or 'because'." },
              { level: "Stretch", task: "Use he and she with -s: 'She has four crayons and he has two. Together they have six because four plus two equals six.'" },
            ],
          },
        },
        {
          after: "How many do we have?",
          slide: {
            kind: "fluency",
            title: "Number talk: how many together? (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Six children like apples, but four children don't like apples.",
              "Six plus four equals ten, and we have ten answers!",
              "I have two carrots and you have three carrots.",
              "We have five carrots because two plus three equals five.",
            ],
            recycle: [
              "Do you have a pot? Yes, I do.",
              "In summer, I go to the beach and I swim.",
              "It's small and green, but it can jump very far.",
              "No, I don't, but I have a goldfish.",
            ],
            rounds: [
              {
                seconds: 60,
                say: "Round 1: Partner A talks about the topic with whole sentences from the box, then Partner B. The listener asks one question.",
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
              text: "Six children like apples, but four children don't like apples. Six plus four equals ten, and we have ten answers! I have two carrots and you have three carrots. We have five carrots because two plus three equals five.",
            },
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Use numbers up to ten and the frames on the board; say two sentences.", frames: ["I have ___ and you have ___.", "___ plus ___ equals ___."] },
              { level: "Core", task: "Use numbers up to twenty, join with 'and' or 'because', and ask 'How many do we have?'" },
              { level: "Stretch", task: "Use two foods and two groups: 'I have two carrots and one onion, but you have three carrots. We have six things because three plus three equals six!'" },
            ],
          },
        },
        {
          after: "Draw your bar graph (SB 105 B)",
          slide: {
            kind: "writing",
            title: "Write about our graph",
            routine: "model, then write",
            mode: "solo",
            minutes: 7,
            steps: [
              "Listen to the model. Point to the numbers on the class graph and find the joining words: but, and, because.",
              "Write four or five sentences about your own graph with the frames.",
              "Read them to your partner. Do they match the graph?",
            ],
            text: { title: "Our class graph", text: "We asked: Do you like apples? Six children like apples, but four children don't like apples. Six plus four equals ten, and we have ten answers! Most children like apples because they are sweet and crunchy. Do you like apples?" },
            frames: ["___ children like ___, but ___ children don't like ___.", "___ plus ___ equals ___, and we have ___ answers!", "Most children like ___ because ___.", "Do you like ___?"],
            checklist: ["My numbers match my graph", "children, not 'child', for more than one", "I used 'but', 'and' or 'because' at least once", "A full stop at the end of each sentence"],
            sayIt: "Show your graph to a partner and say your sentences without reading.",
            tiers: [
              { level: "Support", task: "Copy the first two frames and fill in your numbers." },
              { level: "Core", task: "Write four sentences about your graph, with 'but' and 'and'." },
              { level: "Stretch", task: "Write five sentences with the number sentence, a reason with 'because', and a question for the reader." },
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
              { word: "plus sign", from: "Unit 9" },
              { word: "odd numbers", from: "Unit 9" },
              { word: "reserve", from: "Unit 6" },
              { word: "put out", from: "Unit 6" },
              { word: "elephant", from: "Unit 2" },
              { word: "eat", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l1-u10-l6": {
      objectives: ["I can ask and answer 'Do you have ___?' quickly, without looking, in longer sentences."],
      drop: ["Soup pot race", "Yes, I do! Freeze"],
      add: [
        {
          after: "Secret soup cards",
          slide: {
            kind: "fluency",
            title: "Grammar drill: champion kitchen",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it, say no, join it, change the person. Then ask about your real kitchen.",
            chunks: [
              "I have three onions.",
              "Do you have three onions?",
              "Yes, I do. / No, I don't.",
              "I don't have a pot, but I have a big spoon.",
              "We have five onions and a pot, so we can make soup.",
              "Do they have a stone? No, they don't, but they have potatoes.",
            ],
            recycle: ["I like fruit because it is yummy.", "Four plus three equals seven."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = add 'but', 'and' or 'because ...'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner about their kitchen at home. Answer with the short answer and one more sentence with 'but' or 'because'.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but ...', 'and ...' or 'because ...'.",
              "Say the WHOLE new sentence, with -s on things when there are more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'You have a pot?' or 'Yes, I have'), fix them together, then go on.",
              "In round 3 ask about real things: what does your partner have in the kitchen at home? Remember one answer to tell the class.",
            ],
            prompts: ["I have a pot. (?)", "You have a spoon. (X)", "We have carrots. (+ and onions)", "They have a stone. (X +)", "I have three potatoes. (+ because I like soup)"],
            feedback: "Prompt, do not tell: for 'You have a pot?' hold up one finger and say 'D...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it; for 'I no have' point to the frame 'I don't have'; for a missing -s on potatoes, tap your wrist. Say the -s and the n't clearly yourself.",
            teacherNote: "The champion version of the unit drill: the same set (question, short answers, negative, joined sentence, change of person) at a higher speed, and a real exchange about the children's own kitchens. If a pair is still unsure, keep them on Support and have them swap with a Core pair. Grades 2-4 can take the full set; keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you have a ___?", "Yes, I do. / No, I don't.", "I don't have a ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Use he and she with -s, and say why: 'He has a pot, but he doesn't have a spoon because it is in the sink. Does he have onions? Yes, he does.'" },
            ],
          },
        },
        {
          after: "Champion talk: 3 rounds",
          slide: {
            kind: "fluency",
            title: "Champion talk: Units 9 and 10 (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Do you have a pot? Yes, I do, and I have a big spoon too.",
              "Do you have a stone? No, I don't, but I have three potatoes.",
              "I have three onions and you have two, so we have five onions together!",
              "I like carrots because they are crunchy, but I don't like sausages.",
            ],
            recycle: [
              "I don't have a kite, but I have a ball.",
              "My favorite season is summer because it is hot.",
              "I put out food for the birds because they are hungry.",
              "This is my friend, and we play together.",
            ],
            rounds: [
              {
                seconds: 60,
                say: "Round 1: Partner A talks about the topic with whole sentences from the box, then Partner B. The listener asks one question.",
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
              text: "I have three onions and you have two, so we have five onions together! I like carrots because they are crunchy, but I don't like sausages.",
            },
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say each sentence with a friend and the frames on the board.", frames: ["Do you have a ___? Yes, I do. / No, I don't.", "I have ___ and ___."] },
              { level: "Core", task: "Say the long sentences alone, with 'and' or 'but', and ask a question back." },
              { level: "Stretch", task: "Change the sentence to he or she and add a reason: 'She has three onions, but she doesn't have a pot because it is at home.'" },
            ],
          },
        },
        {
          after: "Write my soup sentences",
          slide: {
            kind: "writing",
            title: "Fix Chef Bobo's notes",
            routine: "fix it",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Chef Bobo wrote his shopping notes, but he made mistakes!",
              "Read each note with your partner and find the mistake. Some notes have two parts joined with and, but or because.",
              "Write it the right way and read it to Chef Bobo (the teacher).",
            ],
            items: [
              { q: "You have a pot?", answer: "Do you have a pot?" },
              { q: "Yes, I have, and I have a spoon too.", answer: "Yes, I do, and I have a spoon too." },
              { q: "No, I no have a stone but I have a potato.", answer: "No, I don't have a stone, but I have a potato." },
              { q: "I have four potato because I like soup.", answer: "I have four potatoes because I like soup." },
              { q: "Do you has a pot and a spoon?", answer: "Do you have a pot and a spoon?" },
            ],
            checklist: ["A question starts with Do", "Short answers: Yes, I do. / No, I don't.", "More than one: -s (potatoes!)", "A comma before 'but'"],
            sayIt: "Say all five fixed notes to your partner, fast.",
            tiers: [
              { level: "Support", task: "Fix notes 1 to 3 with the frames on the board." },
              { level: "Core", task: "Fix all five notes." },
              { level: "Stretch", task: "Write two new notes with a mistake and a joining word for your partner to fix." },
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
              { word: "addition", from: "Unit 9" },
              { word: "count by twos", from: "Unit 9" },
              { word: "miss", from: "Unit 6" },
              { word: "morning", from: "Unit 6" },
              { word: "sad", from: "Unit 2" },
              { word: "zebra", from: "Unit 2" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: How do numbers help us?",
            prompt: "Talk for one minute about the Big Question: How do numbers help us? Say what you learned in Units 9 and 10, give an example, and say what you think.",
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
                  "In Unit 9, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Units 9 and 10.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: [
              "numbers",
              "plus sign",
              "equals sign",
              "problem",
              "addition",
              "answer",
              "odd numbers",
              "even numbers",
            ],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Kitchen hunt: Do I have it?",
        prompt: "Go to your kitchen with a grown-up. Find three things. Ask 'Do I have a ___?' and answer it, join your ideas with 'and', 'but' or 'because', and ask your grown-up a question at the end. Show each thing to the camera.",
        length: "60-90 seconds",
        steps: [
          "Choose three things in your kitchen: a pot, a spoon, a carrot ...",
          "Practise your questions and answers three times, with 'and', 'but' or 'because'.",
          "Record it once. Show each thing as you talk. End with a question: 'Do you have a pot?'",
          "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự nói, đừng nhắc từng chữ.",
        ],
        maxSeconds: 150,
        kidSummary: "Ask with 'Do', answer 'Yes, I do.' or 'No, I don't.', say how many, join your ideas with 'and', 'but' or 'because', and ask a question at the end.",
        words: ["pot", "food", "carrots", "onions", "potatoes"],
        grammar: ["Do you have ___? Yes, I do. / No, I don't.", "I have + number + things", "and / but / because"],
        rubric: [
          { label: "Questions with Do", description: "Asks 'Do I have ___?' or 'Do you have ___?' correctly, including one question at the end.", weight: 3 },
          { label: "Short answers", description: "Answers 'Yes, I do.' or 'No, I don't.', not 'Yes, I have.'", weight: 3 },
          { label: "Joining ideas", description: "Joins two ideas in one sentence with 'and', 'but' or 'because', at least twice.", weight: 3 },
          { label: "Keeps going", description: "Talks for the whole time without long stops about three things.", weight: 2 },
          { label: "Numbers and -s", description: "Says how many, with the -s for more than one.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["Do I have a ___? Yes, I do! I have ___ and ___.", "I have a ___."], tips: ["Hold up each thing.", "Use 'and' once."] },
          { level: "Core", who: "Most children", frames: ["Do I have a ___? Yes, I do. I have ___ ___, and I like them because ___.", "Do I have a ___? No, I don't, but I have ___."], tips: ["Find one thing you do NOT have too.", "Use 'but' once."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Do you have a ___? Ask your grown-up!", "We have ___ together because ___ plus ___ equals ___."], tips: ["Ask your grown-up a question, add up your things, and say why with 'because'."] },
        ],
      },
    },
  },
};
