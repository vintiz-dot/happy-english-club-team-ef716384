import type { UnitLab } from "@/lib/lessonDecks/lab";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 1, Unit 2 "Friends"
// (src/lib/lessonDecks/lab.ts puts it into the decks). Venus is in grades 2-4 (ages 7-10).
// Every lesson gets a grammar drill (the unit's grammar changed fast: asked, said in the
// negative, joined with and / but / because, then used for real about the children
// themselves), one fluency routine (the unit's phrases said again and again as longer
// sentences, a little faster each round, with Unit 1's phrases mixed back in) and one
// writing routine (say it, write it, read it back). Every other lesson ends with a
// recorded talk for home, built on the routine the class just did. Time comes from games
// and repeats, never from the book pages or the grammar. All text is original.

const correct =
  "During a round, listen and do not stop the talk. Note two or three grammar mistakes you hear (no names). Between rounds 1 and 2, write them on the board and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it (point to the frame, start the phrase and pause: 'These are zebra...?', hold up a finger for the missing -s, or say it again with a rising voice) rather than saying it for them; for a sound, just say it right and let them echo it. Say every final -s clearly yourself ('zebras', 'lions', 'likes'): children copy what they hear. Watch for 'This are' and 'He have'.";

const grownUp = "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự nói, đừng nhắc từng chữ.";

