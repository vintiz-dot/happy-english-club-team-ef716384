import type { UnitLab } from "@/lib/lessonDecks/lab";

// Speaking & Writing Lab for Oxford Discover 2nd edition, Level 1, Unit 16 "Let's Make
// Music!" (src/lib/lessonDecks/lab.ts puts it into the decks). Venus is in grades 2-4
// (ages 7-10). Every lesson gets a grammar drill (the unit's grammar asked, said in the
// negative, joined with and/but/because, said about other people, and then used for real
// talk about the children), one more fluency routine with longer phrases, and a writing
// routine that joins ideas. Every other lesson ends with a recorded talk for home, built
// on the routine the class just did. Time comes from games and repeats pitched at
// grades 2-4, never from the book pages or the grammar. All text is original.

const correct =
  "During a round, listen and do not stop the talk. Note two or three grammar mistakes you hear (no names). Between rounds 1 and 2, write them on the board and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it (point to the frame, start the phrase and pause: 'Is she ...?', or hold up a finger for the missing word) rather than saying it for them; for a sound, just say it right and let them echo it. Say every final -s and -ing clearly yourself: children copy what they hear.";

const grownUp =
  "Grown-up: hold the phone and let your child speak; do not say the words for them. Bố mẹ: hãy giữ điện thoại và để con tự nói, đừng nhắc từng chữ.";

