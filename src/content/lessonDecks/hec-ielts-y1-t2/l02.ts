// Sun Class, Year 1 Term 2, Lesson 2 (programme lesson 14): A person I admire.
// A Part 2 long turn about a real person you know, built round one story of
// something they did (past tenses, a turning point, feelings), with Part 3 on role
// models. Listening Part 2 on a youth radio award: multiple choice plus matching
// each judge to their view, found through opinion words. Relative clauses with
// who / whose, /ʃ/ and /tʃ/, and PREP with a rebuttal that brings its own example.
// All scripts, questions and model answers are HEC's own.
import type { Deck } from "@/lib/lessonDecks/types";

const QUALITIES = [
  "their determination",
  "their generosity with their time",
  "their creativity",
  "their skill at getting adults to help",
  "their honesty about what went wrong",
  "their courage",
];

export const l02: Deck = {
  id: "hec-ielts-y1-t2-l2",
  curriculum: "hec-ielts-sl",
  level: 1,
  unit: 2,
  lesson: 2,
  title: "A person I admire",
  minutes: 120,
  inquiryPhases: ["Engage", "Investigate", "Reflect"],
  book: [],
  slides: [
    {
      kind: "title",
      title: "Sun Class: Speaking, Listening, Debate",
      subtitle: "Term 2 · Lesson 2 · A person I admire",
      bigQuestion: "Do we admire people for who they are or for what they do?",
    },
    {
      kind: "objectives",
      items: [
        "Talk for 2 minutes about a person you admire, built round one story of something they did.",
        "Describe character and achievement (determined, generous, overcome) with relative clauses (who, whose).",
        "Say /ʃ/ and /tʃ/ clearly (she / cheap, wash / watch).",
        "Listening Part 2: multiple choice and matching views. Listen for opinion words (I reckon, to be honest).",
        "Rebut with 'That's true, but ...' and an example of your own.",
      ],
    },
    {
      kind: "fluency",
      title: "Warm-up talk: 'Someone who made a difference to me' (3 partners)",
      routine: "4-3-2",
      mode: "pairs",
      minutes: 14,
      goal: "Last term's people words are back: 'look up to', 'get on well with', 'take after', 'reliable', 'easy-going'. Use at least two without looking.",
      chunks: [
        "I really look up to ...",
        "We get on well because ...",
        "I take after ... in some ways: ...",
        "One day, ... and that's when I realised ...",
      ],
      recycle: ["within walking distance", "a turning point", "easy-going"],
      rounds: [
        { seconds: 160, say: "Round 1: Speaker A talks; B listens and writes down the ONE thing the person did. Swap." },
        { seconds: 120, say: "Round 2: Same person, new partner. Swap." },
        { seconds: 80, say: "Round 3: Same person. Swap." },
      ],
      steps: [
        "Topic: 'A person who helped me or taught me something: who they are and one thing they did'.",
        "Two lines facing a partner (line A and line B). In every round A talks first, then B. The listener nods and asks nothing until the end.",
        "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
        "At the bell: new partner. Line B moves one step. The same talk, with less time.",
        "Whole class: was the story of what they did easier to tell than their character? Keep that thought for Part 2.",
      ],
      teacherNote: "Steer away from people students can't speak about comfortably; a coach, a neighbour or an older cousin works well. Note the personality words you hear for the vocab slide. Timing (9 Dec 2026): each partner talks for 2:40, 2:00, 1:20 so that both partners speak in every round inside 14 minutes; the old 4, 3, 2 minutes each needed 18 minutes of talk alone. The player times the rounds and shows the \"New partner!\" card. Before round 1, play the example talk once if the class needs it.",
      tiers: [
        {
          level: "Support",
          task: "Write three keywords (who, how I know them, what they did) and look at them only in the first round.",
          frames: [
            "I want to talk about my ...",
            "I look up to them because ...",
            "One time, they ...",
          ],
        },
        {
          level: "Core",
          task: "No notes. Every round must include one past story with 'One day ...' and one personality word from last term.",
        },
        {
          level: "Stretch",
          task: "No notes. Show the person's character through what they did, without naming the quality until the very end ('... and that's what I call patience').",
          frames: [
            "It wasn't until later that I understood ...",
            "That's what I'd call ...",
          ],
        },
      ],
      rotate: "lines",
      model: {
        title: "Example talk",
        text: "I really look up to my football coach, Mr Hung. We get on well because he's honest but never rude. I take after him in some ways: we're both determined and we both hate losing. He's also very generous with his time, because he stays after training to help the weaker players. One day, I missed an easy goal in a final, and he told me that every good player has a bad day. That's when I realised that a role model doesn't have to be perfect.",
      },
    },
    {
      kind: "activity",
      title: "Homework check: places in the log, phrases on the cards",
      tag: "Review",
      mode: "whole",
      minutes: 5,
      steps: [
        "Two students, chosen by the teacher from the record sheet, each get 60 seconds to tell the class about one listening from their log: who spoke, about which place, and one exact phrase.",
        "The teacher plays one of their timestamps and pauses: 'What did the speaker say next?' The answer comes from memory, not the log.",
        "2-minute phrase quiz, out loud: back-of-card sentences from last week (picturesque, off the beaten track, packed with ...) read with a gap; the class calls the phrase.",
        "One voice note is played. The class guesses which place it describes.",
      ],
      tiers: [
        { level: "Support", task: "Read your timestamp and the words you wrote from the log, then add one sentence of your own about the place." },
        { level: "Core", task: "Talk from memory; answer 'what came next' and say whether you would visit the place, with one reason." },
        { level: "Stretch", task: "No notes. Say where your speaker was wrong or one-sided about the place, and defend your view when the class asks." },
      ],
      teacherNote: "Note on the record sheet who was checked today and which homework part. Pick unticked students first; across the term each student should be checked twice. If a log looks perfect but the student cannot say what came next, ask one more question before moving on.",
    },
    {
      kind: "vocab",
      title: "Words for character and achievement",
      words: [
        { word: "determined", meaning: "not giving up, even when it is hard", example: "My aunt was determined to finish university, even while she was working." },
        { word: "generous (with)", meaning: "happy to give money, time or help", example: "Our neighbour is generous with his time; he fixes everyone's bikes for free." },
        { word: "a role model", meaning: "someone you want to be like", example: "{s1} says her older sister is her role model." },
        { word: "set a good example", meaning: "behave in a way others can copy", example: "Captains should set a good example by arriving first." },
        { word: "overcome a difficulty", meaning: "deal with a problem and succeed", example: "He overcame a serious injury and played again a year later." },
        { word: "achieve a goal", meaning: "get what you worked for", example: "She achieved her goal of swimming across the lake." },
      ],
    },
    {
      kind: "grammar",
      title: "Who they are: relative clauses with who and whose",
      hook: "In Part 2 you have to introduce a person fast. 'My uncle, who runs a small garage, ...' does it in one breath and shows the examiner a complex sentence.",
      form: [
        { label: "who (defining)", pattern: "a person + who + verb: a teacher who never gives up on anyone" },
        { label: "whose", pattern: "a person + whose + noun + verb: a friend whose mother is a doctor" },
        { label: "who (extra information)", pattern: "name / my + noun, who ..., verb: My grandmother, who is 80, still cycles to the market." },
        { label: "Achievement + past", pattern: "someone who has + past participle (life so far) / who + past simple (one event): a woman who has helped hundreds of children / who won a medal in 2019" },
      ],
      explanation: [
        "'Who' replaces the person: 'a coach WHO trains us' (not 'a coach who he trains us').",
        "'Whose' shows that something belongs to the person: 'a girl whose drawings won a prize' = her drawings.",
        "With commas, the clause adds extra information about someone already clear (my grandmother). Pause slightly at each comma when you speak.",
        "Use the present perfect for what someone has done in their life so far, and the past simple inside your story of one day.",
      ],
      examples: [
        { text: "I admire my swimming coach, who has taught hundreds of kids for free.", note: "extra information + present perfect" },
        { text: "She's a person whose patience never seems to run out.", note: "whose + noun" },
        { text: "{s2} has a cousin who overcame a serious illness and went back to school.", note: "who + past simple" },
        { text: "The teacher who set the best example for me was the one who arrived first every day.", note: "two defining clauses" },
      ],
      pitfalls: [
        { wrong: "I have a friend who he is very generous.", right: "I have a friend who is very generous.", why: "'Who' already stands for the person: don't add 'he'." },
        { wrong: "a girl who her drawings won a prize", right: "a girl whose drawings won a prize", why: "Use 'whose' for something that belongs to the person." },
        { wrong: "My mother which is a nurse works at night.", right: "My mother, who is a nurse, works at night.", why: "'Which' is for things; for people use 'who', with commas for extra information." },
      ],
    },
    {
      kind: "activity",
      title: "Who am I thinking of? Clues with who and whose",
      tag: "Grammar",
      mode: "groups",
      minutes: 8,
      steps: [
        "Groups of three or four. Each student thinks of a famous person, a character from a book or film, or a job (a firefighter, a vet).",
        "Give one clue at a time with 'who' or 'whose': 'It's someone whose job is to keep a team calm.' The group guesses after each clue.",
        "Fewest clues wins. After each person, the group checks: who or whose? commas or not?",
        "Last round: describe a person everyone in the room knows (a staff member at the centre) using one achievement and one quality only.",
      ],
      frames: ["It's someone who ...", "It's a person whose ...", "They're famous for ..., which ...", "They've ..."],
      tiers: [
        { level: "Support", task: "Use 'It's someone who ...' for every clue, changing only the verb.", frames: ["It's someone who works ...", "It's someone who helps ..."] },
        { level: "Core", task: "Use both 'who' and 'whose', and one word from the vocab slide in at least two clues." },
        { level: "Stretch", task: "Give clues with an extra-information clause ('..., who started with nothing, ...') and a present-perfect achievement, pausing at the commas." },
      ],
      teacherNote: "Prompt rather than recast: 'Who or whose?'. Let the speaker repair before you move on.",
    },
    {
      kind: "activity",
      title: "Pronunciation: /ʃ/ and /tʃ/",
      tag: "Pronunciation",
      mode: "pairs",
      minutes: 8,
      steps: [
        "Listen: /ʃ/ in 'she' is a long, soft sound you can keep going (shhh). /tʃ/ in 'cheap' starts with a stop, like a tiny t, and then releases: t-sh.",
        "Hold a hand in front of your mouth: /tʃ/ gives a short push of air; /ʃ/ is a long, steady flow.",
        "Minimal pairs: A says one word from each pair; B points to the word they heard. Swap after ten.",
        "Then say the sentences at normal speed, keeping the two sounds apart.",
      ],
      prompts: ["she / cheap (sheep / cheap)", "share / chair", "shoes / choose", "wash / watch", "cash / catch", "She chose a cheap shirt.", "My coach is generous and patient.", "Each child shares a chair."],
      tiers: [
        { level: "Support", task: "Work with the word pairs only. Say each pair slowly with your hand in front of your mouth, then a little faster." },
        { level: "Core", task: "Say the three sentences at normal speed, then make one of your own with both sounds about the person you admire." },
        { level: "Stretch", task: "Find five words with /ʃ/ or /tʃ/ in today's listening script (Changemaker, teaches, shopkeepers, nominations ...) and explain which spellings give each sound (sh, ch, tch, -tion, -ture)." },
      ],
      teacherNote: "Vietnamese 's', 'x' and 'ch' map loosely onto these sounds, so the pair often merges. Words from today's topic (achieve, achievement, patient, coach) are good practice; 'generous' has a different sound (/dʒ/), worth pointing out if students ask.",
    },
    {
      kind: "speaking",
      title: "IELTS Part 2 and Part 3: a person you admire",
      mode: "pairs",
      minutes: 25,
      steps: [
        "Part 2, round 1: A reads the cue card. B has 1 minute to make notes: who, ONE story of something they did (before, the moment, after), and why you admire them. Then B talks for the full 2 minutes. A scores B on the HEC rubric card (one band per criterion) and writes ONE thing to keep and ONE to fix, with words actually heard. Swap.",
        "Part 3 (5 minutes): A asks two of the role-model questions below; B gives an answer with a reason and an example. Swap.",
        "Round 2: change partners. Tell the same Part 2 story to someone new, fixing your one thing. Your new partner scores you on a fresh card.",
        "Compare your two cards: which criterion moved?",
      ],
      frames: ["The person I'd like to talk about is ..., who ...", "I've known them since ...", "The moment I really started to admire them was when ...", "They're someone whose ...", "What I admire most is that ..."],
      prompts: ["What makes someone a good role model?", "Do young people today admire different people from their parents' generation?", "Are famous people more influential than family members?", "Should schools teach children about people who changed society?"],
      ielts: {
        part: 2,
        cueCard: { topic: "Describe a person you know personally who you admire.", points: ["who this person is", "how you know them", "something they did that impressed you", "and explain why you admire this person."] },
        prepSeconds: 60,
        speakSeconds: 120,
        peerScore: true,
      },
      tiers: [
        { level: "Support", task: "Choose someone close to you. Write one keyword per bullet and tell one story in three steps. If you stop, say 'Another thing I admire is ...' and carry on.", frames: ["This person is my ...", "One day, they ...", "I admire them because ..."] },
        { level: "Core", task: "Speak for the full 2 minutes: one story with a clear turning point, one 'who' and one 'whose' clause, and two vocab-slide phrases." },
        { level: "Stretch", task: "Let the story show the quality before you name it, add one thing you DON'T admire about them, and in Part 3 compare family role models with famous ones.", frames: ["It's not that they're perfect; ...", "What sets them apart is ...", "Whereas celebrities ..., people we know ..."] },
      ],
      fluencyTip: "A list of qualities runs out in 30 seconds. A story of one day can fill a minute on its own: tell it, then say what it shows.",
      teacherNote: "During Part 2, prompt with a gesture or 'And then?'; after round 2, put three anonymous lines on the board (who / whose, past tenses). Collect the cards for the error logs.",
    },
    {
      kind: "listening",
      title: "Listening Part 2: the Young Changemaker award",
      section: 2,
      mode: "solo",
      minutes: 22,
      context: "You will hear a presenter on a youth radio programme talking about this year's award for young people who help others. Questions 1-4 are multiple choice. For questions 5-8, match each judge with what they admire most in the finalists. There are two qualities you do not need. First you have 30 seconds to read the questions.",
      strategy: {
        name: "Matching views: follow the opinion words",
        steps: [
          "Read the qualities A-F and say each one in your own words (determination = they never gave up).",
          "The judges come in the order of the questions. Write a short code for each quality (DET, GEN, CRE, ADU, HON, COU) so you can note fast.",
          "Wait for the opinion words: 'to be honest', 'I reckon', 'if you ask me', 'personally', 'what really struck her'. The view comes after them.",
          "Each judge mentions a quality they DON'T choose first. Cross it out only for that judge; it may be the answer for no one.",
          "After the first listening, compare with a partner, listen again for the ones you disagree on, and note what blocked you.",
        ],
      },
      script: [
        { speaker: "Presenter", text: "Hello and welcome to Sunday Voices. This week it's all about the Young Changemaker award, and I'm going to tell you about the three finalists and what our judges thought." },
        { speaker: "Presenter", text: "A lot of listeners think this award is for students with the best exam results. It isn't. Marks aren't considered at all. It was set up six years ago to recognise young people who make a difference in their community." },
        { speaker: "Presenter", text: "We thought nominations would be down this year, because of the floods in the autumn. In fact, we had nearly twice as many as last year: more than three hundred." },
        { speaker: "Presenter", text: "Our finalists are Thu, who teaches younger children to swim at weekends; Khang, who started a book swap in his apartment building; and Ngoc, whose bike-repair corner has fixed over five hundred bikes." },
        { speaker: "Presenter", text: "About the prize: in the past the winner got a laptop, and some of you have asked about a trip abroad. This year the winner receives ten million dong to spend on their project." },
        { speaker: "Presenter", text: "So, what impressed the judges? First, the head teacher, Mrs Lan. She told me the projects were very creative, but, to be honest, that wasn't what impressed her. She reckons what matters is that none of them gave up when things went wrong." },
        { speaker: "Presenter", text: "Next, the swimming coach, Mr Duc. I thought he'd talk about courage, because Thu's lessons are in a river. But he said, if you ask me, what stands out is that all three give hours every week and get nothing back for it." },
        { speaker: "Presenter", text: "Then the journalist, Ms Hoa. She agreed they were determined, but what really struck her was how they persuaded shopkeepers, parents and even the ward office to support them. As she put it, most teenagers find adults a bit scary." },
        { speaker: "Presenter", text: "And finally, last year's winner, Phong. He laughed and said he'd expected them to be cleverer than him. Personally, he admires the way all three talked openly about the parts of their projects that didn't work." },
        { speaker: "Presenter", text: "The ceremony is next Saturday. It used to be held here at the radio station, but it's grown too big, so this year it's at the Youth Theatre on Hai Ba Trung Street." },
        { speaker: "Presenter", text: "You can vote for the listeners' prize by text message until Thursday at midnight." },
        { speaker: "Presenter", text: "That's all for now. After the news, we'll hear from Khang himself about how the book swap started." },
      ],
      questions: {
        type: "Multiple choice (one answer) and matching",
        instructions: "Questions 1-4: choose the correct answer. Questions 5-8: what does each judge admire most in the finalists? Choose from the list. There are two qualities you do not need.",
        items: [
          { q: "1. The award was set up to", options: ["celebrate students with top exam results", "recognise young people who help their community", "find new presenters for the radio station"], answer: "recognise young people who help their community" },
          { q: "2. This year, the number of nominations was", options: ["lower than last year", "about the same as last year", "almost double last year's"], answer: "almost double last year's" },
          { q: "3. This year's winner will receive", options: ["a laptop", "money for their project", "a trip abroad"], answer: "money for their project" },
          { q: "4. The ceremony will take place", options: ["at the radio station", "at the Youth Theatre", "at a secondary school"], answer: "at the Youth Theatre" },
          { q: "5. Mrs Lan (head teacher)", options: QUALITIES, answer: "their determination" },
          { q: "6. Mr Duc (swimming coach)", options: QUALITIES, answer: "their generosity with their time" },
          { q: "7. Ms Hoa (journalist)", options: QUALITIES, answer: "their skill at getting adults to help" },
          { q: "8. Phong (last year's winner)", options: QUALITIES, answer: "their honesty about what went wrong" },
        ],
      },
      decoding: [
        { phrase: "what stands out is that", sounds: "'wo-stan-zou-tiz-that': the t of 'what' and the d of 'stands' nearly vanish, and 'out is' links" },
        { phrase: "get nothing back for it", sounds: "'ge-nuthing-back-fə-rit': 'for' shrinks to /fə/ and its r links to 'it'" },
        { phrase: "he'd expected them to be", sounds: "'hee-dik-spek-tid-thəm-tə-bi': ''d' joins the next word, and 'them' and 'to' are weak" },
        { phrase: "it used to be held here", sounds: "'it-yoos-tə-bi-held-hear': 'used to' is 'yoos-tə', never 'yoozd-too'" },
      ],
      tiers: [
        { level: "Support", task: "First listening a little slower. Before it starts, write the six codes in a column. During the judges' part, just circle one code per judge; check the multiple choice on the second listening." },
        { level: "Core", task: "One listening at normal speed. Then compare with a partner and listen again only for the ones you disagree on." },
        { level: "Stretch", task: "One listening. Then name the quality each judge mentions and REJECTS, and explain why 'creativity' and 'courage' are traps but never answers." },
      ],
    },
    {
      kind: "debate",
      title: "PREP and rebuttal: celebrities as role models",
      mode: "groups",
      minutes: 25,
      stage: "2 PREP and simple rebuttal",
      motion: "Are celebrities good role models?",
      speeches: [
        { role: "Yes side, speaker 1", seconds: 60, job: "One PREP speech: Point, Reason, Example (a named celebrity and what they did), Point again." },
        { role: "No side, speaker 1", seconds: 60, job: "One PREP speech: why celebrities are not good role models, with a named example." },
        { role: "Yes side, speaker 2", seconds: 75, job: "Rebuttal in two sentences: 'That's true, but ...' plus a counter-example of your own. Then a new PREP point." },
        { role: "No side, speaker 2", seconds: 75, job: "Two-sentence rebuttal with a counter-example, then a new PREP point." },
        { role: "Judge (one student or the teacher)", seconds: 60, job: "Say which counter-example was the strongest and which side used its examples better, and why." },
      ],
      steps: [
        "New move this week: a rebuttal that brings its own evidence. 'That's true, but ...' is half of it; the other half is 'For example, ...' with a case the other side didn't mention.",
        "Two teams of three; one student judges. Sides are drawn by lot.",
        "Five minutes of team prep: two PREP points, one per speaker, each with a real, named celebrity and one thing they actually did.",
        "Two minutes more: guess the other side's example and find a counter-example (a celebrity who did the opposite).",
        "Run the speeches in order; listeners write the other side's example word for word. The judge decides; then the class votes on its real opinion.",
      ],
      frames: ["My point is that ...", "Take ..., who ...", "So that's why ...", "That's true, but ...", "For example, ..., whose ...", "{s4} mentioned ..., but that's only one case. Look at ..."],
      tiers: [
        { level: "Support", task: "Speak first on your team. Fill in the PREP lines with a celebrity you know well and read them, looking up at the end of each line.", frames: ["My point is that celebrities are / aren't ...", "This is because ...", "For example, ... who ...", "So ..."] },
        { level: "Core", task: "Keywords only. As speaker 2, quote the other side's example before you answer it with your own." },
        { level: "Stretch", task: "Rebut by splitting the motion: which KIND of celebrity (athletes, influencers, actors) and which age of fan; argue the motion is true for one group and false for another.", frames: ["It depends what we mean by 'celebrity'.", "That may be true of ..., but it's far less true of ..."] },
      ],
      judging: ["Did each speech have all four parts of PREP?", "Did each example name a real person and a real action?", "Did the rebuttal bring a NEW example, not just say 'that's wrong'?"],
    },
    {
      kind: "activity",
      title: "Reflection: who and what we admire",
      tag: "Cool-down",
      mode: "solo",
      minutes: 6,
      steps: [
        "Write three sentences on your card.",
        "Read one aloud to a partner, keeping /ʃ/ and /tʃ/ apart.",
      ],
      frames: ["I admire ..., who ..., because ...", "The opinion word that helped me most in the listening was ...", "Next time I rebut, I will ..."],
      tiers: [
        { level: "Support", task: "Finish the three sentences. Bạn có thể viết câu cuối bằng tiếng Việt nếu cần." },
        { level: "Core", task: "Finish the three sentences and copy one comment from your rubric card that you will act on." },
        { level: "Stretch", task: "Write one sentence answering today's big question in a general way, using 'whose' or an extra-information 'who' clause." },
      ],
    },
    {
      kind: "reflect",
      prompts: [
        "Do we admire people for who they are or for what they do? Give one reason and one example.",
        "Which judge was hardest to match, and which word gave the answer away?",
        "Did telling one story make your Part 2 longer? What would you add next time?",
      ],
    },
    {
      kind: "vlog",
      title: "Video homework: a person you admire, and role models",
      prompt: "Record on Wednesday in the app: one take, nothing cut. Say the date and the code word from the end of today's class first (it is in no file or message). Then the Part 2 talk again: 'Describe a person you know personally who you admire.' Take 1 minute to prepare and talk for the full 2 minutes. Without stopping, answer the Part 3 question 'Are family members better role models than famous people? Why?' and end with the surprise question posted in the class Zalo group on Wednesday morning.",
      length: "3 minutes",
      tiers: [
        { level: "Support", who: "If long answers feel hard", frames: ["This person is my ..., who ...", "One day, they ...", "I think family members are ... because ..."], tips: ["Keep your three bullet keywords next to the camera.", "Give the Part 3 answer at least three sentences."] },
        { level: "Core", who: "Most students", frames: ["The moment I started to admire them was when ...", "They're someone whose ...", "Compared with celebrities, ..."], tips: ["Tell one story with a turning point and reach 2 minutes.", "Give the Part 3 answer a reason and an example."] },
        { level: "Stretch", who: "If you are already fluent", frames: ["What sets them apart is ...", "It's not that ...; it's that ...", "In some cases, ..."], tips: ["Show both sides in the Part 3 answer and say when each is true.", "Listen back for /ʃ/ and /tʃ/ in 'achievement', 'patient', 'she', 'cheap'."] },
      ],
    },
    {
      kind: "homework",
      title: "This week, day by day (about 20 minutes a day)",
      // Anti-AI by design: what counts is said in the student's own voice, at a set
      // moment, and checked live on Sunday. A chatbot can write a log; it cannot
      // tell the teacher what the speaker said at a timestamp or answer a follow-up.
      items: [
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "8 minutes: one VOA Learning English (slow) story about a person who made a difference, transcript on the second listen. Log: date, title, ONE timestamp and the exact 5-8 words said there, one new phrase. Then a 20-second voice note, no script: what did the person do?", minutes: 40, tier: "Support", check: "Sunday: the teacher starts your story at your timestamp and asks who is speaking and what they just said; one voice note is played at random." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "12 minutes: a BBC Learning English '6 Minute English' episode about people, heroes or success, once without the transcript and once with. Log: date, title, TWO timestamps with the exact words there, three phrases, and one opinion word you heard and whose view it was. Then a 30-second voice note in one take: do you admire the person they talked about?", minutes: 60, tier: "Core", check: "Sunday: the teacher plays one of your timestamps and asks what came next and whose opinion it was; one voice note per student is played to the class." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "18 minutes: an interview or a TED-Ed video about someone's life or achievement, normal speed, no transcript first. Log: two timestamps with the exact words, the main point, one view you'd argue against. Then a 45-second voice note arguing with it.", minutes: 90, tier: "Stretch", check: "Sunday: 60 seconds live against your speaker's view, then the class asks you one question about the person." },
        { label: "Shadowing", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "5 minutes: 30 seconds of that day's listening. Underline every /ʃ/ and /tʃ/, then speak WITH the speaker 3 times, keeping the two sounds apart. On Saturday record your best try as audio and keep it.", minutes: 25, check: "Your Saturday audio is played next to the original; the teacher listens for /ʃ/ vs /tʃ/ (share / chair) and writes one target on your card." },
        { label: "Recorded speaking (video homework)", days: ["Wed"], detail: "The Part 2 + Part 3 recording on the previous slide: one take, no cuts, in the app, starting with the date and the code word and ending with Wednesday's surprise question.", minutes: 15, check: "Scored on the HEC rubric; a recording missing the code word or the surprise question is not accepted." },
        { label: "Vocabulary retrieval", days: ["Mon", "Tue", "Wed", "Thu", "Sat"], detail: "5 minutes: add today's 6 phrases to your cards and keep last week's place phrases (picturesque, off the beaten track, packed with) and last term's people words (look up to, take after, reliable) in the pile. Back of each card: a sentence about someone you actually know. Say the phrase from the back first; missed cards return tomorrow.", minutes: 25, check: "Sunday's quiz: the teacher reads your back-of-card sentence aloud with a gap and you supply the phrase, out loud, in 3 seconds." },
        { label: "Debate prep", days: ["Wed", "Fri"], detail: "Next week: 'Should the city ban motorbikes from the Old Quarter?' Wednesday, 10 minutes: five keyword cards, no sentences, at most 6 words each: one PREP point per side, a real example (a street you know, a trip you made) and a 'That's true, but ...' counter-example. Friday, 10 minutes: 45 seconds per side out loud from the cards, timed. AI rule: ONE argument from an AI for the side you disagree with is allowed; log the question you typed on a card and one reason the answer is weak. Nothing else from an AI.", minutes: 20, check: "In the debate the teacher asks you one follow-up about a card; if you used the AI argument, you explain its weakness to the class." },
      ],
    },
  ],
};