export const odL1U2Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l1-u02-l1": {
      objectives: [
        "I can say 'I like ___.' and 'Do you like ___?' fast, without stopping.",
        "I can join my ideas with and, but and because.",
      ],
      drop: ["Sleepy animals whisper chant"],
      trim: { "Animal walks and action words": 3, "Slap it! and What's missing?": 3 },
      add: [
        {
          after: "Do you like animals?",
          slide: {
            kind: "fluency",
            title: "Grammar drill: say it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change the sentence fast and right: ask it, answer it, say it with don't, and join it with but or because. Then ask about real animals.",
            chunks: [
              "I like elephants.",
              "Do you like elephants?",
              "Yes, I do. / No, I don't.",
              "I don't like snakes, but I like lions.",
              "I like zebras and I like tortoises.",
              "She likes birds, but she doesn't like snakes.",
            ],
            recycle: ["This is my family.", "My family is big."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say it with don't, + = add 'but' or 'and' and one more thing). The class says the new sentence together." },
              { seconds: 75, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, he, she." },
              { seconds: 75, say: "Real talk: ask your partner about animals they really like. Answer with the short answer and one more sentence with and, but or because." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but I like ___'.",
              "Say the WHOLE new sentence, with -s on animals when there are more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Do you likes' or 'Yes, I like'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about the animals your partner really likes, and remember one answer to tell the class.",
            ],
            prompts: ["I like elephants. (?)", "I like zebras. (X)", "You like lions. (?)", "I like tortoises. (+ lions)", "We like animals. (X + but)", "She likes birds. (X)"],
            feedback: "Prompt, do not tell: for 'You like elephants?' hold up one finger and say 'D...?'; for 'Yes, I like.' repeat it with a rising voice and let the child fix it; for 'I no like' point to the X card and start 'I don't...'; for a missing -s on 'likes' tap your wrist. Say the -s and the n't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about animals they really like, so the form is used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, 'but' and a change of person. Keep it brisk; a drill that drags loses its point.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you like ___?", "No, I don't like ___, but I like ___."] },
              { level: "Core", task: "Change every sentence, with I, you and we, and join two ideas with but." },
              { level: "Stretch", task: "Use he and she too, with the -s, and give a reason: 'She likes lions because they are strong.'" },
            ],
          },
        },
        {
          after: "Grammar drill: say it, ask it, say no",
          slide: {
            kind: "fluency",
            title: "Animal talk: do you like it? (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "I like elephants, but I don't like snakes.",
              "I like to play with my friends.",
              "Do you like tortoises? Why do you like them?",
              "Yes, I do, because they are funny.",
              "No, I don't, but I like zebras.",
            ],
            recycle: ["This is my family.", "This is my mother, and this is my father."],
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
              text: "I like elephants, but I don't like snakes. I like to play with my friends. Yes, I do, because they are funny. No, I don't, but I like zebras.",
            },
            prompts: ["(card: elephant)", "(card: tortoise)", "(card: zebra)", "(card: lion)", "(card: this is my family)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with the frame on the board and a friend.", frames: ["I like ___, but I don't like ___.", "Do you like ___?"] },
              { level: "Core", task: "Say the sentence alone and add a reason: 'I like elephants. They are big!'", frames: ["I like ___. They are ___!"] },
              { level: "Stretch", task: "Join with because and ask a follow-up question: 'I like elephants because they are big. Do you like them?'", frames: ["I like ___ because ___. Do you like ___?"] },
            ],
          },
        },
        {
          after: "What is the story about? (SB 17 D)",
          slide: {
            kind: "writing",
            title: "My animals: plan, write, check",
            routine: "paragraph",
            genre: "likes and dislikes",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Point to the words and, but and because.",
              "Plan: look at your four drawings. Say one sentence for each box to your partner. Say a key word for each box.",
              "Write: four or five sentences, one for each box. Use the frames. Use and, but or because at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters, the -s in animals and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: My animals",
              text: "I like animals a lot. I like big gray elephants and fast zebras. I like little tortoises, too. I don't like snakes, but I like lions because they are strong. Do you like lions?",
            },
            organiser: [
              { label: "My animals", prompt: "Draw your favorite animal. Key words: I like ___ a lot." },
              { label: "More animals", prompt: "Draw two more animals you like. Key words: ___ and ___." },
              { label: "Not for me", prompt: "Draw an animal you don't like and one you like. Key words: I don't like ___, but ___." },
              { label: "Why? Ask a friend", prompt: "Why do you like it? Key words: because ___. Then ask: Do you like ___?" },
            ],
            frames: ["I like ___ a lot.", "I like ___ and ___.", "I don't like ___, but I like ___ because ___.", "Do you like ___?"],
            checklist: ["Four or five sentences, one for each box", "I used and, but or because at least twice", "A capital letter at the start and a full stop or ? at the end", "More than one: add -s (elephants, zebras)"],
            sayIt: "Read your paragraph to your partner. Then say it again without looking.",
            teacherNote: "A grade 2-4 child's first paragraph: four or five sentences, planned with drawings and key words, with and / but / because to join ideas. Children may copy the frames and finish them. The key words are the plan, so no full notes are needed. Mark only capital letters, plural -s and the joining words, and let the child find the mistake from your dot. Keep the fluency slides before it: the same phrases, now in writing.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each. Use 'and' once.", frames: ["I like ___ a lot.", "I don't like ___, but I like ___."] },
              { level: "Core", task: "Write four sentences: what you like, more animals, one you don't like, and a reason with because." },
              { level: "Stretch", task: "Write five or six sentences with two reasons, and end with a question for your partner: 'Do you like lions?'" },
            ],
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l1-u02-l2": {
      objectives: [
        "I can tell a friend story in three parts, faster each time.",
        "I can ask 'Is he happy?' and answer 'Yes, he is.' or 'No, he isn't.'",
      ],
      drop: ["Zebra, lion, run!"],
      trim: { "Act out the story": 5, "Walk, walk, walk chant": 6 },
      add: [
        {
          after: "First, then, at last",
          slide: {
            kind: "fluency",
            title: "Grammar drill: is, are, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it with Is or Are, answer it, say it with not, and join it with because. Then ask about your own feelings.",
            chunks: [
              "The elephant is lonely.",
              "Is the elephant lonely? Yes, it is.",
              "No, it isn't. It is happy.",
              "The elephant is not lonely, but the rabbit is sad.",
              "Are they happy? Yes, they are.",
              "The friends are happy because they play together.",
            ],
            recycle: ["I like elephants.", "Do you like animals?"],
            rounds: [
              {
                seconds: 50,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it with Is or Are, X = say no with not, + = add 'because' or 'but' and one more thing). The class says the new sentence together.",
              },
              {
                seconds: 60,
                say: "Pairs: A says a sentence about the story and shows a sign card, B changes it. Swap at the clap. Change the person too: I am, you are, he is, we are, they are.",
              },
              {
                seconds: 60,
                say: "Real talk: ask your partner how they feel today and how their friend feels. Answer with the short answer and one more sentence with because or but.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = start with Is or Are, X = say it with not, + = add 'because ___' or 'but ___'.",
              "Say the WHOLE new sentence. Watch the small words: is for one, are for more than one.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'The elephant lonely' or 'They is happy'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask 'Are you happy today?' or 'Is your friend kind?' and remember one answer to tell the class.",
            ],
            prompts: ["The rabbit is sad. (?)", "The friends are happy. (X)", "You are kind. (?)", "I am happy. (+ because)", "We are friends. (X + but)", "He is lonely. (?)"],
            feedback: "Prompt, do not tell: for 'The elephant lonely' point to the frame and say 'The elephant ...?'; for 'Yes, it have' or 'Yes, it do' repeat it with a rising voice and let the child fix it; for 'They is' hold up two fingers and say 'They a...?'. Say the small words is and are clearly yourself; children skip them because they are quiet.",
            teacherNote: "The story gives the drill its sentences, so the children change language they already understand. Round 3 is the point: real feelings, real friends. Grades 2-4 can take the full set: questions, short answers, negatives, 'because' and a change of person. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Are you ___? Yes, I am. / No, I'm not.", "I am ___."] },
              { level: "Core", task: "Change every sentence, with he, she, it, we and they, and join two ideas with because or but." },
              { level: "Stretch", task: "Add a reason to every answer and ask a follow-up: 'Is your friend kind? Yes, she is, because she helps me. Is your friend funny?'" },
            ],
          },
        },
        {
          after: "Grammar drill: is, are, ask it, say no",
          slide: {
            kind: "fluency",
            title: "Two friends: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Tell the same short story three times. Each time is shorter, smoother and faster.",
            chunks: [
              "First, the elephant is lonely and sad because he has no friends.",
              "Then, a little rabbit says hello and asks, 'Do you want to play?'",
              "At last, they play together and they are happy.",
              "Now they are best friends, and they play every day.",
            ],
            recycle: ["We play together.", "My family is big, and I love it."],
            rounds: [
              { seconds: 60, say: "Tell your partner the story. Use the four picture cards." },
              { seconds: 50, say: "New partner. Tell it again in less time." },
              { seconds: 40, say: "New partner. Tell it fast! Thumbs up if you didn't stop." },
            ],
            steps: [
              "Hold up one finger for First, two for Then, three for At last, four for Now.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board and fix them together; then go on.",
              "When the bell rings, find a new partner.",
              "The listener asks one question at the end ('Is the elephant happy now?') and gives a thumbs up.",
            ],
            model: {
              title: "Example talk",
              text: "First, the elephant is lonely and sad because he has no friends. At last, they play together and they are happy. Now they are best friends, and they play every day.",
            },
            prompts: ["(picture: a lonely elephant)", "(picture: a rabbit says hello)", "(picture: two friends play)", "(picture: best friends)"],
            feedback: correct,
            teacherNote: "This is the same short story three times on purpose: the second and third tellings free the children to speak faster because they are not searching for words. The story is the school's own, so it works for the whole class; the book story is not retold word for word. Listen for 'is' ('The elephant lonely'), 'because he has' and 'they play'. Accept short tellings: the shrinking time does the work. The listener's question keeps both partners thinking.",
            tiers: [
              { level: "Support", task: "Point to each picture and say one sentence for it, with a reason for the first part.", frames: ["First, ___ is ___ because ___.", "Then, ___.", "At last, ___."] },
              { level: "Core", task: "Tell all four parts and add a feeling: 'First, the elephant is lonely and sad.'" },
              { level: "Stretch", task: "Add what the friends say and a reason: 'Then, the rabbit says, \"Hello!\" because he wants a friend.'" },
            ],
          },
        },
        {
          after: "Real or pretend?",
          slide: {
            kind: "writing",
            title: "My two friends story: plan, write, check",
            routine: "paragraph",
            genre: "story retell",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Point to First, Then, At last and the word because.",
              "Plan: look at your four drawings. Say one sentence for each box to your partner. Say a key word for each box.",
              "Write: four or five sentences, one for each box. Start with First, Then, At last. Use because or and at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter and checks is and are.",
              "Teacher: look only at capital letters, is / are and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: The rabbit and the duck",
              text: "First, a little rabbit is lonely and sad because he has no friends. Then, a duck says hello and asks, 'Do you want to play?' The rabbit says, 'Yes, I do!' At last, they play together and they are happy.",
            },
            organiser: [
              { label: "First", prompt: "Draw the lonely animal. Key words: lonely, sad, because." },
              { label: "Then", prompt: "Draw a new friend saying hello. Key words: hello, asks." },
              { label: "What they say", prompt: "Draw the two animals talking. Key words: Do you want to play? Yes, I do!" },
              { label: "At last", prompt: "Draw the two friends together. Key words: play together, happy." },
            ],
            frames: ["First, a little ___ is ___ because ___.", "Then, a ___ says hello and asks, '___?'", "The ___ says, '___!'", "At last, they play together and they are ___!"],
            checklist: ["Four or five sentences: First, Then, a talk part and At last", "I used because or and at least twice", "A capital letter at the start and a full stop or ! at the end", "is and are: I wrote both (a rabbit is, they are)"],
            sayIt: "Read your story to your partner. Then tell it again without looking, like a storyteller.",
            teacherNote: "A grade 2-4 child's first story paragraph: four or five sentences, one for each part, planned with drawings and key words, with because and and to join ideas. It replaces the dictogloss, whose small words (is, are) are practised here in the child's own story. It is also the script for the recorded talk 'My two friends story' at home: the child tells the same parts. Mark only capital letters, is / are and the joining words.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each.", frames: ["First, a little ___ is lonely.", "At last, they play together."] },
              { level: "Core", task: "Write four sentences: First, Then, what they say and At last, with because once." },
              { level: "Stretch", task: "Write five or six sentences: add what the two friends say and why the ending is happy." },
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
              { word: "family", from: "Unit 1" },
              { word: "elephant", from: "This unit" },
              { word: "friend", from: "Unit 1" },
              { word: "tortoise", from: "This unit" },
              { word: "big family", from: "Unit 1" },
              { word: "sleep", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My two friends story",
        prompt: "Tell a story about two animal friends: first, then, at last. Say how they feel and why. Use toys or a drawing to show it.",
        length: "60-90 seconds",
        steps: [
          "Look at your picture or choose two toys.",
          "Say the story three times to a grown-up or a toy. Each time a little faster. Use because or and to join your ideas.",
          "Ask one question at the end, for example 'Do you like my story?'",
          "Record it once. Smile and look at the camera.",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Tell First, Then, At last about two friends, join your ideas with and, but or because, and keep talking without long stops.",
        words: ["elephant", "tortoise", "lonely", "sad", "friends", "play"],
        grammar: ["First / Then / At last", "They play together.", "He / She is ___ because ___."],
        rubric: [
          { label: "Three parts", description: "Tells First, Then and At last.", weight: 3 },
          { label: "Story words", description: "Uses words from the unit: lonely, sad, friends, play.", weight: 2 },
          { label: "Joining ideas", description: "Uses and, but or because to join ideas, or asks a question at the end.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Is and are", description: "Says 'is' or 'are' in sentences: The elephant is lonely.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["First, ___.", "Then, ___.", "At last, ___."], tips: ["Point to your picture as you speak."] },
          { level: "Core", who: "Most children", frames: ["First, the ___ is lonely because ___.", "Then, a ___ says hello and asks, '___?'", "At last, they play together and they are happy."], tips: ["Say who and what in every part, and use because once."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["Now they are happy because ___, but ___.", "My favorite part is ___ because ___. Do you like it?"], tips: ["Add why they are happy, your favorite part, and a question at the end."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l1-u02-l3": {
      objectives: [
        "I can say 'This is a ___. These are ___s.' fast, near and far.",
        "I can ask 'Is that a ___?' and say 'Those are ___, but these are ___.'",
      ],
      drop: ["Freeze and point"],
      trim: { "Near and far: say it with things": 8 },
      add: [
        {
          after: "Song with actions (SB 21 C)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: this, that, these, those",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: near or far, one or more, a question, a no, and a joined sentence with but or and. Then talk about real things in the room.",
            chunks: [
              "This is a zebra, and that is a lion.",
              "Is that a lion? Yes, it is. / No, it isn't.",
              "That is not a zebra. It is a lion.",
              "These are zebras, but those are lions.",
              "What are those? Those are tortoises.",
              "Are these zebras? No, they aren't. They are lions.",
            ],
            recycle: ["I like elephants.", "This is my family."],
            rounds: [
              {
                seconds: 50,
                say: "Whole class: the teacher shows a picture card and says a sentence with a sign (? = ask it, X = say no, + = add 'but' or 'and' with the other one, S = swap near and far). The class says the new sentence together.",
              },
              {
                seconds: 60,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change one thing to more than one, and near to far.",
              },
              {
                seconds: 60,
                say: "Real talk: touch things near you and point to things far away. Ask your partner 'What is that?' or 'What are those?' and answer with one more sentence with and or but.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask it with Is or Are, X = say it with not, + = add 'but' or 'and', S = swap near and far.",
              "Say the WHOLE new sentence: This / That with is, These / Those with are and the -s.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'This are zebras' or 'Those are lion'), fix them together, then go on.",
              "In round 3 the drill becomes real: use the things in the classroom and ask your partner 'What is that?' or 'What are those?'",
            ],
            prompts: ["This is a zebra. (S)", "That is a lion. (?)", "These are zebras. (X)", "Those are lions. (+ these are zebras)", "This is my bag. (X + but)", "Those are tortoises. (?)"],
            feedback: "Prompt, do not tell: for 'This are zebras' hold up one finger and say 'This i...?'; for 'Those are lion' tap your wrist for the -s; for 'That are' point far away and say 'That i...?'. Touch or point yourself so near and far are clear, and say the -s clearly.",
            teacherNote: "The drill makes children choose this, that, these or those every time, which is the real difficulty of the grammar. Round 3 uses the room, so the choice has a meaning: near is near and far is far. Grades 2-4 can take the full set: questions, short answers, negatives and joining with but. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and S with this and that, with the frames on the board.", frames: ["This is a ___. That is a ___.", "Is that a ___? Yes, it is."] },
              { level: "Core", task: "Change every sentence, with one and more than one, and join two ideas with and or but." },
              { level: "Stretch", task: "Add a reason or a describing word: 'These are zebras, but those are lions. Lions are bigger.'" },
            ],
          },
        },
        {
          after: "Grammar drill: this, that, these, those",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: Family talk 3-2-1: three partners",
            repeatOf: { unit: 1, title: "Family talk 3-2-1: three partners" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 8,
            goal: "You gave this talk in Unit 1. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "Hello! This is my uncle, and he is very funny.",
              "This is my cousin, and she is ten years old, but I'm eight.",
              "My parents are kind because they help me.",
              "We play together, and we help each other at home.",
              "Nice to meet you! Is this your family?",
            ],
            recycle: ["I like elephants.", "This is my family."],
            rounds: [
              { seconds: 70, say: "Partner 1: give your family talk. The listener counts the people on their fingers." },
              { seconds: 60, say: "Partner 2: the same talk in less time." },
              {
                seconds: 50,
                say: "Partner 3: fast and smooth! The listener says 'Nice to meet you!' at the end and asks one question.",
              },
            ],
            steps: [
              "Remember: this is the talk from Unit 1. Look at the phrases for 30 seconds, then put them away if you can.",
              "Stand in two lines facing each other. In every round, both partners give their talk.",
              "When the bell rings, line B moves one step to the left: a new partner for round 2, and again for round 3.",
              "Use 'and', 'but' or 'because' at least once in your talk.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "Hello! This is my uncle, and he is very funny. This is my cousin, and she is ten years old, but I'm eight. My parents are kind because they help me. We play together, and we help each other at home.",
            },
            feedback: "For 'My parents is kind', say 'My parents ... ' with a rising voice and hold up two fingers. For 'This is my cousin. She's ten.' about a boy, point to the card and ask 'He or she?'. For 'This my uncle', point to the frame and pause after 'This'. For the end sound of 'cousin' or 'uncle', give a quick recast and let the child echo it. Between rounds 1 and 2, write the two mistakes you heard most on the board (no names) and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it themselves (start the phrase and pause, point to the frame, hold up a finger for the missing word, or repeat the mistake with a rising voice) rather than saying it for them. For a sound, just say it right and let them echo it. Say every final sound and -s clearly yourself: children copy what they hear.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Say three sentences with the frames, joining two with 'and'.",
                frames: ["Hello! This is my ___, and he / she is ___.", "My ___ is kind."],
              },
              { level: "Core", task: "Say four or five sentences without the board, with 'and', 'but' or 'because'." },
              {
                level: "Stretch",
                task: "Say a long talk with two joining words and finish with a question: 'My cousin is ten, but I'm eight. We play together because we are friends. Is this your family?'",
              },
            ],
          },
        },
        {
          after: "Write it and say it (SB 21 Write)",
          slide: {
            kind: "writing",
            title: "Fix the near and far sentences",
            routine: "fix it",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Read each sentence with your partner. Something is wrong!",
              "Find it: This or These? a missing -s? is or are? a capital letter?",
              "Write the sentence the right way. Keep the joining word (and, but, because). Read it aloud together.",
            ],
            items: [
              { q: "this are zebras, and that are lions", answer: "These are zebras, and those are lions." },
              { q: "Those are lion, but these is a zebra.", answer: "Those are lions, but this is a zebra." },
              { q: "that is a lion because it are big.", answer: "That is a lion because it is big." },
              { q: "These is my pets and those is my friends", answer: "These are my pets, and those are my friends." },
              { q: "What are those? Those is zebras.", answer: "What are those? Those are zebras." },
            ],
            checklist: ["One thing: This is / That is a ___", "More than one: These are / Those are ___s", "A capital letter and a full stop or ?", "The joining word (and, but, because) is still there"],
            sayIt: "Read your fixed sentences to a partner and point near or far as you say them.",
            teacherNote: "These are the unit's main errors: 'This are', plural nouns with no -s, and 'is' with 'it'. Do item 1 together first. Fixing sentences with a partner makes children look at the ending of the word, which they usually do not hear in Vietnamese. The two-clause sentences also practise the joining words.",
            tiers: [
              { level: "Support", task: "Fix sentences 1, 3 and 5 with the frame on the board." },
              { level: "Core", task: "Fix all five sentences." },
              { level: "Stretch", task: "Write two more sentences with a mistake, with and, but or because, for your partner to fix." },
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
              { word: "friend", from: "This unit" },
              { word: "lion", from: "This unit" },
              { word: "father", from: "Unit 1" },
              { word: "elephant", from: "This unit" },
              { word: "family", from: "Unit 1" },
              { word: "tortoise", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l1-u02-l4": {
      objectives: [
        "I can ask and say 'This is ___. He has a ___.' about a friend and a pet.",
        "I can say 'I don't have a ___, but I have a ___.'",
      ],
      drop: ["Pass the bag"],
      trim: { "Pet shop role play": 7, "Listening detectives (SB 22 C-D)": 8, "Pet sounds chant": 4 },
      add: [
        {
          after: "Pet shop role play",
          slide: {
            kind: "fluency",
            title: "Grammar drill: I have, he has, do you have?",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it with Do, answer it, say it with don't, and join it with and or but. Then ask about real pets.",
            chunks: [
              "I have a rabbit.",
              "Do you have a rabbit?",
              "Yes, I do. / No, I don't.",
              "I don't have a rabbit, but I have a goldfish.",
              "She has a kitten, and he has a hamster.",
              "Does she have a bird? No, she doesn't.",
            ],
            recycle: ["This is my friend.", "I like animals."],
            rounds: [
              {
                seconds: 50,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no, + = add 'but' or 'and' and one more pet). The class says the new sentence together.",
              },
              {
                seconds: 60,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, he, she.",
              },
              {
                seconds: 60,
                say: "Real talk: ask your partner about pets they really have, or want. Answer with the full short answer and one more sentence. Then tell a friend about your partner: 'He has ___.'",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Do, X = say it with don't, + = add 'but I have ___' or 'and ___'.",
              "Say the WHOLE new sentence. With he or she say has, with I, you and we say have.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'He have' or 'Yes, I have'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about the pets your partner really has, and remember one answer to tell the class.",
            ],
            prompts: ["I have a rabbit. (?)", "You have a bird. (X)", "We have a goldfish. (?)", "I have a kitten. (X + but a hamster)", "She has a lizard. (?)", "He has a hamster. (X + and a bird)"],
            feedback: "Prompt, do not tell: for 'You have a rabbit?' hold up one finger and say 'D...?'; for 'He have' tap your wrist and say 'He h...?'; for 'Yes, I have.' repeat it with a rising voice and let the child fix it. Say has, do and don't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about pets they really have and then tell the class about their partner, which is the has / have choice again. Grades 2-4 can take the full set: questions, short answers, negatives, 'but' and a change of person. Does she have is a Stretch form: let Core children hear it and use it if they can.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you have a ___?", "No, I don't have a ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and he or she, and join two ideas with and or but." },
              { level: "Stretch", task: "Use Does he or Does she too: 'Does she have a pet? Yes, she does. She has a kitten because she likes cats.'" },
            ],
          },
        },
        {
          after: "Grammar drill: I have, he has, do you have?",
          slide: {
            kind: "fluency",
            title: "Pet question chain: who has a pet?: talk (3 partners)",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Do you have a rabbit? Do you like it?",
              "Yes, I do. I have a rabbit and a bird.",
              "No, I don't, but I have a goldfish.",
              "She has a kitten, and he has a hamster.",
              "What do you have? I have a lizard because I like small animals.",
            ],
            recycle: [
              "I like animals.",
              "We play together, but we help each other too.",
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
              text: "Yes, I do. I have a rabbit and a bird. No, I don't, but I have a goldfish. She has a kitten, and he has a hamster.",
            },
            prompts: ["Do you have a ___?", "What do you have?", "(card: hamster, goldfish, bird, rabbit, lizard, kitten)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a question chain; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Answer with 'Yes, I do.' or 'No, I don't.' and one more sentence with the frame on the board.", frames: ["Yes, I do. I have a ___.", "No, I don't, but I have a ___."] },
              { level: "Core", task: "Ask and answer without looking at the board, and tell about a friend too: 'He has a rabbit. She has a kitten.'" },
              { level: "Stretch", task: "Add a reason and a follow-up question: 'I have a rabbit because it is soft. Do you like rabbits?'" },
            ],
          },
        },
        {
          after: "Capital letters for names (SB 23 F)",
          slide: {
            kind: "writing",
            title: "Join my friend sentences",
            routine: "sentence combining",
            mode: "pairs",
            minutes: 6,
            steps: [
              "Read the two short sentences.",
              "Make ONE sentence with the joining word in the brackets. Say it first, then write it.",
              "Read your sentence to your partner. Check the capital letters on the names and the -s on has.",
            ],
            items: [
              { q: "{s1} has a rabbit. {s1} has a bird. (and)", answer: "{s1} has a rabbit and a bird." },
              { q: "{s2} is kind. {s2} is happy. (and)", answer: "{s2} is kind and happy." },
              { q: "I like rabbits. I don't have a rabbit. (but)", answer: "I like rabbits, but I don't have a rabbit." },
              { q: "She likes her kitten. It is soft. (because)", answer: "She likes her kitten because it is soft." },
              { q: "We play together. We are friends. (because)", answer: "We play together because we are friends." },
            ],
            checklist: ["Names start with a capital letter", "'and', 'but' or 'because' joins the two ideas", "He has, she has: the -s is there"],
            sayIt: "Say your joined sentence to your partner without looking.",
            teacherNote: "Sentence combining teaches joining words through use, not rules. Model the first one aloud, crossing out the second name. Use he or she to match the child whose name appears on screen when you say the sentences aloud. Items 3 to 5 need a different joining word each time: let children say why (and = more, but = different, because = reason).",
            tiers: [
              { level: "Support", task: "Do items 1, 2 and 5 with the teacher." },
              { level: "Core", task: "Do all five." },
              { level: "Stretch", task: "Join three things and add a reason: 'My friend has a rabbit, a bird and a kitten because she likes animals.'" },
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
              { word: "big family", from: "Unit 1" },
              { word: "lion", from: "This unit" },
              { word: "sleep", from: "This unit" },
              { word: "elephant", from: "This unit" },
              { word: "mother", from: "Unit 1" },
              { word: "zebra", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My friend and a pet talk",
        prompt: "Show a picture of a friend and a pet. Tell us who they are, what the pet is and why you like it. Ask one question at the end.",
        length: "60-90 seconds",
        steps: [
          "Find a photo or draw a friend and a pet.",
          "Say your talk three times: each time a little faster, like in class.",
          "Use 'and', 'but' or 'because' to join your sentences, and ask one question at the end, for example 'Do you have a pet?'",
          "Record it once.",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Say who your friend is and what pet he or she has, join your ideas with and, but or because, and keep talking without long stops.",
        words: ["friend", "hamster", "goldfish", "bird", "rabbit", "lizard", "kitten"],
        grammar: ["This is ___.", "He / She has a ___.", "We play together."],
        rubric: [
          { label: "Friend and pet", description: "Says who the friend is and names a pet.", weight: 3 },
          { label: "Has", description: "Says 'He has' or 'She has' clearly, with the -s.", weight: 2 },
          { label: "Joining ideas", description: "Uses and, but or because to join ideas, or asks a question at the end.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops in whole sentences.", weight: 3 },
          { label: "Names", description: "Says the friend's name and says 'We play together.'", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["This is ___.", "He / She has a ___."], tips: ["Point to the picture as you speak."] },
          { level: "Core", who: "Most children", frames: ["This is my friend ___.", "He / She has a ___ and a ___.", "We play together."], tips: ["Say the name and the pet, and join two things with and."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["He / She has a ___, but he / she doesn't have a ___.", "I like the ___ because it is ___. Do you have a pet?"], tips: ["Say two pets, why you like one, and ask a question at the end."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l1-u02-l5": {
      objectives: [
        "I can talk about my friend three times, shorter and smoother each time.",
        "I can use and, but and because to tell about my friend.",
      ],
      drop: ["Review Bingo", "Mime the story"],
      trim: { "Family and friends chant": 3, "Gallery walk (SB 25 D)": 6 },
      add: [
        {
          after: "Guess my friend",
          slide: {
            kind: "fluency",
            title: "Grammar drill: this is, has, are, together",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change the sentence fast and right: ask it, say it with not or doesn't, and join it with and, but or because. Then talk about your real friends.",
            chunks: [
              "This is my friend.",
              "Is this your friend? Yes, it is.",
              "She has a goldfish, and he has two rabbits.",
              "Do you have a pet? No, I don't, but I like animals.",
              "We play together because we are friends.",
              "Are those your friends? Yes, they are.",
            ],
            recycle: ["My family is big.", "I like elephants."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say it with not, don't or doesn't, + = add 'and', 'but' or 'because' and one more thing). The class says the new sentence together." },
              { seconds: 75, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, he, she, they." },
              { seconds: 75, say: "Real talk: ask your partner about their best friend and pets. Answer with the short answer and one more sentence with because or but." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask it, X = say it with not, don't or doesn't, + = add 'and', 'but' or 'because'.",
              "Say the WHOLE new sentence. Watch is and are, have and has.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'He have', 'They is' or 'Yes, I am' for a Do question), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about your partner's friend and pet, and remember one answer to tell the class.",
            ],
            prompts: ["This is my friend. (?)", "She has a goldfish. (X)", "We play together. (+ because)", "You have a pet. (?)", "They are my friends. (X + but)", "He has a rabbit. (?)"],
            feedback: "Prompt, do not tell: for 'Do you has' hold up one finger and say 'D...? Do you h...?'; for 'He have' tap your wrist; for 'They is' hold up two fingers and say 'They a...?'. Say the small words is, are, has and don't clearly yourself.",
            teacherNote: "This is the wrap-up drill, so it mixes the unit's grammar: this is, is / are, has / have, do / don't, together. Round 3 uses the children's real friends and pets, so the forms carry meaning. Grades 2-4 can take the full set. Keep it brisk and mix the forms fast.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Do you have a ___?", "This is my friend ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with and or but." },
              { level: "Stretch", task: "Use he and she with the -s, and give a reason: 'He has a rabbit because he likes small animals.'" },
            ],
          },
        },
        {
          after: "Grammar drill: this is, has, are, together",
          slide: {
            kind: "fluency",
            title: "My friend talk 3-2-1: three partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same friend talk to three friends. Each talk is shorter and smoother.",
            chunks: [
              "This is my friend, and we play together.",
              "He has a rabbit, but he doesn't have a bird.",
              "We are happy because we are friends.",
              "Do you have a good friend? Tell me about him or her.",
            ],
            recycle: ["My family is big.", "I love my family because they are kind."],
            rounds: [
              { seconds: 60, say: "Partner 1: tell your friend talk. The listener counts the sentences on their fingers." },
              { seconds: 50, say: "Partner 2: the same talk in less time." },
              { seconds: 40, say: "Partner 3: fast and smooth! The listener asks one question at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. Line A talks first.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board and fix them together; then go on.",
              "When the bell rings, line B moves one step to the left: a new partner.",
              "Line B talks next with the same three rounds.",
            ],
            model: {
              title: "Example talk",
              text: "This is my friend, and we play together. He has a rabbit, but he doesn't have a bird. We are happy because we are friends.",
            },
            feedback: correct,
            teacherNote: "Same talk, less time, new listener: the 4/3/2 activity for grades 2-4. The new partner keeps the repetition real. Do not add new language between rounds; the gain comes from saying the same thing more fluently. Listen for 'He has' / 'She has', for the plural -s and for the joining words. The listener's question at the end makes both partners think.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames.", frames: ["This is my friend ___.", "He / She has a ___.", "We play together."] },
              { level: "Core", task: "Say four or five sentences without the board, and join two ideas with and or but." },
              { level: "Stretch", task: "Add a reason and a question: 'We are happy because we play together. Do you have a good friend?'" },
            ],
          },
        },
        {
          after: "Make the collage",
          slide: {
            kind: "writing",
            title: "My collage: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Point to the family and friends in it, and to and, but and because.",
              "Plan: look at your collage and your four drawings. Say one sentence for each box to your partner. Say a key word for each box.",
              "Write: four or five sentences, one for each box. Use the frames. Use and, but or because at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters, has / are and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: My collage",
              text: "This is my collage of my family and friends. My friend has a goldfish and two rabbits, but I don't have a pet. We play together and we are happy because we are friends. Do you have a good friend?",
            },
            organiser: [
              { label: "My collage", prompt: "Point to your collage. Who is in it? Key words: my family and friends." },
              { label: "My friend", prompt: "Draw your friend and a pet. Key words: has a ___, but I don't have ___." },
              { label: "Together", prompt: "Draw what you do together. Key words: play together, happy, because." },
              { label: "Ask a friend", prompt: "What will you ask your reader? Key words: Do you have a good friend?" },
            ],
            frames: ["This is my collage of my ___ and ___.", "My friend has a ___ and ___, but I ___.", "We ___ together and we are ___ because ___.", "Do you have a ___?"],
            checklist: ["Four or five sentences, one for each box", "I used and, but or because at least twice", "A capital letter at the start and a full stop or ? at the end", "My friend has: the -s is there. We are: I wrote it"],
            sayIt: "Show your collage to a partner and read your paragraph. Then say it again without looking.",
            teacherNote: "This turns the collage into a first descriptive paragraph for grades 2-4: four or five sentences, planned with drawings and key words, with joining words. Children may copy and finish the frames. It is also a good script for the recorded talk 'My friend and me video'. Mark only capital letters, has (not 'have') and the joining words.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each.", frames: ["This is my collage of my ___ and ___.", "We play together."] },
              { level: "Core", task: "Write four sentences about your collage, with and or but at least once and because once." },
              { level: "Stretch", task: "Write five or six sentences and add: 'I like my collage because ___.' End with a question for your reader." },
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
              { word: "hamster", from: "This unit" },
              { word: "kitten", from: "This unit" },
              { word: "lion", from: "This unit" },
              { word: "family", from: "Unit 1" },
              { word: "elephant", from: "This unit" },
              { word: "friend", from: "Unit 1" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l1-u02-l6": {
      objectives: [
        "I can say 'This is, that is, these are, those are' fast and right.",
        "I can ask 'What are those?' and join my ideas with and and but.",
      ],
      drop: ["Dance, freeze, point"],
      trim: { "Pet shop shout": 4, "Remember it!": 4 },
      add: [
        {
          after: "Shelf secrets",
          slide: {
            kind: "fluency",
            title: "Grammar drill: near, far, one, many",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: near or far, one or more, a question, a no, and a joined sentence. Then talk about real things in the room.",
            chunks: [
              "This is my bag, but that is your bag.",
              "Is this your pencil? Yes, it is. / No, it isn't.",
              "Are those your friends? Yes, they are.",
              "These aren't my pets, but those are my pets.",
              "What are those? Those are rabbits, and they are little.",
              "That isn't a lion. It is a big cat.",
            ],
            recycle: ["He has a bird.", "Do you like animals?"],
            rounds: [
              {
                seconds: 50,
                say: "Whole class: the teacher touches or points and says a sentence with a sign (? = ask it, X = say no, + = add 'and' or 'but' with another thing, S = swap near and far). The class says the new sentence together.",
              },
              {
                seconds: 60,
                say: "Pairs: A touches or points and says a sentence with a sign card, B changes it. Swap at the clap. Change one thing to more than one.",
              },
              {
                seconds: 60,
                say: "Real talk: ask your partner about things in the room: 'Is this your pencil?' 'What are those?' Answer with the short answer and one more sentence with and or but.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask it with Is or Are, X = say it with not, + = add 'and' or 'but', S = swap near and far.",
              "Say the WHOLE new sentence: this / that with is, these / those with are and the -s.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'These is' or 'Those are pet'), fix them together, then go on.",
              "In round 3 the drill becomes real: touch and point at real things in the room and ask your partner.",
            ],
            prompts: ["This is my bag. (S)", "That is a rabbit. (?)", "These are my pets. (X)", "Those are my friends. (+ these are my pets)", "This is my pencil. (X + but)", "Those are zebras. (?)"],
            feedback: "Prompt, do not tell: for 'These is' hold up two fingers and say 'These a...?'; for 'Those are pet' tap your wrist for the -s; for 'This are' hold up one finger and say 'This i...?'. Touch or point yourself every time so near and far stay clear, and say the -s clearly.",
            teacherNote: "This is the last grammar drill of the unit, so it adds questions with What and short answers to the near-and-far choice. Round 3 uses real things in the room, so the choice has a meaning. Grades 2-4 can take the full set. Mix in the spaced phrases ('He has a bird', 'Do you like animals?') every few turns so they stay fast.",
            tiers: [
              { level: "Support", task: "Use only ? and S with this and that, with the frames on the board.", frames: ["This is my ___. That is a ___.", "Is this your ___? Yes, it is."] },
              { level: "Core", task: "Change every sentence, with one and more than one, and join two ideas with and or but." },
              { level: "Stretch", task: "Ask What are those? and add a reason: 'Those are my friends. We play together because we are friends.'" },
            ],
          },
        },
        {
          after: "Grammar drill: near, far, one, many",
          slide: {
            kind: "fluency",
            title: "Champion talk: this, that, these, those (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "This is my pet, and that is a rabbit.",
              "These are my pets, but those are my friends.",
              "What are those? Those are my friends, and they are happy.",
              "Is that a rabbit? No, it isn't. It is a cat.",
              "Those are big, but these are little.",
            ],
            recycle: ["He has a bird.", "She's nine years old, but he's seven."],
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
              text: "This is my pet, and that is a rabbit. These are my pets, but those are my friends. Those are big, but these are little.",
            },
            prompts: ["(a bag, two pencils, a far chair, two far books)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the long sentences with the frames on the board and a friend.", frames: ["This is my ___, and that is a ___.", "These are my ___s, but those are ___s."] },
              { level: "Core", task: "Say the sentences alone, without the board, and add a question: 'What are those?'" },
              { level: "Stretch", task: "Say, ask and answer with a reason: 'Are those your friends? Yes, they are. We play together because we are friends.'" },
            ],
          },
        },
        {
          after: "Write it, near and far",
          slide: {
            kind: "writing",
            title: "Grow my near and far sentence",
            routine: "expand it",
            mode: "solo",
            minutes: 6,
            steps: [
              "Read the small sentence with the teacher.",
              "Make it bigger: add a color, a size or a feeling word, and the extra part in the brackets.",
              "Write your big sentence with the joining word. Read it to your partner.",
            ],
            items: [
              { q: "This is a rabbit. (add: little + and it is soft)", answer: "This is a little rabbit, and it is soft." },
              { q: "That is a lion. (add: big + but it is friendly)", answer: "That is a big lion, but it is friendly." },
              { q: "These are zebras. (add: two + and they are fast)", answer: "These are two zebras, and they are fast." },
              { q: "Those are my friends. (add: happy + and we play together)", answer: "Those are my happy friends, and we play together." },
              { q: "These are pets. (add: my + and I like them)", answer: "These are my pets, and I like them." },
            ],
            frames: ["This is a ___ ___, and it is ___.", "These are ___ ___s, but ___."],
            checklist: ["A capital letter at the start", "A full stop at the end", "These are, those are: the -s is there", "The joining word (and, but, because) joins two ideas"],
            sayIt: "Read your sentence to your partner, then say it again without looking.",
            tiers: [
              { level: "Support", task: "Copy two big sentences from the board and draw them." },
              { level: "Core", task: "Write all five big sentences with the extra part in the brackets." },
              { level: "Stretch", task: "Write two big sentences of your own, one near and one far, each with a joining word." },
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
              { word: "mother", from: "Unit 1" },
              { word: "rabbit", from: "This unit" },
              { word: "sleep", from: "This unit" },
              { word: "hamster", from: "This unit" },
              { word: "father", from: "Unit 1" },
              { word: "zebra", from: "This unit" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: Who are your family and friends?",
            prompt: "Talk for one minute about the Big Question: Who are your family and friends? Say what you learned in Units 1 and 2, give an example, and say what you think.",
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
                  "In Unit 1, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Units 1 and 2.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: ["mother", "father", "brother", "sister", "grandmother", "grandfather", "family", "friend"],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Near and far talk",
        prompt: "Find things near you and far from you. Touch and point as you say what they are, and join your ideas with and or but.",
        length: "60-90 seconds",
        steps: [
          "Pick two things near you and two things far away.",
          "Say your talk three times: touch for 'this', point for 'that'. Each time a little faster.",
          "Use 'and' or 'but' to join near and far, for example 'This is my bag, but that is a chair.' Ask one question at the end, for example 'What are those?'",
          "Record it once. Use the right word: this, that, these, those.",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Say this, that, these and those about things near and far, join your ideas with and or but, and keep talking without long stops.",
        words: ["this", "that", "these", "those", "pet", "friends"],
        grammar: ["This is / That is a ___.", "These are / Those are ___s."],
        rubric: [
          { label: "Near and far", description: "Uses this and that for one thing and these and those for more than one.", weight: 3 },
          { label: "Plural -s", description: "Says the -s on things that are more than one.", weight: 2 },
          { label: "Joining ideas", description: "Uses and, but or because to join ideas, or asks a question like 'What are those?'", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops in whole sentences.", weight: 3 },
          { label: "Touch and point", description: "Touches or points to match this and that.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["This is a ___.", "That is a ___."], tips: ["Touch and point as you say it."] },
          { level: "Core", who: "Most children", frames: ["This is a ___, and that is a ___.", "These are ___s, but those are ___s."], tips: ["Say all four, near and far, and join with and or but."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["What is that? That is a ___, and it is ___.", "These are my ___. I like them because ___."], tips: ["Ask a question, add a describing word and say why you like them."] },
        ],
      },
    },
  },
};