export const odL1U16Lab: UnitLab = {
  decks: {
    // ------------------------------------------------------------------ Lesson 1
    "od2e-l1-u16-l1": {
      objectives: ["I can ask and answer with 'can' and join my ideas with and, but and because, without stopping."],
      trim: { "Slap the card": 3 },
      drop: ["Music Simon Says", "Mime it!"],
      add: [
        {
          after: "Hands or no hands? (SB 156 B)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: can it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it with Can, say no with can't, add a reason. Then talk about what you can really do.",
            chunks: [
              "I can clap.",
              "Can you clap? Yes, I can. / No, I can't.",
              "I can't play the drums, but I can sing.",
              "I can dance because I practice a lot.",
              "We can sing, and they can play the drums.",
              "He can shake the jar, but he can't strike the box.",
            ],
            recycle: ["You can shake it.", "I want a drum, please."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it with Can, X = say no with can't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they, he, she.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner what they can and can't do with music (sing, dance, clap, play). Answer with the short answer and one more sentence with 'but' or 'because'.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = make a question with Can, X = say it with can't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence. After can, the action word never changes: she can sing, not she can sings.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Can you to clap?' or 'Yes, I can't'), fix them together, then go on.",
              "In round 3 the drill becomes real: find out what your partner can do, and remember one thing to tell the class.",
            ],
            prompts: ["I can clap. (?)", "You can sing. (X)", "We can dance. (+ because it is fun)", "They can play the drums. (X +)", "I can shake the jar. (+ and strike the box)"],
            feedback: "Prompt, do not tell: for 'Can you to clap?' hold up one finger and say 'Can you c...?'; for 'Yes, I can't.' repeat it with a rising voice and let the child fix it; for 'She can sings' tap your wrist for the extra -s; for 'I no can' point to the frame 'I can't'. Say the can't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask what their partner can really do, so the form is used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk; a drill that drags loses its point. Children often add -s after can for he and she: that is the mistake to catch.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I and you, with the frames on the board.", frames: ["Can you ___?", "Yes, I can. / No, I can't.", "I can't ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Use he and she (no -s after can), and say why: 'She can dance because she practices. Can he play the drums? No, he can't, but he can shake the jar.'" },
            ],
          },
        },
        {
          after: "What can you do?",
          slide: {
            kind: "fluency",
            title: "Music talk: Can you ___? (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Can you clap and stamp? Yes, I can, and I can sing too!",
              "No, I can't play the drums, but I can shake a jar.",
              "I can sing and dance because I like music.",
              "What can you do? I can clap, and I can dance.",
              "I like to practice because it is fun. Do you like to practice?",
            ],
            recycle: [
              "I want a drum, please.",
              "The hotel is new, but the barn is old.",
              "I help my friend because she needs a pencil.",
              "You bring a book, and I bring a pencil.",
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
              text: "No, I can't play the drums, but I can shake a jar. I can sing and dance because I like music.",
            },
            prompts: ["(card: clap + stamp)", "(card: sing + dance)", "(card: drums, can't)", "(card: take pictures)", "(card: practice an instrument)"],
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say one sentence with 'and' and ask a question back, with the frames on the board.", frames: ["I can ___ and I can ___.", "Can you ___?"] },
              { level: "Core", task: "Join two ideas with 'and' or 'but' and ask a question back, without looking at the board.", frames: ["I can ___, but I can't ___.", "What can you do?"] },
              { level: "Stretch", task: "Join ideas with 'because' and ask a follow-up: 'I can sing because I practice. Can you sing too? What do you sing?'" },
            ],
          },
        },
        {
          after: "Think and guess (SB 157 Think, D)",
          slide: {
            kind: "writing",
            title: "My 'I can' paragraph: plan, write, check",
            routine: "paragraph",
            genre: "all about me",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Find the joining words: and, but, because. Count the five sentences.",
              "Plan: draw if you like, then write two or three key words in each box (not whole sentences). Say your sentences to your partner.",
              "Write: four to six sentences with the frames. Use and, but or because at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters, 'I can' with no -s and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: Music and me",
              text: "I like music, and I like to sing. I can clap my hands and stamp my feet. I can sing a song, but I can't play the drums yet. I want to practice because it is fun. Do you like music too?",
            },
            organiser: [
              { label: "I like", prompt: "Write key words for the music you like. Say: I like ___, and I like to ___." },
              { label: "I can", prompt: "Write key words for what you can do. Say: I can ___ and ___." },
              { label: "I can't yet", prompt: "Write one thing you can't do yet and one you can. Say: I can ___, but I can't ___ yet." },
              { label: "Because", prompt: "Write why you want to practice. Say: I want to practice because ___." },
            ],
            frames: ["I like ___, and I like to ___.", "I can ___ and ___.", "I can ___, but I can't ___ yet.", "I want to practice because ___.", "Do you like ___ too?"],
            checklist: ["Four to six sentences about me", "A capital letter at the start and a full stop or ? at the end", "I joined ideas with and, but or because", "I can + the action word, with no -s (I can clap, not I can claps)"],
            sayIt: "Read your paragraph to your partner. Then tell it again from your key words, without looking at the sentences.",
            teacherNote: "A first paragraph about the child, planned with key words (a drawing is optional), so no full sentences are needed in the plan. The five frames are the five sentences; children may copy the model and change the words. Mark only three things (capital letters, 'I can' with no -s and the joining words) and let the child find the mistake from your dot. Grades 2-4 can join ideas: the joining words are in the frames, not left to chance.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each; use 'and' once.", frames: ["I like ___.", "I can ___ and ___.", "I can't ___."] },
              { level: "Core", task: "Write five sentences: what you like, what you can do, what you can't do yet, why, and a question. Join ideas with and, but or because at least twice." },
              { level: "Stretch", task: "Write six sentences and add a plan: 'I want to practice every day, and then I can play in a band.'" },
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
              { word: "sandwich", from: "Unit 12" },
              { word: "soda", from: "Unit 12" },
              { word: "fly a kite", from: "Unit 8" },
              { word: "make apple pie", from: "Unit 8" },
              { word: "instruments", from: "Unit 15" },
              { word: "police officer", from: "Unit 12" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 2
    "od2e-l1-u16-l2": {
      objectives: ["I can tell the problem and the solution in longer sentences, joined with and, but and because."],
      trim: { "Act it out: Our concert": 10 },
      drop: ["Freeze dance with the words", "Quiet music breathing"],
      add: [
        {
          after: "Echo reading by months",
          slide: {
            kind: "fluency",
            title: "Grammar drill: the story, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change the story sentences fast and right: ask it, say no, add a reason. Then talk about what you can really make.",
            chunks: [
              "The children can make a band.",
              "Can they make a band? Yes, they can. / No, they can't.",
              "They can't buy drums, but they can make shakers.",
              "They can make music because they have jars and buckets.",
              "We can shake a jar, and we can strike a bucket.",
              "She can make a drum, but he can't make a drum.",
            ],
            recycle: ["I can clap, and I can sing.", "You can shake it."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a story sentence and shows a sign (? = ask it with Can, X = say no with can't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, we, they, he, she." },
              { seconds: 90, say: "Real talk: what can you really make music with at home (a box, a jar, a spoon)? Ask your partner, answer with the short answer and one more sentence with 'but' or 'because'." },
            ],
            steps: [
              "Listen to the sentence from the story. Look at the sign. Change it: ? = make a question with Can, X = say it with can't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence. Remember: the action word does not change after can.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Can they makes a band?' or 'They no can'), fix them together, then go on.",
              "In round 3 ask about real things: what can you make music with at home? Remember one answer to tell the class.",
            ],
            prompts: ["The children can make a band. (?)", "They can buy drums. (X)", "We can shake the jars. (+ because we have no drums)", "They can strike the buckets. (X +)", "I can make a drum. (+ and a shaker)"],
            feedback: "Prompt, do not tell: for 'Can they makes a band?' hold up one finger and say 'Can they m...?'; for 'Yes, they can't.' repeat it with a rising voice and let the child fix it; for 'They no can' point to the frame 'They can't'; for a missing -s on jars or buckets, tap your wrist. Say the -s and the can't clearly yourself.",
            teacherNote: "The story's own sentences are the drill, so the children hear the form in words they already know. Round 3 makes it real: they ask about what they can really make at home. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I, you and they, with the frames on the board.", frames: ["Can they ___?", "Yes, they can. / No, they can't.", "They can't ___."] },
              { level: "Core", task: "Change every sentence, with I, you, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Use he and she, and say why: 'The girl can make a shaker because she has a jar. Can she make a drum? No, she can't, but she can strike a bucket.'" },
            ],
          },
        },
        {
          after: "Problem and solution chart",
          slide: {
            kind: "fluency",
            title: "Problem and solution: tell it again, faster",
            routine: "retell",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Tell the same story three times with joining words. Each time is shorter, smoother and faster.",
            chunks: [
              "The children have a problem, and they have no instruments.",
              "They think hard, and then they have an idea.",
              "They can't buy drums, but they can make shakers from jars.",
              "They shake the jars and strike the buckets because they want music.",
              "Now they have a band, and the band is loud and happy! Which part do you like?",
            ],
            recycle: [
              "You strike it.",
              "First, the country mouse is at home, and the country is quiet.",
              "We need water, and we need food.",
              "In summer, I make a swing because the tree is big.",
            ],
            rounds: [
              { seconds: 60, say: "Round 1: Partner A tells the story, then Partner B. Use the three picture cards: problem, idea, solution. Then change partners." },
              { seconds: 50, say: "Round 2: New partner. Partner A tells it again in less time, then Partner B. Then change partners." },
              { seconds: 40, say: "Round 3: New partner. Partner A tells it fast, then Partner B. End with a question: 'Which part do you like?' Thumbs up if you didn't stop." },
            ],
            steps: [
              "Hold up one finger for the problem, two for the idea, three for the solution.",
              "In each round, Partner A tells the story first, then Partner B tells it. Join your sentences with and, but or because.",
              "Teacher: after round 1, stop for one minute. Write two sentences you heard with a mistake on the board; the class fixes them, then go on.",
              "When the bell rings, find a new partner.",
              "The listener says 'Wow!' at the end and answers the question.",
            ],
            model: {
              title: "Example talk",
              text: "The children have a problem, and they have no instruments. They think hard, and then they have an idea. They can't buy drums, but they can make shakers from jars. They shake the jars and strike the buckets because they want music.",
            },
            prompts: ["(picture: children with no instruments)", "(picture: a child with an idea)", "(picture: children with jars and boxes)"],
            feedback: correct,
            teacherNote: "This is the same story three times on purpose: the second and third tellings free the children to speak faster because they are not searching for words. Listen for 'They has' and a dropped -s in 'jars' and 'buckets'. Keep the three picture cards on the board for Support children. Grades 2-4 can join their sentences, so ask for and, but or because; accept shorter tellings from Support children.",
            tiers: [
              { level: "Support", task: "Point to each picture and say one or two sentences for it, joined with 'and'.", frames: ["The problem is ___.", "They have an idea.", "Now they have ___!"] },
              { level: "Core", task: "Tell all three parts, join the sentences with 'and', 'but' or 'because', and end with a question.", frames: ["They have no ___, but they have ___.", "Which part do you like?"] },
              { level: "Stretch", task: "Add feelings and reasons, and ask a follow-up: 'They are sad because they have no drums. Then they are happy because they have an idea! Which part do you like best, and why?'" },
            ],
          },
        },
        {
          after: "What do they make?",
          slide: {
            kind: "writing",
            title: "Our band: plan, write, check",
            routine: "paragraph",
            genre: "story retell",
            mode: "solo",
            minutes: 9,
            steps: [
              "Read the model with the teacher. Point to the problem, the idea, what they do and the end. Find the joining words: but, and, because.",
              "Plan: draw if you like, then write two or three key words in each box (not whole sentences). Say your sentences to your partner.",
              "Write: four to six sentences with the frames. Use and, but or because at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters, 'an idea' and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: Our band",
              text: "We have a problem. We have no drums, but we want to make music. Then we have an idea! We shake a jar and strike a bucket because they are loud. Now we have a band, and we are very happy!",
            },
            organiser: [
              { label: "The problem", prompt: "Write key words for the problem. Say: We have no ___, but we want ___." },
              { label: "The idea", prompt: "Write key words for the idea. Say: Then we have an idea!" },
              { label: "What we do", prompt: "Write what you use and why. Say: We ___ a ___ and ___ a ___ because ___." },
              { label: "Now", prompt: "Write how it ends. Say: Now we have a ___ band, and we are ___!" },
            ],
            frames: ["We have a problem.", "We have no ___, but we want ___.", "Then we have an idea!", "We ___ a ___ and ___ a ___ because ___.", "Now we have a ___ band, and we are ___!"],
            checklist: ["Four to six sentences: the problem, the idea, what we do, the end", "A capital letter at the start and a full stop or ! at the end", "I joined ideas with and, but or because", "'an' before idea (an idea)"],
            sayIt: "Read your band paragraph to your partner. Then tell it again from your key words, without looking at the sentences.",
            teacherNote: "The paragraph is the script for the recorded talk at home (My problem and my solution): children read it, then tell it again from their key words. Mark only three things (capital letters, 'an idea' and the joining words) and let the child find the mistake from your dot. Children may copy the model and change the instruments; the joining words are in the frames.",
            tiers: [
              { level: "Support", task: "Copy the model and change one or two words in each sentence.", frames: ["We have no ___, but we have ___.", "Then we have an idea!", "Now we have a ___ band!"] },
              { level: "Core", task: "Write five sentences about your own problem and solution, with and, but or because at least twice." },
              { level: "Stretch", task: "Write six sentences and add how it sounds and why you like it: 'It is loud and fun because we all play together.'" },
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
              { word: "cookie", from: "Unit 12" },
              { word: "police officer", from: "Unit 12" },
              { word: "build a snowman", from: "Unit 8" },
              { word: "triangle", from: "Unit 15" },
              { word: "food", from: "Unit 12" },
              { word: "make apple pie", from: "Unit 8" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My problem and my solution",
        prompt: "Tell us a small problem and its solution. Show a jar, a box or a spoon: it can be your drum! Join your ideas with and, but or because, and ask us a question at the end.",
        length: "60-90 seconds",
        steps: [
          "Look at your problem and solution sentences from class.",
          "Say them three times to a grown-up or a toy. Each time a little faster, and join your ideas with and, but or because.",
          "End with a question for the people who watch, like 'Which part do you like?'",
          "Record it once. Smile and look at the camera.",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Say your problem, your idea and your solution, join your ideas with and, but or because, ask a question at the end, and keep talking without long stops.",
        words: ["problem", "solution", "idea", "drum", "shake", "strike"],
        grammar: ["We have no ___, but we have ___.", "We ___ and ___ because ___.", "Now we have ___!"],
        rubric: [
          { label: "Problem and solution", description: "Says a problem and a solution that fixes it.", weight: 3 },
          { label: "Unit words", description: "Uses words from the unit: problem, solution, idea, shake, strike.", weight: 2 },
          { label: "Joins ideas", description: "Joins two ideas with and, but or because (for example: We have no drums, but we have jars) and asks a question at the end.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops; whole sentences, not single words.", weight: 3 },
          { label: "Have and -s", description: "Says 'We have ...', not 'We has', and the -s on jars, boxes or buckets can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["We have a problem. We have no ___.", "We have an idea.", "Now we have ___!"], tips: ["Point to your drawing as you speak.", "Use 'and' once."] },
          { level: "Core", who: "Most children", frames: ["We have no ___, but we have ___.", "We ___ and ___ because ___.", "Now we have ___, and it is ___! Which part do you like?"], tips: ["Say what you shake or strike, and why."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["First we are sad because ___. Then we are happy because ___!", "My favorite part is ___ because ___. Which part do you like, and why?"], tips: ["Add how you feel and why, and ask a question that needs more than yes or no."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 3
    "od2e-l1-u16-l3": {
      objectives: ["I can ask 'Is she dancing?' and 'Are they singing?', answer, say no, and join my ideas, fast."],
      trim: { "Guess who? (action groups)": 6 },
      drop: ["Mime and ask", "Freeze and guess"],
      add: [
        {
          after: "Build the question",
          slide: {
            kind: "fluency",
            title: "Grammar drill: ask it, say no, say why",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 6,
            goal: "Change the sentence fast and right: ask it with Is or Are, say no with isn't or aren't, add a reason. Then talk about what the people in the room are really doing.",
            chunks: [
              "She is dancing.",
              "Is she dancing? Yes, she is. / No, she isn't.",
              "Are they singing? Yes, they are. / No, they aren't.",
              "He isn't singing, but he is playing the drums.",
              "They are clapping because they like the song.",
              "We are singing, and they are dancing.",
            ],
            recycle: ["I'm shaking the tambourine.", "You can strike it."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it with Is or Are, X = say no with isn't or aren't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, he, she, we, they." },
              { seconds: 90, say: "Real talk: look at the people in the room right now. Ask your partner about them and about yourselves: 'Is the teacher writing? Are you smiling?' Answer with the short answer and one more sentence with 'but' or 'because'." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = put Is or Are first, X = say it with isn't or aren't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence. Is goes with one person, Are goes with you, we, they and two or more. Keep the -ing.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Are she dancing?' or 'Yes, she dancing'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about people you can see, and remember one answer to tell the class.",
            ],
            prompts: ["She is dancing. (?)", "They are singing. (X)", "He is clapping. (+ because he likes the song)", "We are playing. (X +)", "You are smiling. (?)"],
            feedback: "Prompt, do not tell: for 'Are she dancing?' hold up one finger and say 'Is...?'; for 'Yes, she dancing.' repeat it with a rising voice and let the child fix it; for 'Yes, I'm.' point to the frame 'Yes, I am.'; for a missing -ing tap your wrist. Say isn't, aren't and the -ing clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about people they can see right now, so Is and Are are used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk; a drill that drags loses its point. The chain game that follows keeps the questions going.",
            tiers: [
              { level: "Support", task: "Use only ? and X with she, they, I and you, with the frames on the board.", frames: ["Is she ___ing?", "Are they ___ing?", "Yes, she is. / No, they aren't."] },
              { level: "Core", task: "Change every sentence, with I, you, he, she, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Say why or what they are doing instead: 'She isn't dancing because she is tired. Is he playing? No, he isn't, but he is clapping.'" },
            ],
          },
        },
        {
          after: "Choose a person (SB 161 D)",
          slide: {
            kind: "fluency",
            title: "Big Question repeat: Sound talk: say it again",
            repeatOf: { unit: 15, title: "Sound talk: say it again" },
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "You gave this talk in Unit 15. Give it again to three new partners: smoother, with fewer stops, and add one new idea from this unit.",
            chunks: [
              "A drum is loud, but a triangle is soft.",
              "I like the drum because it's loud, and you strike it with two sticks.",
              "Is a tambourine loud? No, it isn't, but it's fun!",
              "What is your favorite instrument, and why?",
              "My favorite instrument is the ___ because it's ___.",
            ],
            recycle: ["I'm shaking the tambourine.", "It's loud, but it's fun."],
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
              "Remember: this is the talk from Unit 15. Look at the phrases for 30 seconds, then put them away if you can.",
              "Pick two instruments. Say what each one is, how it sounds and which one you like, with 'but' or 'because'.",
              "In each round, Partner A talks first, then Partner B. When the bell rings, find a new partner and say the same talk again.",
              "The listener asks one question at the end ('What is your favorite instrument, and why?') and holds up one finger for each sentence they hear.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
            ],
            model: {
              title: "Example talk",
              text: "A drum is loud, but a triangle is soft. I like the drum because it's loud, and you strike it with two sticks.",
            },
            feedback: "During a round, listen and do not stop the talk. Note two or three mistakes you hear (no names). Between rounds 1 and 2, write them on the board and let the class fix them in one minute: children who then say the same thing again use the fixed form. For grammar, prompt the child to fix it rather than saying it for them: point to the frame, or start the phrase and pause ('I'm ... ?', 'She's shak... ?'), or hold up a finger for the missing 'am / is / are' or the missing -ing. Example: a child says 'He play the drum.' Say 'He's ...?' with rising voice and wait; the child says 'He's playing the drum.' For a sound, just say it right and let them echo it (strike, not 'srike'). Say every -ing, -s and final sound clearly yourself: children copy what they hear.",
            teacherNote: "The same talk about a week later, to new partners: spaced repetition of one task is what turns it into fluent speech (Suzuki & Hanzawa 2022: spread repeats out; Liu & Tang 2025: a one-week gap worked best). Expect fewer and shorter pauses rather than faster speech. Added 9 Dec 2026 (fluency revamp).",
            tiers: [
              {
                level: "Support",
                task: "Say three sentences with the frames, with 'but' or 'because' once.",
                frames: [
                  "A ___ is ___, but a ___ is ___.",
                  "I like the ___ because it's ___.",
                ],
              },
              {
                level: "Core",
                task: "Say four or five sentences about two instruments with 'but', 'because' and 'and', without the board.",
              },
              {
                level: "Stretch",
                task: "Add a question and an opinion: 'I like the drum because it's loud, but my friend likes the triangle. What is your favorite, and why?'",
              },
            ],
          },
        },
        {
          after: "What are your classmates doing? (SB 161 E)",
          slide: {
            kind: "writing",
            title: "Listen and write: the band",
            routine: "dictogloss",
            mode: "pairs",
            minutes: 7,
            steps: [
              "Remember: Is for one person, Are for more than one. Listen for the joining words: and, but, because.",
              "Listen to the text. Do not write yet.",
              "Listen again and write the key words you hear. Then listen a third time and write more.",
              "Rebuild the text with your partner. Fix it together, and check the Is / Are and the joining words.",
            ],
            text: {
              title: "Look at the band!",
              text: "Look at the band! Is the girl singing? Yes, she is, and she is smiling. Are the boys dancing? No, they aren't, but they are clapping. The teacher is playing the drum because the band needs a beat. Everyone is happy!",
            },
            frames: ["Is the ___ ___ing? Yes, she is, and ___.", "No, they aren't, but they are ___ing.", "___ is ___ing because ___."],
            checklist: ["A question mark after each question", "Is for one person and Are for more than one", "-ing at the end of the action words", "and, but or because joins two ideas"],
            sayIt: "Read the fixed text to your partner, then say it again from your key words, without looking.",
            teacherNote: "A dictogloss for grades 2-4: read the text three times at a natural speed (the third time a little slower), then let pairs rebuild it. Remind the class of the Is / Are rule in one sentence before you read, and point to the board while you do. The pairs do not need the exact words: praise any text that says the same things and keeps the joining words.",
            tiers: [
              { level: "Support", task: "Write the key words you hear and put them in the frames." },
              { level: "Core", task: "Write the whole text with your partner and fix it." },
              { level: "Stretch", task: "Write the text, then add two more sentences: one question with its answer, and one with 'because'." },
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
              { word: "instruments", from: "Unit 15" },
              { word: "money", from: "Unit 12" },
              { word: "eat ice cream", from: "Unit 8" },
              { word: "drum", from: "Unit 15" },
              { word: "store", from: "Unit 12" },
              { word: "go to the beach", from: "Unit 8" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 4
    "od2e-l1-u16-l4": {
      objectives: ["I can say 'I'm', 'She's' and 'It's' in longer sentences with and, but and because, quickly and smoothly."],
      trim: { "Show time chant": 3, "Squash it! Contraction clap": 3 },
      drop: ["Run to the show!", "Quiet show breathing", "Show time: guess the show"],
      add: [
        {
          after: "Squash it! Contraction clap",
          slide: {
            kind: "fluency",
            title: "Grammar drill: squash it, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Squash the words in every sentence: ask it, say no with isn't or aren't, add a reason. Then talk about shows you really like.",
            chunks: [
              "She's dancing.",
              "What's he doing? He's playing the drum.",
              "Is it loud? Yes, it is. / No, it isn't.",
              "They aren't singing, but they're clapping.",
              "I'm watching the parade because it's fun.",
              "You're playing the drum, and we're singing.",
            ],
            recycle: ["Is she dancing? Yes, she is.", "I'm shaking the tambourine."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no with isn't or aren't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together, with the squashed words.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I'm, you're, he's, she's, it's, we're, they're.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner about a show they really like: 'What's your favorite show? Is it loud? Why do you like it?' Answer with squashed words and one more sentence with 'but' or 'because'.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask it, X = say no with isn't or aren't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence with the squashed words: I'm, she's, it's, they're, isn't, aren't.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Im watching' or 'She dancing'), fix them together, then go on.",
              "In round 3 the drill becomes real: find out what show your partner likes and why, and remember one thing to tell the class.",
            ],
            prompts: ["She is dancing. (squash it)", "He's singing. (X)", "It's loud. (?)", "They're clapping. (X +)", "I'm watching the show. (+ because it's fun)"],
            feedback: "Prompt, do not tell: for 'Im watching' point to the apostrophe frame and say 'I'm'; for 'She dancing' hold up one finger and say 'She's d...'; for 'They arent' repeat it with a rising voice and let the child fix it; for 'Yes, it's.' point to 'Yes, it is.' Say the squashed words as one quick sound yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children talk about a show they really like, so the squashed words carry meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. The long form is still fine for a short answer: Yes, it is. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with I'm, she's and it's, with the frames on the board.", frames: ["I'm ___ing.", "It's ___.", "It isn't ___."] },
              { level: "Core", task: "Change every sentence, with all the squashed words, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Say why and ask back: 'She's dancing because she's happy, but he isn't dancing. What's your friend doing?'" },
            ],
          },
        },
        {
          after: "Grammar drill: squash it, ask it, say no",
          slide: {
            kind: "fluency",
            title: "Show time: say it three times",
            routine: "task repeat",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Say the same show talk three times with joining words. Each time it is smoother.",
            chunks: [
              "I'm watching the parade, and it's very loud!",
              "She's dancing, but he isn't dancing.",
              "They aren't singing because they're playing the drums.",
              "What's he doing? He's clapping, and I'm clapping too.",
              "It's a good show because it's colorful.",
            ],
            recycle: [
              "Is she dancing? Yes, she is.",
              "There is a restaurant, but there isn't a hotel.",
              "No, he doesn't. He wants a game, but he has a kite.",
              "In summer, I go to the beach and I swim.",
            ],
            rounds: [
              { seconds: 60, say: "Round 1: Look at the show picture. Partner A tells what they see with the chunks, then Partner B." },
              { seconds: 50, say: "Round 2: Same picture, same partner. Partner A says it again, smoother, then Partner B." },
              { seconds: 40, say: "Round 3: New picture, new partner. Partner A says it a third time, fast and clear, then Partner B." },
            ],
            steps: [
              "Look at the show picture. Say what you see with 'I'm', 'She's', 'It's' and join your ideas with and, but or because.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (often 'Im' or 'She dancing') and the class fixes them, then go on.",
              "In each round, Partner A talks first, then Partner B. Then say it again to the same partner, then to a new partner.",
              "The listener counts the squashed words on their fingers.",
            ],
            model: {
              title: "Example talk",
              text: "I'm watching the parade, and it's very loud! She's dancing, but he isn't dancing. They aren't singing because they're playing the drums. It's a good show because it's colorful.",
            },
            prompts: ["(picture: a parade)", "(picture: a puppet show)", "(picture: a concert)"],
            feedback: correct,
            teacherNote: "Task repeat: the same job a second and third time lets children put their attention on sound and grammar. Listen for squashed words said as two words ('I am watching' is fine, but slow) and for 'She dancing'. Say 'I'm' and 'she's' as one quick sound yourself, and for a wrong form just say it right and let them echo. Grades 2-4 can join their ideas, so ask for and, but or because.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames and join two with 'and'.", frames: ["I'm ___ing, and it's ___.", "She's ___ing."] },
              { level: "Core", task: "Say five sentences without the board, joining ideas with 'and', 'but' or 'because'." },
              { level: "Stretch", task: "Add a no sentence and a question: 'They aren't singing, but they're dancing! What are you doing?'" },
            ],
          },
        },
        {
          after: "Write the contractions (SB 163 F)",
          slide: {
            kind: "writing",
            title: "Fix the squashed words",
            routine: "fix it",
            mode: "pairs",
            minutes: 5,
            steps: [
              "Read each sentence with your partner. Something is wrong, and some sentences have two mistakes!",
              "Find them: a missing apostrophe or a missing capital letter.",
              "Write the sentence the right way. Read it aloud together.",
            ],
            items: [
              { q: "Im watching the show.", answer: "I'm watching the show." },
              { q: "she's dancing but he isnt", answer: "She's dancing, but he isn't." },
              { q: "They arent singing because theyre playing.", answer: "They aren't singing because they're playing." },
              { q: "Its a good show because its funny.", answer: "It's a good show because it's funny." },
              { q: "whats he doing hes clapping", answer: "What's he doing? He's clapping." },
            ],
            checklist: ["An apostrophe in every squashed word", "A capital letter at the start", "A full stop, a question mark or an exclamation point at the end", "and, but or because joins two ideas"],
            sayIt: "Read your fixed sentences to the class in a show-time voice.",
            teacherNote: "The apostrophe stands where letters are missing: I'm is I am with the 'a' gone. Fix one together first, then let the pairs go. Several sentences have two clauses and two mistakes: praise a child who finds the second one. A comma before 'but' is a bonus, never a mark against a child.",
            tiers: [
              { level: "Support", task: "Fix sentences 1, 2 and 4 with the board." },
              { level: "Core", task: "Fix all five sentences." },
              { level: "Stretch", task: "Write two more squashed sentences with two mistakes each, joined with 'because' or 'but', for your partner to fix." },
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
              { word: "teacher", from: "Unit 12" },
              { word: "ride a bicycle", from: "Unit 8" },
              { word: "plant flowers", from: "Unit 8" },
              { word: "cymbals", from: "Unit 15" },
              { word: "juice", from: "Unit 12" },
              { word: "fly a kite", from: "Unit 8" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "My favorite show",
        prompt: "Show a picture of your favorite show or perform a mini show. Tell us what you like and what is happening, and join your ideas with and, but or because.",
        length: "60-90 seconds",
        steps: [
          "Draw your favorite show or find a picture.",
          "Say your talk three times: each time a little faster, like in class.",
          "Record it once. Use 'I'm', 'She's' and 'It's', and join your ideas with and, but or because.",
          "End with a question for the people who watch, like 'What's your favorite show?'",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Say what show you like and what is happening, with squashed words, join your ideas with and, but or because, ask a question at the end, and keep talking without long stops.",
        words: ["parade", "show", "dance", "sing", "clap", "loud"],
        grammar: ["I'm ___ing.", "She's / He's ___ing, but ___ isn't.", "It's ___ because ___."],
        rubric: [
          { label: "My show", description: "Says which show they like and a reason.", weight: 3 },
          { label: "Squashed words", description: "Uses I'm, she's or it's in a sentence.", weight: 2 },
          { label: "Joins ideas", description: "Joins two ideas with and, but or because (for example: It's loud, but it's fun) and asks a question at the end.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops in whole sentences.", weight: 3 },
          { label: "Clear endings", description: "The -ing at the end of the action words can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["My favorite show is the ___.", "It's ___, and I'm ___ing."], tips: ["Point to your picture as you speak."] },
          { level: "Core", who: "Most children", frames: ["My favorite show is the ___ because ___.", "I'm ___ing, and she's ___ing.", "It's loud, but it's fun! What's your favorite show?"], tips: ["Say what you and another person are doing in the show."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["She's ___ing because she's ___, but he isn't ___ing.", "They aren't ___ing. They're ___ing! Which show do you like, and why?"], tips: ["Say what two people are doing, what they aren't doing and why, and ask a question that needs more than yes or no."] },
        ],
      },
    },

    // ------------------------------------------------------------------ Lesson 5
    "od2e-l1-u16-l5": {
      objectives: ["I can tell my partner about the instrument in longer sentences, three times, faster each time."],
      trim: { "Project: make a percussion instrument (SB 165 B)": 14, "Big Question 8: How can we make music? (SB 165)": 8 },
      drop: ["Shake, bang, stop chant", "Act it out: the music class", "Music breathing and thank-you clap"],
      add: [
        {
          after: "Play for the class (SB 165 C)",
          slide: {
            kind: "fluency",
            title: "Grammar drill: who is doing what?",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 5,
            goal: "Change the sentence fast and right: ask it, say no, add a reason. Then talk about the instrument you really made.",
            chunks: [
              "He is shaking the jar.",
              "Is he shaking the jar? Yes, he is. / No, he isn't.",
              "What is she doing? She's striking the drum.",
              "They aren't playing the drums, but they're shaking the jars.",
              "We're playing for the class because we like music.",
              "I'm playing the shaker, and you're striking the drum.",
            ],
            recycle: ["You can strike it.", "Is she dancing? Yes, she is."],
            rounds: [
              {
                seconds: 45,
                say: "Whole class: the teacher says a sentence and shows a sign (? = ask it, X = say no with isn't or aren't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together.",
              },
              {
                seconds: 65,
                say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, he, she, we, they.",
              },
              {
                seconds: 65,
                say: "Real talk: ask your partner about the instrument they made: 'Is it loud? Are you shaking it or striking it? Why do you like it?' Answer with the short answer and one more sentence with 'but' or 'because'.",
              },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = ask it with Is, Are or What, X = say it with isn't or aren't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence, with the -ing on the action word and the 's in She's.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'He striking' or 'Yes, he's'), fix them together, then go on.",
              "In round 3 the drill becomes real: talk about your own instrument, and remember one thing to tell the class.",
            ],
            prompts: ["He is shaking the jar. (?)", "She is striking the drum. (X)", "We are playing. (+ because we like music)", "They are shaking the jars. (X +)", "I am playing the shaker. (+ and you are striking the drum)"],
            feedback: "Prompt, do not tell: for 'Is he shake the jar?' hold up one finger and say 'Is he sh...ing?'; for 'Yes, he's.' point to the frame 'Yes, he is.'; for 'She striking' tap your wrist for the missing 's and -ing; for a missing -s on jars, tap your wrist. Say the -ing and the n't clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children talk about the instrument they really made, so the form is used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. Keep it brisk; a drill that drags loses its point.",
            tiers: [
              { level: "Support", task: "Use only ? and X with he, she and I, with the frames on the board.", frames: ["Is he ___ing?", "Yes, he is. / No, he isn't.", "She's ___ing."] },
              { level: "Core", task: "Change every sentence, with I, you, he, she, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Say why and ask back: 'He isn't shaking the jar because he is striking the drum. What are you playing, and why do you like it?'" },
            ],
          },
        },
        {
          after: "Talk about the instruments (SB 165 D)",
          slide: {
            kind: "fluency",
            title: "Instrument talk: three partners",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same instrument talk to three friends with joining words. Each talk is shorter and smoother.",
            chunks: [
              "I like the shaker because it's loud and fun.",
              "I'm playing the shaker, and she's striking the drum.",
              "My instrument isn't a drum, but it sounds like a drum.",
              "What's he doing? He's shaking the jar because he wants a beat.",
              "We're making music, and we're having fun! What do you like?",
            ],
            recycle: [
              "You can shake it.",
              "His house is old, but her orchard is big.",
              "We want juice and a sandwich, but we need water.",
              "My favorite season is summer because it is hot.",
            ],
            rounds: [
              { seconds: 60, say: "Round 1: Partner A gives the instrument talk, then Partner B. The listener counts the joining words (and, but, because) on their fingers. Then change partners." },
              { seconds: 50, say: "Round 2: New partner. Partner A gives the same talk in less time, then Partner B. Then change partners." },
              { seconds: 40, say: "Round 3: New partner. Partner A talks fast and smooth, then Partner B. The listener answers the question and says 'Wow!' at the end." },
            ],
            steps: [
              "Stand in two lines facing each other. In each round, Line A talks first, then Line B.",
              "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board and fix them together; then go on.",
              "When the bell rings, line B moves one step to the left: a new partner.",
              "Each round is shorter: 60, 50 and 40 seconds for each speaker.",
            ],
            model: {
              title: "Example talk",
              text: "I like the shaker because it's loud and fun. I'm playing the shaker, and she's striking the drum. My instrument isn't a drum, but it sounds like a drum.",
            },
            feedback: correct,
            teacherNote: "Same talk, less time, new listener: the 4/3/2 activity scaled for grades 2-4. The new partner keeps the repetition real. Do not add new language between rounds; the gain comes from saying the same thing more fluently, with the joining words kept in. Listen for 'She striking' and 'He play the drum', and for a missing 's in 'She's'.",
            tiers: [
              { level: "Support", task: "Say three sentences with the frames and join two with 'and'.", frames: ["I like the ___ because ___.", "I'm ___ing the ___, and ___."] },
              { level: "Core", task: "Say five sentences without the board, joining ideas with 'and', 'but' or 'because', and ask a question back." },
              { level: "Stretch", task: "Add a 'but' sentence and a question: 'My instrument isn't loud, but it's beautiful. What's she doing? She's shaking the jar because she wants a beat.'" },
            ],
          },
        },
        {
          after: "Same or different? Talk in groups",
          slide: {
            kind: "writing",
            title: "My instrument: plan, write, check",
            routine: "paragraph",
            genre: "description",
            mode: "solo",
            minutes: 8,
            steps: [
              "Read the model with the teacher. Find the joining words: and, but, because.",
              "Plan: draw if you like, then write two or three key words in each box (not whole sentences). Say your sentences to your partner.",
              "Write: four to six sentences with the frames. Use and, but or because at least twice.",
              "Check: tick the checklist. Your partner points to every capital letter, every full stop and every joining word.",
              "Teacher: look only at capital letters and the joining words. Put a dot next to a line with a mistake; the child finds it and fixes it.",
            ],
            text: {
              title: "Model: My shaker",
              text: "I have a shaker. It is a jar with rice, and it is loud and fun. I shake it fast, but I shake it slowly too. My shaker is not a drum, but it makes a good beat. I like it because I can play it with my friends!",
            },
            organiser: [
              { label: "My instrument", prompt: "Write key words: what is it called? Say: I have a ___." },
              { label: "What it has", prompt: "Write key words: what is in it or on it? Say: It is a ___ with ___, and it is ___." },
              { label: "How I play it", prompt: "Write key words: fast or slow, loud or soft. Say: I ___ it fast, but I ___ it slowly too." },
              { label: "Why I like it", prompt: "Write one reason. Say: I like it because ___." },
            ],
            frames: ["I have a ___.", "It is a ___ with ___, and it is ___.", "I ___ it ___, but I ___ it ___ too.", "My ___ is not a ___, but it ___.", "I like it because ___!"],
            checklist: ["Four to six sentences about my instrument", "A capital letter at the start and a full stop or ! at the end", "I joined ideas with and, but or because", "'and' joins two words or two ideas (loud and fun)"],
            sayIt: "Read your instrument paragraph to your partner. Then tell it again from your key words, without looking at the sentences.",
            teacherNote: "A description paragraph for the instrument the class made in the project. Plan with key words (a drawing is optional), so no full sentences are needed in the plan. Mark only two things (capital letters and the joining words) and let the child find the mistake from your dot. The joining words are in the frames. Children may copy the model and change the instrument.",
            tiers: [
              { level: "Support", task: "Copy the frames and fill in one or two words in each; use 'and' once.", frames: ["I have a ___.", "It is ___ and ___.", "I like it!"] },
              { level: "Core", task: "Write five sentences about your own instrument, with and, but or because at least twice." },
              { level: "Stretch", task: "Write six sentences and add how it sounds in a band: 'It is quiet, but it sounds great with the drums because it is fast.'" },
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
              { word: "cymbals", from: "Unit 15" },
              { word: "farmer", from: "Unit 12" },
              { word: "drink hot chocolate", from: "Unit 8" },
              { word: "build a tree house", from: "Unit 8" },
              { word: "instruments", from: "Unit 15" },
              { word: "police officer", from: "Unit 12" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
      ],
    },

    // ------------------------------------------------------------------ Lesson 6
    "od2e-l1-u16-l6": {
      objectives: ["I can ask and answer 'Is he dancing?' and 'Are they singing?', say no, and join my ideas, quickly."],
      trim: { "Remember it!": 5 },
      drop: ["Band relay: look, run, ask!", "Are you? Yes, I am! Move and chant"],
      add: [
        {
          after: "@grammar",
          slide: {
            kind: "fluency",
            title: "Grammar drill: Is, Are, ask it, say no",
            routine: "grammar drill",
            mode: "pairs",
            minutes: 7,
            goal: "Change the sentence fast and right: ask it with Is or Are, say no, add a reason. Then talk about what you really are doing now.",
            chunks: [
              "He is drumming.",
              "Is he drumming? Yes, he is. / No, he isn't.",
              "Are they dancing? Yes, they are. / No, they aren't.",
              "She isn't singing, but she is clapping.",
              "They are playing a good song because they like music.",
              "He can play the drum, but he isn't playing now.",
            ],
            recycle: ["You can strike it.", "I'm shaking the tambourine."],
            rounds: [
              { seconds: 60, say: "Whole class: the teacher says a sentence and shows a sign (? = ask it with Is or Are, X = say no with isn't or aren't, + = add 'and', 'but' or 'because ...'). The class says the new sentence together." },
              { seconds: 90, say: "Pairs: A says a sentence and shows a sign card, B changes it. Swap at the clap. Change the person too: I, you, he, she, we, they." },
              { seconds: 90, say: "Real talk: ask your partner about right now: 'Are you sitting? Is your friend smiling? Are we learning English?' Answer with the short answer and one more sentence with 'but' or 'because'." },
            ],
            steps: [
              "Listen to the sentence. Look at the sign. Change it: ? = put Is or Are first, X = say it with isn't or aren't, + = add 'and ...', 'but ...' or 'because ...'.",
              "Say the WHOLE new sentence. Is goes with he, she, it and one name. Are goes with you, we, they and two or more.",
              "Teacher: after round 1, stop for one minute: put two mistakes you heard on the board (often 'Is they dancing?' or 'Yes, he isn't'), fix them together, then go on.",
              "In round 3 the drill becomes real: ask about people in the room right now, and remember one answer to tell the class.",
            ],
            prompts: ["He is drumming. (?)", "They are dancing. (X)", "She is singing. (+ because she likes it)", "We are playing. (X +)", "You are clapping. (?)"],
            feedback: "Prompt, do not tell: for 'Is they dancing?' hold up two fingers and say 'A...?'; for 'Yes, he isn't.' repeat it with a rising voice and let the child fix it; for 'She dancing' tap your wrist for the missing 'is'; for a missing -ing tap your wrist again. Say isn't, aren't and the -ing clearly yourself.",
            teacherNote: "A drill only helps when the last step is real: round 3 has children ask about people in the room right now, so Is and Are are used for meaning. Grades 2-4 can take the full set: questions, short answers, negatives, a joined sentence and a change of person. One sentence mixes in Unit 15's 'can' so the old form stays fresh. Keep it brisk.",
            tiers: [
              { level: "Support", task: "Use only ? and X with he, she and they, with the frames on the board.", frames: ["Is he ___ing?", "Are they ___ing?", "Yes, he is. / No, they aren't."] },
              { level: "Core", task: "Change every sentence, with I, you, he, she, we and they, and join two ideas with 'but' or 'and'." },
              { level: "Stretch", task: "Say why and mix in 'can': 'She can sing, but she isn't singing now because she is eating. Is he playing the drum? No, he isn't, but he can.'" },
            ],
          },
        },
        {
          after: "Band practice: find the difference",
          slide: {
            kind: "fluency",
            title: "Champion talk: Is and Are (3 partners)",
            routine: "4-3-2",
            mode: "pairs",
            rotate: "lines",
            minutes: 7,
            goal: "Give the same short talk to three partners. Each time it is a little shorter and smoother.",
            chunks: [
              "Is he drumming? Yes, he is, and he is smiling!",
              "Is she singing? No, she isn't, but she is dancing.",
              "Are they dancing? Yes, they are, because they like the song.",
              "Are you clapping? Yes, I am. Are you clapping too?",
              "Look! She's playing the drum, and he's shaking the jars.",
            ],
            recycle: [
              "I'm shaking the tambourine.",
              "Her garden is green because she likes flowers.",
              "We need water because we get thirsty.",
              "In spring, I plant flowers, and I fly a kite.",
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
            feedback: correct,
            teacherNote: "Same talk, less time, new listener (the 4/3/2 activity, Nation; de Jong & Perfetti 2011). This was a chunk sprint; on 9 Dec 2026 it became a three-partner talk, because repeating one talk to new listeners is the best-supported way to cut pauses (docs/SPEAKING_WRITING_LAB.md, \"Fluency revamp\"). Keep the phrases on the board; children who need them read, the others look up and talk.",
            tiers: [
              { level: "Support", task: "Say the sentence with the frame on the board and add 'and'.", frames: ["Is he ___ing?", "Are they ___ing?"] },
              { level: "Core", task: "Say the sentence alone, without the board, with 'and' or 'but', and ask a question back." },
              { level: "Stretch", task: "Answer, add what they are doing and why, and ask back: 'No, she isn't. She's dancing because she likes it. What are you doing?'" },
            ],
          },
        },
        {
          after: "Write: ask and answer",
          slide: {
            kind: "writing",
            title: "Write about the band",
            routine: "model, then write",
            mode: "solo",
            minutes: 6,
            steps: [
              "Read the model with the teacher. Find the question marks and the joining words: and, but, because.",
              "Write four sentences about the band picture: two questions with answers, one sentence with 'but', and one with 'because'.",
              "Swap with your partner. Do the answers match the picture?",
            ],
            text: {
              title: "The class band",
              text: "Is the boy drumming? Yes, he is, and he is smiling. Are the girls singing? No, they aren't, but they are dancing. The teacher isn't playing because she is taking pictures. It's a happy band!",
            },
            frames: ["Is the ___ ___ing? Yes, he is, and ___.", "Are the ___ ___ing? No, they aren't, but ___.", "___ isn't ___ing because ___."],
            checklist: ["Is for one person, Are for more than one", "A question mark at the end of each question", "A capital letter at the start of each sentence", "and, but or because joins two ideas"],
            sayIt: "Ask your partner your questions out loud and listen to the answers.",
            teacherNote: "Four sentences, not two: grades 2-4 can write questions with their answers, and join ideas with 'but' and 'because'. Mark only Is / Are and the joining words; a child who needs help copies the model and changes the people.",
            tiers: [
              { level: "Support", task: "Copy two questions and two answers from the model and change one word in each." },
              { level: "Core", task: "Write two questions with answers, one sentence with 'but' and one with 'because' about the picture." },
              { level: "Stretch", task: "Write five sentences and add 'No, they aren't. They're ___ing because ___.'" },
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
              { word: "drum", from: "Unit 15" },
              { word: "watch", from: "Unit 8" },
              { word: "fall", from: "Unit 8" },
              { word: "triangle", from: "Unit 15" },
              { word: "food", from: "Unit 12" },
              { word: "ride a bicycle", from: "Unit 8" },
            ],
            teacherNote: "Pictures only, words hidden: recalling a word from memory makes it stick far better than seeing it again (retrieval practice). The pictures come from last unit and from units further back (4 and 8 units ago) on purpose: the longer the gap, the more the recall helps. Let the children try first; give the first sound as a hint before you show the word. Aim for most children getting most of them. Added 9 Dec 2026 (fluency revamp).",
          },
        },
        {
          after: "@homework",
          slide: {
            kind: "vlog",
            title: "Fluency check: How can we make music?",
            prompt: "Talk for one minute about the Big Question: How can we make music? Say what you learned in Units 15 and 16, give an example, and say what you think.",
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
                  "In Unit 15, we found out that ___.",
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
              { label: "Unit words", description: "Uses words from Units 15 and 16.", weight: 1 },
            ],
            kidSummary: "Talk for one whole minute without long stops. Mistakes are OK: keep going!",
            words: [
              "instruments",
              "cymbals",
              "tambourine",
              "xylophone",
              "drum",
              "triangle",
              "shake",
              "strike",
            ],
            fluencyCheck: true,
          },
        },
      ],
      talk: {
        kind: "vlog",
        title: "Look! What are they doing?",
        prompt: "Go to a window or look at a family photo with a grown-up. Ask 'Is he ___ing?' or 'Are they ___ing?' and answer, then say more with and, but or because. Show each one to the camera.",
        length: "60-90 seconds",
        steps: [
          "Choose three people or animals to talk about.",
          "Practice your questions and answers three times. Join your ideas with and, but or because.",
          "Record it once. Point to each one as you talk, and end with a question for the people who watch.",
          grownUp,
        ],
        maxSeconds: 150,
        kidSummary: "Ask with 'Is' or 'Are', answer 'Yes, he is.' or 'No, they aren't.', say what they are doing and why, and join your ideas with and, but or because.",
        words: ["sing", "dance", "clap", "drum", "play", "watch"],
        grammar: ["Is he / she ___ing? Yes, he is, and ___. / No, she isn't, but ___.", "Are they ___ing? Yes, they are, because ___."],
        rubric: [
          { label: "Questions with Is and Are", description: "Asks 'Is she ___ing?' or 'Are they ___ing?' with the right word first.", weight: 3 },
          { label: "Short answers", description: "Answers 'Yes, she is.' or 'No, they aren't.', not 'Yes, she dancing.'", weight: 2 },
          { label: "Joins ideas", description: "Joins two ideas with and, but or because (for example: No, they aren't, but they are dancing) and asks a question at the end.", weight: 2 },
          { label: "Keeps going", description: "Talks without long stops about three people or animals.", weight: 2 },
          { label: "Clear -ing", description: "The -ing at the end of the action words can be heard.", weight: 1 },
        ],
        tiers: [
          { level: "Support", who: "Children who need the frames", frames: ["Is he ___ing? Yes, he is!", "Are they ___ing? No, they aren't."], tips: ["Point to each one.", "Use 'and' once."] },
          { level: "Core", who: "Most children", frames: ["Is she ___ing? Yes, she is, and she is ___ing.", "Are they ___ing? No, they aren't, but they are ___ing."], tips: ["Find one 'No' answer too, and join your ideas."] },
          { level: "Stretch", who: "Children who are ready for more", frames: ["She isn't ___ing because ___. Are you ___ing too?", "We're ___ing together, and we're happy because ___."], tips: ["Say why, and ask your grown-up a question and say what you are doing."] },
        ],
      },
    },
  },
};
